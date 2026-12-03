(() => {
  const LEVEL_LABELS = {
    none: 'Sin experiencia',
    beginner: 'Iniciación',
    intermediate: 'Intermedio',
    advanced: 'Avanzado'
  };

  const STATUS_LABELS = {
    pending: 'Pendiente',
    confirmed: 'Confirmada',
    completed: 'Realizada',
    cancelled: 'Cancelada',
    cancelled_late: 'Cancelada fuera de plazo',
    rejected: 'Rechazada',
    no_show: 'No presentado'
  };

  const isStaff = () =>
    state.profile && ['staff', 'admin'].includes(state.profile.role);

  const hhmm = value =>
    new Intl.DateTimeFormat('es-ES', {
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(value));

  let enriching = false;
  let lastCalendarDate = null;
  let returnCalendarDate = null;
  let returnCalendarMode = 'today';
  let returnCalendarTime = null;

  function installStyles() {
    if (document.querySelector('#calendarDetailsStyles')) return;

    const style = document.createElement('style');
    style.id = 'calendarDetailsStyles';
    style.textContent = `
      .calendar-booking-list{margin-top:10px}
      .calendar-session-summary{margin:10px 0 12px;padding:12px 14px;border-radius:11px;background:#eaf4ef;border-left:4px solid var(--green);font-weight:850;color:var(--text)}
      .calendar-status-pill{font-size:11px;font-weight:850;border-radius:99px;padding:4px 8px;background:#e6f0eb;color:var(--green);white-space:nowrap}
      .calendar-booking-card{
        margin-top:8px;
        padding:12px;
        border:1px solid var(--line);
        border-radius:12px;
        background:#fff;
      }
      .calendar-booking-client{
        font-size:15px;
        font-weight:850;
        color:var(--text);
      }
      .calendar-booking-meta{
        margin-top:3px;
        color:var(--muted);
        font-size:13px;
      }
      .calendar-participant-list{
        margin:8px 0 0;
        padding-left:18px;
        color:var(--muted);
        font-size:13px;
      }
      .calendar-participant-list li{margin:4px 0}
      .calendar-booking-card button{margin-top:9px;padding:7px 10px;font-size:12px}
      .booking-detail-grid{
        display:grid;
        grid-template-columns:repeat(2,minmax(0,1fr));
        gap:12px;
        margin-top:12px;
      }
      @media(max-width:600px){.booking-detail-grid{grid-template-columns:1fr}}
    `;

    document.head.appendChild(style);
  }

  async function loadParticipants(bookingIds) {
    if (!bookingIds.length) return [];

    const result = await db
      .from('booking_participants')
      .select('*')
      .in('booking_id', bookingIds)
      .order('created_at');

    if (result.error) throw result.error;
    return result.data || [];
  }

  async function enrichCalendar() {
    if (!isStaff() || enriching) return;

    const slots = [...content.querySelectorAll('.calendar-slot')]
      .filter(slot => !slot.dataset.bookingDetailsLoaded);

    if (!slots.length) return;

    enriching = true;

    try {
      for (const slot of slots) {
        const control = slot.querySelector('[data-slot-close], [data-slot-open]');
        const date = control?.dataset.date;
        const time = control?.dataset.time || slot.querySelector('.calendar-slot-time')?.textContent?.trim();
        const serviceName = slot.querySelector('.calendar-entry > div:nth-child(2) .row strong')?.textContent?.trim();

        if (!date || !time || !serviceName) {
          slot.dataset.bookingDetailsLoaded = '1';
          continue;
        }

        lastCalendarDate = date;
        const dayStart = new Date(`${date}T00:00:00`).toISOString();
        const dayEnd = new Date(`${date}T23:59:59`).toISOString();

        const bookingResult = await db
          .from('booking_schedule')
          .select('*')
          .in('status', ['pending', 'confirmed'])
          .eq('service_name', serviceName)
          .gte('starts_at', dayStart)
          .lte('starts_at', dayEnd)
          .order('starts_at');

        if (bookingResult.error) throw bookingResult.error;

        const matching = (bookingResult.data || []).filter(
          booking => hhmm(booking.starts_at) === time
        );

        if (!matching.length) {
          slot.dataset.bookingDetailsLoaded = '1';
          continue;
        }

        const bookingIds = matching.map(x => x.booking_id).filter(Boolean);
        const participants = await loadParticipants(bookingIds);

        const host = slot.querySelector('.calendar-entry > div:nth-child(2)');
        if (!host) continue;

        // Oculta las líneas genéricas anteriores para evitar duplicidad visual.
        host.querySelectorAll(':scope > .calendar-details').forEach(line => {
          const text = line.textContent || '';
          if (text.includes('participante(s)') && text.includes(serviceName)) {
            line.style.display = 'none';
          }
        });

        const list = document.createElement('div');
        list.className = 'calendar-booking-list';

        list.innerHTML = matching.map(booking => {
          const bookingParticipants = participants.filter(
            person => person.booking_id === booking.booking_id
          );

          const participantHtml = bookingParticipants.length
            ? bookingParticipants.map(person => `
                <li>
                  <strong>${esc(person.full_name || 'Participante')}</strong>
                  · ${esc(LEVEL_LABELS[person.rider_level] || person.rider_level || 'Nivel no informado')}
                  ${person.is_minor && person.age ? ` · ${Number(person.age)} años` : ''}
                </li>
              `).join('')
            : `<li>${Number(booking.participant_count || 1)} participante(s), sin detalle individual</li>`;

          return `
            <article class="calendar-booking-card">
              <div class="row">
                <div>
                  <div class="row" style="justify-content:flex-start;gap:8px">
                    <div class="calendar-booking-client">${esc(booking.client_name || 'Cliente sin nombre')}</div>
                    <span class="calendar-status-pill">${esc(STATUS_LABELS[booking.status] || booking.status)}</span>
                  </div>
                </div>
              </div>
              <ul class="calendar-participant-list">${participantHtml}</ul>
              <button
                class="ghost"
                type="button"
                data-calendar-booking-detail="${booking.booking_id}">
                Ver reserva
              </button>
            </article>
          `;
        }).join('');

        const allParticipants = matching.flatMap(booking =>
          participants.filter(person => person.booking_id === booking.booking_id)
        );
        const totalParticipants = matching.reduce(
          (sum, booking) => sum + Number(booking.participant_count || 0),
          0
        );
        const minors = allParticipants.filter(person => person.is_minor);
        const adults = Math.max(0, totalParticipants - minors.length);
        const composition = minors.length
          ? ` (${[
              adults > 0 ? `${adults} adulto${adults === 1 ? '' : 's'}` : null,
              ...minors.map(person => person.age ? `${Number(person.age)} años` : 'menor')
            ].filter(Boolean).join(', ')})`
          : '';

        const summary = document.createElement('div');
        summary.className = 'calendar-session-summary';
        summary.innerHTML = `Ocupación: ${totalParticipants}/6 · ${totalParticipants} participante${totalParticipants === 1 ? '' : 's'}${composition}`;

        const occupancy = host.querySelector('.notice');
        if (occupancy) {
          occupancy.style.display = 'none';
          occupancy.insertAdjacentElement('beforebegin', list);
          list.insertAdjacentElement('beforebegin', summary);
        } else {
          host.appendChild(summary);
          host.appendChild(list);
        }

        slot.dataset.bookingDetailsLoaded = '1';
      }

      content.querySelectorAll('[data-calendar-booking-detail]').forEach(button => {
        if (button.dataset.bound === '1') return;
        button.dataset.bound = '1';
        button.onclick = () => {   bookingDetailOrigin = 'calendar';    openBookingDetail(     button.dataset.calendarBookingDetail   ); };
      });
    } catch (error) {
      console.error('Error enriqueciendo el calendario:', error);
    } finally {
      enriching = false;
    }
  }

  function participantSummary(booking, participants) {
    const total = Number(booking.participant_count || participants.length || 1);
    const minors = (participants || []).filter(p => p.is_minor);
    if (!minors.length) return `${total} participante${total === 1 ? '' : 's'}`;
    const adults = Math.max(0, total - minors.length);
    const parts = [];
    if (adults > 0) parts.push(`${adults} adulto${adults === 1 ? '' : 's'}`);
    minors.forEach(p => parts.push(p.age ? `${Number(p.age)} años` : 'menor'));
    return `${total} participantes (${parts.join(', ')})`;
  }
/*
 * Origen del detalle de reserva.
 *
 * calendar = calendario
 * home = Dashboard V3
 */
let bookingDetailOrigin = 'calendar';

window.openBookingDetailFromHome =
  async function (bookingId) {
    bookingDetailOrigin = 'home';

    await openBookingDetail(bookingId);
  };
 async function openBookingDetail(bookingId) {
  returnCalendarDate = lastCalendarDate;

  returnCalendarMode =
    document.querySelector(
      '[data-calendar-mode].secondary'
    )?.dataset.calendarMode || 'today';

  const sourceButton = document.querySelector(
    `[data-calendar-booking-detail="${bookingId}"]`
  );

  const sourceSlot = sourceButton?.closest(
    '.calendar-slot'
  );

  returnCalendarTime =
    sourceSlot
      ?.querySelector('.calendar-slot-time')
      ?.textContent
      ?.trim() || null;

  content.innerHTML =
    '<div class="card muted">Cargando reserva…</div>';

const [
  bookingResult,
  participantsResult,
  rawBookingResult,
  guaranteeResult,
  liabilityResult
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
  ,

db.rpc(
  'get_booking_liability_status',
  {
    p_booking_id: bookingId
  }
)

]);

 if (
  bookingResult.error ||
  participantsResult.error ||
  rawBookingResult.error ||
  guaranteeResult.error ||
  liabilityResult.error
) {

    console.error(
      'Detalle booking_schedule:',
      bookingResult.error
    );

    console.error(
      'Detalle booking_participants:',
      participantsResult.error
    );
console.error(
  'Detalle bookings:',
  rawBookingResult.error
);

console.error(
  'Detalle garantía:',
  guaranteeResult.error
);
   console.error(
  'Detalle consentimientos:',
  liabilityResult.error
);
    content.innerHTML = `
      <button
        id="bookingDetailBackError"
        class="ghost"
        type="button">
        ← Volver al calendario
      </button>

      <div class="card error">
        No se pudo cargar el detalle de la reserva.
      </div>
    `;

    $('#bookingDetailBackError').onclick =
      returnToCalendar;

    return;
  }

  const booking = bookingResult.data;

  const participants =
    participantsResult.data || [];
const rawBooking =
  rawBookingResult.data;

const guarantee =
  guaranteeResult.data?.[0] || null;
const liabilityStatus =
  liabilityResult.data || [];

const acceptedConsents =
  liabilityStatus.filter(
    item =>
      item.consent_status ===
      'accepted'
  ).length;

const totalConsents =
  liabilityStatus.length;

const consentStatusLabels = {
  accepted:
    '✅ Firmado',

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
        class="card"
        style="
          margin-top:12px;
          border-left:5px solid ${
            acceptedConsents ===
            totalConsents
              ? '#176b3a'
              : '#755817'
          };
        "
      >
        <h3>
          🐴 Consentimientos ·
          ${acceptedConsents}/${totalConsents}
          completos
        </h3>

        ${liabilityStatus
          .map(item => `
            <div
              style="
                padding:9px 0;
                border-top:1px solid var(--line);
              "
            >
              <strong>
                ${esc(
                  item.participant_name ||
                  'Participante'
                )}
              </strong>

              <div style="margin-top:4px">
                ${
                  consentStatusLabels[
                    item.consent_status
                  ] ||
                  esc(
                    item.consent_status
                  )
                }
              </div>

              <div
                class="muted"
                style="
                  font-size:12px;
                  margin-top:4px;
                "
              >
                ${
                  item.is_minor
                    ? 'Documento para menor'
                    : 'Documento para adulto'
                }

                ${
                  item.document_version
                    ? ` · Versión ${esc(
                        item.document_version
                      )}`
                    : ''
                }
              </div>

              ${
                item.accepted_at
                  ? `
                    <div
                      class="muted"
                      style="
                        font-size:12px;
                        margin-top:4px;
                      "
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
                item.signer_name &&
                item.is_minor
                  ? `
                    <div
                      class="muted"
                      style="
                        font-size:12px;
                        margin-top:3px;
                      "
                    >
                      Adulto que autoriza:
                      ${esc(
                        item.signer_name
                      )}
                    </div>
                  `
                  : ''
              }
            </div>
          `)
          .join('')}
      </section>
    `
    : '';
const hasPass =
  Boolean(rawBooking?.pass_id) &&
  Number(
    rawBooking?.credit_cost || 0
  ) > 0;

const hasStripeGuarantee =
  Boolean(guarantee?.id) &&
  !hasPass;

let paymentModeHtml;

if (hasPass) {
  paymentModeHtml = `
    🎟️ Bono
    · ${Number(
      rawBooking.credit_cost || 0
    ).toLocaleString(
      'es-ES'
    )} crédito(s)
  `;
} else if (hasStripeGuarantee) {
  paymentModeHtml = `
    💳 Tarjeta registrada como garantía
  `;
} else {
  paymentModeHtml = `
    💶 Sin bono / pago en Hípica
  `;
}
  content.innerHTML = `

    <button
      id="bookingDetailBack"
      class="ghost"
      type="button">
      ← Volver al calendario
    </button>

    <div
      data-current-booking-id="${booking.booking_id}"
      hidden>
    </div>

    <h2>Detalle de reserva</h2>

    <section class="card">

      <div class="row">

        <div>

          <h3>
            ${esc(
              booking.service_name ||
              'Actividad'
            )}
          </h3>

          <div class="muted">

            ${
              new Date(
                booking.starts_at
              ).toLocaleDateString(
                'es-ES',
                {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric'
                }
              )
            }

            ·
            ${hhmm(booking.starts_at)}
            –
            ${hhmm(booking.ends_at)}

          </div>

        </div>

        <span
          class="status ${booking.status}">

          ${esc(
            STATUS_LABELS[
              booking.status
            ] || booking.status
          )}

        </span>

      </div>

      <div class="booking-detail-grid">

        <div>
          <strong>Cliente</strong>

          <div>
            ${esc(
              booking.client_name ||
              'No informado'
            )}
          </div>
        </div>

        <div>
          <strong>Teléfono</strong>

          <div>
            ${esc(
              booking.client_phone ||
              booking.contact_phone ||
              'No informado'
            )}
          </div>
        </div>

        <div>
          <strong>Participantes</strong>

          <div>
            ${esc(
              participantSummary(
                booking,
                participants
              )
            )}
          </div>
        </div>

        <div>
          <strong>Origen</strong>

          <div>
            ${esc(
              booking.booking_source ||
              'No informado'
            )}
          </div>
        </div>

        <div>
          <strong>Duración</strong>

          <div>
            ${
              Number(
                booking.duration_minutes ||
                0
              )
            } min
          </div>
        </div>
        ${
  hasStripeGuarantee
    ? `
      <div>
        <strong>Política de garantía</strong>

        <div>
          Cancelación ≤6 h:
          ${Number(
            guarantee.late_cancel_amount || 0
          ).toLocaleString(
            'es-ES',
            {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2
            }
          )} €

          · No presentado:
          ${Number(
            guarantee.no_show_amount || 0
          ).toLocaleString(
            'es-ES',
            {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2
            }
          )} €
        </div>
      </div>
    `
    : ''
}
<div>
  <strong>Modalidad</strong>

  <div>
    ${paymentModeHtml}
  </div>
</div>
      </div>

      ${
        booking.customer_notes
          ? `
            <h3>Observaciones</h3>

            <p>
              ${esc(
                booking.customer_notes
              )}
            </p>
          `
          : ''
      }

    </section>
${liabilityHtml}
    <h2>Participantes</h2>

    ${
      participants
        .map(
          (person, index) => `

            <article class="card">

              <h3>
                ${index + 1}.
                ${esc(
                  person.full_name ||
                  'Participante'
                )}
              </h3>

              <div
                class="booking-detail-grid">

                <div>

                  <strong>Nivel</strong>

                  <div>
                    ${esc(
                      LEVEL_LABELS[
                        person.rider_level
                      ] ||
                      person.rider_level ||
                      'No informado'
                    )}
                  </div>

                </div>

                <div>

                  <strong>Menor</strong>

                  <div>
                    ${
                      person.is_minor
                        ? `Sí${
                            person.age
                              ? ` · ${
                                  Number(
                                    person.age
                                  )
                                } años`
                              : ''
                          }`
                        : 'No'
                    }
                  </div>

                </div>

              </div>

              ${
                person.notes
                  ? `
                    <p class="muted">
                      ${esc(
                        person.notes
                      )}
                    </p>
                  `
                  : ''
              }

            </article>
          `
        )
        .join('') ||

      `
        <div class="card muted">
          No hay detalle individual
          de participantes.
        </div>
      `
    }

  `;

$('#bookingDetailBack').onclick =
  returnToCalendar;

/*
 * HÍPICA DE LLÍVIA
 * Gestión de consentimientos desde
 * el detalle de la reserva.
 *
 * Reutilizamos el módulo compartido.
 */

if (
  typeof window.installBookingConsentActions ===
  'function'
) {
  await window.installBookingConsentActions(
    bookingId,

    async () => {
      /*
       * Después de vincular un participante,
       * registrar papel o indicar No participó,
       * actualizamos toda la ficha.
       */
      await openBookingDetail(bookingId);
    }
  );
}
}

  function scrollBackToSlot() {
    if (!returnCalendarTime) return;

    let attempts = 0;
    const findAndScroll = () => {
      attempts += 1;
      const slot = [...content.querySelectorAll('.calendar-slot')].find(item =>
        item.querySelector('.calendar-slot-time')?.textContent?.trim() === returnCalendarTime
      );

      if (slot) {
        slot.scrollIntoView({ behavior: 'smooth', block: 'center' });
        slot.style.transition = 'box-shadow .25s ease';
        slot.style.boxShadow = '0 0 0 3px rgba(23,107,58,.22)';
        setTimeout(() => { slot.style.boxShadow = ''; }, 1600);
        return;
      }

      if (attempts < 12) setTimeout(findAndScroll, 100);
    };

    setTimeout(findAndScroll, 80);
  }

  function returnToCalendar() {

  /*
   * Reserva abierta desde Dashboard V3.
   */
  if (bookingDetailOrigin === 'home') {
    bookingDetailOrigin = 'calendar';

    if (
      typeof window.openSharedHomeV3 === 'function'
    ) {
      window.openSharedHomeV3();
      return;
    }

    if (
      typeof window.openStaffHome === 'function'
    ) {
      window.openStaffHome();
      return;
    }
  }

  /*
   * Reserva abierta desde calendario.
   */
  if (
    typeof window.openAdminCalendarAtDate ===
      'function' &&
    returnCalendarDate
  ) {
    Promise.resolve(
      window.openAdminCalendarAtDate(
        returnCalendarDate,
        returnCalendarMode || 'today'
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
        returnCalendarMode || 'today'
      )
    ).then(scrollBackToSlot);

    return;
  }

  setView('admin');
}
/*
 * Acceso público al detalle de reserva.
 *
 * Permite abrir la ficha existente
 * desde Agenda de hoy y Reservas pendientes
 * del Dashboard V3.
 */
window.openCalendarBookingDetail =
  openBookingDetail;
  installStyles();

  const observer = new MutationObserver(() => {
    setTimeout(enrichCalendar, 0);
  });

  observer.observe(content, {
    childList: true,
    subtree: true
  });

  const timer = setInterval(() => {
    if (state?.profile) {
      enrichCalendar();
      clearInterval(timer);
    }
  }, 250);
})();
