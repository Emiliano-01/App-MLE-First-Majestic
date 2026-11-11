-- ==========================================
-- Supabase Schema para Minera La Encantada
-- Portal Interno (First Majestic Silver Corp)
-- ==========================================

-- Habilitar extensión para UUIDs
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ==========================================
-- 1. LIMPIEZA INICIAL (Idempotencia)
-- ==========================================
DROP TABLE IF EXISTS maintenance_reports CASCADE;
DROP TABLE IF EXISTS approvals CASCADE;
DROP TABLE IF EXISTS requests CASCADE;
DROP TABLE IF EXISTS profiles CASCADE;
DROP TABLE IF EXISTS employee_directory CASCADE;

DROP TYPE IF EXISTS app_role CASCADE;
DROP TYPE IF EXISTS request_type CASCADE;
DROP TYPE IF EXISTS approval_status CASCADE;
DROP TYPE IF EXISTS priority_level CASCADE;

-- ==========================================
-- 2. ENUMS
-- ==========================================
CREATE TYPE app_role AS ENUM (
    'colaborador', 
    'supervisor', 
    'jefe_area', 
    'superintendente', 
    'gerente', 
    'rh',
    'sepmisa'
);

CREATE TYPE request_type AS ENUM (
    'descanso', 
    'salida', 
    'mantenimiento'
);

CREATE TYPE approval_status AS ENUM (
    'pendiente', 
    'aprobado_jefe', 
    'aprobado_seguridad', 
    'aprobado_rh', 
    'aprobado', 
    'rechazado_jefe', 
    'rechazado_seguridad', 
    'rechazado_rh', 
    'rechazado',
    'en_proceso',
    'terminado'
);

CREATE TYPE priority_level AS ENUM (
    'normal', 
    'urgente'
);

-- ==========================================
-- 3. TABLAS
-- ==========================================

