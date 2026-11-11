-- ==============================================================================
-- MIGRACIÓN INTEGRAL: AUTORIZACIONES DE SEGURIDAD INDUSTRIAL Y JERARQUÍA
-- Minera La Encantada - First Majestic Silver Corp
-- 
-- Este script:
-- 1. Agrega los estados 'aprobado_seguridad' y 'rechazado_seguridad' al ENUM.
-- 2. Permite el tipo de aprobación 'seguridad_industrial' en la tabla approvals.
-- 3. Configura la cadena completa de aprobaciones:
--    - Paso 1: Vo.Bo. Jefe Directo (Jefe del área correspondiente, incluyendo Seguridad Industrial).
--    - Paso 2: Vo.Bo. Seguridad Industrial (Supervisores, Jefes y Superintendentes de Seguridad para toda la mina).
--    - Paso 3: Vo.Bo. Recursos Humanos (Aprobación final y generación del Pase QR).
-- 4. Actualiza políticas RLS para que Seguridad Industrial vea los nombres de los trabajadores.
-- 5. Da de alta y vincula la cadena jerárquica de Seguridad Industrial:
--    Colaborador -> Supervisor -> Jefe de Área -> Superintendente -> Gerente General.
-- 6. Repara solicitudes pendientes que no tenían creado el paso de Seguridad Industrial.
-- ==============================================================================

-- 1. Agregar nuevos estados al ENUM approval_status
ALTER TYPE approval_status ADD VALUE IF NOT EXISTS 'aprobado_seguridad';
ALTER TYPE approval_status ADD VALUE IF NOT EXISTS 'rechazado_seguridad';
ALTER TYPE approval_status ADD VALUE IF NOT EXISTS 'en_proceso';
ALTER TYPE approval_status ADD VALUE IF NOT EXISTS 'terminado';

-- 2. Actualizar el CHECK constraint de approvals para permitir 'seguridad_industrial'
ALTER TABLE approvals DROP CONSTRAINT IF EXISTS approvals_approval_type_check;
ALTER TABLE approvals ADD CONSTRAINT approvals_approval_type_check 
  CHECK (approval_type IN ('jefe_inmediato', 'seguridad_industrial', 'recursos_humanos'));

-- 3. Actualizar la función create_approval_chain con detección dinámica del Jefe Inmediato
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

    -- ==========================================================
    -- 1. DETERMINAR JEFE INMEDIATO DIRECTO
    -- ==========================================================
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
    -- (Todos los colaboradores, supervisores, jefes y superintendentes van a su superior)
    IF v_boss_id IS NOT NULL AND v_creator.role != 'gerente' THEN
        INSERT INTO approvals (request_id, approver_id, approver_role, approval_type, status)
        VALUES (req_id, v_boss_id, COALESCE(v_boss_role, 'supervisor'), 'jefe_inmediato', 'pendiente');
    END IF;

    -- PASO 2: Aprobación de Seguridad Industrial
    -- (Aplica a todos los trabajadores de cualquier departamento que soliciten pase de descanso o salida)
    -- Los superintendentes autorizan directo con el Gerente General
    IF v_req.type IN ('descanso', 'salida') AND v_creator.role NOT IN ('superintendente', 'gerente') THEN
        INSERT INTO approvals (request_id, approver_id, approver_role, approval_type, status)
        VALUES (req_id, NULL, 'supervisor', 'seguridad_industrial', 'pendiente');
    END IF;

    -- PASO 3: Aprobación de Recursos Humanos
    -- (Aplica a toda la unidad minera para validación laboral y pase QR oficial)
    IF v_req.type IN ('descanso', 'salida') AND v_creator.role NOT IN ('superintendente', 'gerente') THEN
        INSERT INTO approvals (request_id, approver_id, approver_role, approval_type, status)
        VALUES (req_id, NULL, 'rh', 'recursos_humanos', 'pendiente');
    END IF;

END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Trigger en requests para ejecutar create_approval_chain
CREATE OR REPLACE FUNCTION trigger_create_approval_chain()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.type IN ('descanso', 'salida') THEN
        PERFORM public.create_approval_chain(NEW.id);
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_request_created ON requests;
CREATE TRIGGER on_request_created
    AFTER INSERT ON requests
    FOR EACH ROW EXECUTE FUNCTION trigger_create_approval_chain();

