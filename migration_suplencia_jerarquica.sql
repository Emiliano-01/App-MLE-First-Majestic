-- ==============================================================================
-- MIGRACIÓN: SUPLENCIA JERÁRQUICA Y ESCALAMIENTO POR AUSENCIA / DESCANSO
-- Minera La Encantada - First Majestic Silver Corp
--
-- Este script implementa:
-- 1. Escalamiento automático en create_approval_chain:
--    Si el jefe directo está en descanso o vacaciones activas (o en la fecha del pase),
--    la solicitud se canaliza automáticamente al siguiente superior en la jerarquía
--    (Supervisor -> Jefe de Área -> Superintendente -> Gerente).
-- 2. Suplencia Departamental en RLS:
--    Permite a los Jefes de Área, Superintendentes y Gerente visualizar y autorizar
--    el Paso 1 (Vo.Bo. Jefe Directo) de los colaboradores de su departamento cuando
--    el supervisor no esté disponible.
-- ==============================================================================

-- 1. Actualizar la función create_approval_chain con detección y escalamiento de ausencia
CREATE OR REPLACE FUNCTION public.create_approval_chain(req_id uuid)
RETURNS void AS $$
DECLARE
    v_req requests%ROWTYPE;
    v_creator profiles%ROWTYPE;
    v_boss_id uuid := NULL;
    v_boss_role app_role := 'supervisor';
    v_boss_absent boolean := false;
    v_candidate_boss_id uuid;
    v_candidate_role app_role;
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

    -- Si no está vinculado en profiles, resolver dinámicamente:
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

        -- Guardar el vínculo en profiles si se determinó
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

    -- PASO 2: Aprobación de Seguridad Industrial
    IF v_req.type IN ('descanso', 'salida') AND v_creator.role NOT IN ('superintendente', 'gerente') THEN
        INSERT INTO approvals (request_id, approver_id, approver_role, approval_type, status)
        VALUES (req_id, NULL, 'supervisor', 'seguridad_industrial', 'pendiente');
    END IF;

    -- PASO 3: Aprobación de Recursos Humanos
    IF v_req.type IN ('descanso', 'salida') AND v_creator.role NOT IN ('superintendente', 'gerente') THEN
        INSERT INTO approvals (request_id, approver_id, approver_role, approval_type, status)
        VALUES (req_id, NULL, 'rh', 'recursos_humanos', 'pendiente');
    END IF;

END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. Actualizar política RLS en approvals para permitir la suplencia departamental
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

-- 3. Permisos de ejecución para funciones RPC
GRANT EXECUTE ON FUNCTION public.create_approval_chain TO authenticated;
GRANT EXECUTE ON FUNCTION public.process_approval_action TO authenticated;
