(() => {
'use strict';

// Hípica de Llívia | Calendario: grupos visibles, participantes plegados.
// CORRECCIÓN: mostrar únicamente participantes activos.

const LEVELS = {
  none: 'Sin experiencia',
  beginner: 'Iniciación',
  intermediate: 'Intermedio',
  advanced: 'Avanzado'
};

const STATUSES = {
  pending: 'Pendiente',
  pending_guarantee: 'Pendiente de garantía',
  confirmed: 'Confirmada',
  completed: 'Realizada',
  cancelled: 'Cancelada',
  cancelled_late: 'Cancelada fuera de plazo',
  rejected: 'Rechazada',
  no_show: 'No presentado'
};

const escapeHtml = v =>
  String(v ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

const staffAllowed = () =>
  !!state?.profile &&
  ['staff', 'admin'].includes(state.profile.role);

const time = v =>
  new Intl.DateTimeFormat('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Madrid'
  }).format(new Date(v));

const dayKey = v => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Madrid',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    })
    .formatToParts(new Date(v))
    .map(x => [x.type, x.value])
  );

  return `${p.year}-${p.month}-${p.day}`;
};

let enriching = false;
let lastCalendarDate = null;
let returnCalendarDate = null;
let returnCalendarTime = null;
let origin = 'calendar';
let detailGeneration = 0;
let returnClientId = null;

// =====================================
// ESTILOS
// =====================================

const style = document.createElement('style');

style.id = 'calendarDetailsStyles';

style.textContent = `
.calendar-session-summary{
  margin:8px 0;
  padding:10px;
  border:1px solid #edf0ee;
  border-radius:11px;
  background:#fff
}

.calendar-session-metrics{
  display:grid;
  grid-template-columns:repeat(4,minmax(0,1fr));
  gap:5px;
  margin:8px 0
}

.calendar-session-metric{
  min-width:0;
  background:#fff;
  border:1px solid #e5ede7;
  border-radius:8px;
  padding:7px 2px;
  text-align:center;
  font-size:10px;
  overflow-wrap:anywhere;
  line-height:1.25
}

.calendar-session-metric strong{
  display:block;
  font-size:17px;
  color:#214d3d;
  margin-bottom:3px
}

.calendar-session-consent{
  border-radius:9px;
  padding:8px 10px;
  font-size:12px;
  font-weight:750
}

.calendar-session-consent.complete{
  background:#daf6e5;
  color:#176b3a
}

.calendar-session-consent.pending,
.calendar-session-consent.review{
  background:#fff1c7;
  color:#805600
}

.calendar-session-consent.unknown{
  background:#e8edf0;
  color:#46525b
}

.calendar-booking-card{
  margin-top:8px;
  padding:11px;
  border:1px solid var(--line,#e2ebe5);
  border-radius:10px;
  background:#fff
}

.calendar-booking-client{
  font-weight:800;
  font-size:14px
}

.calendar-booking-meta{
  font-size:12px;
  color:var(--muted,#52665b);
  margin-top:5px
}

.calendar-booking-card .calendar-session-consent{
  background:transparent;
  padding:5px 0;
  font-size:11px;
  font-weight:650
}

.calendar-booking-card button{
  width:auto;
  margin:8px 0 0;
  padding:7px 11px;
  font-size:12px
}

.calendar-participant-details{
  margin-top:8px;
  border-top:1px solid #edf0ee;
  padding-top:5px
}

.calendar-participant-details summary{
  cursor:pointer;
  color:#214d3d;
  font-size:12px;
  font-weight:700;
  padding:6px 0
}

.calendar-participant-list{
  margin:6px 0;
  padding-left:18px;
  font-size:12px;
  color:var(--muted,#52665b)
}

.booking-detail-grid{
  display:grid;
  grid-template-columns:repeat(2,minmax(0,1fr));
  gap:12px;
  margin-top:12px
}

#bookingConsentActionsPanel{
  margin:14px 0
}

@media(max-width:600px){
  .booking-detail-grid{
    grid-template-columns:1fr
  }

  .calendar-session-metric{
    font-size:9px
  }
}
`;