-- Directorio maestro de empleados (pre-cargado por RRHH/Admin)
CREATE TABLE employee_directory (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text UNIQUE NOT NULL,
    payroll_number text UNIQUE NOT NULL,
    full_name text NOT NULL,
    role app_role NOT NULL DEFAULT 'colaborador',
    unit text NOT NULL DEFAULT 'M.L.E',
    department text,                              -- nullable: gerentes no tienen depto fijo
    area text,
    position text NOT NULL,
    boss_id uuid REFERENCES employee_directory(id),
    boss_name text,
    rotation text DEFAULT 'A',
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Perfiles vinculados a auth.users de Supabase
CREATE TABLE profiles (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email text UNIQUE NOT NULL,
    payroll_number text UNIQUE,
    full_name text NOT NULL,
    role app_role NOT NULL DEFAULT 'colaborador',
    unit text NOT NULL DEFAULT 'M.L.E',
    department text,
    area text,
    position text,
    boss_id uuid REFERENCES profiles(id),
    boss_name text,
    rotation text DEFAULT 'A',
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- Solicitudes (pases de salida y mantenimiento)
CREATE TABLE requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_by uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    type request_type NOT NULL,
    status approval_status NOT NULL DEFAULT 'pendiente',
    unit text,
    department text,
    area text,
    start_date date,
    return_date date,
    days integer,
    priority priority_level DEFAULT 'normal',
    location text,
    description text,
    form jsonb NOT NULL DEFAULT '{}'::jsonb,
    destination text,
    dropoff_location text,
    departure_bus text,
    departure_seat integer,
    return_bus text,
    return_seat integer,
    boarded_at timestamptz,
    boarded_by uuid REFERENCES profiles(id),
    returned_at timestamptz,
    returned_by uuid REFERENCES profiles(id),
    returned_notes text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- Cadena de aprobaciones por solicitud
CREATE TABLE approvals (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id uuid NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
    approver_id uuid REFERENCES profiles(id),
    approver_role app_role NOT NULL,
    approval_type text NOT NULL CHECK (approval_type IN ('jefe_inmediato', 'seguridad_industrial', 'recursos_humanos')),
    status text NOT NULL CHECK (status IN ('pendiente', 'aprobado', 'rechazado')) DEFAULT 'pendiente',
    note text,
    decided_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Reportes de mantenimiento (detalle extendido)
CREATE TABLE maintenance_reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id uuid UNIQUE NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
    reported_by uuid NOT NULL REFERENCES profiles(id),
    location text NOT NULL,
    priority priority_level NOT NULL DEFAULT 'normal',
    description text NOT NULL,
    assigned_to_supervisor uuid REFERENCES profiles(id),
    assigned_to_jefe uuid REFERENCES profiles(id),
    resolution_notes text,
    resolved_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- ==========================================
-- 4. FUNCIONES Y TRIGGERS BASE
-- ==========================================

-- Actualiza updated_at automáticamente
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_profiles_updated_at
    BEFORE UPDATE ON profiles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_requests_updated_at
    BEFORE UPDATE ON requests
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Crea perfil automáticamente al registrar usuario en auth.users
-- Busca al empleado en employee_directory por su correo y copia sus datos
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
    emp_record employee_directory%ROWTYPE;
    v_payroll  text;
BEGIN
    -- Nómina que el usuario ingresó al registrarse
    v_payroll := NEW.raw_user_meta_data->>'payroll_number';

    -- Validar CORREO + NÓMINA juntos contra el directorio
    SELECT * INTO emp_record 
    FROM public.employee_directory 
    WHERE email = NEW.email 
      AND payroll_number = v_payroll
      AND is_active = true;
    
    IF FOUND THEN
        -- Buscar el id de perfil del jefe si ya está registrado
        DECLARE
            v_boss_profile_id uuid := NULL;
        BEGIN
            IF emp_record.boss_id IS NOT NULL THEN
                SELECT p.id INTO v_boss_profile_id
                FROM profiles p
                JOIN employee_directory ed ON lower(ed.email) = lower(p.email)
                WHERE ed.id = emp_record.boss_id;
            END IF;

            -- Datos correctos: crear perfil completo con datos de RH
            INSERT INTO public.profiles (
                id, email, payroll_number, full_name, role, unit,
                department, area, position, boss_id, boss_name, rotation
            ) VALUES (
                NEW.id, NEW.email, emp_record.payroll_number, emp_record.full_name,
                emp_record.role, COALESCE(emp_record.unit, 'M.L.E'),
                emp_record.department, emp_record.area,
                emp_record.position, v_boss_profile_id, emp_record.boss_name, emp_record.rotation
            );
        END;
    ELSE
        -- Correo o nómina no coinciden: perfil bloqueado sin permisos
        INSERT INTO public.profiles (id, email, full_name, role, is_active)
        VALUES (NEW.id, NEW.email, split_part(NEW.email, '@', 1), 'colaborador', false);
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ==========================================
-- 5. FUNCIONES DE APROBACIÓN
-- ==========================================

-- Crea la cadena de aprobación al insertar una solicitud (Jefe Inmediato -> Seguridad Industrial -> RH)
CREATE OR REPLACE FUNCTION public.create_approval_chain(req_id uuid)
RETURNS void AS $$
DECLARE
    v_req requests%ROWTYPE;
    v_creator profiles%ROWTYPE;
    v_boss_id uuid := NULL;
    v_boss_role app_role := 'supervisor';
BEGIN
    SELECT * INTO v_req FROM requests WHERE id = req_id;
    SELECT * INTO v_creator FROM profiles WHERE id = v_req.created_by;

    IF v_creator.id IS NULL THEN
        RETURN;
    END IF;

    -- 1. DETERMINAR JEFE INMEDIATO DIRECTO
    v_boss_id := v_creator.boss_id;

    -- Si no está vinculado en profiles, buscarlo de forma dinámica:
    IF v_boss_id IS NULL THEN
        -- A) Buscar por nombre del jefe asignado
        IF v_creator.boss_name IS NOT NULL AND trim(v_creator.boss_name) != '' THEN
            SELECT id, role INTO v_boss_id, v_boss_role
            FROM profiles
            WHERE lower(trim(full_name)) = lower(trim(v_creator.boss_name))
              AND is_active = true
            LIMIT 1;
        END IF;

        -- B) Si sigue nulo, resolver por jerarquía del mismo departamento
        IF v_boss_id IS NULL THEN
            IF v_creator.role = 'colaborador' THEN
                SELECT id, role INTO v_boss_id, v_boss_role
                FROM profiles
                WHERE department = v_creator.department AND role = 'supervisor' AND is_active = true
                LIMIT 1;
            ELSIF v_creator.role = 'supervisor' THEN
                SELECT id, role INTO v_boss_id, v_boss_role
                FROM profiles
                WHERE department = v_creator.department AND role = 'jefe_area' AND is_active = true
                LIMIT 1;
            ELSIF v_creator.role = 'jefe_area' THEN
                SELECT id, role INTO v_boss_id, v_boss_role
                FROM profiles
                WHERE department = v_creator.department AND role = 'superintendente' AND is_active = true
                LIMIT 1;
            ELSIF v_creator.role = 'superintendente' THEN
                SELECT id, role INTO v_boss_id, v_boss_role
                FROM profiles
                WHERE role = 'gerente' AND is_active = true
                LIMIT 1;
            END IF;
        END IF;

        -- C) Si es jefe de área o superintendente sin superior directo en su depto, asignar al Gerente
        IF v_boss_id IS NULL AND v_creator.role IN ('jefe_area', 'superintendente') THEN
            SELECT id, role INTO v_boss_id, v_boss_role
            FROM profiles
            WHERE role = 'gerente' AND is_active = true
            LIMIT 1;
        END IF;

        -- Guardar el vínculo permanente en profiles
        IF v_boss_id IS NOT NULL THEN
            UPDATE profiles SET boss_id = v_boss_id WHERE id = v_creator.id;
        END IF;
    ELSE
        SELECT role INTO v_boss_role FROM profiles WHERE id = v_boss_id;
    END IF;

    -- ==========================================================
    -- 1.1 VERIFICAR SI EL JEFE DIRECTO ESTÁ DE DESCANSO / AUSENTE
    -- (Escalamiento jerárquico ascendente si el jefe está en descanso)
    -- ==========================================================
    IF v_boss_id IS NOT NULL AND v_creator.role != 'gerente' THEN
        -- Bucle de escalamiento si el jefe asignado está ausente (máximo 3 niveles)
        FOR i IN 1..3 LOOP
            SELECT EXISTS (
                SELECT 1 FROM requests r
                WHERE r.created_by = v_boss_id
                  AND r.type IN ('descanso', 'salida')
                  AND r.status = 'aprobado'
                  AND (
                      CURRENT_DATE BETWEEN r.start_date AND r.return_date
                      OR (v_req.start_date IS NOT NULL AND v_req.start_date BETWEEN r.start_date AND r.return_date)
                  )
            ) INTO v_boss_absent;

            EXIT WHEN NOT v_boss_absent;

            -- Buscar superior del jefe ausente
            SELECT boss_id, role INTO v_candidate_boss_id, v_candidate_role 
            FROM profiles WHERE id = v_boss_id;

            -- Si no tiene boss_id explícito, buscar el siguiente nivel jerárquico del área
            IF v_candidate_boss_id IS NULL THEN
                IF v_boss_role = 'supervisor' THEN
                    SELECT id, role INTO v_candidate_boss_id, v_candidate_role
                    FROM profiles
                    WHERE department = v_creator.department AND role = 'jefe_area' AND is_active = true
                    LIMIT 1;
                ELSIF v_boss_role = 'jefe_area' THEN
                    SELECT id, role INTO v_candidate_boss_id, v_candidate_role
                    FROM profiles
                    WHERE department = v_creator.department AND role = 'superintendente' AND is_active = true
                    LIMIT 1;
                END IF;

                IF v_candidate_boss_id IS NULL THEN
                    SELECT id, role INTO v_candidate_boss_id, v_candidate_role
                    FROM profiles
                    WHERE role = 'gerente' AND is_active = true
                    LIMIT 1;
                END IF;
            ELSE
                SELECT role INTO v_candidate_role FROM profiles WHERE id = v_candidate_boss_id;
            END IF;

            -- Si no encontramos superior o ya es el mismo, salir
            IF v_candidate_boss_id IS NULL OR v_candidate_boss_id = v_boss_id THEN
                EXIT;
            END IF;

            -- Asignar el nuevo jefe escalado
            v_boss_id := v_candidate_boss_id;
            v_boss_role := COALESCE(v_candidate_role, 'jefe_area');
        END LOOP;
    END IF;

    -- PASO 1: Aprobación del Jefe Inmediato (o superior escalado)
    IF v_boss_id IS NOT NULL AND v_creator.role != 'gerente' THEN
        INSERT INTO approvals (request_id, approver_id, approver_role, approval_type, status)
        VALUES (req_id, v_boss_id, COALESCE(v_boss_role, 'supervisor'), 'jefe_inmediato', 'pendiente');
    END IF;

    -- PASO 2: Aprobación de Seguridad Industrial (para pases de salida / descanso)
    IF v_req.type IN ('descanso', 'salida') AND v_creator.role NOT IN ('superintendente', 'gerente') THEN
        INSERT INTO approvals (request_id, approver_id, approver_role, approval_type, status)
        VALUES (req_id, NULL, 'supervisor', 'seguridad_industrial', 'pendiente');
    END IF;

    -- PASO 3: Aprobación de RH (todos excepto superintendentes, ellos solo van al gerente)
    IF v_creator.role NOT IN ('superintendente', 'gerente') THEN
        INSERT INTO approvals (request_id, approver_id, approver_role, approval_type, status)
        VALUES (req_id, NULL, 'rh', 'recursos_humanos', 'pendiente');
    END IF;

