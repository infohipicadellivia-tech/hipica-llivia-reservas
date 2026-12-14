(() => {
  const ADMIN_ROLES = ['staff', 'admin'];
  let adminBookings = [];
  const BOOKINGS_PAGE_SIZE = 50;
  let bookingsPage = 0;
  let bookingsTotal = 0;
  let adminReady = false;
  let chargeHistoryFilter = 'all';
  let chargeHistorySearch = '';
let chargeHistoryFrom = '';
let chargeHistoryTo = '';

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

  async function loadAdminBookings(filter = 'pending', page = 0, bookingId = null) {
  let query = db.from('bookings').select(
    '*, time_slots(service_id,starts_at,ends_at,services(name,duration_minutes,recommended_capacity))',
    { count: 'exact' }
  );
  if (bookingId) query = query.eq('id', bookingId);
  else if (filter === 'pending') query = query.in('status', ['pending', 'pending_guarantee']);
  else if (filter === 'confirmed') query = query.eq('status', 'confirmed');
  const safePage = Math.max(0, Math.floor(Number(page) || 0));
  const result = bookingId
    ? await query.limit(1)
    : await query.order('requested_at', { ascending: false })
        .order('id', { ascending: false })
        .range(safePage * BOOKINGS_PAGE_SIZE, (safePage + 1) * BOOKINGS_PAGE_SIZE - 1);
  if (!bookingId) bookingsTotal = result.count ?? 0;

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
const liabilityResults =
  await Promise.all(
    bookingIds.map(async bookingId => {
      const { data, error } =
        await db.rpc(
          'get_booking_liability_status',
          {
            p_booking_id: bookingId
          }
        );

      if (error) {
        console.error(
          'Error cargando consentimientos:',
          bookingId,
          error
        );

        return [
          bookingId,
          []
        ];
      }

      return [
        bookingId,
        data || []
      ];
    })
  );

const liabilityByBooking =
  Object.fromEntries(
    liabilityResults
  );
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

const guaranteeResults = await Promise.all(
  bookingIds.map(async bookingId => {
    const { data, error } = await db.rpc(
      'admin_get_booking_payment_guarantee',
      {
        p_booking_id: bookingId
      }
    );

    if (error) {
      console.error(
        'Error comprobando garantía:',
        bookingId,
        error
      );

      return {
        bookingId,
        completed: false,
        error: true
      };
    }

    return {
      bookingId,
      completed: Array.isArray(data)
        ? data.length > 0
        : Boolean(data),
      error: false
    };
  })
);

const completedGuarantees = new Set(
  guaranteeResults
    .filter(result => result.completed)
    .map(result => result.bookingId)
);

const guaranteeCheckFailedIds = new Set(
  guaranteeResults
    .filter(result => result.error)
    .map(result => result.bookingId)
);
  // Las reglas se calculan en Supabase. Si fallan, no mostramos
  // la confirmación excepcional para evitar decisiones a ciegas.
  const guaranteeRules = await Promise.all(bookings.map(async b => {
    if (b.pass_id) return [b.id, false];
    const serviceId = b.time_slots?.service_id;
    const duration = Number(b.duration_minutes);
    const count = Number(b.participant_count);
    if (!serviceId || !Number.isInteger(duration) || duration <= 0 ||
        !Number.isInteger(count) || count < 1) return [b.id, null];
    const { data, error } = await db.rpc('get_stripe_guarantee', {
      p_service_id: serviceId,
      p_duration_minutes: duration,
      p_participant_count: count
    });
    if (error) {
      console.error('Error consultando regla de garantía:', b.id, error);
      return [b.id, null];
    }
    const rule = Array.isArray(data) ? data[0] : data;
    return [b.id, typeof rule?.requires_card === 'boolean' ? rule.requires_card : null];
  }));
  const requiresGuaranteeById = Object.fromEntries(guaranteeRules);
  adminBookings = bookings.map(b => ({
  ...b,

  customer:
    clientsById[b.client_id] ||
    profilesById[b.customer_id] ||
    null,

  participants:
    participantsByBooking[b.id] || [],

  liabilityStatus:
    liabilityByBooking[b.id] || [],
  guaranteeCompleted: completedGuarantees.has(b.id),
guaranteeCheckFailed: guaranteeCheckFailedIds.has(b.id),
requiresGuarantee: requiresGuaranteeById[b.id]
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
    const liabilityStatus =
  b.liabilityStatus || [];

const totalConsents =
  liabilityStatus.length;
    
const acceptedConsents =
  liabilityStatus.filter(
    item =>
      item.consent_status ===
        'accepted' ||
      item.consent_status ===
        'accepted_paper'
  ).length;
const notParticipatingCount =
  liabilityStatus.filter(
    item =>
      item.consent_status ===
      'not_participating'
  ).length;

const effectiveParticipants =
  totalConsents -
  notParticipatingCount;


const consentStatusLabels = {
  accepted:
    '✅ Firmado digitalmente',

  accepted_paper:
    '📄 Firmado en papel',
  
  not_participating:
  '🚫 No participó',

  pending:
    '⚠️ Pendiente de firma',

  identity_required:
    '🔗 Falta vincular participante',

  document_not_active:
    '⚪ Documento todavía no activo'  

};

const liabilityHtml =
  totalConsents
    ? `
      <section
        class="notice"
        style="
          margin-top:10px;
          border-left:4px solid ${
            acceptedConsents ===
            effectiveParticipants
              ? '#176b3a'
              : '#755817'
          };
        "
      >
<strong>
  🐴 Consentimientos ·
  ${
    effectiveParticipants === 0
      ? 'Sin participantes efectivos'
      : `${acceptedConsents}/${effectiveParticipants} participantes efectivos cubiertos`
  }
</strong>


${
  notParticipatingCount
    ? `
      <div
        class="muted"
        style="
          font-size:12px;
          margin-top:4px;
        "
      >
        🚫 ${notParticipatingCount}
        ${
          notParticipatingCount === 1
            ? 'persona finalmente no participó'
            : 'personas finalmente no participaron'
        }
      </div>
    `
    : ''
}


        <div style="margin-top:7px">

          ${liabilityStatus
            .map(item => `
              <div
                style="margin-top:5px"
              >
                <strong>
                  ${esc(
                    item.participant_name ||
                    'Participante'
                  )}
                </strong>

                ·

                ${
                  consentStatusLabels[
                    item.consent_status
                  ] ||
                  esc(
                    item.consent_status
                  )
                }

${
  item.consent_status === 'accepted' &&
  item.accepted_at
    ? `
      <div
        class="muted"
        style="font-size:12px"
      >
        Firmado:
        ${new Date(
          item.accepted_at
        ).toLocaleString(
          'es-ES'
        )}
      </div>
    `
    : ''
}
${
  item.consent_status ===
    'document_not_active'
    ? `
      <div
        class="muted"
        style="
          font-size:12px;
          margin-top:5px;
        "
      >
        El documento todavía está en borrador.
      </div>
    `
    : ''
}
${
  item.consent_status ===
    'identity_required' &&
  item.booking_participant_id
    ? `
      <div
        style="
          display:flex;
          gap:7px;
          flex-wrap:wrap;
          margin-top:8px;
        "
      >
        <button
          class="secondary"
          type="button"
          data-participant-link="${
            item.booking_participant_id
          }"
          data-booking-id="${
            b.id
          }"
        >
          🔗 Vincular participante
        </button>

        <button
          class="ghost"
          type="button"
          data-participant-not-attending="${
            item.booking_participant_id
          }"
        >
          🚫 No participó
        </button>
      </div>
    `
    : ''
}
${
  item.consent_status === 'pending' &&
  item.booking_participant_id
    ? `
      <div
        style="
          display:flex;
          gap:7px;
          flex-wrap:wrap;
          margin-top:8px;
        "
      >
        <button
          class="ghost"
          type="button"
          data-consent-link="${
            item.booking_participant_id
          }"
        >
          🔗 Generar enlace
        </button>

        <button
          class="secondary"
          type="button"
          data-consent-paper="${
            item.booking_participant_id
          }"
        >
          📄 Está firmado en papel
        </button>
        <button
  class="ghost"
  type="button"
  data-participant-not-attending="${
    item.booking_participant_id
  }"
>
  🚫 No participó
</button>
      </div>
    `
    : ''
}

${
  item.consent_status ===
    'accepted_paper'
    ? `
      <div
        class="muted"
        style="
          font-size:12px;
          margin-top:6px;
        "
      >
        Registrado:
        ${
          item.paper_recorded_at
            ? new Date(
                item.paper_recorded_at
              ).toLocaleString(
                'es-ES'
              )
            : '-'
        }

        ${
          item.paper_recorded_by_name
            ? ` · Por ${esc(
                item.paper_recorded_by_name
              )}`
            : ''
        }
      </div>

      <button
        class="ghost"
        type="button"
        data-consent-link="${
          item.booking_participant_id
        }"
        style="
          margin-top:7px;
          padding:7px 10px;
          font-size:12px;
        "
      >
        🔗 Solicitar firma digital
      </button>
    `
    : ''
}
${
  item.consent_status ===
    'not_participating'
    ? `
      <div
        class="muted"
        style="
          font-size:12px;
          margin-top:6px;
        "
      >
        Registrado:
        ${
          item.attendance_recorded_at
            ? new Date(
                item.attendance_recorded_at
              ).toLocaleString(
                'es-ES'
              )
            : '-'
        }

        ${
          item.attendance_recorded_by_name
            ? ` · Por ${esc(
                item.attendance_recorded_by_name
              )}`
            : ''
        }
      </div>
    `
    : ''
}
              </div>
            `)
            .join('')}

        </div>
      </section>
    `
    : '';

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

      ${b.requiresGuarantee === true ? `<button class="secondary" data-action="confirm-exception" data-id="${b.id}" type="button">Confirmar sin esperar garantía</button>` : ''}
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
      ${b.requiresGuarantee === true ? `<button class="secondary" data-action="confirm-exception" data-id="${b.id}" type="button">Confirmar sin esperar garantía</button>` : ''}
      <button class="danger" data-action="cancel" data-id="${b.id}" type="button">Cancelar reserva</button>
    </div>
  `;
} else if (b.status === 'confirmed') {
  const guaranteePending = b.guarantee_waived_for_confirmation === true && !b.guaranteeCompleted;
  actions = `
    ${guaranteePending ? `
      <div class="notice" style="margin-top:12px;border-left:4px solid #b7791f">
        <strong>✅ Confirmada · 💳 Garantía pendiente</strong>
      </div>
      ${!b.guaranteeCheckFailed && !b.pass_id ? `
        <div class="admin-actions">
          <button class="secondary" type="button" data-action="guarantee-link" data-id="${b.id}">💳 Generar / renovar enlace (opcional)</button>
        </div>` : ''}
    ` : ''}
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
       ${liabilityHtml}
      ${b.customer_notes ? `<div class="notice"><strong>Observaciones:</strong> ${esc(b.customer_notes)}</div>` : ''}
      ${actions}
    </article>`;
  }

 async function renderAdmin(filter = 'pending', page = 0) {
  bookingsPage = Math.max(0, Math.floor(Number(page) || 0));
  if (!isAdmin()) {
    content.innerHTML =
      '<div class="card error">No tienes permisos de administración.</div>';
    return;
  }

  content.innerHTML =
    '<div class="card muted">Cargando solicitudes…</div>';

  try {
    const [, alertsRes, pendingChargesRes] = await Promise.all([
      loadAdminBookings(filter, bookingsPage),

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
        <h2>Gestión de reservas</h2>

        <div>
          ${
            filter === 'pending' ? bookingsTotal : 'Consulta de reservas'
          }
          ${filter === 'pending' ? 'solicitudes pendientes' : ''}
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
          Todas
        </button>
      </div>

      ${
        rows.length
          ? rows.map(adminCard).join('')
          : `<div class="card admin-empty">No hay reservas en esta categoría.</div>`
      }
      <div class="card" style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap">
        <button class="secondary" type="button" id="bookingsPrev" ${bookingsPage === 0 ? 'disabled' : ''}>← Anteriores</button>
        <span class="muted">Página ${bookingsPage + 1} · ${bookingsTotal} reservas · ${BOOKINGS_PAGE_SIZE} por página</span>
        <button class="secondary" type="button" id="bookingsNext" ${(bookingsPage + 1) * BOOKINGS_PAGE_SIZE >= bookingsTotal ? 'disabled' : ''}>Siguientes →</button>
      </div>
    `;

    content
      .querySelectorAll('[data-filter]')
      .forEach(x => {
        x.onclick = () =>
          renderAdmin(x.dataset.filter);
      });

    content.querySelector('#bookingsPrev')?.addEventListener('click', () => renderAdmin(filter, bookingsPage - 1));
    content.querySelector('#bookingsNext')?.addEventListener('click', () => renderAdmin(filter, bookingsPage + 1));
    content
      .querySelectorAll('[data-action]')
      .forEach(x => {
        x.onclick = () =>
          runAdminAction(
            x.dataset.action,
            x.dataset.id
          );
      });
    /*
  Generar el enlace individual
  de consentimiento digital.
*/
content
  .querySelectorAll(
    '[data-consent-link]'
  )
  .forEach(button => {
    button.onclick = async () => {
      const participantId =
        button.dataset.consentLink;

      button.disabled = true;

      const originalText =
        button.textContent;

      button.textContent =
        'Generando enlace…';

      const {
        data,
        error
      } = await db.rpc(
        'admin_create_consent_signing_token',
        {
          p_booking_participant_id:
            participantId,

          p_valid_hours:
            72
        }
      );

      if (error) {
        console.error(
          'Error generando enlace de consentimiento:',
          error
        );

        button.disabled = false;
        button.textContent =
          originalText;

        if (
          error.message?.includes(
            'ACTIVE_LIABILITY_DOCUMENT_NOT_FOUND'
          )
        ) {
          return toast(
            'El documento de consentimiento todavía no está activo.'
          );
        }

        if (
          error.message?.includes(
            'CONSENT_ALREADY_ACCEPTED'
          )
        ) {
          return toast(
            'Esta persona ya tiene el consentimiento digital firmado.'
          );
        }

        return toast(
          'No se pudo generar el enlace de consentimiento.'
        );
      }

      const result =
        Array.isArray(data)
          ? data[0]
          : data;

      if (!result?.token) {
        button.disabled = false;
        button.textContent =
          originalText;

        return toast(
          'No se recibió el token de consentimiento.'
        );
      }

const url =
  'https://infohipicadellivia-tech.github.io/hipica-llivia-reservas/' +
  '?consent=' +
  encodeURIComponent(
    result.token
  );

      let copied = false;

      try {
        await navigator.clipboard.writeText(
          url
        );

        copied = true;
      } catch (clipboardError) {
        console.warn(
          'No se pudo copiar automáticamente:',
          clipboardError
        );
      }

      alert(
        'Enlace de consentimiento generado.\n\n' +
        `Participante: ${result.participant_name}\n` +
        `Versión: ${result.document_version}\n` +
        'Caducidad: 72 horas.\n\n' +
        (
          copied
            ? 'Se ha intentado copiar el enlace al portapapeles.'
            : 'Copia el enlace en la siguiente ventana.'
        )
      );

      /*
        Mostramos siempre el enlace para
        no depender del portapapeles.
      */
      window.prompt(
        'Copia este enlace de consentimiento:',
        url
      );

      button.disabled = false;
      button.textContent =
        originalText;
    };
  });


/*
  Registrar que el consentimiento
  está firmado físicamente en papel.
*/
content
  .querySelectorAll(
    '[data-consent-paper]'
  )
  .forEach(button => {
    button.onclick = async () => {
      const participantId =
        button.dataset.consentPaper;

      const confirmed =
        confirm(
          '¿Confirmas que has comprobado físicamente el consentimiento firmado en papel?\n\n' +
          'Se registrarán automáticamente la fecha, la hora y tu usuario.'
        );

      if (!confirmed) {
        return;
      }

      button.disabled = true;

      const originalText =
        button.textContent;

      button.textContent =
        'Registrando…';

      const {
        data,
        error
      } = await db.rpc(
        'admin_register_paper_consent',
        {
          p_booking_participant_id:
            participantId
        }
      );

      if (error) {
        console.error(
          'Error registrando consentimiento en papel:',
          error
        );

        button.disabled = false;
        button.textContent =
          originalText;

        if (
          error.message?.includes(
            'DIGITAL_CONSENT_ALREADY_ACCEPTED'
          )
        ) {
          return toast(
            'Esta persona ya tiene el consentimiento digital firmado.'
          );
        }

        if (
          error.message?.includes(
            'PARTICIPANT_IDENTITY_REQUIRED'
          )
        ) {
          return toast(
            'Primero debes vincular este participante con una identidad habitual.'
          );
        }

        return toast(
          'No se pudo registrar el consentimiento en papel.'
        );
      }

      const result =
        Array.isArray(data)
          ? data[0]
          : data;

      toast(
        result?.participant_name
          ? `Consentimiento en papel registrado para ${result.participant_name}.`
          : 'Consentimiento en papel registrado.'
      );

      /*
        Recargamos la misma pestaña de Gestión.
      */
      await renderAdmin(filter);
    };
  });
content
  .querySelectorAll(
    '[data-participant-link]'
  )
  .forEach(button => {
    button.onclick = async () => {
      const bookingParticipantId =
        button.dataset.participantLink;

      const bookingId =
        button.dataset.bookingId;

      const booking =
        adminBookings.find(
          item =>
            item.id === bookingId
        );

      if (!booking) {
        return toast(
          'No se pudo recuperar la reserva.'
        );
      }

      const clientId =
        booking.client_id;

      if (!clientId) {
        return toast(
          'La reserva no está vinculada a una ficha de cliente.'
        );
      }

      /*
        Recuperamos el participante de
        esta reserva para comprobar
        adulto/menor.
      */
      const liabilityItem =
        (
          booking.liabilityStatus ||
          []
        ).find(
          item =>
            item.booking_participant_id ===
            bookingParticipantId
        );

      if (!liabilityItem) {
        return toast(
          'No se pudo recuperar el participante.'
        );
      }

      const {
  data: habitualParticipants,
  error: participantsError
} = await db.rpc(
  'admin_get_participant_link_candidates',
  {
    p_booking_participant_id:
      bookingParticipantId
  }
);

      if (participantsError) {
        console.error(
          'Error cargando participantes habituales:',
          participantsError
        );

        return toast(
          'No se pudieron cargar los participantes habituales.'
        );
      }

      const candidates =
        habitualParticipants || [];

   

     const options =
  candidates.length
    ? candidates
        .map(
          (participant, index) =>
            `${index + 1}. ${participant.full_name}`
        )
        .join('\n')
    : 'No hay identidades habituales compatibles.';

const choice =
  prompt(
    'Participante de la reserva:\n' +
    `${liabilityItem.participant_name}\n\n` +
    'Selecciona la identidad habitual correcta:\n\n' +
    options +
    '\n\n' +
    `0. ➕ Crear "${liabilityItem.participant_name}" como participante habitual\n\n` +
    'Escribe el número:'
  );

if (choice === null) {
  return;
}

/*
  0 = crear nueva identidad habitual
  y vincularla inmediatamente.
*/
if (choice.trim() === '0') {
  const confirmedCreate =
    confirm(
      '¿Crear un nuevo participante habitual?\n\n' +
      `Nombre: ${liabilityItem.participant_name}\n` +
      `Tipo: ${
        liabilityItem.is_minor
          ? 'Menor'
          : 'Adulto'
      }\n\n` +
      'Antes de continuar, comprueba que esta persona NO aparece ya en la lista anterior.\n\n' +
      'Se creará en la ficha del cliente y se vinculará a esta reserva.'
    );

  if (!confirmedCreate) {
    return;
  }

  button.disabled = true;
  button.textContent =
    'Creando participante…';

  const {
    data: createData,
    error: createError
  } = await db.rpc(
    'admin_create_and_link_booking_participant',
    {
      p_booking_participant_id:
        bookingParticipantId
    }
  );

  if (createError) {
    console.error(
      'Error creando participante habitual:',
      createError
    );

    button.disabled = false;
    button.textContent =
      '🔗 Vincular participante';

    if (
      createError.message?.includes(
        'PARTICIPANT_ALREADY_LINKED'
      )
    ) {
      return toast(
        'Este participante ya está vinculado.'
      );
    }

    return toast(
      'No se pudo crear y vincular el participante habitual.'
    );
  }

  const created =
    Array.isArray(createData)
      ? createData[0]
      : createData;

  toast(
    created?.participant_name
      ? `${created.participant_name} creado y vinculado correctamente.`
      : 'Participante creado y vinculado correctamente.'
  );

  await renderAdmin(filter);

  return;
}
      if (!choice) {
        return;
      }

      const optionNumber =
        Number(choice);

      if (
        !Number.isInteger(
          optionNumber
        ) ||
        optionNumber < 1 ||
        optionNumber >
          candidates.length
      ) {
        return toast(
          'Selecciona un número válido.'
        );
      }

      const selectedParticipant =
        candidates[
          optionNumber - 1
        ];

      const confirmed =
        confirm(
          `¿Confirmas la vinculación?\n\n` +
          `Participante de la reserva: ${liabilityItem.participant_name}\n` +
          `Identidad habitual: ${selectedParticipant.full_name}\n\n` +
          'Esta vinculación permitirá reutilizar su consentimiento vigente.'
        );

      if (!confirmed) {
        return;
      }

      button.disabled = true;
      button.textContent =
        'Vinculando…';

      const {
        error: linkError
      } = await db.rpc(
        'admin_link_booking_participant',
        {
          p_booking_participant_id:
            bookingParticipantId,

        p_customer_participant_id:
  selectedParticipant
    .customer_participant_id
        }
      );

      if (linkError) {
        console.error(
          'Error vinculando participante:',
          linkError
        );

        button.disabled = false;
        button.textContent =
          '🔗 Vincular participante';

        if (
          linkError.message?.includes(
            'PARTICIPANT_CUSTOMER_MISMATCH'
          )
        ) {
          return toast(
            'Ese participante pertenece a otra ficha de cliente.'
          );
        }

        if (
          linkError.message?.includes(
            'PARTICIPANT_MINOR_STATUS_MISMATCH'
          )
        ) {
          return toast(
            'No se puede vincular porque adulto/menor no coincide.'
          );
        }

        return toast(
          'No se pudo vincular el participante.'
        );
      }

      toast(
        `${liabilityItem.participant_name} vinculado correctamente.`
      );

      await renderAdmin(filter);
    };
  });

    
    content
  .querySelectorAll(
    '[data-participant-not-attending]'
  )
  .forEach(button => {
    button.onclick = async () => {
      const participantId =
        button.dataset
          .participantNotAttending;

      const confirmed =
        confirm(
          '¿Confirmas que esta persona finalmente NO participó en esta actividad?\n\n' +
          'Este cambio afecta únicamente a esta reserva.'
        );

      if (!confirmed) {
        return;
      }

      button.disabled = true;

      const originalText =
        button.textContent;

      button.textContent =
        'Registrando…';

      const {
        data,
        error
      } = await db.rpc(
        'admin_mark_booking_participant_not_participating',
        {
          p_booking_participant_id:
            participantId
        }
      );

      if (error) {
        console.error(
          'Error registrando no participación:',
          error
        );

        button.disabled = false;
        button.textContent =
          originalText;

        return toast(
          'No se pudo registrar que la persona no participó.'
        );
      }

      const result =
        Array.isArray(data)
          ? data[0]
          : data;

      toast(
        result?.participant_name
          ? `${result.participant_name} marcado como no participante.`
          : 'No participación registrada.'
      );

      await renderAdmin(filter);
    };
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

    content.innerHTML = '<button class="ghost" type="button" id="chargeHistoryErrorBack">← Volver a Gestión</button><div class="card error">No se pudo cargar el histórico de cobros. Inténtalo de nuevo.</div>';
    content.querySelector('#chargeHistoryErrorBack').onclick = () => renderAdmin('pending');
    return toast('No se pudo cargar el histórico de cobros.');
  }

  const charges = data || [];
   const filteredCharges =
  charges.filter(charge => {

    // -------------------------
    // Filtro por estado
    // -------------------------

    let statusMatches = true;

    if (
      chargeHistoryFilter === 'stripe'
    ) {
      statusMatches =
        charge.charge_status ===
        'succeeded';
    }

    if (
      chargeHistoryFilter === 'external'
    ) {
      statusMatches =
        charge.charge_status ===
        'paid_external';
    }

    if (
      chargeHistoryFilter === 'waived'
    ) {
      statusMatches =
        charge.charge_status ===
        'waived';
    }

    if (
      chargeHistoryFilter === 'pending'
    ) {
      statusMatches =
        charge.charge_status ===
          'requires_action' ||
        charge.charge_status ===
          'failed';
    }

    if (!statusMatches) {
      return false;
    }

    // -------------------------
    // Búsqueda por cliente
    // -------------------------

    const search =
      chargeHistorySearch
        .trim()
        .toLocaleLowerCase(
          'es-ES'
        );

    if (search) {
      const clientName =
        String(
          charge.client_name || ''
        ).toLocaleLowerCase(
          'es-ES'
        );

      if (
        !clientName.includes(search)
      ) {
        return false;
      }
    }

    // -------------------------
    // Rango de fechas
    // -------------------------

    const startsAt =
      charge.starts_at
        ? new Date(
            charge.starts_at
          )
        : null;

    if ((chargeHistoryFrom || chargeHistoryTo) && (!startsAt || Number.isNaN(startsAt.getTime()))) return false;
    if (
      chargeHistoryFrom &&
      startsAt
    ) {
      const from =
        new Date(
          chargeHistoryFrom +
          'T00:00:00'
        );

      if (startsAt < from) {
        return false;
      }
    }

    if (
      chargeHistoryTo &&
      startsAt
    ) {
      const to =
        new Date(
          chargeHistoryTo +
          'T23:59:59'
        );

      if (startsAt > to) {
        return false;
      }
    }

    return true;
  });

  content.innerHTML = `
    <button
      id="chargeHistoryBack"
      class="ghost"
      type="button"
    >
      ← Volver a Gestión
    </button>

    <h2>📚 Histórico de cobros</h2>
    <div class="card">

  <label>
    🔎 Buscar cliente

    <input
      id="chargeHistorySearch"
      type="search"
      placeholder="Nombre del cliente"
      value="${esc(chargeHistorySearch)}"
    >
  </label>

  <div
    class="admin-meta"
    style="margin-top:10px"
  >
    <div>
      <label>
        Desde

        <input
          id="chargeHistoryFrom"
          type="date"
          value="${esc(chargeHistoryFrom)}"
        >
      </label>
    </div>

    <div>
      <label>
        Hasta

        <input
          id="chargeHistoryTo"
          type="date"
          value="${esc(chargeHistoryTo)}"
        >
      </label>
    </div>
  </div>

  <button
    id="chargeHistoryClear"
    class="ghost"
    type="button"
    style="margin-top:10px"
  >
    Limpiar búsqueda y fechas
  </button>

</div>
<div
  class="admin-tabs"
  style="margin:12px 0"
>
  <button
    type="button"
    data-charge-history-filter="all"
    class="${
      chargeHistoryFilter === 'all'
        ? 'secondary'
        : 'ghost'
    }"
  >
    Todos
  </button>

  <button
    type="button"
    data-charge-history-filter="stripe"
    class="${
      chargeHistoryFilter === 'stripe'
        ? 'secondary'
        : 'ghost'
    }"
  >
    💳 Stripe
  </button>

  <button
    type="button"
    data-charge-history-filter="external"
    class="${
      chargeHistoryFilter === 'external'
        ? 'secondary'
        : 'ghost'
    }"
  >
    💶 Externos
  </button>

  <button
    type="button"
    data-charge-history-filter="waived"
    class="${
      chargeHistoryFilter === 'waived'
        ? 'secondary'
        : 'ghost'
    }"
  >
    ✓ Perdonados
  </button>

  <button
    type="button"
    data-charge-history-filter="pending"
    class="${
      chargeHistoryFilter === 'pending'
        ? 'secondary'
        : 'ghost'
    }"
  >
    ⚠️ Pendientes
  </button>
</div>
    ${
      filteredCharges.length
  ? filteredCharges.map(charge => {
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
            No hay cobros en esta categoría.
          </div>
        `
    }
  `;

  $('#pageTitle').textContent =
    'Histórico de cobros';

  $('#chargeHistoryBack').onclick =
    () => renderAdmin('pending');


const historySearch =
  $('#chargeHistorySearch');

const historyFrom =
  $('#chargeHistoryFrom');

const historyTo =
  $('#chargeHistoryTo');

const historyClear =
  $('#chargeHistoryClear');

if (historySearch) {
  historySearch.onchange = async event => {
    chargeHistorySearch =
      event.target.value || '';

    await openChargeHistory();
  };
}

if (historyFrom) {
  historyFrom.onchange = async event => {
    chargeHistoryFrom =
      event.target.value || '';

    await openChargeHistory();
  };
}

if (historyTo) {
  historyTo.onchange = async event => {
    chargeHistoryTo =
      event.target.value || '';

    await openChargeHistory();
  };
}

if (historyClear) {
  historyClear.onclick = async () => {
    chargeHistorySearch = '';
    chargeHistoryFrom = '';
    chargeHistoryTo = '';

    await openChargeHistory();
  };
}

content
  .querySelectorAll(
    '[data-charge-history-filter]'
  )
  .forEach(button => {
    button.onclick = async () => {
      chargeHistoryFilter =
        button.dataset
          .chargeHistoryFilter;

      await openChargeHistory();
    };
  });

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
  // Ventana temporal para copiar el enlace sin depender del portapapeles.
  // El token no se almacena en localStorage, sessionStorage ni en la URL actual.
  function showGuaranteeLinkDialog(url, details = {}) {
    document.getElementById('adminGuaranteeLinkDialog')?.remove();
    const overlay = document.createElement('div');
    overlay.id = 'adminGuaranteeLinkDialog';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Enlace de garantía');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:100001;background:rgba(18,35,28,.7);padding:16px;display:flex;align-items:center;justify-content:center';
    const panel = document.createElement('section');
    panel.style.cssText = 'width:min(100%,560px);max-height:90vh;overflow:auto;background:#fff;color:#24332d;border-radius:14px;padding:20px;box-shadow:0 20px 60px rgba(0,0,0,.3)';
    const heading = document.createElement('h2');
    heading.textContent = '💳 Garantía pendiente';
    heading.style.marginTop = '0';
    const explanation = document.createElement('p');
    explanation.textContent = details.alreadyConfirmed ? 'Reserva ya confirmada. El enlace es opcional y permite registrar la tarjeta como garantía.' : 'Reserva aceptada. Copia este enlace para que el cliente registre la garantía. La reserva todavía no está confirmada definitivamente.';
    const label = document.createElement('label');
    label.textContent = 'Enlace de garantía';
    label.style.cssText = 'display:block;font-weight:700;font-size:13px;margin:14px 0 6px';
    const input = document.createElement('textarea');
    input.readOnly = true;
    input.value = url;
    input.rows = 3;
    input.setAttribute('aria-label', 'Enlace completo de garantía');
    input.style.cssText = 'box-sizing:border-box;width:100%;overflow-wrap:anywhere;font-size:13px;padding:10px;border:1px solid #a9c1b3;border-radius:8px;resize:none';
    input.addEventListener('focus', () => input.select());
    const expiry = document.createElement('p');
    expiry.style.cssText = 'font-size:12px;color:#52665b';
    expiry.textContent = details.expiresAt
      ? 'Caduca: ' + new Date(details.expiresAt).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' })
      : 'Enlace temporal. Comprueba su caducidad antes de enviarlo.';
    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-top:14px';
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'primary';
    copy.textContent = '📋 Copiar enlace';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'secondary';
    close.textContent = 'Cerrar';
    const status = document.createElement('div');
    status.setAttribute('aria-live', 'polite');
    status.style.cssText = 'font-size:12px;margin-top:8px';
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(url);
        status.textContent = 'Enlace copiado.';
      } catch {
        input.focus(); input.select();
        status.textContent = 'Enlace seleccionado. Usa Copiar en tu dispositivo.';
      }
    };
    const dismiss = () => { document.removeEventListener('keydown', onKey); overlay.remove(); };
    const onKey = event => { if (event.key === 'Escape') dismiss(); };
    close.onclick = dismiss;
    document.addEventListener('keydown', onKey);
    actions.append(copy, close);
    panel.append(heading, explanation, label, input, expiry, actions, status);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);
    input.focus();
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

    showGuaranteeLinkDialog(guaranteeUrl, { expiresAt: result.expires_at, alreadyConfirmed: adminBookings.find(b => b.id === bookingId)?.status === 'confirmed' });
    toast('Enlace de garantía generado.');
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
   if (action === 'confirm' || action === 'confirm-exception') {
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

  if (action === 'confirm-exception') {
    if (booking.requiresGuarantee !== true) return toast('Esta reserva no requiere garantía o no se pudo comprobar. Utiliza Confirmar.');
    if (!['pending', 'pending_guarantee'].includes(booking.status)) {
      return toast('Esta reserva ya no está pendiente.');
    }
    if (!confirm('¿Confirmar la reserva sin esperar a que el cliente registre la tarjeta?\n\nPodrás generar el enlace Stripe después.')) return;
    const button = content.querySelector(`[data-action="confirm-exception"][data-id="${id}"]`);
    if (button) { button.disabled = true; button.textContent = 'Confirmando…'; }
    try {
      const { data, error } = await db.rpc('admin_confirm_booking_without_guarantee', {
        p_booking_id: id,
        p_admin_notes: validation.warning
          ? 'Confirmación excepcional tras advertencia de aforo o niveles.'
          : 'Confirmación excepcional sin esperar garantía.'
      });
      if (error) throw error;
      const confirmedBooking = Array.isArray(data) ? data[0] : data;
      if (confirmedBooking?.status !== 'confirmed') throw new Error('CONFIRMATION_RESPONSE_MISSING');
      toast('Reserva confirmada. La garantía se puede registrar después.');
      await loadBase();
      await renderAdmin('confirmed');
    } catch (error) {
      console.error('Error en confirmación excepcional:', error);
      toast('No se pudo confirmar. Comprueba el estado antes de reintentar.');
      await renderAdmin('pending');
    } finally {
      if (button?.isConnected) { button.disabled = false; button.textContent = 'Confirmar sin esperar garantía'; }
    }
    return;
  }
  if (!confirm('¿Confirmar definitivamente esta reserva?')) {
    return;
  }

  // Aprobar y generar el enlace en una misma transacción.
  // El correo automático con enlace aún no está conectado.
  const approveButton = content.querySelector(`[data-action="confirm"][data-id="${id}"]`);
  if (approveButton) { approveButton.disabled = true; approveButton.textContent = 'Aprobando…'; }
  try {
    const { data: approvalData, error: approvalError } = await db.rpc(
      'admin_approve_booking_with_guarantee_link', {
        p_booking_id: id,
        p_admin_notes: validation.warning
          ? 'Aprobada por administración tras advertencia de aforo o niveles.'
          : null,
        p_valid_hours: 48
      }
    );
    if (approvalError) throw approvalError;
    const approval = Array.isArray(approvalData) ? approvalData[0] : approvalData;
    if (!approval?.booking_id) throw new Error('APPROVAL_RESPONSE_MISSING');
    await loadBase();
    if (approval.guarantee_required) {
      if (!approval.guarantee_url) throw new Error('GUARANTEE_URL_MISSING');
        showGuaranteeLinkDialog(approval.guarantee_url, {
          expiresAt: approval.link_expires_at
        });
      toast('Reserva aceptada, pendiente de tarjeta.');
      await renderAdmin('pending');
    } else {
      toast('Reserva confirmada.');
      await renderAdmin('confirmed');
    }
  } catch (approvalError) {
    console.error('Error aprobando y preparando garantía:', approvalError);
    toast('No se pudo completar la aprobación. Comprueba el estado antes de repetirla.');
    await renderAdmin('pending');
  } finally {
    if (approveButton?.isConnected) { approveButton.disabled = false; approveButton.textContent = 'Confirmar'; }
  }
  return;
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
  const b =
    adminBookings.find(
      booking => booking.id === id
    );

  if (!b) {
    return toast(
      'No se pudo recuperar la reserva.'
    );
  }
const unresolvedParticipants =
  (b.liabilityStatus || [])
    .filter(
      item =>
        ![
          'accepted',
          'accepted_paper',
          'not_participating'
        ].includes(
          item.consent_status
        )
    );

if (unresolvedParticipants.length) {
  const names =
    unresolvedParticipants
      .map(
        item =>
          item.participant_name ||
          'Participante'
      )
      .join(', ');

  alert(
    '⚠️ No se puede marcar como realizada.\n\n' +
    'Falta resolver el consentimiento de:\n' +
    names +
    '\n\n' +
    'Antes debes firmarlo digitalmente, ' +
    'registrarlo en papel, vincular al participante ' +
    'o indicar que finalmente no participó.'
  );

  return;
}
  const hasPass =
    Boolean(b.pass_id) &&
    Number(b.credit_cost || 0) > 0;

  const message =
    hasPass
      ? `¿Marcar esta actividad como realizada?\n\n` +
        `Se descontarán ${Number(
          b.credit_cost
        ).toLocaleString('es-ES')} crédito(s) del bono.`
      : '¿Marcar esta actividad como realizada?\n\n' +
        'Esta reserva no utiliza bono, por lo que no se descontará ningún crédito.';

  if (!confirm(message)) {
    return;
  }

  rpc = 'complete_booking';

  args = {
    p_booking_id: id
  };

  success =
    hasPass
      ? 'Actividad realizada y bono actualizado.'
      : 'Actividad marcada como realizada.';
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
      `Ausencia registrada. Cargo procesado: ${noShowAmount.toFixed(2)} €.`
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
/*
  Permite reutilizar desde el detalle del calendario
  las mismas acciones de Gestión.

  Así no duplicamos la lógica de bonos, Stripe,
  no-show, excepciones e idempotencia.
*/
window.runAdminBookingActionFromCalendar =
  async function (action, bookingId) {
    if (!isAdmin()) {
      return toast(
        'No tienes permisos de administración.'
      );
    }

    /*
      Recargamos la reserva porque la pantalla
      del calendario puede abrirse sin haber
      entrado anteriormente en Gestión.
    */
    await loadAdminBookings('all', 0, bookingId);

    const booking =
      adminBookings.find(
        item => item.id === bookingId
      );

    if (!booking) {
      return toast(
        'No se pudo cargar la reserva.'
      );
    }

    await runAdminAction(
      action,
      bookingId
    );

    /*
      Al terminar volvemos al calendario.
      Si la acción se canceló en un diálogo,
      simplemente regresaremos a la vista del día.
    */
    window.reopenAdminCalendar?.(
      'today'
    );
  };
  /*
   * HÍPICA DE LLÍVIA
   * Acciones de reservas pendientes desde Inicio.
   * Se utilizan las validaciones existentes de runAdminAction.
   */
  window.runAdminBookingActionFromHome = async function(action, bookingId) {
    if (!isAdmin()) {
      return toast('No tienes permisos para gestionar reservas.');
    }

    if (!['confirm', 'confirm-exception', 'reject', 'guarantee-link'].includes(action)) {
      return toast('Acción no permitida desde Inicio.');
    }

    try {
      await loadAdminBookings('all', 0, bookingId);
      const booking = adminBookings.find(item => item.id === bookingId);
      if (!booking) {
        return toast('La reserva ya no está disponible.');
      }
      if ((['confirm', 'reject'].includes(action) && booking.status !== 'pending') || (action === 'confirm-exception' && !['pending', 'pending_guarantee'].includes(booking.status))) {
        return toast('Esta reserva ya no está pendiente de confirmación.');
      }
      if (action === 'guarantee-link' && booking.status !== 'pending_guarantee' && !(booking.status === 'confirmed' && booking.guarantee_waived_for_confirmation === true && !booking.guaranteeCompleted)) {
        return toast('Esta reserva no tiene una garantía pendiente.');
      }

      await runAdminAction(action, bookingId);
    } catch (error) {
      console.error('Error gestionando reserva desde Inicio:', error);
      toast('No se pudo completar la gestión.');
    } finally {
      if (typeof window.renderStaffHomeV2 === 'function') {
        await window.renderStaffHomeV2();
      }
    }
  };

  /*
 * Acceso a los filtros de reservas
 * desde el nuevo inicio del personal.
 */
window.openAdminBookings = function(filter = 'pending') {
  if (!isAdmin()) {
    toast('No tienes permisos para consultar reservas.');
    return;
  }

  const allowedFilters = [
    'pending',
    'confirmed',
    'all'
  ];

  const selectedFilter = allowedFilters.includes(filter)
    ? filter
    : 'pending';

  state.view = 'admin';
  renderAdmin(selectedFilter);
};
  /*
 * Acceso directo al histórico de cobros
 * desde el nuevo inicio del personal.
 */
window.openAdminChargeHistory = function () {
  if (!isAdmin()) {
    toast('No tienes permisos para consultar cobros.');
    return;
  }

  openChargeHistory();
};
  const originalSetView = setView;
  setView = function(v) {
    if (v !== 'admin') return originalSetView(v);
    state.view = 'admin';
    document.querySelectorAll('.bottom-nav button').forEach(x => x.classList.toggle('active', x.dataset.view === v));
    const pageTitle = document.querySelector('#pageTitle');
    if (pageTitle) pageTitle.textContent = 'Gestión';
    return renderAdmin('pending');
  };

  const originalRender = render;
  render = function() {
    if (state.view === 'admin') return renderAdmin('pending');
    return originalRender();
  };

  const timer = setInterval(() => {
    if (state.profile && !adminReady && document.querySelector('.bottom-nav')) {
      adminReady = true;
      installAdminNav();
      clearInterval(timer);
    }
  }, 250);
})();