document.getElementById(style.id)?.remove();
document.head.appendChild(style);

// =====================================
// RESUMEN DE CONSENTIMIENTOS
// =====================================

function consentSummary(rows, failed, expected) {

  if (
    failed ||
    !Array.isArray(rows) ||
    !rows.length
  ) {
    return {
      status: 'unknown',
      label: 'Consentimientos sin comprobar',
      covered: null,
      effective: expected,
      excluded: 0
    };
  }

  const excluded = rows.filter(
    x => x.consent_status === 'not_participating'
  ).length;

  const effective = Math.max(
    0,
    expected - excluded
  );

  const covered = rows.filter(
    x => [
      'accepted',
      'accepted_paper'
    ].includes(x.consent_status)
  ).length;

  const active = rows.filter(
    x => x.consent_status !== 'not_participating'
  );

  const issue = active.some(
    x => [
      'identity_required',
      'document_not_active'
    ].includes(x.consent_status)
  );

  const incomplete =
    active.length !== effective ||
    covered !== effective;

  return {
    status: issue
      ? 'review'
      : incomplete
        ? 'pending'
        : 'complete',

    label: issue
      ? 'Consentimientos pendientes de revisar'
      : incomplete
        ? 'Consentimientos pendientes'
        : 'Consentimientos completos',

    covered,
    effective,
    excluded
  };
}

// =====================================
// RESUMEN DE GRUPO
// =====================================

function groupSummary(
  booking,
  participants,
  rows,
  failed
) {

  const listed = participants.filter(
    x => x.booking_id === booking.booking_id
  );

  const expected = Math.max(
    listed.length,
    Number(booking.participant_count || 1)
  );

  const c = consentSummary(
    rows,
    failed,
    expected
  );

  const minorCount = listed.filter(
    x => x.is_minor
  ).length;

  const excludedMinors = (rows || []).filter(
    x =>
      x.consent_status === 'not_participating' &&
      x.is_minor
  ).length;

  const minors =
    failed ||
    !listed.length ||
    listed.length < expected ||
    c.covered === null
      ? null
      : Math.max(
          0,
          minorCount - excludedMinors
        );

  return {
    ...c,
    booking,
    participants: listed,
    minors
  };
}

// =====================================
// ENRIQUECER CALENDARIO
// =====================================