END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger que llama a create_approval_chain al crear una solicitud
CREATE OR REPLACE FUNCTION trigger_create_approval_chain()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.type IN ('descanso', 'salida') THEN
        PERFORM public.create_approval_chain(NEW.id);
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_request_created
    AFTER INSERT ON requests
    FOR EACH ROW EXECUTE FUNCTION trigger_create_approval_chain();

-- Procesa una aprobación y actualiza el estado global de la solicitud
CREATE OR REPLACE FUNCTION public.process_approval(v_approval_id uuid, v_new_status text, v_note text DEFAULT NULL)
RETURNS void AS $$
DECLARE
    v_appr approvals%ROWTYPE;
    v_req_id uuid;
    v_all_approved boolean;
    v_any_rejected boolean;
BEGIN
    UPDATE approvals 
    SET status = v_new_status, note = v_note, decided_at = now()
    WHERE id = v_approval_id
    RETURNING * INTO v_appr;

    v_req_id := v_appr.request_id;

    SELECT bool_and(status = 'aprobado'), bool_or(status = 'rechazado')
    INTO v_all_approved, v_any_rejected
    FROM approvals
    WHERE request_id = v_req_id;

    IF v_any_rejected THEN
        IF v_appr.approval_type = 'jefe_inmediato' THEN
            UPDATE requests SET status = 'rechazado_jefe' WHERE id = v_req_id;
        ELSIF v_appr.approval_type = 'seguridad_industrial' THEN
            UPDATE requests SET status = 'rechazado_seguridad' WHERE id = v_req_id;
        ELSIF v_appr.approval_type = 'recursos_humanos' THEN
            UPDATE requests SET status = 'rechazado_rh' WHERE id = v_req_id;
        ELSE
            UPDATE requests SET status = 'rechazado' WHERE id = v_req_id;
        END IF;
    ELSIF v_all_approved THEN
        UPDATE requests SET status = 'aprobado' WHERE id = v_req_id;
    ELSE
        IF v_new_status = 'aprobado' THEN
            IF v_appr.approval_type = 'jefe_inmediato' THEN
                UPDATE requests SET status = 'aprobado_jefe' WHERE id = v_req_id AND status = 'pendiente';
            ELSIF v_appr.approval_type = 'seguridad_industrial' THEN
                UPDATE requests SET status = 'aprobado_seguridad' WHERE id = v_req_id;
            ELSIF v_appr.approval_type = 'recursos_humanos' THEN
                UPDATE requests SET status = 'aprobado_rh' WHERE id = v_req_id;
            END IF;
        END IF;
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- RPC que llama el frontend para aprobar/rechazar
CREATE OR REPLACE FUNCTION public.process_approval_action(
    p_request_id uuid,
    p_approver_id uuid,
    p_approval_type text,
    p_new_status text,
    p_note text DEFAULT NULL
)
RETURNS void AS $$
DECLARE
    v_approval_id uuid;
