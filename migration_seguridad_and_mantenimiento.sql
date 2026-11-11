-- ==============================================================================
-- MIGRACIÓN SUPABASE: MINERA LA ENCANTADA
-- Incorpora:
-- 1. Estados de 'aprobado_seguridad', 'rechazado_seguridad', 'en_proceso', 'terminado'
-- 2. Tipo de aprobación 'seguridad_industrial' en la tabla approvals
-- 3. Cadena de 3 autorizaciones para pases de salida:
--    Paso 1: Jefe Inmediato -> Paso 2: Seguridad Industrial -> Paso 3: Recursos Humanos
-- 4. Permisos RLS actualizados para Seguridad Industrial y edición de perfiles por RH
-- ==============================================================================

-- 1. Agregar nuevos estados al ENUM approval_status si no existen
ALTER TYPE approval_status ADD VALUE IF NOT EXISTS 'aprobado_seguridad';
ALTER TYPE approval_status ADD VALUE IF NOT EXISTS 'rechazado_seguridad';
ALTER TYPE approval_status ADD VALUE IF NOT EXISTS 'en_proceso';
ALTER TYPE approval_status ADD VALUE IF NOT EXISTS 'terminado';

-- 2. Actualizar el CHECK constraint de approvals para permitir 'seguridad_industrial'
ALTER TABLE approvals DROP CONSTRAINT IF EXISTS approvals_approval_type_check;
ALTER TABLE approvals ADD CONSTRAINT approvals_approval_type_check 
  CHECK (approval_type IN ('jefe_inmediato', 'seguridad_industrial', 'recursos_humanos'));

-- 3. Actualizar la función create_approval_chain para generar los 3 pasos
CREATE OR REPLACE FUNCTION public.create_approval_chain(req_id uuid)
RETURNS void AS $$
DECLARE
    v_req requests%ROWTYPE;
    v_creator profiles%ROWTYPE;
BEGIN
    SELECT * INTO v_req FROM requests WHERE id = req_id;
    SELECT * INTO v_creator FROM profiles WHERE id = v_req.created_by;

    -- Paso 1: Aprobación del jefe inmediato directo
    IF v_creator.boss_id IS NOT NULL THEN
        INSERT INTO approvals (request_id, approver_id, approver_role, approval_type, status)
        VALUES (
            req_id,
            v_creator.boss_id,
            (SELECT role FROM profiles WHERE id = v_creator.boss_id),
            'jefe_inmediato',
            'pendiente'
        );
    END IF;

    -- Paso 2: Aprobación de Seguridad Industrial (para pases de salida / descanso)
    IF v_req.type IN ('descanso', 'salida') AND v_creator.role != 'superintendente' THEN
        INSERT INTO approvals (request_id, approver_id, approver_role, approval_type, status)
        VALUES (req_id, NULL, 'supervisor', 'seguridad_industrial', 'pendiente');
    END IF;

    -- Paso 3: Aprobación de Recursos Humanos (todos excepto superintendentes)
    IF v_creator.role != 'superintendente' THEN
        INSERT INTO approvals (request_id, approver_id, approver_role, approval_type, status)
        VALUES (req_id, NULL, 'rh', 'recursos_humanos', 'pendiente');
    END IF;

END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Actualizar process_approval para actualizar estados según la etapa aprobada/rechazada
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

-- 5. Actualizar process_approval_action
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

    -- Asignar approver_id si es aprobación de RH o Seguridad Industrial
    UPDATE approvals
    SET approver_id = p_approver_id
    WHERE id = v_approval_id AND approver_id IS NULL;

    PERFORM public.process_approval(v_approval_id, p_new_status, p_note);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. Actualizar Políticas RLS

-- Permitir a RH y gerentes actualizar perfiles (para promociones / cambios de puesto)
DROP POLICY IF EXISTS "Perfil: RH y gerentes pueden actualizar" ON profiles;
CREATE POLICY "Perfil: RH y gerentes pueden actualizar"
    ON profiles FOR UPDATE
    USING (public.current_user_role() IN ('rh', 'gerente'));

-- Permitir a Seguridad Industrial ver solicitudes de pase
DROP POLICY IF EXISTS "Solicitudes: Campamento y SEPMISA ven pases" ON requests;
DROP POLICY IF EXISTS "Solicitudes: Campamento, Seguridad y SEPMISA ven pases" ON requests;
CREATE POLICY "Solicitudes: Campamento, Seguridad y SEPMISA ven pases"
    ON requests FOR SELECT
    USING (
        public.current_user_department() IN ('Campamento', 'Seguridad Industrial')
        OR public.current_user_role() IN ('sepmisa', 'rh', 'gerente')
        OR status = 'aprobado'
    );

-- Permitir a Seguridad Industrial ver y autorizar sus aprobaciones
DROP POLICY IF EXISTS "Aprobaciones: aprobador ve las suyas" ON approvals;
CREATE POLICY "Aprobaciones: aprobador ve las suyas"
    ON approvals FOR SELECT
    USING (
        approver_id = auth.uid() OR
        (approval_type = 'recursos_humanos' AND public.current_user_role() = 'rh') OR
        (approval_type = 'seguridad_industrial' AND public.current_user_department() = 'Seguridad Industrial')
    );
