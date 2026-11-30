(() => {
  const isStaff=()=>state.profile&&['staff','admin'].includes(state.profile.role);
  const levelLabels={none:'Sin experiencia',beginner:'Iniciación',intermediate:'Intermedio',advanced:'Avanzado'};

async function loadSessionPreview(
  serviceId,
  startIso,
  durationMinutes,
  newParticipants,
  newLevels = [],
  excludeBookingId = null
) {
  const start = new Date(startIso);

  const from = new Date(
    start.getTime() - 60000
  ).toISOString();

  const to = new Date(
    start.getTime() + 60000
  ).toISOString();

  const [serviceRes, slotsRes] =
    await Promise.all([
      db
        .from('services')
        .select(
          'recommended_capacity,name'
        )
        .eq('id', serviceId)
        .single(),

      db
        .from('time_slots')
        .select(
          'id,service_id,starts_at'
        )
        .eq('service_id', serviceId)
        .gte('starts_at', from)
        .lte('starts_at', to)
        .order(
          'created_at',
          { ascending: false }
        )
        .limit(1)
    ]);

  if (serviceRes.error) {
    throw serviceRes.error;
  }

  if (slotsRes.error) {
    throw slotsRes.error;
  }

  const slot =
    slotsRes.data?.[0];

  let members = [];

  if (slot) {
    const membersRes =
      await db
        .from('group_session_members')
        .select('*')
        .eq(
          'time_slot_id',
          slot.id
        );

    if (membersRes.error) {
      throw membersRes.error;
    }

    members =
      membersRes.data || [];

    /*
      Obtenemos las reservas para conocer
      su duración real.
    */
    const bookingIds = [
      ...new Set(
        members
          .map(
            member =>
              member.booking_id
          )
          .filter(Boolean)
      )
    ];

    if (bookingIds.length) {
      const bookingsRes =
        await db
          .from('bookings')
          .select(
            'id,duration_minutes'
          )
          .in(
            'id',
            bookingIds
          );

      if (bookingsRes.error) {
        throw bookingsRes.error;
      }

      const durationByBooking =
        new Map(
          (bookingsRes.data || [])
            .map(
              booking => [
                booking.id,
                Number(
                  booking.duration_minutes
                )
              ]
            )
        );

      /*
        Solo pertenecen al mismo grupo
        quienes tienen:
        - mismo servicio
        - misma hora de inicio
        - misma duración
      */
      members =
        members.filter(
          member =>
            durationByBooking.get(
              member.booking_id
            ) ===
            Number(
              durationMinutes
            )
        );
    }

    /*
      Al confirmar una reserva pendiente,
      esa reserva ya podría formar parte
      de group_session_members.

      La excluimos antes de sumar de nuevo
      sus participantes.
    */
    if (excludeBookingId) {
      members =
        members.filter(
          member =>
            member.booking_id !==
            excludeBookingId
        );
    }
  }

  const current =
    members.reduce(
      (sum, member) =>
        sum +
        Number(
          member.participant_count ||
          0
        ),
      0
    );

  const capacity =
    Number(
      serviceRes
        .data
        .recommended_capacity ||
      6
    );

  const existingLevels = [
    ...new Set(
      members.flatMap(
        member =>
          (
            member.rider_levels ||
            ''
          )
            .split(',')
            .map(
              level =>
                level.trim()
            )
            .filter(Boolean)
      )
    )
  ];

  const incomingLevels = [
    ...new Set(
      (newLevels || [])
        .filter(Boolean)
    )
  ];

  const allLevels = [
    ...new Set([
      ...existingLevels,
      ...incomingLevels
    ])
  ];

  return {
    serviceName:
      serviceRes.data.name,

    durationMinutes:
      Number(durationMinutes),

    capacity,

    current,

    total:
      current +
      Number(
        newParticipants || 0
      ),

    members,

    existingLevels,

    incomingLevels,

    allLevels
  };
}

  function memberLines(members){
    return members.length?members.map(m=>`${m.client_name} · ${m.participant_count} persona(s) · ${(m.rider_levels||'nivel sin informar').split(',').map(x=>levelLabels[x.trim()]||x.trim()).join(' / ')} · ${m.status}`).join('\n'):'Nadie apuntado todavía.';
  }

 window.checkAdminCapacityBeforeCreate =
  async function(
    serviceId,
    startIso,
    durationMinutes,
    newParticipants,
    newLevels = [],
    excludeBookingId = null
  ) {
    if (!isStaff()) {
      return {
        allow: true
      };
    }

    try {
      const x =
        await loadSessionPreview(
          serviceId,
          startIso,
          durationMinutes,
          newParticipants,
          newLevels,
          excludeBookingId
        );

      const over =
        x.total > x.capacity;

      const mixed =
        x.allLevels.length > 1;

      let message =
        `${x.serviceName}\n` +
        `${x.durationMinutes} min\n\n` +
        `Ocupación actual: ${x.current}/${x.capacity}\n` +
        `Nueva reserva: ${newParticipants} persona(s)\n` +
        `Resultado: ${x.total}/${x.capacity}\n\n` +
        `Ya apuntados:\n${memberLines(x.members)}`;

      if (mixed) {
        message +=
          '\n\n⚠️ Niveles diferentes en el grupo: ' +
          x.allLevels
            .map(
              level =>
                levelLabels[level] ||
                level
            )
            .join(' / ');
      }

      if (over) {
        message +=
          `\n\n⚠️ Se supera el aforo recomendado en ${
            x.total -
            x.capacity
          } persona(s).`;
      }

      message +=
        '\n\n¿Crear la reserva igualmente?';

      return {
        allow:
          confirm(message),

        warning:
          over || mixed,

        data: x
      };

    } catch (error) {
      console.error(error);

      alert(
        'No se pudo comprobar el aforo y los niveles. ' +
        'La reserva no se creará hasta poder validar la sesión.'
      );

      return {
        allow: false,
        error
      };
    }
  };
  })();