BEGIN
    SELECT id INTO v_approval_id
    FROM approvals
    WHERE request_id = p_request_id
      AND approval_type = p_approval_type
      AND status = 'pendiente'
    LIMIT 1;

    IF v_approval_id IS NULL THEN
        RAISE EXCEPTION 'No se encontró aprobación pendiente de tipo % para esta solicitud.', p_approval_type;
    END IF;

    -- Asignar approver_id si es aprobación de RH o Seguridad Industrial (no estaba asignado previamente)
    UPDATE approvals
    SET approver_id = p_approver_id
    WHERE id = v_approval_id AND approver_id IS NULL;

    PERFORM public.process_approval(v_approval_id, p_new_status, p_note);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ==========================================
-- 6. ROUTING DE MANTENIMIENTO → CAMPAMENTO
-- ==========================================
CREATE OR REPLACE FUNCTION trigger_route_maintenance()
RETURNS TRIGGER AS $$
DECLARE
    v_sup_id uuid;
    v_jefe_id uuid;
BEGIN
    IF NEW.type = 'mantenimiento' THEN
        SELECT id INTO v_sup_id  FROM profiles WHERE department = 'Campamento' AND role = 'supervisor'  LIMIT 1;
        SELECT id INTO v_jefe_id FROM profiles WHERE department = 'Campamento' AND role = 'jefe_area'   LIMIT 1;
        
        INSERT INTO maintenance_reports (
            request_id, reported_by, location, priority, description,
            assigned_to_supervisor, assigned_to_jefe
        ) VALUES (
            NEW.id, NEW.created_by, COALESCE(NEW.location, ''), 
            COALESCE(NEW.priority, 'normal'), COALESCE(NEW.description, ''),
            v_sup_id, v_jefe_id
        );
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_maintenance_request_created
    AFTER INSERT ON requests
    FOR EACH ROW EXECUTE FUNCTION trigger_route_maintenance();