async function enrichCalendar() {

  if (!staffAllowed() || enriching) {
    return;
  }

  const slots = [
    ...content.querySelectorAll('.calendar-slot')
  ].filter(
    s => !s.dataset.bookingDetailsLoaded
  );

  if (!slots.length) {
    return;
  }

  enriching = true;

  try {

    for (const slot of slots) {

      if (!slot.isConnected) {
        continue;
      }

      const control = slot.querySelector(
        '[data-slot-close], [data-slot-open]'
      );

      const date =
        control?.dataset.date ||
        slot.closest('[data-calendar-date]')
          ?.dataset.calendarDate;

      const hour =
        control?.dataset.time ||
        slot.querySelector('.calendar-slot-time')
          ?.textContent?.trim();

      const serviceName = slot.querySelector(
        '.calendar-entry > div:nth-child(2) .row strong'
      )?.textContent?.trim();

      if (
        !date ||
        !hour ||
        !serviceName
      ) {
        slot.dataset.bookingDetailsLoaded = '1';
        continue;
      }

      const host = slot.querySelector(
        '.calendar-entry > div:nth-child(2)'
      );

      if (!host) {
        slot.dataset.bookingDetailsLoaded = '1';
        continue;
      }

      // Ventana UTC amplia.
      // Después se comprueba fecha/hora Madrid.

      const start = new Date(
        `${date}T00:00:00Z`
      );

      const end = new Date(
        start.getTime() + 86400000
      );

      const { data, error } = await db
        .from('booking_schedule')
        .select('*')
        .in('status', [
          'pending',
          'confirmed'
        ])
        .eq('service_name', serviceName)
        .gte(
          'starts_at',
          new Date(
            start.getTime() - 86400000
          ).toISOString()
        )
        .lt(
          'starts_at',
          new Date(
            end.getTime() + 86400000
          ).toISOString()
        )
        .order('starts_at');

      if (error) {
        throw error;
      }

      const bookings = (data || []).filter(
        b =>
          dayKey(b.starts_at) === date &&
          time(b.starts_at) === hour
      );

      if (!bookings.length) {
        slot.dataset.bookingDetailsLoaded = '1';
        continue;
      }

      const ids = [
        ...new Set(
          bookings
            .map(b => b.booking_id)
            .filter(Boolean)
        )
      ];

      // =================================
      // CORRECCIÓN 1
      // SOLO PARTICIPANTES ACTIVOS
      // =================================

      const [
        pResult,
        ...consentResults
      ] = await Promise.all([

        db
          .from('booking_participants')
          .select(
            'booking_id,full_name,is_minor,age,rider_level'
          )
          .in('booking_id', ids)
          .is('removed_at', null),

        ...ids.map(
          id => db.rpc(
            'get_booking_liability_status',
            {
              p_booking_id: id
            }
          )
        )
      ]);

      const guaranteeResults =
        await Promise.all(
          ids.map(
            id => db.rpc(
              'admin_get_booking_payment_guarantee',
              {
                p_booking_id: id
              }
            )
          )
        );

      const byGuarantee = Object.fromEntries(
        ids.map(
          (id, i) => [
            id,
            guaranteeResults[i]
          ]
        )
      );

      if (pResult.error) {
        throw pResult.error;
      }

      const byConsent = Object.fromEntries(
        ids.map(
          (id, i) => [
            id,
            consentResults[i]
          ]
        )
      );

      const groups = bookings.map(b => {

        const g = groupSummary(
          b,
          pResult.data || [],
          byConsent[b.booking_id]?.data || [],
          !!byConsent[b.booking_id]?.error
        );

        const result =
          byGuarantee[b.booking_id];

        const guarantee =
          Array.isArray(result?.data)
            ? result.data[0]
            : result?.data;

        g.visibleStatus =
          b.status === 'confirmed' &&
          !result?.error &&
          guarantee?.id
            ? 'Confirmada con garantía'
            : (
                STATUSES[b.status] ||
                b.status
              );

        return g;
      });

      const total = groups.reduce(
        (n, g) => n + g.effective,
        0
      );

      const coveredKnown = groups.every(
        g => g.covered !== null
      );

      const covered = coveredKnown
        ? groups.reduce(
            (n, g) => n + g.covered,
            0
          )
        : null;

      const minorsKnown = groups.every(
        g => g.minors !== null
      );

      const minors = minorsKnown
        ? groups.reduce(
            (n, g) => n + g.minors,
            0
          )
        : null;

      const status = groups.some(
        g => g.status === 'unknown'
      )
        ? 'unknown'
        : groups.some(
            g => g.status === 'review'
          )
          ? 'review'
          : groups.some(
              g => g.status === 'pending'
            )
            ? 'pending'
            : 'complete';

      const label = {
        unknown: 'Consentimientos sin comprobar',
        review: 'Consentimientos pendientes de revisar',
        pending: 'Consentimientos pendientes',
        complete: 'Consentimientos completos'
      }[status];

      const list = document.createElement('div');

      list.className =
        'calendar-session-summary';

      list.innerHTML = `
        <div class="calendar-session-metrics">

          <div class="calendar-session-metric">
            <strong>${total}</strong>
            Participantes
          </div>

          <div class="calendar-session-metric">
            <strong>${groups.length}</strong>
            Grupos
          </div>

          <div class="calendar-session-metric">
            <strong>
              ${minors === null ? '—' : minors}
            </strong>
            Menores
          </div>

          <div class="calendar-session-metric">
            <strong>
              ${
                covered === null
                  ? '—'
                  : `${covered}/${total}`
              }
            </strong>
            Firmas
          </div>

        </div>

        <div class="calendar-session-consent ${status}">
          ${
            status === 'complete'
              ? '🟢'
              : status === 'unknown'
                ? '⚪'
                : '🟠'
          }
          ${escapeHtml(label)}
        </div>

        ${groups.map(g => `
          <article class="calendar-booking-card">

            <div class="calendar-booking-client">
              ${
                escapeHtml(
                  g.booking.client_name || 'Cliente'
                )
              }
            </div>

            <div class="calendar-booking-meta">
              ${g.effective} participante(s) ·
              ${
                g.minors === null
                  ? 'Menores sin comprobar'
                  : `${g.minors} menor(es)`
              }
              · ${escapeHtml(g.visibleStatus)}
            </div>

            <div class="calendar-session-consent ${g.status}">
              ${escapeHtml(g.label)}
              ${
                g.covered === null
                  ? ''
                  : ` · ${g.covered}/${g.effective}`
              }
            </div>

            ${
              g.participants.length
                ? `
                  <details class="calendar-participant-details">

                    <summary>
                      Ver participantes
                      (${g.participants.length})
                    </summary>

                    <ul class="calendar-participant-list">
                      ${g.participants.map(p => `
                        <li>
                          ${
                            escapeHtml(
                              p.full_name || 'Participante'
                            )
                          }
                          ·
                          ${
                            escapeHtml(
                              LEVELS[p.rider_level] ||
                              p.rider_level ||
                              'Nivel no informado'
                            )
                          }

                          ${
                            p.is_minor
                              ? ` · Menor${
                                  p.age
                                    ? ` · ${Number(p.age)} años`
                                    : ''
                                }`
                              : ''
                          }
                        </li>
                      `).join('')}
                    </ul>

                  </details>
                `
                : ''
            }

            <button
              class="ghost"
              type="button"
              data-calendar-booking-detail="${
                escapeHtml(
                  g.booking.booking_id || ''
                )
              }"
            >
              Ver reserva
            </button>

          </article>
        `).join('')}
      `;

      if (!slot.isConnected) {
        continue;
      }

      host.querySelectorAll(
        ':scope > .calendar-booking-item'
      ).forEach(
        x => x.style.display = 'none'
      );

      const occupancy = host.querySelector(
        ':scope > .notice'
      );

      if (occupancy) {
        occupancy.style.display = 'none';
      }

      host.querySelector(
        '.calendar-slot-actions'
      )?.insertAdjacentElement(
        'beforebegin',
        list
      ) || host.appendChild(list);

      slot.dataset.bookingDetailsLoaded = '1';
    }

    content.querySelectorAll(
      '[data-calendar-booking-detail]'
    ).forEach(button => {

      if (button.dataset.bound === '1') {
        return;
      }

      button.dataset.bound = '1';

      button.onclick = () => {

        origin = 'calendar';

        lastCalendarDate =
          button.closest('[data-calendar-date]')
            ?.dataset.calendarDate ||
          lastCalendarDate;

        openBookingDetail(
          button.dataset.calendarBookingDetail
        );
      };
    });

  } catch (error) {

    console.error(
      'Error enriqueciendo calendario:',
      error
    );

  } finally {

    enriching = false;
  }
}

