(() => {
  const ADMIN_ROLES = ['staff', 'admin'];
  let adminBookings = [];
  let adminReady = false;
[
  {
    "function_name": "admin_set_alert_status",
    "definition": "CREATE OR REPLACE FUNCTION public.admin_set_alert_status(p_alert_id uuid, p_status alert_status)\n RETURNS operational_alerts\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO 'public'\nAS $function$\r\ndeclare v public.operational_alerts%rowtype;\r\nbegin\r\n  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;\r\n  update public.operational_alerts set status=p_status,\r\n    handled_by=case when p_status='handled' then auth.uid() else null end,\r\n    handled_at=case when p_status='handled' then now() else null end\r\n  where id=p_alert_id returning * into v;\r\n  if not found then raise exception 'ALERT_NOT_FOUND'; end if;\r\n  return v;\r\nend $function$\n"
  },
  {
    "function_name": "cancel_booking",
    "definition": "CREATE OR REPLACE FUNCTION public.cancel_booking(p_booking_id uuid, p_reason text DEFAULT NULL::text)\n RETURNS bookings\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO 'public'\nAS $function$\r\nDECLARE\r\n  v_booking public.bookings%rowtype;\r\n  v_starts_at timestamptz;\r\n  v_cutoff_hours integer;\r\n  v_is_late boolean;\r\n  v_is_staff boolean := public.is_staff();\r\n  v_pass public.passes%rowtype;\r\n  v_new_balance numeric(10,2);\r\n  v_client_name text;\r\nBEGIN\r\n  IF auth.uid() IS NULL THEN\r\n    RAISE EXCEPTION 'AUTH_REQUIRED';\r\n  END IF;\r\n\r\n  SELECT b.*\r\n  INTO v_booking\r\n  FROM public.bookings b\r\n  WHERE b.id = p_booking_id\r\n  FOR UPDATE;\r\n\r\n  IF NOT FOUND THEN\r\n    RAISE EXCEPTION 'BOOKING_NOT_FOUND';\r\n  END IF;\r\n\r\n  SELECT ts.starts_at\r\n  INTO v_starts_at\r\n  FROM public.time_slots ts\r\n  WHERE ts.id = v_booking.time_slot_id;\r\n\r\n  IF NOT FOUND THEN\r\n    RAISE EXCEPTION 'TIME_SLOT_NOT_FOUND';\r\n  END IF;\r\n\r\n  IF auth.uid() <> v_booking.customer_id\r\n     AND NOT v_is_staff THEN\r\n    RAISE EXCEPTION 'FORBIDDEN';\r\n  END IF;\r\n\r\n  IF v_booking.status NOT IN (\r\n    'pending'::public.booking_status,\r\n    'confirmed'::public.booking_status\r\n  ) THEN\r\n    RAISE EXCEPTION 'INVALID_BOOKING_STATUS';\r\n  END IF;\r\n\r\n  SELECT COALESCE((value #>> '{}')::integer, 6)\r\n  INTO v_cutoff_hours\r\n  FROM public.app_settings\r\n  WHERE key = 'cancellation_cutoff_hours';\r\n\r\n  v_cutoff_hours := COALESCE(v_cutoff_hours, 6);\r\n\r\n  v_is_late := now() >= (\r\n    v_starts_at - make_interval(hours => v_cutoff_hours)\r\n  );\r\n\r\n  IF v_is_late\r\n     AND v_booking.status = 'confirmed'::public.booking_status\r\n     AND COALESCE(v_booking.credit_cost, 0) > 0 THEN\r\n\r\n    IF v_booking.pass_id IS NULL THEN\r\n      RAISE EXCEPTION 'PASS_REQUIRED';\r\n    END IF;\r\n\r\n    SELECT *\r\n    INTO v_pass\r\n    FROM public.passes\r\n    WHERE id = v_booking.pass_id\r\n    FOR UPDATE;\r\n\r\n    IF NOT FOUND THEN\r\n      RAISE EXCEPTION 'PASS_NOT_FOUND';\r\n    END IF;\r\n\r\n    IF v_pass.remaining_credits < v_booking.credit_cost THEN\r\n      RAISE EXCEPTION 'INSUFFICIENT_CREDITS';\r\n    END IF;\r\n\r\n    v_new_balance :=\r\n      v_pass.remaining_credits - v_booking.credit_cost;\r\n\r\n    UPDATE public.passes\r\n    SET\r\n      remaining_credits = v_new_balance,\r\n      status = CASE\r\n        WHEN v_new_balance = 0\r\n          THEN 'exhausted'::public.pass_status\r\n        ELSE status\r\n      END\r\n    WHERE id = v_pass.id;\r\n\r\n    INSERT INTO public.pass_movements (\r\n      pass_id,\r\n      booking_id,\r\n      movement_type,\r\n      credits,\r\n      balance_after,\r\n      reason,\r\n      created_by\r\n    )\r\n    VALUES (\r\n      v_pass.id,\r\n      v_booking.id,\r\n      'consume',\r\n      -v_booking.credit_cost,\r\n      v_new_balance,\r\n      'Cancelación fuera de plazo',\r\n      auth.uid()\r\n    );\r\n  END IF;\r\n\r\n  UPDATE public.bookings\r\n  SET\r\n    status = CASE\r\n      WHEN v_is_late\r\n           AND v_booking.status = 'confirmed'::public.booking_status\r\n        THEN 'cancelled_late'::public.booking_status\r\n      ELSE 'cancelled'::public.booking_status\r\n    END,\r\n    cancelled_at = now(),\r\n    managed_by = CASE\r\n      WHEN v_is_staff THEN auth.uid()\r\n      ELSE managed_by\r\n    END,\r\n    admin_notes = CASE\r\n      WHEN v_is_staff\r\n           AND NULLIF(TRIM(p_reason), '') IS NOT NULL\r\n        THEN concat_ws(E'\\n', admin_notes, TRIM(p_reason))\r\n      ELSE admin_notes\r\n    END,\r\n    updated_at = now()\r\n  WHERE id = p_booking_id\r\n  RETURNING * INTO v_booking;\r\n\r\n  /*\r\n    Aviso interno solo cuando la cancelación\r\n    la realiza el propio cliente.\r\n  */\r\n  IF NOT v_is_staff\r\n     AND v_booking.client_id IS NOT NULL THEN\r\n\r\n    SELECT c.full_name\r\n    INTO v_client_name\r\n    FROM public.customers c\r\n    WHERE c.id = v_booking.client_id;\r\n\r\n    INSERT INTO public.operational_alerts (\r\n      client_id,\r\n      booking_id,\r\n      alert_type,\r\n      preferred_channel,\r\n      title,\r\n      message,\r\n      audience\r\n    )\r\n    VALUES (\r\n      v_booking.client_id,\r\n      v_booking.id,\r\n      'customer_booking_cancelled',\r\n      'email'::public.contact_channel,\r\n      'Reserva cancelada por cliente',\r\n      COALESCE(v_client_name, 'Cliente')\r\n        || ' ha cancelado su reserva del '\r\n        || to_char(\r\n             v_starts_at AT TIME ZONE 'Europe/Madrid',\r\n             'DD/MM/YYYY HH24:MI'\r\n           )\r\n        || CASE\r\n             WHEN v_is_late\r\n               THEN '. Cancelación fuera de plazo.'\r\n             ELSE '. Cancelación dentro de plazo.'\r\n           END,\r\n      'internal'\r\n    );\r\n  END IF;\r\n\r\n  /*\r\n    Conservamos la notificación al cliente que ya existía.\r\n  */\r\n  IF v_booking.customer_id IS NOT NULL THEN\r\n    INSERT INTO public.notifications (\r\n      user_id,\r\n      booking_id,\r\n      channel,\r\n      template,\r\n      payload\r\n    )\r\n    VALUES (\r\n      v_booking.customer_id,\r\n      v_booking.id,\r\n      'email'::public.notification_channel,\r\n      'booking_cancelled',\r\n      jsonb_build_object(\r\n        'late', v_is_late,\r\n        'reason', NULLIF(TRIM(p_reason), '')\r\n      )\r\n    );\r\n  END IF;\r\n\r\n  RETURN v_booking;\r\nEND;\r\n$function$\n"
  },
  {
    "function_name": "enqueue_booking_alert",
    "definition": "CREATE OR REPLACE FUNCTION public.enqueue_booking_alert()\n RETURNS trigger\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO 'public'\nAS $function$\r\ndeclare\r\n  v_client public.customers%rowtype;\r\n  v_service text;\r\n  v_start timestamptz;\r\n  v_type text;\r\n  v_title text;\r\n  v_message text;\r\n  v_credits numeric(10,2);\r\n  v_is_staff boolean:=coalesce(public.is_staff(),false);\r\nbegin\r\n  if new.client_id is null then return new; end if;\r\n  select * into v_client from public.customers where id=new.client_id;\r\n  if not found then return new; end if;\r\n  select s.name,ts.starts_at into v_service,v_start\r\n  from public.time_slots ts join public.services s on s.id=ts.service_id\r\n  where ts.id=new.time_slot_id;\r\n\r\n  -- No creamos aviso por solicitud inicial ni por actividad realizada.\r\n  if tg_op='INSERT' then\r\n    if new.status='confirmed' then v_type:='booking_created_confirmed'; else return new; end if;\r\n  elsif old.status is distinct from new.status then\r\n    v_type:=case new.status\r\n      when 'confirmed' then 'booking_confirmed'\r\n      when 'rejected' then 'booking_rejected'\r\n      when 'cancelled' then 'booking_cancelled'\r\n      when 'cancelled_late' then 'booking_cancelled_late'\r\n      when 'no_show' then 'booking_no_show'\r\n      else null end;\r\n  elsif old.time_slot_id is distinct from new.time_slot_id then\r\n    -- Solo comunicamos la modificacion si el cambio lo hace staff/admin.\r\n    if v_is_staff then v_type:='booking_rescheduled'; else return new; end if;\r\n  end if;\r\n  if v_type is null then return new; end if;\r\n\r\n  v_credits:=coalesce(new.credit_cost,0);\r\n  v_title:=case v_type\r\n    when 'booking_created_confirmed' then 'Reserva creada y confirmada'\r\n    when 'booking_confirmed' then 'Reserva confirmada'\r\n    when 'booking_rejected' then 'Reserva rechazada'\r\n    when 'booking_rescheduled' then 'Reserva modificada'\r\n    when 'booking_cancelled' then 'Reserva cancelada'\r\n    when 'booking_cancelled_late' then 'Cancelacion fuera de plazo'\r\n    when 'booking_no_show' then 'No asistencia registrada'\r\n  end;\r\n  v_message:=concat(v_client.full_name,' · ',v_service,' · ',to_char(v_start at time zone 'Europe/Madrid','DD/MM/YYYY HH24:MI'),\r\n    case when v_type in('booking_cancelled_late','booking_no_show') and v_credits>0 then concat(' · ',v_credits,' creditos') else '' end,\r\n    case when v_type='booking_rejected' and new.rejection_reason is not null then concat(' · Motivo: ',new.rejection_reason) else '' end);\r\n\r\n  insert into public.operational_alerts(client_id,booking_id,pass_id,alert_type,preferred_channel,recipient_phone,recipient_email,title,message)\r\n  values(v_client.id,new.id,new.pass_id,v_type,v_client.preferred_contact_channel,v_client.phone,v_client.email,v_title,v_message);\r\n  return new;\r\nend $function$\n"
  },
  {
    "function_name": "generate_horse_health_alerts",
    "definition": "CREATE OR REPLACE FUNCTION public.generate_horse_health_alerts()\n RETURNS TABLE(created_count integer)\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO 'public'\nAS $function$\r\ndeclare\r\n  v_count integer:=0;\r\n  v_rows integer:=0;\r\nbegin\r\n  -- 30 dias antes\r\n  insert into public.operational_alerts(\r\n    client_id,horse_id,horse_health_event_id,alert_type,audience,\r\n    preferred_channel,recipient_phone,recipient_email,title,message\r\n  )\r\n  select\r\n    h.client_id,\r\n    h.id,\r\n    e.id,\r\n    'horse_health_30d',\r\n    case when e.visible_to_customer then 'customer' else 'internal' end,\r\n    c.preferred_contact_channel,\r\n    c.phone,\r\n    c.email,\r\n    concat('🐴 ',h.name,' · ',\r\n      case e.event_type\r\n        when 'vaccine' then 'Vacuna'\r\n        when 'deworming' then 'Desparasitación'\r\n        when 'farrier' then 'Herrador'\r\n        when 'dentist' then 'Dentista'\r\n        when 'veterinary' then 'Veterinario'\r\n        when 'medication' then 'Medicación'\r\n        else 'Salud'\r\n      end,\r\n      ' en 30 días'),\r\n    concat('Próxima fecha: ',to_char(e.next_due_date,'DD/MM/YYYY'),\r\n      case when e.description is not null then concat(' · ',e.description) else '' end)\r\n  from public.horse_health_events e\r\n  join public.horses h on h.id=e.horse_id and h.active\r\n  join public.customers c on c.id=h.client_id\r\n  where e.next_due_date=current_date+30\r\n    and not exists(\r\n      select 1 from public.operational_alerts a\r\n      where a.horse_health_event_id=e.id and a.alert_type='horse_health_30d'\r\n    );\r\n  get diagnostics v_rows = row_count;\r\n  v_count := v_count + v_rows;\r\n\r\n  -- 7 dias antes\r\n  insert into public.operational_alerts(\r\n    client_id,horse_id,horse_health_event_id,alert_type,audience,\r\n    preferred_channel,recipient_phone,recipient_email,title,message\r\n  )\r\n  select\r\n    h.client_id,\r\n    h.id,\r\n    e.id,\r\n    'horse_health_7d',\r\n    case when e.visible_to_customer then 'customer' else 'internal' end,\r\n    c.preferred_contact_channel,\r\n    c.phone,\r\n    c.email,\r\n    concat('🐴 ',h.name,' · ',\r\n      case e.event_type\r\n        when 'vaccine' then 'Vacuna'\r\n        when 'deworming' then 'Desparasitación'\r\n        when 'farrier' then 'Herrador'\r\n        when 'dentist' then 'Dentista'\r\n        when 'veterinary' then 'Veterinario'\r\n        when 'medication' then 'Medicación'\r\n        else 'Salud'\r\n      end,\r\n      ' en 7 días'),\r\n    concat('Próxima fecha: ',to_char(e.next_due_date,'DD/MM/YYYY'),\r\n      case when e.description is not null then concat(' · ',e.description) else '' end)\r\n  from public.horse_health_events e\r\n  join public.horses h on h.id=e.horse_id and h.active\r\n  join public.customers c on c.id=h.client_id\r\n  where e.next_due_date=current_date+7\r\n    and not exists(\r\n      select 1 from public.operational_alerts a\r\n      where a.horse_health_event_id=e.id and a.alert_type='horse_health_7d'\r\n    );\r\n  get diagnostics v_rows = row_count;\r\n  v_count := v_count + v_rows;\r\n\r\n  return query select v_count;\r\nend;\r\n$function$\n"
  },
  {
    "function_name": "generate_scheduled_operational_alerts",
    "definition": "CREATE OR REPLACE FUNCTION public.generate_scheduled_operational_alerts()\n RETURNS TABLE(created_count integer)\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO 'public'\nAS $function$\r\ndeclare v_count integer:=0; v_rows integer:=0;\r\nbegin\r\n  -- Reserva entre 23 y 25 horas desde ahora.\r\n  insert into public.operational_alerts(client_id,booking_id,pass_id,alert_type,preferred_channel,recipient_phone,recipient_email,title,message)\r\n  select b.client_id,b.id,b.pass_id,'booking_reminder_24h',c.preferred_contact_channel,c.phone,c.email,\r\n    'Recordatorio de reserva',\r\n    concat(c.full_name,' · ',s.name,' · ',to_char(ts.starts_at at time zone 'Europe/Madrid','DD/MM/YYYY HH24:MI'),' · Recuerda que las modificaciones se permiten hasta 6 horas antes.')\r\n  from public.bookings b\r\n  join public.customers c on c.id=b.client_id\r\n  join public.time_slots ts on ts.id=b.time_slot_id\r\n  join public.services s on s.id=ts.service_id\r\n  where b.status='confirmed'\r\n    and ts.starts_at between now()+interval '23 hours' and now()+interval '25 hours'\r\n    and not exists(select 1 from public.operational_alerts a where a.booking_id=b.id and a.alert_type='booking_reminder_24h');\r\n  get diagnostics v_rows = row_count;\r\n  v_count := v_count + v_rows;\r\n\r\n  -- Bono 30 dias antes.\r\n  insert into public.operational_alerts(client_id,pass_id,alert_type,preferred_channel,recipient_phone,recipient_email,title,message)\r\n  select p.client_id,p.id,'pass_expiry_30d',c.preferred_contact_channel,c.phone,c.email,\r\n    'Tu bono caduca dentro de un mes',\r\n    concat(c.full_name,' · ',p.name,' · Te quedan ',p.remaining_credits,' creditos · Caduca el ',to_char(p.expires_at,'DD/MM/YYYY'))\r\n  from public.passes p join public.customers c on c.id=p.client_id\r\n  where p.status='active' and p.expires_at=current_date+30\r\n    and not exists(select 1 from public.operational_alerts a where a.pass_id=p.id and a.alert_type='pass_expiry_30d');\r\n  get diagnostics v_rows = row_count;\r\n  v_count := v_count + v_rows;\r\n\r\n  -- Bono 7 dias antes.\r\n  insert into public.operational_alerts(client_id,pass_id,alert_type,preferred_channel,recipient_phone,recipient_email,title,message)\r\n  select p.client_id,p.id,'pass_expiry_7d',c.preferred_contact_channel,c.phone,c.email,\r\n    'Tu bono caduca en 7 dias',\r\n    concat(c.full_name,' · ',p.name,' · Te quedan ',p.remaining_credits,' creditos · Caduca el ',to_char(p.expires_at,'DD/MM/YYYY'))\r\n  from public.passes p join public.customers c on c.id=p.client_id\r\n  where p.status='active' and p.expires_at=current_date+7\r\n    and not exists(select 1 from public.operational_alerts a where a.pass_id=p.id and a.alert_type='pass_expiry_7d');\r\n  get diagnostics v_rows = row_count;\r\n  v_count := v_count + v_rows;\r\n\r\n  return query select v_count;\r\nend $function$\n"
  },
  {
    "function_name": "reschedule_booking",
    "definition": "CREATE OR REPLACE FUNCTION public.reschedule_booking(p_booking_id uuid, p_new_time_slot_id uuid, p_admin_notes text DEFAULT NULL::text)\n RETURNS bookings\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO 'public'\nAS $function$\r\nDECLARE\r\n  v_booking public.bookings%rowtype;\r\n  v_old_slot public.time_slots%rowtype;\r\n  v_new_slot public.time_slots%rowtype;\r\n\r\n  v_cutoff_hours integer := 6;\r\n  v_is_staff boolean := public.is_staff();\r\n\r\n  v_occupied_people integer := 0;\r\n  v_incoming_people integer := 1;\r\n  v_resulting_people integer := 0;\r\n\r\n  v_client_name text;\r\nBEGIN\r\n  IF auth.uid() IS NULL THEN\r\n    RAISE EXCEPTION 'AUTH_REQUIRED';\r\n  END IF;\r\n\r\n  SELECT *\r\n  INTO v_booking\r\n  FROM public.bookings\r\n  WHERE id = p_booking_id\r\n  FOR UPDATE;\r\n\r\n  IF NOT FOUND THEN\r\n    RAISE EXCEPTION 'BOOKING_NOT_FOUND';\r\n  END IF;\r\n\r\n  IF auth.uid() <> v_booking.customer_id\r\n     AND NOT v_is_staff THEN\r\n    RAISE EXCEPTION 'FORBIDDEN';\r\n  END IF;\r\n\r\n  IF v_booking.status NOT IN (\r\n    'pending',\r\n    'confirmed'\r\n  ) THEN\r\n    RAISE EXCEPTION 'INVALID_BOOKING_STATUS';\r\n  END IF;\r\n\r\n  SELECT *\r\n  INTO v_old_slot\r\n  FROM public.time_slots\r\n  WHERE id = v_booking.time_slot_id;\r\n\r\n  IF NOT FOUND THEN\r\n    RAISE EXCEPTION 'SLOT_NOT_FOUND';\r\n  END IF;\r\n\r\n  SELECT COALESCE(\r\n    (value #>> '{}')::integer,\r\n    6\r\n  )\r\n  INTO v_cutoff_hours\r\n  FROM public.app_settings\r\n  WHERE key = 'cancellation_cutoff_hours';\r\n\r\n  v_cutoff_hours :=\r\n    COALESCE(v_cutoff_hours, 6);\r\n\r\n  IF now() >= (\r\n    v_old_slot.starts_at -\r\n    make_interval(hours => v_cutoff_hours)\r\n  ) THEN\r\n    RAISE EXCEPTION 'RESCHEDULE_CUTOFF_REACHED';\r\n  END IF;\r\n\r\n  SELECT *\r\n  INTO v_new_slot\r\n  FROM public.time_slots\r\n  WHERE id = p_new_time_slot_id\r\n  FOR UPDATE;\r\n\r\n  IF NOT FOUND THEN\r\n    RAISE EXCEPTION 'SLOT_NOT_FOUND';\r\n  END IF;\r\n\r\n  IF v_new_slot.status <> 'open'\r\n     OR v_new_slot.starts_at <= now() THEN\r\n    RAISE EXCEPTION 'SLOT_NOT_AVAILABLE';\r\n  END IF;\r\n\r\n  /*\r\n    Si modifica el cliente, la actividad debe caber\r\n    completamente dentro del horario de apertura.\r\n\r\n    Las modificaciones administrativas no se bloquean aquí.\r\n    Posteriormente añadiremos una confirmación explícita\r\n    de excepción en el panel administrativo.\r\n  */\r\n  IF NOT v_is_staff\r\n     AND NOT public.booking_within_opening_hours(\r\n       v_new_slot.starts_at,\r\n       v_booking.duration_minutes\r\n     ) THEN\r\n    RAISE EXCEPTION 'OUTSIDE_OPENING_HOURS';\r\n  END IF;\r\n\r\n  IF v_new_slot.service_id <>\r\n     v_old_slot.service_id THEN\r\n    RAISE EXCEPTION 'SERVICE_CHANGE_NOT_ALLOWED';\r\n  END IF;\r\n\r\n  IF v_new_slot.id = v_old_slot.id THEN\r\n    RAISE EXCEPTION 'SAME_SLOT';\r\n  END IF;\r\n\r\n  /*\r\n    Número de personas de la reserva que se mueve.\r\n\r\n    Para reservas antiguas sin detalle individual,\r\n    se cuenta al menos una persona.\r\n  */\r\n  SELECT GREATEST(\r\n    COUNT(*)::integer,\r\n    1\r\n  )\r\n  INTO v_incoming_people\r\n  FROM public.booking_participants\r\n  WHERE booking_id = p_booking_id;\r\n\r\n  /*\r\n    Número de personas que ya ocupan la nueva franja.\r\n\r\n    Se cuentan personas reales de reservas pendientes\r\n    y confirmadas, no simplemente número de reservas.\r\n  */\r\n  SELECT COALESCE(\r\n    SUM(\r\n      GREATEST(\r\n        participant_totals.participant_count,\r\n        1\r\n      )\r\n    ),\r\n    0\r\n  )::integer\r\n  INTO v_occupied_people\r\n  FROM public.bookings existing_booking\r\n\r\n  LEFT JOIN LATERAL (\r\n    SELECT\r\n      COUNT(*)::integer AS participant_count\r\n    FROM public.booking_participants participant\r\n    WHERE participant.booking_id =\r\n          existing_booking.id\r\n  ) participant_totals ON true\r\n\r\n  WHERE existing_booking.time_slot_id =\r\n        v_new_slot.id\r\n\r\n    AND existing_booking.status IN (\r\n      'pending',\r\n      'confirmed'\r\n    )\r\n\r\n    AND existing_booking.id <>\r\n        p_booking_id;\r\n\r\n  v_resulting_people :=\r\n    v_occupied_people +\r\n    v_incoming_people;\r\n\r\n  IF v_resulting_people >\r\n     v_new_slot.capacity THEN\r\n\r\n    RAISE EXCEPTION\r\n      'SLOT_FULL_PEOPLE:%/%',\r\n      v_resulting_people,\r\n      v_new_slot.capacity;\r\n  END IF;\r\n\r\n  UPDATE public.bookings\r\n  SET\r\n    time_slot_id = v_new_slot.id,\r\n\r\n    status = CASE\r\n      WHEN v_is_staff\r\n        THEN 'confirmed'::public.booking_status\r\n      ELSE 'pending'::public.booking_status\r\n    END,\r\n\r\n    confirmed_at = CASE\r\n      WHEN v_is_staff\r\n        THEN now()\r\n      ELSE NULL\r\n    END,\r\n\r\n    managed_by = CASE\r\n      WHEN v_is_staff\r\n        THEN auth.uid()\r\n      ELSE NULL\r\n    END,\r\n\r\n    admin_notes = CASE\r\n      WHEN v_is_staff\r\n           AND NULLIF(\r\n             TRIM(p_admin_notes),\r\n             ''\r\n           ) IS NOT NULL\r\n      THEN concat_ws(\r\n        E'\\n',\r\n        admin_notes,\r\n        TRIM(p_admin_notes)\r\n      )\r\n      ELSE admin_notes\r\n    END,\r\n\r\n    updated_at = now()\r\n\r\n  WHERE id = p_booking_id\r\n\r\n  RETURNING *\r\n  INTO v_booking;\r\n\r\n  /*\r\n    Aviso interno para la Hípica únicamente cuando\r\n    la modificación la realiza el cliente.\r\n  */\r\n  IF NOT v_is_staff\r\n     AND v_booking.client_id IS NOT NULL THEN\r\n\r\n    SELECT customer.full_name\r\n    INTO v_client_name\r\n    FROM public.customers customer\r\n    WHERE customer.id =\r\n          v_booking.client_id;\r\n\r\n    INSERT INTO public.operational_alerts (\r\n      client_id,\r\n      booking_id,\r\n      alert_type,\r\n      preferred_channel,\r\n      title,\r\n      message,\r\n      audience\r\n    )\r\n    VALUES (\r\n      v_booking.client_id,\r\n      v_booking.id,\r\n      'customer_booking_rescheduled',\r\n      'email'::public.contact_channel,\r\n      'Reserva modificada por cliente',\r\n\r\n      COALESCE(\r\n        v_client_name,\r\n        'Cliente'\r\n      )\r\n      || ' ha modificado su reserva. Antes: '\r\n      || to_char(\r\n           v_old_slot.starts_at\r\n             AT TIME ZONE 'Europe/Madrid',\r\n           'DD/MM/YYYY HH24:MI'\r\n         )\r\n      || '. Ahora: '\r\n      || to_char(\r\n           v_new_slot.starts_at\r\n             AT TIME ZONE 'Europe/Madrid',\r\n           'DD/MM/YYYY HH24:MI'\r\n         )\r\n      || '. Pendiente de reconfirmación.',\r\n\r\n      'internal'\r\n    );\r\n  END IF;\r\n\r\n  /*\r\n    Conservamos la notificación de reconfirmación\r\n    que ya recibía el cliente.\r\n  */\r\n  IF NOT v_is_staff\r\n     AND v_booking.customer_id IS NOT NULL THEN\r\n\r\n    INSERT INTO public.notifications (\r\n      user_id,\r\n      booking_id,\r\n      channel,\r\n      template,\r\n      payload\r\n    )\r\n    VALUES (\r\n      v_booking.customer_id,\r\n      v_booking.id,\r\n      'email'::public.notification_channel,\r\n      'booking_rescheduled',\r\n\r\n      jsonb_build_object(\r\n        'old_time_slot_id',\r\n        v_old_slot.id,\r\n\r\n        'new_time_slot_id',\r\n        v_new_slot.id,\r\n\r\n        'requires_confirmation',\r\n        true\r\n      )\r\n    );\r\n  END IF;\r\n\r\n  RETURN v_booking;\r\nEND;\r\n$function$\n"
  }
]
  const css = document.createElement('style');
  css.textContent = `
    .bottom-nav.admin-enabled{grid-template-columns:repeat(5,1fr)}
    .admin-tabs{display:flex;gap:8px;overflow:auto;margin-bottom:12px}
    .admin-tabs button{white-space:nowrap}
    .admin-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
    .admin-actions .primary,.admin-actions .secondary,.admin-actions .danger{width:auto;margin:0;padding:10px 12px}
    .danger{border:0;border-radius:11px;background:#fde1e1;color:#8f1d1d;font-weight:800;cursor:pointer}
    .admin-meta{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
    .admin-meta div{background:#f7f9f8;border-radius:9px;padding:9px}
    .admin-empty{padding:24px;text-align:center;color:var(--muted)}
    @media(max-width:520px){.admin-meta{grid-template-columns:1fr}.bottom-nav.admin-enabled span{font-size:10px}}
  `;
  document.head.appendChild(css);

  function isAdmin() {
    return !!state.profile && ADMIN_ROLES.includes(state.profile.role);
  }

  function installAdminNav() {
    if (!isAdmin() || document.querySelector('[data-view="admin"]')) return;
    const nav = document.querySelector('.bottom-nav');
    nav.classList.add('admin-enabled');
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.view = 'admin';
    button.innerHTML = '⚙<span>Gestión</span>';
    button.addEventListener('click', () => setView('admin'));
    nav.appendChild(button);
  }

  async function loadAdminBookings() {
  const result = await db
    .from('bookings')
    .select('*, time_slots(service_id,starts_at,ends_at,services(name,duration_minutes,recommended_capacity))')
    .in(
  'status',
  [
    'pending',
    'pending_guarantee',
    'confirmed'
  ]
)
    .order('requested_at', { ascending: true });

  if (result.error) throw result.error;

  const bookings = result.data || [];

  const clientIds = [
    ...new Set(bookings.map(b => b.client_id).filter(Boolean))
  ];

  const profileIds = [
    ...new Set(bookings.map(b => b.customer_id).filter(Boolean))
  ];

  const bookingIds = bookings.map(b => b.id);

  const [clientsRes, profilesRes, participantsRes] = await Promise.all([
    clientIds.length
      ? db
          .from('customers')
          .select('id,full_name,phone')
          .in('id', clientIds)
      : Promise.resolve({ data: [], error: null }),

    profileIds.length
      ? db
          .from('profiles')
          .select('id,full_name,phone')
          .in('id', profileIds)
      : Promise.resolve({ data: [], error: null }),

    bookingIds.length
      ? db
          .from('booking_participants')
          .select('booking_id,full_name,is_minor,age,rider_level,notes,created_at')
          .in('booking_id', bookingIds)
          .order('created_at', { ascending: true })
      : Promise.resolve({ data: [], error: null })
  ]);

  if (clientsRes.error) console.error(clientsRes.error);
  if (profilesRes.error) console.error(profilesRes.error);
  if (participantsRes.error) console.error(participantsRes.error);

  const clientsById = Object.fromEntries(
    (clientsRes.data || []).map(c => [c.id, c])
  );

  const profilesById = Object.fromEntries(
    (profilesRes.data || []).map(p => [p.id, p])
  );

  const participantsByBooking = {};

  (participantsRes.data || []).forEach(p => {
    if (!participantsByBooking[p.booking_id]) {
      participantsByBooking[p.booking_id] = [];
    }

    participantsByBooking[p.booking_id].push(p);
  });

  adminBookings = bookings.map(b => ({
    ...b,

    customer:
      clientsById[b.client_id] ||
      profilesById[b.customer_id] ||
      null,

    participants:
      participantsByBooking[b.id] || []
  }));
}


  function adminCard(b) {
    const slot = b.time_slots || {};
    const service = slot.services || {};
    const customer = b.customer || {};
    const adminStatusLabels = {
  pending: 'Pendiente',
  pending_guarantee: 'Pendiente de garantía',
  confirmed: 'Confirmada',
  rejected: 'Rechazada',
  cancelled: 'Cancelada',
  cancelled_late: 'Cancelada fuera de plazo',
  completed: 'Realizada',
  no_show: 'No presentado'
};
    const levelLabels = {
  none: 'Sin experiencia',
  beginner: 'Iniciación',
  intermediate: 'Intermedio',
  advanced: 'Avanzado'
};

const participants = b.participants || [];

const participantsHtml = participants.length
  ? `
    <section class="notice">
      <strong>
        👥 ${participants.length}
        ${participants.length === 1 ? 'participante' : 'participantes'}
      </strong>

      <div style="margin-top:8px">
        ${participants.map(p => `
          <div style="margin-top:6px">
            <strong>${esc(p.full_name)}</strong>
            · ${esc(levelLabels[p.rider_level] || p.rider_level)}

            ${
              p.is_minor
                ? ` · Menor${p.age ? ` · ${Number(p.age)} años` : ''}`
                : ''
            }

            ${
              p.notes
                ? `<div class="muted">${esc(p.notes)}</div>`
                : ''
            }
          </div>
        `).join('')}
      </div>
    </section>
  `
  : `
    <div class="notice">
      <strong>👥 1 participante</strong>
      <div class="muted">
        No hay detalle individual registrado.
      </div>
    </div>
  `;
let actions = '';

if (b.status === 'pending') {
  actions = `
    <div class="admin-actions">
      <button
        class="primary"
        data-action="confirm"
        data-id="${b.id}"
        type="button"
      >
        Confirmar
      </button>

      <button
        class="danger"
        data-action="reject"
        data-id="${b.id}"
        type="button"
      >
        Rechazar
      </button>
    </div>
  `;
} else if (
  b.status === 'pending_guarantee'
) {
  actions = `
    <div
      class="notice"
      style="
        margin-top:12px;
        border-left:4px solid #755817;
      "
    >
      <strong>
        💳 Pendiente de garantía
      </strong>

      <div
        class="muted"
        style="margin-top:5px"
      >
        La reserva se confirmará automáticamente
        cuando el cliente registre la tarjeta.
      </div>
    </div>

    <div class="admin-actions">
      <button
        class="primary"
        data-action="guarantee-link"
        data-id="${b.id}"
        type="button"
      >
        💳 Generar / renovar enlace
      </button>
    </div>
  `;
} else {
  actions = `
    <div class="admin-actions">
      <button
        class="primary"
        data-action="complete"
        data-id="${b.id}"
        type="button"
      >
        Realizada
      </button>

      ${
        new Date(slot.starts_at).getTime() -
          Date.now() >
        6 * 3600000
          ? `
            <button
              class="secondary"
              data-action="modify"
              data-id="${b.id}"
              type="button"
            >
              Modificar
            </button>
          `
          : `
            <button
              class="secondary"
              type="button"
              disabled
              title="No se puede modificar cuando faltan 6 horas o menos"
            >
              Modificar · fuera de plazo
            </button>
          `
      }

      <button
        class="secondary"
        data-action="cancel"
        data-id="${b.id}"
        type="button"
      >
        Cancelar
      </button>

      <button
        class="danger"
        data-action="no-show"
        data-id="${b.id}"
        type="button"
      >
        No presentado
      </button>
    </div>
  `;
}

    return `<article class="card">
      <div class="row">
        <div>
          <h3>${esc(customer.full_name || 'Cliente')}</h3>
          <div class="muted">${esc(service.name || 'Actividad')}</div>
        </div>
        <span class="status ${b.status}">${esc(adminStatusLabels[b.status] || b.status)}</span>
      </div>
      <div class="admin-meta">
  <div>
    <strong>Fecha</strong><br>
    ${slot.starts_at
      ? esc(formatDate(slot.starts_at))
      : 'Sin fecha'}
  </div>

  <div>
    <strong>Hora</strong><br>
    ${slot.starts_at
      ? esc(formatHour(slot.starts_at))
      : 'Sin hora'}
  </div>

  <div>
    <strong>Duración</strong><br>
    ${
      Number(b.duration_minutes) === 60
        ? '1 h'
        : Number(b.duration_minutes) === 90
          ? '1 h 30 min'
          : Number(b.duration_minutes) === 120
            ? '2 h'
            : `${Number(b.duration_minutes || 0)} min`
    }
  </div>

  <div>
    <strong>Modalidad</strong><br>
    ${
      b.pass_id
        ? `🎟️ Bono · ${Number(b.credit_cost || 0)} crédito(s)`
        : b.status === 'pending_guarantee'
          ? '💳 Garantía con tarjeta pendiente'
          : '💶 Pago en Hípica'
    }
  </div>

  <div>
    <strong>Teléfono</strong><br>
    ${esc(
      customer.phone ||
      b.contact_phone ||
      'No informado'
    )}
  </div>
</div>
       ${participantsHtml}
      ${b.customer_notes ? `<div class="notice"><strong>Observaciones:</strong> ${esc(b.customer_notes)}</div>` : ''}
      ${actions}
    </article>`;
  }

 async function renderAdmin(filter = 'pending') {
  if (!isAdmin()) {
    content.innerHTML =
      '<div class="card error">No tienes permisos de administración.</div>';
    return;
  }

  content.innerHTML =
    '<div class="card muted">Cargando solicitudes…</div>';

  try {
    const [, alertsRes, pendingChargesRes] = await Promise.all([
      loadAdminBookings(),

      db
        .from('operational_alerts')
        .select('id,title,message,created_at,alert_type')
        .eq('audience', 'internal')
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(20),
      db.rpc(
  'admin_get_pending_booking_charges'
)
    ]);

    if (alertsRes.error) {
      console.error(
        'Error cargando avisos internos:',
        alertsRes.error
      );
    }

    const internalAlerts = alertsRes.data || [];
if (pendingChargesRes.error) {
  console.error(
    'Error cargando cobros pendientes:',
    pendingChargesRes.error
  );
}

const pendingCharges =
  pendingChargesRes.data || [];

    const rows = adminBookings
  .filter(x => {
    if (filter === 'all') {
      return true;
    }

    if (filter === 'pending') {
      return (
        x.status === 'pending' ||
        x.status ===
          'pending_guarantee'
      );
    }

    return x.status === filter;
  })
      .sort((a, b) => {
        const dateA =
          new Date(a.time_slots?.starts_at || 0);

        const dateB =
          new Date(b.time_slots?.starts_at || 0);

        return dateA - dateB;
      });

    const visibleAlerts =
      internalAlerts.slice(0, 3);

    const alertsHtml = internalAlerts.length
      ? `
        <section
          class="card"
          style="border-left:5px solid #755817"
        >
          <h3>
            🔔 ${internalAlerts.length}
            ${
              internalAlerts.length === 1
                ? 'aviso interno pendiente'
                : 'avisos internos pendientes'
            }
          </h3>

          ${visibleAlerts.map(a => `
            <div
              style="
                padding:10px 0;
                border-top:1px solid var(--line);
              "
            >
              <strong>
                ${esc(a.title)}
              </strong>

              <div
                class="muted"
                style="margin-top:4px"
              >
                ${esc(a.message)}
              </div>

              <div
                class="muted"
                style="font-size:12px;margin-top:4px"
              >
                ${new Date(
                  a.created_at
                ).toLocaleString('es-ES')}
              </div>
              <button
  class="ghost"
  type="button"
  data-alert-read="${a.id}"
  style="
    margin-top:8px;
    padding:7px 10px;
    font-size:12px;
  "
>
  ✓ Marcar como leído
</button>
            </div>
          `).join('')}

          ${
            internalAlerts.length > 3
              ? `
                <div
                  class="muted"
                  style="margin-top:8px"
                >
                  + ${internalAlerts.length - 3}
                  aviso(s) más
                </div>
              `
              : ''
          }

          <button
            id="adminSeeAlerts"
            class="secondary"
            type="button"
            style="margin-top:12px"
          >
            Ver todos los avisos
          </button>
        </section>
      `
      : '';
const pendingChargesHtml =
  pendingCharges.length
    ? `
      <section
        class="card"
        style="border-left:5px solid #b42318"
      >
        <h3>
          💳 ${pendingCharges.length}
          ${
            pendingCharges.length === 1
              ? 'cobro pendiente'
              : 'cobros pendientes'
          }
        </h3>

        ${pendingCharges.map(charge => `
          <div
            style="
              padding:12px 0;
              border-top:1px solid var(--line);
            "
          >
            <strong>
              ${esc(charge.client_name || 'Cliente')}
            </strong>

            <div style="margin-top:4px">
              ${esc(charge.service_name || 'Actividad')}
              ·
              ${
                new Date(
                  charge.starts_at
                ).toLocaleDateString(
                  'es-ES'
                )
              }
              ·
              ${
                new Intl.DateTimeFormat(
                  'es-ES',
                  {
                    hour: '2-digit',
                    minute: '2-digit'
                  }
                ).format(
                  new Date(
                    charge.starts_at
                  )
                )
              }
            </div>

            <div
              style="
                margin-top:6px;
                font-weight:800;
                color:#b42318;
              "
            >
              ${
                Number(
  charge.amount || 0
).toLocaleString(
  'es-ES',
  {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }
)
              } €
              pendientes
            </div>

            <div
              class="muted"
              style="margin-top:4px"
            >
              ${
                charge.error_code ===
                  'authentication_required'
                  ? '⚠️ Requiere autenticación bancaria'
                  : '⚠️ No se pudo completar el cobro'
              }
            </div>

            <div
              class="muted"
              style="font-size:12px;margin-top:4px"
            >
              ${
                charge.charge_type === 'no_show'
                  ? 'No presentado'
                  : charge.charge_type === 'late_cancellation'
                    ? 'Cancelación fuera de plazo'
                    : esc(charge.charge_type)
              }
              · Intentos:
              ${Number(charge.attempt_count || 0)}
            </div>
            <div
  class="admin-actions"
  style="margin-top:10px"
>
  <button
    class="secondary"
    type="button"
    data-charge-paid="${charge.charge_id}"
    data-charge-amount="${charge.amount}"
  >
    💶 Cobrado por otra vía
  </button>

  <button
    class="ghost"
    type="button"
    data-charge-waive="${charge.charge_id}"
    data-charge-amount="${charge.amount}"
  >
    ✓ Perdonar penalización
  </button>
</div>
          </div>
        `).join('')}
      </section>
    `
    : '';
    content.innerHTML = `
      <section class="hero">
        <h2>Panel de la Hípica</h2>

        <div>
          ${
            adminBookings.filter(
  x =>
    x.status === 'pending' ||
    x.status ===
      'pending_guarantee'
).length
          }
          solicitudes pendientes
        </div>
      </section>

      ${alertsHtml}
${pendingChargesHtml}

<button
  id="adminChargeHistory"
  class="secondary"
  type="button"
  style="width:100%;margin:12px 0"
>
  📚 Histórico de cobros
</button>
      <div class="admin-tabs">
        <button
          type="button"
          class="${
            filter === 'pending'
              ? 'secondary'
              : 'ghost'
          }"
          data-filter="pending"
        >
          Pendientes
        </button>

        <button
          type="button"
          class="${
            filter === 'confirmed'
              ? 'secondary'
              : 'ghost'
          }"
          data-filter="confirmed"
        >
          Confirmadas
        </button>

        <button
          type="button"
          class="${
            filter === 'all'
              ? 'secondary'
              : 'ghost'
          }"
          data-filter="all"
        >
          Todas activas
        </button>
      </div>

      ${
        rows.length
          ? rows.map(adminCard).join('')
          : `
            <div class="card admin-empty">
              No hay reservas en esta categoría.
            </div>
          `
      }
    `;

    content
      .querySelectorAll('[data-filter]')
      .forEach(x => {
        x.onclick = () =>
          renderAdmin(x.dataset.filter);
      });

    content
      .querySelectorAll('[data-action]')
      .forEach(x => {
        x.onclick = () =>
          runAdminAction(
            x.dataset.action,
            x.dataset.id
          );
      });
content
  .querySelectorAll('[data-alert-read]')
  .forEach(button => {
    button.onclick = async () => {
      const alertId =
        button.dataset.alertRead;

      button.disabled = true;
      button.textContent =
        'Marcando…';

      const { error } = await db.rpc(
        'admin_set_alert_status',
        {
          p_alert_id: alertId,
          p_status: 'handled'
        }
      );

      if (error) {
        console.error(
          'Error marcando aviso como leído:',
          error
        );

        button.disabled = false;
        button.textContent =
          '✓ Marcar como leído';

        return toast(
          'No se pudo marcar el aviso como leído.'
        );
      }

      toast(
        'Aviso marcado como leído.'
      );

      /*
        Recargamos el panel.
        Como el panel consulta únicamente
        status = pending, desaparecerá de aquí.

        El registro seguirá existiendo en
        operational_alerts como handled.
      */
      await renderAdmin(filter);
    };
  });
    /*
  Resolver cobro pendiente por una vía
  externa a Stripe.
*/
content
  .querySelectorAll('[data-charge-paid]')
  .forEach(button => {
    button.onclick = async () => {
      const chargeId =
        button.dataset.chargePaid;

      const amount =
        Number(
          button.dataset.chargeAmount || 0
        );

      const option = prompt(
        `¿Cómo se han cobrado los ${amount.toLocaleString(
          'es-ES',
          {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
          }
        )} €?\n\n` +
        '1 = Efectivo\n' +
        '2 = Transferencia\n' +
        '3 = TPV presencial\n\n' +
        'Escribe 1, 2 o 3:'
      );

      if (!option) return;

      const methods = {
        '1': 'cash',
        '2': 'transfer',
        '3': 'card_terminal'
      };

      const method =
        methods[option.trim()];

      if (!method) {
        return toast(
          'Selecciona 1, 2 o 3.'
        );
      }

      const reason =
        prompt(
          'Añade una nota o referencia del cobro:'
        )?.trim();

      if (!reason) {
        return toast(
          'Debes indicar una nota o referencia.'
        );
      }

      if (
        !confirm(
          `¿Confirmas que se han cobrado ${amount.toLocaleString(
            'es-ES',
            {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2
            }
          )} € por otra vía?`
        )
      ) {
        return;
      }

      button.disabled = true;
      button.textContent =
        'Guardando…';

      const { error } = await db.rpc(
        'admin_resolve_booking_charge',
        {
          p_charge_id: chargeId,
          p_resolution: 'paid_external',
          p_method: method,
          p_reason: reason
        }
      );

      if (error) {
        console.error(
          'Error resolviendo cobro:',
          error
        );

        button.disabled = false;
        button.textContent =
          '💶 Cobrado por otra vía';

        return toast(
          'No se pudo registrar el cobro.'
        );
      }

      toast(
        'Cobro externo registrado correctamente.'
      );

      await renderAdmin(filter);
    };
  });


/*
  Perdonar completamente una penalización.
*/
content
  .querySelectorAll('[data-charge-waive]')
  .forEach(button => {
    button.onclick = async () => {
      const chargeId =
        button.dataset.chargeWaive;

      const amount =
        Number(
          button.dataset.chargeAmount || 0
        );

      const reason =
        prompt(
          'Motivo obligatorio para perdonar la penalización:'
        )?.trim();

      if (!reason) {
        return toast(
          'Debes indicar el motivo.'
        );
      }

      if (
        !confirm(
          `¿Confirmas que quieres perdonar la penalización de ${amount.toLocaleString(
            'es-ES',
            {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2
            }
          )} €?\n\n` +
          'El importe dejará de figurar como pendiente.'
        )
      ) {
        return;
      }

      button.disabled = true;
      button.textContent =
        'Guardando…';

      const { error } = await db.rpc(
        'admin_resolve_booking_charge',
        {
          p_charge_id: chargeId,
          p_resolution: 'waived',
          p_method: 'waived',
          p_reason: reason
        }
      );

      if (error) {
        console.error(
          'Error perdonando penalización:',
          error
        );

        button.disabled = false;
        button.textContent =
          '✓ Perdonar penalización';

        return toast(
          'No se pudo cerrar la penalización.'
        );
      }

      toast(
        'Penalización perdonada correctamente.'
      );

      await renderAdmin(filter);
    };
  });
   const chargeHistoryButton =
  content.querySelector(
    '#adminChargeHistory'
  );

if (chargeHistoryButton) {
  chargeHistoryButton.onclick =
    openChargeHistory;
}
    const alertsButton =
      content.querySelector('#adminSeeAlerts');

    if (alertsButton) {
      alertsButton.onclick = () => {
        if (
          typeof window.openAdminAlerts ===
          'function'
        ) {
          window.openAdminAlerts();
        } else {
          toast(
            'No se ha cargado la Bandeja de avisos.'
          );
        }
      };
    }

  } catch (e) {
    console.error(e);

    content.innerHTML =
      '<div class="card error">No se ha podido cargar el panel. Revisa los permisos y vuelve a intentarlo.</div>';
  }
}
  async function openChargeHistory() {
  content.innerHTML =
    '<div class="card muted">Cargando histórico de cobros…</div>';

  const {
    data,
    error
  } = await db.rpc(
    'admin_get_booking_charge_history'
  );

  if (error) {
    console.error(
      'Error cargando histórico de cobros:',
      error
    );

    return toast(
      'No se pudo cargar el histórico de cobros.'
    );
  }

  const charges = data || [];

  content.innerHTML = `
    <button
      id="chargeHistoryBack"
      class="ghost"
      type="button"
    >
      ← Volver a Gestión
    </button>

    <h2>📚 Histórico de cobros</h2>

    ${
      charges.length
        ? charges.map(charge => {
            const amount =
              Number(
                charge.amount || 0
              ).toLocaleString(
                'es-ES',
                {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2
                }
              );

            const statusLabels = {
              succeeded:
                '✅ Cobrado por Stripe',

              paid_external:
                '💶 Cobrado por otra vía',

              waived:
                '✅ Penalización perdonada',

              requires_action:
                '⚠️ Pendiente de autenticación',

              failed:
                '🔴 Cobro fallido'
            };

            const methodLabels = {
              cash: 'Efectivo',
              transfer: 'Transferencia',
              card_terminal: 'TPV presencial',
              waived: 'Perdonado'
            };

            const reopenable =
              charge.charge_status ===
                'waived' ||
              charge.charge_status ===
                'paid_external';

            return `
              <article class="card">
                <div class="row">
                  <div>
                    <strong>
                      ${esc(
                        charge.client_name ||
                        'Cliente'
                      )}
                    </strong>

                    <div class="muted">
                      ${esc(
                        charge.service_name ||
                        'Actividad'
                      )}
                    </div>
                  </div>

                  <strong>
                    ${amount} €
                  </strong>
                </div>

                <div style="margin-top:8px">
                  ${
                    statusLabels[
                      charge.charge_status
                    ] ||
                    esc(
                      charge.charge_status
                    )
                  }
                </div>

                <div
                  class="muted"
                  style="margin-top:5px"
                >
                  ${
                    new Date(
                      charge.starts_at
                    ).toLocaleDateString(
                      'es-ES'
                    )
                  }
                  ·
                  ${
                    new Intl.DateTimeFormat(
                      'es-ES',
                      {
                        hour: '2-digit',
                        minute: '2-digit'
                      }
                    ).format(
                      new Date(
                        charge.starts_at
                      )
                    )
                  }
                </div>

                ${
                  charge.resolution_method
                    ? `
                      <div
                        class="muted"
                        style="margin-top:6px"
                      >
                        Resolución:
                        ${
                          methodLabels[
                            charge.resolution_method
                          ] ||
                          esc(
                            charge.resolution_method
                          )
                        }
                      </div>
                    `
                    : ''
                }

                ${
  charge.resolution_reason
    ? `
      <div
        class="notice"
        style="margin-top:8px"
      >
        <strong>
          ${
            charge.charge_status ===
              'paid_external'
              ? 'Resolución actual:'
              : charge.charge_status ===
                  'waived'
                ? 'Motivo del cierre:'
                : 'Resolución anterior:'
          }
        </strong>

        ${esc(
          charge.resolution_reason
        )}
      </div>
    `
    : ''
}

${
  charge.reopened_at
    ? `
      <div
        class="notice"
        style="
          margin-top:8px;
          border-left:4px solid #755817;
        "
      >
        <strong>
          ↩ Historial de reapertura
        </strong>

        <div
          class="muted"
          style="margin-top:5px"
        >
          Reabierto:
          ${new Date(
            charge.reopened_at
          ).toLocaleString(
            'es-ES'
          )}
        </div>

        ${
          charge.reopen_reason
            ? `
              <div
                style="margin-top:5px"
              >
                <strong>Motivo:</strong>
                ${esc(
                  charge.reopen_reason
                )}
              </div>
            `
            : ''
        }
      </div>
    `
    : ''
}
                ${
                  charge.resolved_at
                    ? `
                      <div
                        class="muted"
                        style="font-size:12px;margin-top:6px"
                      >
                        Resuelto:
                        ${
                          new Date(
                            charge.resolved_at
                          ).toLocaleString(
                            'es-ES'
                          )
                        }
                      </div>
                    `
                    : ''
                }

                

                        ${
                          charge.reopen_reason
                            ? ` · ${esc(
                                charge.reopen_reason
                              )}`
                            : ''
                        }
                      </div>
                    `
                    : ''
                }

                ${
                  reopenable
                    ? `
                      <div class="admin-actions">
                        <button
                          class="secondary"
                          type="button"
                          data-charge-reopen="${charge.charge_id}"
                        >
                          ↩ Reabrir cobro
                        </button>
                      </div>
                    `
                    : ''
                }
              </article>
            `;
          }).join('')
        : `
          <div class="card muted">
            Todavía no hay cobros registrados.
          </div>
        `
    }
  `;

  $('#pageTitle').textContent =
    'Histórico de cobros';

  $('#chargeHistoryBack').onclick =
    () => renderAdmin('pending');

  content
    .querySelectorAll(
      '[data-charge-reopen]'
    )
    .forEach(button => {
      button.onclick = async () => {
        const chargeId =
          button.dataset.chargeReopen;

        const reason =
          prompt(
            'Motivo obligatorio para reabrir este cobro:'
          )?.trim();

        if (!reason) {
          return toast(
            'Debes indicar el motivo.'
          );
        }

        if (
          !confirm(
            '¿Confirmas que quieres reabrir este cobro?\n\n' +
            'Volverá a aparecer como pendiente. No se realizará ningún cargo automático.'
          )
        ) {
          return;
        }

        button.disabled = true;
        button.textContent =
          'Reabriendo…';

        const { error } = await db.rpc(
          'admin_reopen_booking_charge',
          {
            p_charge_id:
              chargeId,

            p_reason:
              reason
          }
        );

        if (error) {
          console.error(
            'Error reabriendo cobro:',
            error
          );

          button.disabled = false;
          button.textContent =
            '↩ Reabrir cobro';

          return toast(
            'No se pudo reabrir el cobro.'
          );
        }

        toast(
          'Cobro reabierto correctamente.'
        );

        await openChargeHistory();
      };
    });
}
  async function startReschedule(id) {
    const b=adminBookings.find(x=>x.id===id);
    if(!b?.time_slots?.starts_at) return toast('No se ha podido recuperar el horario actual.');
    if(new Date(b.time_slots.starts_at).getTime()-Date.now() <= 6*3600000) return toast('No se puede modificar cuando faltan 6 horas o menos.');
    const currentSlotId=b.time_slot_id;
    const currentService=b.time_slots.services?.name;
    const slotRec=await db.from('time_slots').select('service_id').eq('id',currentSlotId).single();
    if(slotRec.error) return toast('No se pudo identificar la actividad.');
    const av=await db.from('slot_availability').select('*').eq('service_id',slotRec.data.service_id).eq('status','open').gt('starts_at',new Date().toISOString()).gt('available_places',0).neq('time_slot_id',currentSlotId).order('starts_at');
    if(av.error||!av.data?.length) return toast('No hay otros horarios disponibles para esta actividad.');
    const choices=av.data.slice(0,12).map((x,i)=>`${i+1}. ${formatDate(x.starts_at)} · ${formatHour(x.starts_at)} · ${x.available_places} plaza(s)`).join('\n');
    const pick=prompt(`Nuevo horario para ${currentService||'la actividad'}:\n\n${choices}\n\nEscribe el número de la opción:`);
    const n=Number(pick);
    if(!Number.isInteger(n)||n<1||n>Math.min(av.data.length,12)) return;
    const target = av.data[n - 1];

const duration = Number(
  b.duration_minutes ||
  b.time_slots?.services?.duration_minutes ||
  60
);

const openingHoursCheck = await db.rpc(
  'booking_within_opening_hours',
  {
    p_start_at: target.starts_at,
    p_duration_minutes: duration
  }
);

if (openingHoursCheck.error) {
  console.error(
    'Error comprobando horario:',
    openingHoursCheck.error
  );

  return toast(
    'No se pudo comprobar el horario de apertura. No se modificará la reserva.'
  );
}

const outsideOpeningHours =
  openingHoursCheck.data !== true;

let adminNotes =
  'Modificada desde panel de administración';

if (outsideOpeningHours) {
  const newStart = new Date(target.starts_at);

  const newEnd = new Date(
    newStart.getTime() + duration * 60000
  );

  const startLabel =
    new Intl.DateTimeFormat('es-ES', {
      hour: '2-digit',
      minute: '2-digit'
    }).format(newStart);

  const endLabel =
    new Intl.DateTimeFormat('es-ES', {
      hour: '2-digit',
      minute: '2-digit'
    }).format(newEnd);

  const allowException = confirm(
    '⚠️ Esta modificación queda fuera del horario de apertura.\n\n' +
    `Nuevo horario: ${startLabel}–${endLabel}\n` +
    `Duración: ${duration} minutos\n\n` +
    'ACEPTAR = autorizar excepcionalmente esta modificación.\n\n' +
    'CANCELAR = mantener la reserva actual.'
  );

  if (!allowException) return;

  adminNotes =
    'Modificada desde panel de administración. ' +
    'Excepción autorizada fuera del horario de apertura.';
} else {
  if (
    !confirm(
      `Cambiar a ${formatDate(target.starts_at)} · ${formatHour(target.starts_at)}?`
    )
  ) {
    return;
  }
}

const { error } = await db.rpc(
  'reschedule_booking',
  {
    p_booking_id: id,
    p_new_time_slot_id: target.time_slot_id,
    p_admin_notes: adminNotes
  }
);
    if(error){console.error(error);return toast((error.message||'').includes('RESCHEDULE_CUTOFF_REACHED')?'Ya no se puede modificar: faltan 6 horas o menos.':'No se pudo modificar la reserva.');}
    toast('Reserva modificada correctamente.');
    await loadBase(); await renderAdmin('confirmed');
  }
async function generateGuaranteeLink(
  bookingId
) {
  const button =
    content.querySelector(
      `[data-action="guarantee-link"][data-id="${bookingId}"]`
    );

  if (button) {
    button.disabled = true;
    button.textContent =
      'Generando enlace…';
  }

  try {
    const {
      data,
      error
    } = await db.rpc(
      'admin_create_booking_guarantee_link',
      {
        p_booking_id:
          bookingId,

        p_valid_hours:
          48
      }
    );

    if (error) {
      console.error(
        'Error generando enlace:',
        error
      );

      throw new Error(
        error.message ||
        'GUARANTEE_LINK_FAILED'
      );
    }

    const result =
      Array.isArray(data)
        ? data[0]
        : data;

    if (!result?.token) {
      throw new Error(
        'GUARANTEE_TOKEN_MISSING'
      );
    }

    const guaranteeUrl =
      'https://infohipicadellivia-tech.github.io/hipica-llivia-reservas/' +
      '?guarantee=' +
      encodeURIComponent(
        result.token
      );

    const total =
      Number(
        result.total_amount || 0
      );

    const late =
      Number(
        result.late_cancel_amount || 0
      );

    const noShow =
      Number(
        result.no_show_amount || 0
      );

    let copied = false;

    try {
      await navigator.clipboard.writeText(
        guaranteeUrl
      );

      copied = true;
    } catch (clipboardError) {
      console.warn(
        'El navegador no permitió copiar:',
        clipboardError
      );
    }

    alert(
      '💳 ENLACE DE GARANTÍA GENERADO\n\n' +
      `Importe total: ${total.toFixed(2)} €\n` +
      `Cancelación con 6 h o menos: ${late.toFixed(2)} €\n` +
      `No-show: ${noShow.toFixed(2)} €\n\n` +
      'Caducidad del enlace: 48 horas.\n\n' +
      (
        copied
          ? 'El enlace se ha copiado al portapapeles.'
          : 'Copia el enlace que aparece a continuación.'
      ) +
      '\n\n' +
      guaranteeUrl
    );

    if (!copied) {
      window.prompt(
        'Copia el enlace y envíalo al cliente:',
        guaranteeUrl
      );
    }

    toast(
      copied
        ? 'Enlace renovado y copiado.'
        : 'Enlace renovado correctamente.'
    );

  } catch (error) {
    console.error(
      'Error renovando garantía:',
      error
    );

    const message =
      error instanceof Error
        ? error.message
        : '';

    if (
      message.includes(
        'GUARANTEE_ALREADY_COMPLETED'
      )
    ) {
      toast(
        'La garantía de esta reserva ya está completada.'
      );
    } else if (
      message.includes(
        'GUARANTEE_NOT_REQUIRED'
      )
    ) {
      toast(
        'Esta reserva no necesita garantía con tarjeta.'
      );
    } else {
      toast(
        'No se pudo generar el enlace de garantía: ' +
        (
          message ||
          'Error desconocido'
        )
      );
    }
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent =
        '💳 Generar / renovar enlace';
    }
  }
}
  async function runAdminAction(action, id) {
    if (
  action === 'guarantee-link'
) {
  await generateGuaranteeLink(id);
  return;
}
    let rpc, args, success;
   if (action === 'confirm') {
  const booking = adminBookings.find(x => x.id === id);

  if (!booking) {
    return toast('No se pudo recuperar la reserva.');
  }

  const participants = booking.participants || [];

  const participantCount =
    participants.length ||
    Number(booking.participant_count || 1);

  const riderLevels = participants
    .map(p => p.rider_level)
    .filter(Boolean);

  const serviceId = booking.time_slots?.service_id;
  const startsAt = booking.time_slots?.starts_at;

  if (!serviceId || !startsAt) {
    return toast(
      'No se pudo comprobar el aforo y los niveles de esta reserva.'
    );
  }

  if (
    typeof window.checkAdminCapacityBeforeCreate !== 'function'
  ) {
    return toast(
      'No se ha cargado el módulo de validación de aforo y niveles.'
    );
  }
const durationMinutes =
  Number(
    booking.duration_minutes ||
    booking.time_slots
      ?.services
      ?.duration_minutes ||
    60
  );
const validation =
  await window.checkAdminCapacityBeforeCreate(
    serviceId,
    startsAt,
    durationMinutes,
    participantCount,
    riderLevels,
    booking.id
  );

  if (!validation.allow) return;

  if (!confirm('¿Confirmar definitivamente esta reserva?')) {
    return;
  }

  rpc = 'confirm_booking';

  args = {
    p_booking_id: id,
    p_admin_notes:
      validation.warning
        ? 'Confirmada por administración tras advertencia de aforo o niveles.'
        : null
  };

  success = 'Reserva confirmada.';
    } else if (action === 'reject') {
      const reason = prompt('Motivo del rechazo:');
      if (!reason || !reason.trim()) return;
      rpc = 'reject_booking'; args = { p_booking_id: id, p_reason: reason.trim(), p_admin_notes: null }; success = 'Reserva rechazada.';
    } else if (action === 'cancel') {
  const b = adminBookings.find(x => x.id === id);

  if (!b) {
    return toast('No se pudo cargar la reserva.');
  }

  const startsAt = b.time_slots?.starts_at
    ? new Date(b.time_slots.starts_at)
    : null;

  const isLate =
    startsAt &&
    (
      startsAt.getTime() - Date.now()
      <= 6 * 3600000
    );

  const hasPass =
    Boolean(b.pass_id) &&
    Number(b.credit_cost || 0) > 0;

  const reason = prompt('Motivo de cancelación:');

  if (!reason || !reason.trim()) return;

  let waiveLateCharge = false;

  if (
    isLate &&
    hasPass &&
    b.status === 'confirmed'
  ) {
    waiveLateCharge = confirm(
      'Esta reserva está dentro de las 6 horas y tiene bono.\n\n' +
      'ACEPTAR = hacer una EXCEPCIÓN y NO consumir crédito.\n\n' +
      'CANCELAR = aplicar la política habitual y consumir el crédito.'
    );
  }

  if (
    isLate &&
    hasPass &&
    !waiveLateCharge
  ) {
    if (!confirm(
      '¿Confirmas la cancelación?\n\n' +
      'Se consumirá el crédito correspondiente.'
    )) return;
  } else if (
    isLate &&
    hasPass &&
    waiveLateCharge
  ) {
    if (!confirm(
      '¿Confirmas la cancelación con EXCEPCIÓN?\n\n' +
      'No se consumirá ningún crédito.'
    )) return;
  } else {
    if (!confirm(
      '¿Confirmas la cancelación de esta reserva?'
    )) return;
  }

  rpc = 'admin_cancel_booking';

  args = {
    p_booking_id: id,
    p_reason: reason.trim(),
    p_waive_late_charge: waiveLateCharge
  };

  success =
    isLate && hasPass && waiveLateCharge
      ? 'Reserva cancelada con excepción. No se ha consumido crédito.'
      : isLate && hasPass
        ? 'Reserva cancelada y crédito consumido.'
        : 'Reserva cancelada.';
    } else if (action === 'modify') {
      await startReschedule(id);
      return;
    } else if (action === 'complete') {
      if (!confirm('¿Marcar como realizada? Se descontará el bono.')) return;
      rpc = 'complete_booking'; args = { p_booking_id: id }; success = 'Actividad realizada y bono actualizado.';
   } else if (action === 'no-show') {
  const b = adminBookings.find(
    booking => booking.id === id
  );

  if (!b) {
    return toast(
      'No se pudo recuperar la reserva.'
    );
  }

  const hasPass =
    Boolean(b.pass_id) &&
    Number(b.credit_cost || 0) > 0;

  /*
    Consultamos únicamente los importes
    permitidos mediante la RPC segura.

    El navegador no recibe customer_id,
    payment_method_id ni otros datos Stripe.
  */
  const {
    data: guaranteeRows,
    error: guaranteeError
  } = await db.rpc(
    'admin_get_booking_payment_guarantee',
    {
      p_booking_id: id
    }
  );

  if (guaranteeError) {
    console.error(
      'Error consultando garantía:',
      guaranteeError
    );

    return toast(
      'No se pudo comprobar la garantía de pago.'
    );
  }

  const guarantee =
    guaranteeRows?.[0] || null;

  const hasStripeGuarantee =
    Boolean(guarantee?.id) &&
    !hasPass;

  const noShowAmount =
    Number(
      guarantee?.no_show_amount || 0
    );

  let administrativeException = false;
  let exceptionReason = '';

  /*
    Reserva con bono:
    se mantiene el flujo actual.
  */
  if (hasPass) {
    if (
      !confirm(
        '¿Marcar como no presentado?\n\n' +
        'Se consumirá la sesión del bono.'
      )
    ) {
      return;
    }
  }

  /*
    Reserva con garantía Stripe:
    se informa del cargo del 100 % y se
    permite la excepción administrativa.
  */
  if (hasStripeGuarantee) {
    administrativeException = confirm(
      'Esta reserva tiene una tarjeta como garantía.\n\n' +
      `Cargo por no presentación: ${noShowAmount.toFixed(2)} €.\n\n` +
      'ACEPTAR = hacer una excepción administrativa y NO cobrar.\n\n' +
      'CANCELAR = aplicar la política y cobrar el 100 %.'
    );

    if (administrativeException) {
      exceptionReason =
        prompt(
          'Motivo obligatorio de la excepción administrativa:'
        )?.trim() || '';

      if (!exceptionReason) {
        return toast(
          'Debes indicar el motivo de la excepción.'
        );
      }

      if (
        !confirm(
          '¿Confirmas la excepción administrativa?\n\n' +
          'La reserva se marcará como no presentada, pero no se realizará ningún cargo.'
        )
      ) {
        return;
      }
    } else {
      if (
        !confirm(
          '¿Confirmas el no presentado?\n\n' +
          `Se cargarán ${noShowAmount.toFixed(2)} € en la tarjeta guardada.`
        )
      ) {
        return;
      }
    }
  }

  /*
    Reserva sin bono y sin garantía.
  */
  if (
    !hasPass &&
    !hasStripeGuarantee
  ) {
    if (
      !confirm(
        '¿Marcar esta reserva como no presentada?\n\n' +
        'No tiene bono ni garantía Stripe, por lo que no se realizará ningún cargo.'
      )
    ) {
      return;
    }
  }

  const actionButton =
    content.querySelector(
      `[data-action="no-show"][data-id="${id}"]`
    );

  if (actionButton) {
    actionButton.disabled = true;
    actionButton.textContent =
      'Procesando…';
  }

  /*
    Stripe se resuelve antes de cambiar
    el estado de la reserva.

    Si el cobro falla, la reserva permanece
    confirmada y puede reintentarse.
  */
  if (hasStripeGuarantee) {
    const chargeBody = {
      booking_id: id,
      charge_type:
        administrativeException
          ? 'administrative_exception'
          : 'no_show'
    };

    if (administrativeException) {
      chargeBody.exception_reason =
        exceptionReason;
    }

    const {
      data: chargeData,
      error: chargeError
    } = await db.functions.invoke(
      'charge-booking-guarantee',
      {
        body: chargeBody
      }
    );

    const chargeStatus =
  chargeData?.charge?.status;

/*
  El cargo existe pero Stripe requiere
  autenticación adicional del cliente.

  No hacemos un nuevo cobro.
  No cambiamos la reserva a no_show.
*/
if (
  chargeStatus === 'requires_action' ||
  chargeData?.charge?.error_code ===
    'authentication_required'
) {
  /*
    El hecho operativo y el económico
    son independientes:

    - la persona no se ha presentado;
    - el cobro queda pendiente.
  */

  const {
    error: pendingNoShowError
  } = await db.rpc(
    'mark_no_show',
    {
      p_booking_id: id,

      /*
        No consumimos bono porque este flujo
        corresponde a una reserva con
        garantía Stripe.
      */
      p_consume_credit: false
    }
  );

  if (actionButton) {
    actionButton.disabled = false;
    actionButton.textContent =
      'No presentado';
  }

  if (pendingNoShowError) {
    console.error(
      'Error registrando no-show con cobro pendiente:',
      pendingNoShowError
    );

    return alert(
      'No se ha realizado el cargo.\n\n' +
      'La tarjeta requiere autenticación bancaria y tampoco se pudo actualizar la reserva.\n\n' +
      'Revisa esta reserva manualmente.'
    );
  }

  /*
    Recargamos Gestión para que la reserva
    desaparezca de confirmadas y pase al
    histórico como no_show.
  */
  await loadBase();
  await renderAdmin('confirmed');

  alert(
    'No presentado registrado.\n\n' +
    `Penalización pendiente: ${noShowAmount.toFixed(2)} €.\n\n` +
    'La tarjeta requiere autenticación bancaria y NO se ha realizado el cobro.\n\n' +
    'El importe queda pendiente de gestión.'
  );

  return;
}

const stripeResolved =
  !chargeError &&
  (
    chargeData?.success === true ||
    chargeStatus === 'succeeded' ||
    chargeStatus === 'waived'
  );

    if (!stripeResolved) {
      console.error(
        'Error procesando el no-show en Stripe:',
        chargeError,
        chargeData
      );

      let errorBody = null;

      try {
        errorBody =
          await chargeError
            ?.context
            ?.json();
      } catch {
        errorBody = null;
      }

      console.error(
        'Respuesta de Stripe:',
        errorBody
      );

      if (actionButton) {
        actionButton.disabled = false;
        actionButton.textContent =
          'No presentado';
      }

      if (
  errorBody?.requires_action ||
  errorBody?.stripe_status === 'requires_action' ||
  errorBody?.error === 'authentication_required'
) {
  alert(
    'No se ha realizado el cargo.\n\n' +
    'La tarjeta requiere autenticación del cliente.\n\n' +
    'La reserva continúa CONFIRMADA y no se ha marcado como no presentada.'
  );

  return;
}

      return toast(
        'No se pudo resolver el cargo Stripe. La reserva no se ha marcado como no presentada.'
      );
    }
  }

  /*
    Stripe ya está resuelto, o la reserva
    funciona mediante bono/sin garantía.

    Ahora se cambia el estado de la reserva.
  */
  const {
    error: noShowError
  } = await db.rpc(
    'mark_no_show',
    {
      p_booking_id: id,
      p_consume_credit:
        hasPass
    }
  );

  if (actionButton) {
    actionButton.disabled = false;
    actionButton.textContent =
      'No presentado';
  }

  if (noShowError) {
    console.error(noShowError);

    if (hasStripeGuarantee) {
      return toast(
        'Stripe se ha procesado, pero no se pudo actualizar la reserva. Vuelve a intentarlo: el cargo no se duplicará.'
      );
    }

    return toast(
      'No se pudo marcar la reserva como no presentada: ' +
      friendlyError(noShowError)
    );
  }

  if (
    hasStripeGuarantee &&
    administrativeException
  ) {
    toast(
      'Ausencia registrada con excepción administrativa. No se ha realizado ningún cargo.'
    );
  } else if (hasStripeGuarantee) {
    toast(
      `Ausencia registrada. Se han cargado ${noShowAmount.toFixed(2)} € en Stripe Test.`
    );
  } else if (hasPass) {
    toast(
      'Ausencia registrada y sesión del bono consumida.'
    );
  } else {
    toast(
      'Ausencia registrada sin cargo.'
    );
  }

  await loadBase();
  await renderAdmin('confirmed');
  return;
}

    const { error } = await db.rpc(rpc, args);
    if (error) {
      console.error(error);
      toast('No se pudo completar la acción: ' + friendlyError(error));
      return;
    }
    toast(success);
    await loadBase();
    await renderAdmin(action === 'confirm' ? 'confirmed' : 'pending');
  }

  const originalSetView = setView;
  setView = function(v) {
    if (v !== 'admin') return originalSetView(v);
    state.view = 'admin';
    document.querySelectorAll('.bottom-nav button').forEach(x => x.classList.toggle('active', x.dataset.view === v));
    document.querySelector('#pageTitle').textContent = 'Gestión';
    renderAdmin('pending');
  };

  const originalRender = render;
  render = function() {
    if (state.view === 'admin') return renderAdmin('pending');
    return originalRender();
  };

  const timer = setInterval(() => {
    if (state.profile && !adminReady) {
      adminReady = true;
      installAdminNav();
      clearInterval(timer);
    }
  }, 250);
})();