-- ==========================================
-- 7. FUNCIONES HELPER
-- ==========================================

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS app_role AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.current_user_department()
RETURNS text AS $$
    SELECT department FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.get_pending_approvals_for_user(v_user_id uuid)
RETURNS SETOF approvals AS $$
    SELECT * FROM approvals 
    WHERE approver_id = v_user_id AND status = 'pendiente';
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.get_rh_pending_approvals()
RETURNS SETOF approvals AS $$
    SELECT * FROM approvals 
    WHERE approval_type = 'recursos_humanos' AND status = 'pendiente';
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- ==========================================
-- 8. SEGURIDAD (RLS)
-- ==========================================

ALTER TABLE profiles           ENABLE ROW LEVEL SECURITY;
ALTER TABLE requests           ENABLE ROW LEVEL SECURITY;
ALTER TABLE approvals          ENABLE ROW LEVEL SECURITY;
ALTER TABLE maintenance_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_directory ENABLE ROW LEVEL SECURITY;

-- employee_directory
CREATE POLICY "Directorio: lectura para todos los autenticados"
    ON employee_directory FOR SELECT
    USING (auth.uid() IS NOT NULL);

CREATE POLICY "Directorio: RH puede insertar empleados"
    ON employee_directory FOR INSERT
    WITH CHECK (public.current_user_role() IN ('rh', 'gerente'));

CREATE POLICY "Directorio: RH puede editar empleados"
    ON employee_directory FOR UPDATE
    USING (public.current_user_role() IN ('rh', 'gerente'));

-- profiles
CREATE POLICY "Perfil: lectura para usuarios autenticados"
    ON profiles FOR SELECT
    USING (auth.uid() IS NOT NULL);

CREATE POLICY "Perfil: actualizar el propio"
    ON profiles FOR UPDATE
    USING (auth.uid() = id);

CREATE POLICY "Perfil: RH y gerentes pueden actualizar"
    ON profiles FOR UPDATE
    USING (public.current_user_role() IN ('rh', 'gerente'));

-- requests
CREATE POLICY "Solicitudes: ver las propias"
    ON requests FOR SELECT
    USING (auth.uid() = created_by);