// =====================================
// RESUMEN DE PARTICIPANTES
// =====================================

function participantSummary(
  booking,
  participants
) {

  const total = Number(
    booking.participant_count ||
    participants.length ||
    1
  );

  const minors = participants.filter(
    x => x.is_minor
  );

  if (!minors.length) {
    return `${total} participante${
      total === 1 ? '' : 's'
    }`;
  }

  const adults = Math.max(
    0,
    total - minors.length
  );

  return `${total} participantes (${
    [
      adults
        ? `${adults} adulto${
            adults === 1 ? '' : 's'
          }`
        : null,

      ...minors.map(
        x => x.age
          ? `${Number(x.age)} años`
          : 'menor'
      )
    ]
    .filter(Boolean)
    .join(', ')
  })`;
}

// =====================================
// ACCESOS AL DETALLE
// =====================================

window.openBookingDetailFromHome =
  async bookingId => {

    origin = 'home';

    return openBookingDetail(
      bookingId
    );
  };

window.openCalendarBookingDetail =
  bookingId => {

    origin = 'calendar';
    returnClientId = null;

    return openBookingDetail(
      bookingId
    );
  };

// Reutilizar visor desde ficha de cliente.

window.openBookingDetailFromClientHistory =
  (bookingId, clientId) => {

    if (
      !staffAllowed() ||
      !bookingId ||
      !clientId
    ) {
      return;
    }

    origin = 'client_history';
    returnClientId = clientId;

    return openBookingDetail(
      bookingId
    );
  };

