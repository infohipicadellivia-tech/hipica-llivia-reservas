-- Hípica de Llívia: rutas web exclusivas hasta 10, compartidas hasta 6.
-- Staff/Admin conservan su advertencia y autorización de excepciones.
-- Ejecutar en SQL Editor, con copia de seguridad de las funciones.
-- NO modifica reservas, bonos, Stripe, RLS ni capacidades configuradas.
BEGIN;

-- Guardar versiones previas para recuperación manual si fuera necesario.
CREATE TABLE IF NOT EXISTS public.booking_capacity_function_backup (
  function_signature text PRIMARY KEY,
  definition text NOT NULL,
  backed_up_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.booking_capacity_function_backup FROM PUBLIC, anon, authenticated;

INSERT INTO public.booking_capacity_function_backup(function_signature,definition)
SELECT sig,pg_get_functiondef(sig::regprocedure)
FROM (VALUES
 ('public.can_accept_web_booking(uuid,timestamp with time zone,integer,integer)'),
 ('public.request_booking_web_v3_core(uuid,timestamp with time zone,integer,text,jsonb,uuid,text)'),
 ('public.admin_create_booking(uuid,text,text,uuid,timestamp with time zone,integer,jsonb,uuid,text,public.booking_source)')
) AS x(sig)
ON CONFLICT (function_signature) DO NOTHING;

-- 1. Validación de disponibilidad web, conservando solapamientos existentes.
DO $block$
DECLARE
 v_def text;
 v_new text;
 v_pattern text := 'if\s+v_current_participants\s*\+\s*p_participant_count\s*>\s*v_capacity\s*then';
BEGIN
 SELECT pg_get_functiondef('public.can_accept_web_booking(uuid,timestamp with time zone,integer,integer)'::regprocedure)
 INTO v_def;
 IF (SELECT count(*) FROM regexp_matches(v_def,v_pattern,'gi')) <> 1 THEN
   RAISE EXCEPTION 'REVISAR_FUNCION_CAN_ACCEPT: no se localizó un único control de aforo';
 END IF;
 v_new := regexp_replace(v_def,v_pattern,
 $replacement$IF p_service_id = '27224e65-e695-4904-8fc4-5240fa1c2286'::uuid THEN
     -- Una única reserva web, con la franja vacía: máximo 10.
     -- Si ya existe otra reserva activa, solo se admiten grupos
     -- compartidos que sumen 6 o menos.
     IF (v_current_participants = 0 AND p_participant_count > 10)
        OR (v_current_participants > 0 AND v_current_participants + p_participant_count > 6)
     THEN
       RETURN false;
     END IF;
   ELSIF v_current_participants + p_participant_count > v_capacity THEN$replacement$,'i');
 EXECUTE v_new;
END;
$block$;

-- 2. Serializar las operaciones de creación en la misma hora de inicio.
-- No cambia el resto de las validaciones ni la autorización administrativa.
DO $block$
DECLARE
 v_sig text;
 v_def text;
 v_new text;
 v_anchor text;
 v_lock text := E'  PERFORM pg_advisory_xact_lock(61027, floor(extract(epoch from date_trunc(''minute'', p_start_at)) / 60)::integer);\n';
BEGIN
 FOR v_sig,v_anchor IN
   SELECT * FROM (VALUES
     ('public.request_booking_web_v3_core(uuid,timestamp with time zone,integer,text,jsonb,uuid,text)', 'if not public.can_accept_web_booking('),
     ('public.admin_create_booking(uuid,text,text,uuid,timestamp with time zone,integer,jsonb,uuid,text,public.booking_source)', 'SELECT *')
   ) AS x(sig,anchor)
 LOOP
   SELECT pg_get_functiondef(v_sig::regprocedure) INTO v_def;
   IF v_def IS NULL THEN RAISE EXCEPTION 'FUNCION_NO_ENCONTRADA: %',v_sig; END IF;
   IF position('pg_advisory_xact_lock(61027' in v_def)>0 THEN
     RAISE EXCEPTION 'BLOQUEO_YA_INSTALADO: %',v_sig;
   END IF;
   IF v_sig LIKE '%request_booking_web_v3_core%' THEN
     IF (SELECT count(*) FROM regexp_matches(v_def,'if\s+not\s+public\.can_accept_web_booking\s*\(','gi'))<>1 THEN
       RAISE EXCEPTION 'REVISAR_PUNTO_BLOQUEO_WEB';
     END IF;
     v_new := regexp_replace(v_def,'if\s+not\s+public\.can_accept_web_booking\s*\(',
       v_lock||'IF NOT public.can_accept_web_booking(','i');
   ELSE
     -- Antes de consultar la franja existente. Solo la primera coincidencia.
     IF (SELECT count(*) FROM regexp_matches(v_def,'SELECT\s+\*\s+INTO\s+v_slot\s+FROM\s+public\.time_slots','gi'))<>1 THEN
       RAISE EXCEPTION 'REVISAR_PUNTO_BLOQUEO_ADMIN';
     END IF;
     v_new := regexp_replace(v_def,'SELECT\s+\*\s+INTO\s+v_slot\s+FROM\s+public\.time_slots',
       v_lock||'SELECT * INTO v_slot FROM public.time_slots','i');
   END IF;
   EXECUTE v_new;
 END LOOP;
END;
$block$;
COMMIT;

-- Lectura de comprobación. No genera reservas.
SELECT proname, position('pg_advisory_xact_lock(61027' in prosrc)>0 AS bloqueo_instalado
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND proname IN ('request_booking_web_v3_core','admin_create_booking');