CREATE POLICY "Solicitudes: supervisores+ ven su departamento"
    ON requests FOR SELECT
    USING (
        public.current_user_role() IN ('supervisor', 'jefe_area', 'superintendente')
        AND department = public.current_user_department()
    );

CREATE POLICY "Solicitudes: RH y gerentes ven todas"
    ON requests FOR SELECT
    USING (public.current_user_role() IN ('rh', 'gerente'));

CREATE POLICY "Solicitudes: Campamento, Seguridad y SEPMISA ven pases"
    ON requests FOR SELECT
    USING (
        public.current_user_department() IN ('Campamento', 'Seguridad Industrial')
        OR public.current_user_role() IN ('sepmisa', 'rh', 'gerente')
        OR status = 'aprobado'
    );

CREATE POLICY "Solicitudes: crear las propias"
    ON requests FOR INSERT
    WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Solicitudes: actualizar estado (sistema via RPC)"
    ON requests FOR UPDATE
    USING (true);

CREATE POLICY "Solicitudes: eliminar propias o por RH/gerente"
    ON requests FOR DELETE
    USING (
        auth.uid() = created_by 
        OR public.current_user_role() IN ('rh', 'gerente')
    );

-- approvals
CREATE POLICY "Aprobaciones: aprobador ve las suyas"
    ON approvals FOR SELECT
    USING (
        approver_id = auth.uid() OR
        (approval_type = 'recursos_humanos' AND (public.current_user_role() = 'rh' OR public.current_user_department() = 'Recursos Humanos')) OR
        (approval_type = 'seguridad_industrial' AND public.current_user_department() = 'Seguridad Industrial') OR
        -- Suplencia departamental: Jefes de Área, Superintendentes y Gerente ven Paso 1 de su departamento
        (
            approval_type = 'jefe_inmediato' AND 
            public.current_user_role() IN ('jefe_area', 'superintendente', 'gerente') AND 
            EXISTS (
                SELECT 1 FROM requests r 
                WHERE r.id = approvals.request_id 
                  AND (r.department = public.current_user_department() OR public.current_user_role() = 'gerente')
            )
        )
    );

CREATE POLICY "Aprobaciones: creador ve el estado de las suyas"
    ON approvals FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM requests
            WHERE requests.id = approvals.request_id
            AND requests.created_by = auth.uid()
        )
    );

CREATE POLICY "Aprobaciones: actualizar (sistema via RPC)"
    ON approvals FOR UPDATE
    USING (true);

-- maintenance_reports
CREATE POLICY "Mantenimiento: creador ve los suyos"
    ON maintenance_reports FOR SELECT
    USING (reported_by = auth.uid());

CREATE POLICY "Mantenimiento: Campamento y Mantenimiento ven todos"
    ON maintenance_reports FOR SELECT
    USING (
        public.current_user_department() IN ('Mantenimiento', 'Campamento') OR
        public.current_user_role() IN ('gerente', 'rh')
    );

CREATE POLICY "Mantenimiento: insertar (sistema via trigger)"
    ON maintenance_reports FOR INSERT
    WITH CHECK (true);

-- ==========================================
-- 9. PERMISOS PARA USUARIOS AUTENTICADOS
-- ==========================================

GRANT SELECT, INSERT, UPDATE ON employee_directory  TO authenticated;
GRANT SELECT, INSERT, UPDATE ON profiles            TO authenticated;
GRANT SELECT, INSERT, UPDATE ON requests            TO authenticated;
GRANT SELECT, INSERT, UPDATE ON approvals           TO authenticated;
GRANT SELECT, INSERT         ON maintenance_reports TO authenticated;

GRANT EXECUTE ON FUNCTION public.process_approval_action   TO authenticated;
GRANT EXECUTE ON FUNCTION public.process_approval          TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_approval_chain     TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_pending_approvals_for_user TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_rh_pending_approvals  TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_role         TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_department   TO authenticated;

-- ==========================================
-- 10. DATOS SEMILLA (SEED DATA)
-- ==========================================
-- Empleados de ejemplo. Al registrarse con estos correos en Supabase Auth,
-- el trigger copia sus datos a profiles automáticamente.