// =====================================
// ABRIR DETALLE DE RESERVA
// =====================================

async function openBookingDetail(
  bookingId
) {

  if (!staffAllowed()) {
    return;
  }

  const generation = ++detailGeneration;

  returnCalendarDate =
    lastCalendarDate;

  const source = document.querySelector(
    `[data-calendar-booking-detail="${
      CSS.escape(String(bookingId))
    }"]`
  );

  returnCalendarTime =
    source?.closest('.calendar-slot')
      ?.querySelector('.calendar-slot-time')
      ?.textContent?.trim() ||
    null;

  content.innerHTML = `
    <div class="card muted">
      Cargando reserva…
    </div>
  `;

  // =================================
  // CORRECCIÓN 2
  // DETALLE SOLO PARTICIPANTES ACTIVOS
  // =================================

  const [
    bRes,
    pRes,
    rRes,
    gRes
  ] = await Promise.all([

    db
      .from('booking_schedule')
      .select('*')
      .eq('booking_id', bookingId)
      .single(),

    db
      .from('booking_participants')
      .select('*')
      .eq('booking_id', bookingId)
      .is('removed_at', null)
      .order('created_at'),

    db
      .from('bookings')
      .select(
        'id,pass_id,credit_cost,status'
      )
      .eq('id', bookingId)
      .single(),

    db.rpc(
      'admin_get_booking_payment_guarantee',
      {
        p_booking_id: bookingId
      }
    )
  ]);

  if (generation !== detailGeneration) {
    return;
  }

  if (
    [bRes, pRes, rRes, gRes]
      .some(r => r.error)
  ) {

    console.error(
      'Error detalle:',
      bRes.error,
      pRes.error,
      rRes.error,
      gRes.error
    );

    content.innerHTML = `
      <button
        id="bookingDetailBackError"
        class="ghost"
        type="button"
      >
        ← Volver
      </button>

      <div class="card error">
        No se pudo cargar el detalle de la reserva.
      </div>
    `;

    document.getElementById(
      'bookingDetailBackError'
    ).onclick = returnToCalendar;

    return;
  }

  const b = bRes.data;

  // Únicamente participantes activos.
  const participants = pRes.data || [];

  const raw = rRes.data;

  const guarantee =
    Array.isArray(gRes.data)
      ? gRes.data[0] || null
      : gRes.data || null;

  if (
    origin === 'client_history' &&
    b.client_id !== returnClientId
  ) {

    content.innerHTML = `
      <button
        id="bookingDetailBackError"
        class="ghost"
        type="button"
      >
        ← Volver
      </button>

      <div class="card error">
        Esta reserva no pertenece a la ficha del cliente.
      </div>
    `;

    document.getElementById(
      'bookingDetailBackError'
    ).onclick = returnToCalendar;

    return;
  }

  const hasPass =
    !!raw?.pass_id &&
    Number(raw.credit_cost || 0) > 0;

  const stripe =
    !!guarantee?.id &&
    !hasPass;

  const visibleStatus =
    b.status === 'confirmed' &&
    stripe
      ? 'Confirmada con garantía'
      : STATUSES[b.status] || b.status;

  const money = n =>
    Number(n || 0).toLocaleString(
      'es-ES',
      {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }
    );

  const payment = hasPass
    ? `🎟️ Bono · ${
        Number(raw.credit_cost || 0)
          .toLocaleString('es-ES')
      } crédito(s)`
    : stripe
      ? '💳 Tarjeta registrada como garantía'
      : '💶 Sin bono / pago en Hípica';

  // =================================
  // RENDERIZAR DETALLE
  // =================================

  content.innerHTML = `

    <button
      id="bookingDetailBack"
      class="ghost"
      type="button"
    >
      ← Volver
    </button>

    <div
      data-current-booking-id="${
        escapeHtml(b.booking_id)
      }"
      hidden
    ></div>

    <h2>Detalle de reserva</h2>

    <section class="card">

      <div class="row">

        <div>

          <h3>
            ${
              escapeHtml(
                b.service_name || 'Actividad'
              )
            }
          </h3>

          <div class="muted">
            ${
              new Date(
                b.starts_at
              ).toLocaleDateString(
                'es-ES',
                {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                  timeZone: 'Europe/Madrid'
                }
              )
            }
            ·
            ${time(b.starts_at)}
            –
            ${time(b.ends_at)}
          </div>

        </div>

        <span class="status ${
          escapeHtml(b.status)
        }">
          ${escapeHtml(visibleStatus)}
        </span>

      </div>

      <div class="booking-detail-grid">

        <div>
          <strong>Cliente</strong>
          <div>
            ${
              escapeHtml(
                b.client_name || 'No informado'
              )
            }
          </div>
        </div>

        <div>
          <strong>Teléfono</strong>
          <div>
            ${
              escapeHtml(
                b.client_phone ||
                b.contact_phone ||
                'No informado'
              )
            }
          </div>
        </div>

        <div>
          <strong>Participantes</strong>
          <div>
            ${
              escapeHtml(
                participantSummary(
                  b,
                  participants
                )
              )
            }
          </div>
        </div>

        <div>
          <strong>Origen</strong>
          <div>
            ${
              escapeHtml(
                b.booking_source ||
                'No informado'
              )
            }
          </div>
        </div>

        <div>
          <strong>Duración</strong>
          <div>
            ${Number(b.duration_minutes || 0)} min
          </div>
        </div>

        ${
          stripe
            ? `
              <div>
                <strong>
                  Política de garantía
                </strong>

                <div>
                  Cancelación ≤6 h:
                  ${
                    money(
                      guarantee.late_cancel_amount
                    )
                  } €
                  ·
                  No presentado:
                  ${
                    money(
                      guarantee.no_show_amount
                    )
                  } €
                </div>
              </div>
            `
            : ''
        }

        <div>
          <strong>Modalidad</strong>
          <div>${payment}</div>
        </div>

      </div>

      ${
        b.customer_notes
          ? `
            <h3>Observaciones</h3>
            <p>
              ${escapeHtml(b.customer_notes)}
            </p>
          `
          : ''
      }

    </section>

    <section
      id="bookingConsentActionsPanel"
      class="card"
      aria-live="polite"
    >

      <h3>📄 Consentimientos</h3>

      <p class="muted">
        Cargando consentimientos…
      </p>

    </section>

    <h2>Participantes</h2>

    ${
      participants.length

        ? participants.map(
            (p, i) => `

              <article class="card">

                <h3>
                  ${i + 1}.
                  ${
                    escapeHtml(
                      p.full_name ||
                      'Participante'
                    )
                  }
                </h3>

                <div class="booking-detail-grid">

                  <div>
                    <strong>Nivel</strong>

                    <div>
                      ${
                        escapeHtml(
                          LEVELS[p.rider_level] ||
                          p.rider_level ||
                          'No informado'
                        )
                      }
                    </div>
                  </div>

                  <div>
                    <strong>Menor</strong>

                    <div>
                      ${
                        p.is_minor
                          ? `Sí${
                              p.age
                                ? ` · ${
                                    Number(p.age)
                                  } años`
                                : ''
                            }`
                          : 'No'
                      }
                    </div>
                  </div>

                </div>

                ${
                  p.notes
                    ? `
                      <p class="muted">
                        ${escapeHtml(p.notes)}
                      </p>
                    `
                    : ''
                }

              </article>

            `
          ).join('')

        : `
          <div class="card muted">
            No hay detalle individual de participantes.
          </div>
        `
    }
  `;

  document.getElementById(
    'bookingDetailBack'
  ).onclick = returnToCalendar;

  // =================================
  // CONSENTIMIENTOS
  // =================================

  if (
    typeof window.installBookingConsentActions ===
    'function'
  ) {

    await window.installBookingConsentActions(
      bookingId,
      async () =>
        openBookingDetail(bookingId)
    );

  } else {

    document.getElementById(
      'bookingConsentActionsPanel'
    ).innerHTML = `

      <h3>📄 Consentimientos</h3>

      <p class="error">
        No se ha cargado el módulo de consentimientos.
      </p>
    `;
  }
}

