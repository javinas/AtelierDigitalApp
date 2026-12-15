-- ==============================================================================
-- ATELIER DIGITAL — MIGRACIÓN: TRIGGERS COMPATIBLES CON PATRÓN LIBRE (FLUJO D)
-- Archivo: supabase/migrations/20261214230000_fix_free_pattern_execution_triggers.sql
-- ==============================================================================
-- La migración 20261017150000_pattern_free_executions.sql volvió NULLABLE las
-- columnas client_id y session_id en public.pattern_executions para el Banco Global,
-- pero los triggers previos (20261014210000) seguían exigiendo session_id NOT NULL.
--
-- Esta migración actualiza ambos triggers sin relajar ninguna regla de integridad
-- para patrones asociados a clienta/sesión:
--   1. Si client_id y session_id son NULL (Patrón Libre), se omite la búsqueda en
--      measurement_sessions y measurement_values, manteniendo intactas las
--      validaciones de linaje, estructura JSON, tipos numéricos, rangos biológicos
--      del catálogo maestro, medidas requeridas por plantilla y máquina de estados.
--   2. Si solo uno de client_id / session_id es NULL, se rechaza como inconsistente.
-- ==============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.validate_pattern_execution_client_and_session()
RETURNS TRIGGER 
LANGUAGE plpgsql 
SECURITY DEFINER 
SET search_path = ''
AS $$
DECLARE
    v_session_client_id UUID;
    v_session_status TEXT;
    v_parent_client_id UUID;
BEGIN
    IF NEW.client_id IS NULL AND NEW.session_id IS NULL THEN
        -- Patrón Libre / Banco Global: no depende de una sesión privada de medidas.
        NULL;
    ELSIF NEW.client_id IS NULL OR NEW.session_id IS NULL THEN
        RAISE EXCEPTION 'Inconsistencia de contexto: client_id y session_id deben estar ambos informados (patrón a medida) o ambos en NULL (Patrón Libre).';
    ELSE
        -- 1. Validar correspondencia estricta entre client_id y session_id
        SELECT client_id, status
        INTO v_session_client_id, v_session_status
        FROM public.measurement_sessions
        WHERE id = NEW.session_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'La sesión de medición referenciada % no existe.', NEW.session_id;
        END IF;

        IF NEW.client_id IS DISTINCT FROM v_session_client_id THEN
            RAISE EXCEPTION 'Inconsistencia de titularidad: La sesión % pertenece a la clienta %, pero el patrón fue asignado a la clienta %.',
                NEW.session_id, v_session_client_id, NEW.client_id;
        END IF;

        -- 2. No se puede generar ni aprobar un patrón definitivo desde una sesión en borrador ('draft') o archivada ('archived')
        IF NEW.status IN ('generated', 'pending_fitting', 'approved_by_designer') AND v_session_status IN ('draft', 'archived') THEN
            RAISE EXCEPTION 'No se permite generar ni aprobar un patrón definitivo utilizando una sesión de medidas en estado "%". La sesión de medidas debe estar formalmente completada ("completed" o "verified").', v_session_status;
        END IF;
    END IF;

    -- 3. Si deriva de una versión previa (parent_execution_id), validar consistencia de titularidad/ámbito
    IF NEW.parent_execution_id IS NOT NULL THEN
        SELECT client_id INTO v_parent_client_id
        FROM public.pattern_executions
        WHERE id = NEW.parent_execution_id;

        IF FOUND AND v_parent_client_id IS DISTINCT FROM NEW.client_id THEN
            RAISE EXCEPTION 'Inconsistencia de linaje: El patrón base o predecesor % pertenece a otra clienta o ámbito distinto.', NEW.parent_execution_id;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_pattern_execution_validation()
RETURNS TRIGGER 
LANGUAGE plpgsql 
SECURITY DEFINER 
SET search_path = ''
AS $$
DECLARE
    v_is_valid BOOLEAN;
    v_errors_count INT;
    v_missing_count INT;
    v_template_rec RECORD;
    v_req_meas TEXT[];
    v_req_code TEXT;
    v_key TEXT;
    v_val_json JSONB;
    v_snap_num NUMERIC;
    v_cat_scope TEXT;
    v_cat_laterality TEXT;
    v_cat_min NUMERIC;
    v_cat_max NUMERIC;
    v_matches_db BOOLEAN;
    v_matches_avg BOOLEAN;
    v_persisted_count INT;