INSERT INTO employee_directory (email, payroll_number, full_name, role, department, position) VALUES
('gerente@firstmajestic.com',          'EMP001', 'Gerente General',           'gerente',        'Gerencia',          'Gerente General'),
('supt.mina@firstmajestic.com',        'EMP002', 'Superintendente de Mina',   'superintendente','Mina',              'Superintendente Mina'),
('jefe.planta@firstmajestic.com',      'EMP003', 'Jefe de Planta 1 y 2',      'jefe_area',      'Planta 1 y 2',      'Jefe de Planta'),
('sup.mina@firstmajestic.com',         'EMP004', 'Supervisor Mina',           'supervisor',     'Mina',              'Supervisor de Turno'),
('colaborador.mina@firstmajestic.com', 'EMP005', 'Operador Mina',             'colaborador',    'Mina',              'Operador de Equipo'),
('jefe.rh@firstmajestic.com',          'EMP006', 'Jefe de RRHH',              'rh',             'Recursos Humanos',  'Jefe de RRHH'),
('sup.rh@firstmajestic.com',           'EMP007', 'Analista de RRHH',          'rh',             'Recursos Humanos',  'Analista de RRHH'),
('sup.campamento@firstmajestic.com',   'EMP008', 'Supervisor de Campamento',  'supervisor',     'Campamento',        'Supervisor de Habitaciones'),
('jefe.campamento@firstmajestic.com',  'EMP009', 'Jefe de Campamento',        'jefe_area',      'Campamento',        'Jefe de Campamento'),
('sup.seguridad@firstmajestic.com',    'EMP010', 'Supervisor Seguridad Industrial', 'supervisor', 'Seguridad Industrial', 'Supervisor de Seguridad'),
('jefe.seguridad@firstmajestic.com',   'SEG002', 'Ing. Jefe Seguridad Industrial', 'jefe_area', 'Seguridad Industrial', 'Jefe de Seguridad Industrial'),
('supt.seguridad@firstmajestic.com',   'SEG001', 'Ing. Superintendente Seguridad', 'superintendente', 'Seguridad Industrial', 'Superintendente de Seguridad'),
('colaborador.seguridad@firstmajestic.com', 'SEG003', 'Inspector Seguridad Industrial', 'colaborador', 'Seguridad Industrial', 'Inspector de Seguridad'),
('tecnico.campamento@firstmajestic.com', 'EMP011', 'Técnico de Mantenimiento', 'colaborador',   'Campamento',        'Técnico Mantenimiento'),
('sepmisa@firstmajestic.com',          'SEP01',  'Oficial de Guardia SEPMISA',    'sepmisa',        'Seguridad Patrimonial (SEPMISA)', 'Guardia de Seguridad')
ON CONFLICT (email) DO NOTHING;

-- Asignar jefes directos (boss_id)
DO $$ 
DECLARE
    v_gerente        uuid;
    v_supt_mina      uuid;
    v_sup_mina       uuid;
    v_jefe_rh        uuid;
    v_jefe_campamento uuid;
    v_sup_campamento uuid;
    v_supt_seguridad uuid;
    v_jefe_seguridad uuid;
    v_sup_seguridad  uuid;