// =====================================
// VOLVER A LA FRANJA
// =====================================

function scrollBackToSlot() {

  if (!returnCalendarTime) {
    return;
  }

  let attempts = 0;

  const run = () => {

    attempts++;

    const slot = [
      ...content.querySelectorAll(
        '.calendar-slot'
      )
    ].find(
      x =>
        x.querySelector(
          '.calendar-slot-time'
        )?.textContent?.trim() ===
        returnCalendarTime
    );

    if (slot) {

      slot.scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      });

      slot.style.boxShadow =
        '0 0 0 3px rgba(23,107,58,.22)';

      setTimeout(
        () => slot.style.boxShadow = '',
        1600
      );

    } else if (attempts < 12) {

      setTimeout(
        run,
        100
      );
    }
  };

  setTimeout(
    run,
    80
  );
}

// =====================================
// VOLVER AL CALENDARIO
// =====================================

function returnToCalendar() {

  ++detailGeneration;

  if (origin === 'client_history') {

    const clientId = returnClientId;

    origin = 'calendar';
    returnClientId = null;

    if (
      clientId &&
      typeof window.openAdminClient ===
      'function'
    ) {

      window.openAdminClient(
        clientId
      );

      return;
    }

    setView('admin');
    return;
  }

  if (origin === 'home') {

    origin = 'calendar';

    for (
      const name of [
        'openSharedHomeV3',
        'openStaffHome',
        'renderStaffHomeV2'
      ]
    ) {

      if (
        typeof window[name] ===
        'function'
      ) {

        window[name]();
        return;
      }
    }
  }

  if (
    typeof window.openAdminCalendarAtDate ===
      'function' &&
    returnCalendarDate
  ) {

    Promise.resolve(
      window.openAdminCalendarAtDate(
        returnCalendarDate,
        'today'
      )
    ).then(scrollBackToSlot);

    return;
  }

  if (
    typeof window.reopenAdminCalendar ===
    'function'
  ) {

    Promise.resolve(
      window.reopenAdminCalendar(
        'today'
      )
    ).then(scrollBackToSlot);

    return;
  }

  setView('admin');
}

// =====================================
// OBSERVADOR DEL CALENDARIO
// =====================================

const observer = new MutationObserver(
  () => setTimeout(
    enrichCalendar,
    0
  )
);

observer.observe(
  content,
  {
    childList: true,
    subtree: true
  }
);

const timer = setInterval(
  () => {

    if (state?.profile) {

      enrichCalendar();

      clearInterval(timer);
    }

  },
  250
);

})();