BEGIN
    -- 1. Requiere que validation_results sea obligatoriamente un objeto JSON auténtico (no null, no primitivo)
    IF NEW.validation_results IS NULL OR pg_catalog.jsonb_typeof(NEW.validation_results) <> 'object' THEN
        RAISE EXCEPTION 'validation_results debe ser un objeto JSON válido (no null ni primitivo).';
    END IF;

    -- 2. Requiere que validation_results contenga explícitamente el campo 'valid' como booleano JSON auténtico
    IF NOT (NEW.validation_results ? 'valid') 
       OR pg_catalog.jsonb_typeof(NEW.validation_results->'valid') <> 'boolean' THEN
        RAISE EXCEPTION 'validation_results debe contener obligatoriamente el campo "valid" como un valor booleano JSON auténtico (true o false).';
    END IF;

    v_is_valid := (NEW.validation_results->>'valid')::BOOLEAN;

    -- 3. Validar tipo estricto de 'errors': si existe, debe ser un arreglo JSON auténtico (rechaza cadenas, números, objetos)
    IF NEW.validation_results ? 'errors' THEN
        IF pg_catalog.jsonb_typeof(NEW.validation_results->'errors') <> 'array' THEN
            RAISE EXCEPTION 'El campo "errors" en validation_results debe ser un arreglo JSON (recibido tipo: %).', pg_catalog.jsonb_typeof(NEW.validation_results->'errors');
        END IF;
        v_errors_count := pg_catalog.jsonb_array_length(NEW.validation_results->'errors');
    ELSE
        v_errors_count := 0;
    END IF;

    -- 4. Validar tipo estricto de 'missingRequiredMeasurements': si existe, debe ser un arreglo JSON auténtico (rechaza cadenas, números, objetos)
    IF NEW.validation_results ? 'missingRequiredMeasurements' THEN
        IF pg_catalog.jsonb_typeof(NEW.validation_results->'missingRequiredMeasurements') <> 'array' THEN
            RAISE EXCEPTION 'El campo "missingRequiredMeasurements" en validation_results debe ser un arreglo JSON (recibido tipo: %).', pg_catalog.jsonb_typeof(NEW.validation_results->'missingRequiredMeasurements');
        END IF;
        v_missing_count := pg_catalog.jsonb_array_length(NEW.validation_results->'missingRequiredMeasurements');
    ELSE
        v_missing_count := 0;
    END IF;

    -- 5. Rechazar resultados contradictorios: no se permite valid=true si hay errores o medidas obligatorias pendientes
    IF v_is_valid IS TRUE AND (v_errors_count > 0 OR v_missing_count > 0) THEN
        RAISE EXCEPTION 'Inconsistencia técnica: validation_results indica valid=true pero contiene % error(es) y % medida(s) obligatoria(s) faltante(s).', v_errors_count, v_missing_count;
    END IF;

    -- 6. Si la validación no es auténticamente válida, impedir que pase a 'generated', 'pending_fitting' o 'approved_by_designer'.
    -- El registro solo puede permanecer en 'draft' o 'needs_revision'.
    IF (v_is_valid IS NOT TRUE OR v_errors_count > 0 OR v_missing_count > 0) 
       AND NEW.status IN ('generated', 'pending_fitting', 'approved_by_designer') THEN
        RAISE EXCEPTION 'No se permite registrar un patrón en estado "%" cuando la validación del motor es inválida o presenta incidencias (% errores, % faltantes). El registro debe permanecer en "draft" o "needs_revision".', NEW.status, v_errors_count, v_missing_count;
    END IF;

    -- 7. Un patrón no puede registrarse directamente como 'approved_by_designer' en su creación inicial (INSERT).
    -- Debe ser generado previamente y someterse a pruebas de vestuario.
    IF TG_OP = 'INSERT' AND NEW.status = 'approved_by_designer' THEN
        RAISE EXCEPTION 'Aprobación técnica denegada: Un patrón no puede registrarse directamente como "approved_by_designer" en su creación inicial. Debe pasar por generación y prueba de vestuario.';
    END IF;

    -- 8. La aprobación formal por diseñadora exige validación verdadera, cero errores y ausencia de medidas obligatorias pendientes
    IF NEW.status = 'approved_by_designer' AND (v_is_valid IS NOT TRUE OR v_errors_count > 0 OR v_missing_count > 0) THEN
        RAISE EXCEPTION 'Aprobación técnica denegada: Un patrón solo puede aprobarse para corte si su validación geométrica es auténticamente válida, sin errores y sin medidas obligatorias pendientes.';
    END IF;

    -- 9. Transición de estado a 'approved_by_designer': en alta costura exige obligatoriamente haber pasado por prueba de vestuario ('pending_fitting')
    -- Se rechaza la aprobación directa desde 'generated', 'draft' o 'needs_revision'.
    IF TG_OP = 'UPDATE' AND NEW.status = 'approved_by_designer' AND OLD.status <> 'pending_fitting' THEN
        RAISE EXCEPTION 'Transición de estado inválida: Un patrón solo puede aprobarse formalmente tras haber pasado por prueba de vestuario ("pending_fitting") (estado anterior: "%"). Envíe el patrón a prueba antes de la aprobación final.', OLD.status;
    END IF;

    -- 10. Validación y vinculación inmutable de la plantilla (template_id)
    IF NEW.template_id IS NOT NULL THEN
        SELECT id, garment_type, version, required_measurements
        INTO v_template_rec
        FROM public.pattern_templates
        WHERE id = NEW.template_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'La plantilla de patronaje especificada (template_id: %) no existe.', NEW.template_id;
        END IF;

        IF v_template_rec.garment_type IS DISTINCT FROM NEW.garment_type THEN
            RAISE EXCEPTION 'Inconsistencia de plantilla: La plantilla % corresponde a garment_type "%", pero la ejecución indica "%".',
                NEW.template_id, v_template_rec.garment_type, NEW.garment_type;
        END IF;

        v_req_meas := v_template_rec.required_measurements;
    ELSE
        -- Comportamiento explícito cuando template_id es NULL:
        -- Resolver de forma determinista la versión 1.0.0 correspondiente al garment_type
        SELECT id, garment_type, version, required_measurements
        INTO v_template_rec
        FROM public.pattern_templates
        WHERE garment_type = NEW.garment_type AND version = '1.0.0';

        IF NOT FOUND THEN
            SELECT id, garment_type, version, required_measurements
            INTO v_template_rec
            FROM public.pattern_templates
            WHERE garment_type = NEW.garment_type
            ORDER BY version ASC
            LIMIT 1;
        END IF;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'No se encontró ninguna plantilla de patronaje registrada para el tipo de prenda "%".', NEW.garment_type;
        END IF;

        -- En INSERT, vincular permanentemente el template_id resuelto para proteger el linaje histórico
        NEW.template_id := v_template_rec.id;
        v_req_meas := v_template_rec.required_measurements;
    END IF;

    -- 11. Verificación técnica independiente en servidor:
    -- Para patrones en estado 'generated', 'pending_fitting' o 'approved_by_designer',
    -- la base de datos valida measurement_snapshot contra el catálogo y, cuando hay session_id,
    -- contra los registros persistidos de la sesión.
    IF NEW.status IN ('generated', 'pending_fitting', 'approved_by_designer') THEN
        IF NEW.measurement_snapshot IS NULL OR pg_catalog.jsonb_typeof(NEW.measurement_snapshot) <> 'object' THEN
            RAISE EXCEPTION 'measurement_snapshot debe ser un objeto JSON válido con los valores de las medidas.';
        END IF;

        -- 11.1 Validar que TODOS los campos presentes en measurement_snapshot sean números JSON auténticos (rechaza cadenas numéricas)
        FOR v_key, v_val_json IN SELECT * FROM pg_catalog.jsonb_each(NEW.measurement_snapshot) LOOP
            IF pg_catalog.jsonb_typeof(v_val_json) <> 'number' THEN
                RAISE EXCEPTION 'El valor de la clave "%" en measurement_snapshot debe ser un número JSON auténtico (recibido tipo: %). No se aceptan cadenas numéricas.',
                    v_key, pg_catalog.jsonb_typeof(v_val_json);
            END IF;

            v_snap_num := (NEW.measurement_snapshot->>v_key)::NUMERIC;

            -- Si la clave está en el catálogo maestro, validar positividad y rangos biológicos/técnicos
            SELECT scope, laterality, min_value_mm, max_value_mm
            INTO v_cat_scope, v_cat_laterality, v_cat_min, v_cat_max
            FROM public.measurement_catalog
            WHERE code = v_key;

            IF FOUND THEN
                IF v_cat_scope = 'body' AND v_snap_num <= 0 THEN
                    RAISE EXCEPTION 'La medida corporal "%" en measurement_snapshot debe ser estrictamente positiva (recibido: % mm).', v_key, v_snap_num;
                ELSIF v_cat_scope = 'design_parameter' AND v_snap_num < 0 THEN
                    RAISE EXCEPTION 'El parámetro de diseño "%" en measurement_snapshot no puede ser negativo (recibido: % mm).', v_key, v_snap_num;
                END IF;

                IF v_snap_num < v_cat_min OR v_snap_num > v_cat_max THEN
                    RAISE EXCEPTION 'El valor % mm para "%" en measurement_snapshot está fuera del rango permitido [% mm, % mm].',
                        v_snap_num, v_key, v_cat_min, v_cat_max;
                END IF;
            END IF;
        END LOOP;

        -- 11.2 Validar correspondencia de las medidas obligatorias de la plantilla
        IF v_req_meas IS NOT NULL THEN
            FOREACH v_req_code IN ARRAY v_req_meas LOOP
                IF NOT (NEW.measurement_snapshot ? v_req_code) THEN
                    RAISE EXCEPTION 'Verificación técnica independiente fallida: Falta la medida obligatoria "%" requerida para la prenda "%" en measurement_snapshot.',
                        v_req_code, NEW.garment_type;
                END IF;

                IF pg_catalog.jsonb_typeof(NEW.measurement_snapshot->v_req_code) <> 'number' THEN
                    RAISE EXCEPTION 'La medida obligatoria "%" en measurement_snapshot debe ser un número JSON auténtico (recibido tipo: %).',
                        v_req_code, pg_catalog.jsonb_typeof(NEW.measurement_snapshot->v_req_code);
                END IF;

                v_snap_num := (NEW.measurement_snapshot->>v_req_code)::NUMERIC;

                -- Consultar alcance y lateralidad en catálogo maestro
                SELECT scope, laterality, min_value_mm, max_value_mm
                INTO v_cat_scope, v_cat_laterality, v_cat_min, v_cat_max
                FROM public.measurement_catalog
                WHERE code = v_req_code;

                IF NOT FOUND THEN
                    RAISE EXCEPTION 'La medida obligatoria "%" requerida por la plantilla no existe en el catálogo maestro.', v_req_code;
                END IF;

                -- Medidas corporales con sesión asociada: deben estar persistidas en public.measurement_values y no contradecirla.
                -- Para Patrón Libre (session_id IS NULL), basta la validación de existencia y rango en snapshot (pasos 11.1 y 11.2).
                IF v_cat_scope = 'body' AND NEW.session_id IS NOT NULL THEN
                    SELECT COUNT(*)
                    INTO v_persisted_count
                    FROM public.measurement_values
                    WHERE session_id = NEW.session_id
                      AND measurement_code = v_req_code;

                    IF v_persisted_count = 0 THEN
                        RAISE EXCEPTION 'Medida corporal obligatoria "%" ausente en los registros persistidos de la sesión %.',
                            v_req_code, NEW.session_id;
                    END IF;

                    -- Verificar coincidencia de valor (tolerancia ±0.5 mm por redondeo decimal)
                    SELECT pg_catalog.bool_or(pg_catalog.abs(v_snap_num - value_mm) <= 0.5)
                    INTO v_matches_db
                    FROM public.measurement_values
                    WHERE session_id = NEW.session_id
                      AND measurement_code = v_req_code;

                    -- Si la medida es bilateral y no coincide exactamente con un lado, comprobar si coincide con el promedio bilateral
                    IF v_matches_db IS NOT TRUE AND v_cat_laterality = 'bilateral' THEN
                        SELECT (COUNT(*) = 2 AND pg_catalog.abs(v_snap_num - pg_catalog.avg(value_mm)) <= 0.5)
                        INTO v_matches_avg
                        FROM public.measurement_values
                        WHERE session_id = NEW.session_id
                          AND measurement_code = v_req_code
                          AND side IN ('left', 'right');

                        IF v_matches_avg IS TRUE THEN
                            v_matches_db := TRUE;
                        END IF;
                    END IF;

                    IF v_matches_db IS NOT TRUE THEN
                        RAISE EXCEPTION 'El valor % mm en measurement_snapshot para la medida "%" contradice los registros persistidos en la sesión %.',
                            v_snap_num, v_req_code, NEW.session_id;
                    END IF;
                END IF;
            END LOOP;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

COMMIT;