-- 5. Función de procesamiento de aprobaciones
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

-- 6. RPC para procesar aprobaciones desde la interfaz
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

    -- Asignar el usuario que realizó la acción
    UPDATE approvals
    SET approver_id = p_approver_id
    WHERE id = v_approval_id;

    PERFORM public.process_approval(v_approval_id, p_new_status, p_note);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 7. Actualización de Políticas RLS (Seguridad a Nivel de Fila)

-- Perfiles: lectura permitida para todos los usuarios autenticados
-- Esto garantiza que Seguridad Industrial y SEPMISA puedan consultar nombres y departamentos sin bloqueos
DROP POLICY IF EXISTS "Perfil: ver el propio" ON profiles;
DROP POLICY IF EXISTS "Perfil: supervisores+ ven su departamento" ON profiles;
DROP POLICY IF EXISTS "Perfil: RH y gerentes ven todos" ON profiles;
DROP POLICY IF EXISTS "Perfil: lectura para usuarios autenticados" ON profiles;
CREATE POLICY "Perfil: lectura para usuarios autenticados"
    ON profiles FOR SELECT
    USING (auth.uid() IS NOT NULL);

-- Solicitudes: Seguridad Industrial y Campamento pueden consultar pases de salida
DROP POLICY IF EXISTS "Solicitudes: Campamento y SEPMISA ven pases" ON requests;
DROP POLICY IF EXISTS "Solicitudes: Campamento, Seguridad y SEPMISA ven pases" ON requests;
CREATE POLICY "Solicitudes: Campamento, Seguridad y SEPMISA ven pases"
    ON requests FOR SELECT
    USING (
        public.current_user_department() IN ('Campamento', 'Seguridad Industrial')
        OR public.current_user_role() IN ('sepmisa', 'rh', 'gerente')
        OR status = 'aprobado'
    );

DROP POLICY IF EXISTS "Solicitudes: eliminar propias o por RH/gerente" ON requests;
CREATE POLICY "Solicitudes: eliminar propias o por RH/gerente"
    ON requests FOR DELETE
    USING (
        auth.uid() = created_by 
        OR public.current_user_role() IN ('rh', 'gerente')
    );

-- Aprobaciones: Aprobadores ven sus asignaciones y Seguridad Industrial ve las de paso 2
DROP POLICY IF EXISTS "Aprobaciones: aprobador ve las suyas" ON approvals;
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

-- 8. Actualizar / Insertar empleados de Seguridad Industrial en employee_directory
INSERT INTO employee_directory (email, payroll_number, full_name, role, unit, department, position, is_active)
VALUES 
    ('supt.seguridad@firstmajestic.com',        'SEG001', 'Ing. Superintendente Seguridad', 'superintendente', 'M.L.E', 'Seguridad Industrial', 'Superintendente de Seguridad', true),
    ('jefe.seguridad@firstmajestic.com',        'SEG002', 'Ing. Jefe Seguridad Industrial', 'jefe_area',       'M.L.E', 'Seguridad Industrial', 'Jefe de Seguridad Industrial', true),
    ('sup.seguridad@firstmajestic.com',         'EMP010', 'Supervisor Seguridad Industrial', 'supervisor',     'M.L.E', 'Seguridad Industrial', 'Supervisor de Seguridad',      true),
    ('colaborador.seguridad@firstmajestic.com', 'SEG003', 'Inspector Seguridad Industrial', 'colaborador',    'M.L.E', 'Seguridad Industrial', 'Inspector de Seguridad',      true)
ON CONFLICT (email) DO UPDATE SET
    payroll_number = EXCLUDED.payroll_number,
    full_name = EXCLUDED.full_name,
    role = EXCLUDED.role,
    department = EXCLUDED.department,
    position = EXCLUDED.position,
    is_active = true;

-- Enlazar la cadena de mando de Seguridad Industrial en employee_directory
DO $$
DECLARE
    v_gerente_id uuid;
    v_supt_id uuid;
    v_jefe_id uuid;
    v_sup_id uuid;