BEGIN
    SELECT id INTO v_gerente         FROM employee_directory WHERE email = 'gerente@firstmajestic.com';
    SELECT id INTO v_supt_mina       FROM employee_directory WHERE email = 'supt.mina@firstmajestic.com';
    SELECT id INTO v_sup_mina        FROM employee_directory WHERE email = 'sup.mina@firstmajestic.com';
    SELECT id INTO v_jefe_rh         FROM employee_directory WHERE email = 'jefe.rh@firstmajestic.com';
    SELECT id INTO v_jefe_campamento FROM employee_directory WHERE email = 'jefe.campamento@firstmajestic.com';
    SELECT id INTO v_sup_campamento  FROM employee_directory WHERE email = 'sup.campamento@firstmajestic.com';
    SELECT id INTO v_supt_seguridad  FROM employee_directory WHERE email = 'supt.seguridad@firstmajestic.com';
    SELECT id INTO v_jefe_seguridad  FROM employee_directory WHERE email = 'jefe.seguridad@firstmajestic.com';
    SELECT id INTO v_sup_seguridad   FROM employee_directory WHERE email = 'sup.seguridad@firstmajestic.com';

    -- Superintendentes → Gerente
    UPDATE employee_directory SET boss_id = v_gerente,    boss_name = 'Gerente General'        WHERE email = 'supt.mina@firstmajestic.com';
    UPDATE employee_directory SET boss_id = v_gerente,    boss_name = 'Gerente General'        WHERE email = 'supt.seguridad@firstmajestic.com';

    -- Jefes de Área y Supervisores especiales → sus superiores
    UPDATE employee_directory SET boss_id = v_supt_mina,      boss_name = 'Superintendente Mina'               WHERE email = 'jefe.planta@firstmajestic.com';
    UPDATE employee_directory SET boss_id = v_gerente,        boss_name = 'Gerente General'                    WHERE email = 'jefe.rh@firstmajestic.com';
    UPDATE employee_directory SET boss_id = v_gerente,        boss_name = 'Gerente General'                    WHERE email = 'jefe.campamento@firstmajestic.com';
    UPDATE employee_directory SET boss_id = v_supt_seguridad, boss_name = 'Ing. Superintendente Seguridad'    WHERE email = 'jefe.seguridad@firstmajestic.com';

    -- Supervisores → sus Jefes de Área
    UPDATE employee_directory SET boss_id = v_supt_mina,      boss_name = 'Superintendente Mina'               WHERE email = 'sup.mina@firstmajestic.com';
    UPDATE employee_directory SET boss_id = v_jefe_rh,        boss_name = 'Jefe de RRHH'                       WHERE email = 'sup.rh@firstmajestic.com';
    UPDATE employee_directory SET boss_id = v_jefe_campamento, boss_name = 'Jefe de Campamento'               WHERE email = 'sup.campamento@firstmajestic.com';
    UPDATE employee_directory SET boss_id = v_jefe_seguridad, boss_name = 'Ing. Jefe Seguridad Industrial'    WHERE email = 'sup.seguridad@firstmajestic.com';

    -- Colaboradores → sus Supervisores
    UPDATE employee_directory SET boss_id = v_sup_mina,       boss_name = 'Supervisor Mina'                    WHERE email = 'colaborador.mina@firstmajestic.com';
    UPDATE employee_directory SET boss_id = v_sup_campamento, boss_name = 'Supervisor de Campamento'          WHERE email = 'tecnico.campamento@firstmajestic.com';
    UPDATE employee_directory SET boss_id = v_sup_seguridad,  boss_name = 'Supervisor Seguridad Industrial'    WHERE email = 'colaborador.seguridad@firstmajestic.com';
END $$;

-- ==========================================
-- 11. FUNCIÓN PARA RECUPERAR / RESTABLECER CONTRASEÑA
-- Valida correo y nómina contra el directorio oficial
-- ==========================================
CREATE OR REPLACE FUNCTION public.reset_user_password(
    p_email text,
    p_payroll text,
    p_new_password text
)
RETURNS jsonb AS $$
DECLARE
    v_user_id uuid;
    v_emp_id uuid;
BEGIN
    -- 1. Validar que el correo y nómina existan y coincidan en el directorio maestro de RH
    SELECT id INTO v_emp_id 
    FROM public.employee_directory 
    WHERE lower(email) = lower(trim(p_email)) 
      AND trim(payroll_number) = trim(p_payroll) 
      AND is_active = true;

    IF v_emp_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'message', 'El correo o número de nómina no coinciden con los registros de Recursos Humanos.');
    END IF;

    -- 2. Buscar el usuario registrado en auth.users
    SELECT id INTO v_user_id 
    FROM auth.users 
    WHERE lower(email) = lower(trim(p_email));

    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'message', 'No se encontró un usuario registrado con este correo.');
    END IF;

    -- 3. Actualizar la contraseña de forma segura en auth.users
    UPDATE auth.users 
    SET encrypted_password = crypt(p_new_password, gen_salt('bf')),
        updated_at = now()
    WHERE id = v_user_id;

    RETURN jsonb_build_object('success', true, 'message', 'Contraseña restablecida correctamente.');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

GRANT EXECUTE ON FUNCTION public.reset_user_password TO anon, authenticated;