BEGIN
    SELECT id INTO v_gerente_id FROM employee_directory WHERE email = 'gerente@firstmajestic.com';
    SELECT id INTO v_supt_id FROM employee_directory WHERE email = 'supt.seguridad@firstmajestic.com';
    SELECT id INTO v_jefe_id FROM employee_directory WHERE email = 'jefe.seguridad@firstmajestic.com';
    SELECT id INTO v_sup_id  FROM employee_directory WHERE email = 'sup.seguridad@firstmajestic.com';

    UPDATE employee_directory SET boss_id = v_gerente_id, boss_name = 'Gerente General' WHERE email = 'supt.seguridad@firstmajestic.com';
    UPDATE employee_directory SET boss_id = v_supt_id, boss_name = 'Ing. Superintendente Seguridad' WHERE email = 'jefe.seguridad@firstmajestic.com';
    UPDATE employee_directory SET boss_id = v_jefe_id, boss_name = 'Ing. Jefe Seguridad Industrial' WHERE email = 'sup.seguridad@firstmajestic.com';
    UPDATE employee_directory SET boss_id = v_sup_id,  boss_name = 'Supervisor Seguridad Industrial' WHERE email = 'colaborador.seguridad@firstmajestic.com';
END $$;

-- Enlazar la cadena en la tabla profiles si los usuarios ya se registraron
DO $$
DECLARE
    v_p_gerente uuid;
    v_p_supt uuid;
    v_p_jefe uuid;
    v_p_sup uuid;
BEGIN
    SELECT id INTO v_p_gerente FROM profiles WHERE role = 'gerente' LIMIT 1;
    SELECT id INTO v_p_supt FROM profiles WHERE email = 'supt.seguridad@firstmajestic.com';
    SELECT id INTO v_p_jefe FROM profiles WHERE email = 'jefe.seguridad@firstmajestic.com';
    SELECT id INTO v_p_sup  FROM profiles WHERE email = 'sup.seguridad@firstmajestic.com';

    -- Actualizar perfiles
    UPDATE profiles SET 
        role = 'superintendente', department = 'Seguridad Industrial', position = 'Superintendente de Seguridad',
        full_name = 'Ing. Superintendente Seguridad', payroll_number = 'SEG001', is_active = true,
        boss_id = v_p_gerente, boss_name = 'Gerente General'
    WHERE email = 'supt.seguridad@firstmajestic.com';

    UPDATE profiles SET 
        role = 'jefe_area', department = 'Seguridad Industrial', position = 'Jefe de Seguridad Industrial',
        full_name = 'Ing. Jefe Seguridad Industrial', payroll_number = 'SEG002', is_active = true,
        boss_id = v_p_supt, boss_name = 'Ing. Superintendente Seguridad'
    WHERE email = 'jefe.seguridad@firstmajestic.com';

    UPDATE profiles SET 
        role = 'supervisor', department = 'Seguridad Industrial', position = 'Supervisor de Seguridad',
        full_name = 'Supervisor Seguridad Industrial', payroll_number = 'EMP010', is_active = true,
        boss_id = v_p_jefe, boss_name = 'Ing. Jefe Seguridad Industrial'
    WHERE email = 'sup.seguridad@firstmajestic.com';

    UPDATE profiles SET 
        role = 'colaborador', department = 'Seguridad Industrial', position = 'Inspector de Seguridad',
        full_name = 'Inspector Seguridad Industrial', payroll_number = 'SEG003', is_active = true,
        boss_id = v_p_sup, boss_name = 'Supervisor Seguridad Industrial'
    WHERE email = 'colaborador.seguridad@firstmajestic.com';
END $$;

-- 9. REPARAR SOLICITUDES PENDIENTES QUE NO TIENEN EL PASO DE SEGURIDAD INDUSTRIAL
-- Inserta la aprobación de Seguridad Industrial en pases pendientes donde faltaba
INSERT INTO approvals (request_id, approver_id, approver_role, approval_type, status)
SELECT r.id, NULL, 'supervisor', 'seguridad_industrial', 'pendiente'
FROM requests r
WHERE r.type IN ('descanso', 'salida')
  AND r.status IN ('pendiente', 'aprobado_jefe')
  AND NOT EXISTS (
      SELECT 1 FROM approvals a 
      WHERE a.request_id = r.id AND a.approval_type = 'seguridad_industrial'
  );
