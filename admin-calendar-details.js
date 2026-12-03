(() => {
  'use strict';

  /*
   * ==========================================
   * HÍPICA DE LLÍVIA
   * DETALLE DE RESERVAS V3.8
   * ==========================================
   *
   * - Detalle de reservas del calendario.
   * - Participantes.
   * - Consentimientos operativos unificados.
   * - Bonos y garantías Stripe.
   * - Navegación contextual.
   *
   * Elimina el bloque informativo duplicado
   * de consentimientos.
   *
   * Reutiliza:
   * admin-booking-consent-actions.js
   */

  const LEVEL_LABELS = {
    none: 'Sin experiencia',
    beginner: 'Iniciación',
    intermediate: 'Intermedio',
    advanced: 'Avanzado'
  };

  const STATUS_LABELS = {
    pending: 'Pendiente',
    pending_guarantee: 'Pendiente de garantía',
    confirmed: 'Confirmada',
    completed: 'Realizada',
    cancelled: 'Cancelada',
    cancelled_late: 'Cancelada fuera de plazo',
    rejected: 'Rechazada',
    no_show: 'No presentado'
  };

  /*
   * PERMISOS
   */

  const isStaff = () =>
    state?.profile?.active === true &&
    ['staff', 'admin'].includes(
      state.profile.role
    );

  /*
   * ESTADO DE NAVEGACIÓN
   */

  let enriching = false;

  let lastCalendarDate = null;

  let returnCalendarDate = null;

  let returnCalendarMode = 'today';

  let returnCalendarTime = null;

  let bookingDetailOrigin = 'calendar';

  /*
   * UTILIDADES
   */

  function hhmm(value) {
    if (!value) return '--:--';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return '--:--';
    }

    return new Intl.DateTimeFormat(
      'es-ES',
      {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Europe/Madrid'
      }
    ).format(date);
  }

  function safeHtml(value) {
    return String(value ?? '').replace(
      /[&<>"']/g,
      char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[char])
    );
  }

  function notify(message) {
    if (typeof window.toast === 'function') {
      window.toast(message);
    } else if (typeof toast === 'function') {
      toast(message);
    } else {
      alert(message);
    }
  }

  /*
   * ESTILOS
   */

  function installStyles() {
    if (
      document.getElementById(
        'calendarDetailsStyles'
      )
    ) {
      return;
    }

    const style =
      document.createElement('style');

    style.id = 'calendarDetailsStyles';

    style.textContent = `

      .calendar-booking-list {
        margin-top: 10px;
      }

      .calendar-session-summary {
        margin: 10px 0 12px;
        padding: 12px 14px;
        border-radius: 11px;
        background: #eaf4ef;
        border-left: 4px solid var(--green);
        font-weight: 850;
        color: var(--text);
      }

      .calendar-status-pill {
        font-size: 11px;
        font-weight: 850;
        border-radius: 99px;
        padding: 4px 8px;
        background: #e6f0eb;
        color: var(--green);
        white-space: nowrap;
      }

      .calendar-booking-card {
        margin-top: 8px;
        padding: 12px;
        border: 1px solid var(--line);
        border-radius: 12px;
        background: #fff;
      }

      .calendar-booking-client {
        font-size: 15px;
        font-weight: 850;
        color: var(--text);
      }

      .calendar-booking-meta {
        margin-top: 3px;
        color: var(--muted);
        font-size: 13px;
      }

      .calendar-participant-list {
        margin: 8px 0 0;
        padding-left: 18px;
        color: var(--muted);
        font-size: 13px;
      }

      .calendar-participant-list li {
        margin: 4px 0;
      }

      .calendar-booking-card button {
        margin-top: 9px;
        padding: 7px 10px;
        font-size: 12px;
      }

      .booking-detail-grid {
        display: grid;
        grid-template-columns:
          repeat(2, minmax(0, 1fr));
        gap: 12px;
        margin-top: 12px;
      }

      #bookingConsentActionsPanel {
        margin: 14px 0;
      }

      @media (max-width: 600px) {
        .booking-detail-grid {
          grid-template-columns: 1fr;
        }
      }

    `;

    document.head.appendChild(style);
  }

  /*
   * CARGAR PARTICIPANTES
   */

  async function loadParticipants(bookingIds) {
    if (!bookingIds.length) {
      return [];
    }

    const result = await db
      .from('booking_participants')
      .select('*')
      .in('booking_id', bookingIds)
      .order('created_at');

    if (result.error) {
      throw result.error;
    }

    return result.data || [];
  }

  /*
   * ENRIQUECER CALENDARIO
   */

  async function enrichCalendar() {
    if (!isStaff() || enriching) {
      return;
    }

    const slots = [
      ...content.querySelectorAll(
        '.calendar-slot'
      )
    ].filter(
      slot =>
        !slot.dataset.bookingDetailsLoaded
    );

    if (!slots.length) {
      return;
    }

    enriching = true;

    try {
      for (const slot of slots) {

        const control = slot.querySelector(
          '[data-slot-close], [data-slot-open]'
        );

        const date =
          control?.dataset.date;

        const time =
          control?.dataset.time ||
          slot.querySelector(
            '.calendar-slot-time'
          )?.textContent?.trim();

        const serviceName =
          slot.querySelector(
            '.calendar-entry > div:nth-child(2) .row strong'
          )?.textContent?.trim();

        if (
          !date ||
          !time ||
          !serviceName
        ) {
          slot.dataset.bookingDetailsLoaded = '1';
          continue;
        }

        lastCalendarDate = date;

        const dayStart =
          new Date(
            `${date}T00:00:00`
          ).toISOString();

        const dayEnd =
          new Date(
            `${date}T23:59:59`
          ).toISOString();

        const bookingResult = await db
          .from('booking_schedule')
          .select('*')
          .in('status', [
            'pending',
            'confirmed'
          ])
          .eq('service_name', serviceName)
          .gte('starts_at', dayStart)
          .lte('starts_at', dayEnd)
          .order('starts_at');

        if (bookingResult.error) {
          throw bookingResult.error;
        }

        const matching =
          (bookingResult.data || []).filter(
            booking =>
              hhmm(booking.starts_at) === time
          );

        if (!matching.length) {
          slot.dataset.bookingDetailsLoaded = '1';
          continue;
        }

        const bookingIds =
          matching
            .map(item => item.booking_id)
            .filter(Boolean);

        const participants =
          await loadParticipants(bookingIds);

        const host = slot.querySelector(
          '.calendar-entry > div:nth-child(2)'
        );

        if (!host) {
          continue;
        }

        /*
         * Ocultar información genérica
         * duplicada del calendario.
         */

        host.querySelectorAll(
          ':scope > .calendar-details'
        ).forEach(line => {

          const text =
            line.textContent || '';

          if (
            text.includes('participante(s)') &&
            text.includes(serviceName)
          ) {
            line.style.display = 'none';
          }

        });

        const list =
          document.createElement('div');

        list.className =
          'calendar-booking-list';

        list.innerHTML =
          matching.map(booking => {

            const bookingParticipants =
              participants.filter(
                person =>
                  person.booking_id ===
                  booking.booking_id
              );

            const participantHtml =
              bookingParticipants.length

                ? bookingParticipants.map(
                    person => `

                      <li>
                        <strong>
                          ${safeHtml(
                            person.full_name ||
                            'Participante'
                          )}
                        </strong>

                        ·

                        ${safeHtml(
                          LEVEL_LABELS[
                            person.rider_level
                          ] ||
                          person.rider_level ||
                          'Nivel no informado'
                        )}

                        ${
                          person.is_minor &&
                          person.age
                            ? ` · ${Number(
                                person.age
                              )} años`
                            : ''
                        }
                      </li>

                    `
                  ).join('')

                : `
                    <li>
                      ${Number(
                        booking.participant_count || 1
                      )}
                      participante(s),
                      sin detalle individual
                    </li>
                  `;

            return `

              <article class="calendar-booking-card">

                <div class="row">

                  <div>

                    <div
                      class="row"
                      style="
                        justify-content:flex-start;
                        gap:8px;
                      "
                    >

                      <div class="calendar-booking-client">
                        ${safeHtml(
                          booking.client_name ||
                          'Cliente sin nombre'
                        )}
                      </div>

                      <span class="calendar-status-pill">
                        ${safeHtml(
                          STATUS_LABELS[
                            booking.status
                          ] ||
                          booking.status
                        )}
                      </span>

                    </div>

                  </div>

                </div>

                <ul class="calendar-participant-list">
                  ${participantHtml}
                </ul>

                <button
                  class="ghost"
                  type="button"
                  data-calendar-booking-detail="${
                    safeHtml(
                      booking.booking_id
                    )
                  }"
                >
                  Ver reserva
                </button>

              </article>

            `;

          }).join('');

        /*
         * OCUPACIÓN DE LA SESIÓN
         */

        const allParticipants =
          matching.flatMap(
            booking =>
              participants.filter(
                person =>
                  person.booking_id ===
                  booking.booking_id
              )
          );

        const totalParticipants =
          matching.reduce(
            (sum, booking) =>
              sum +
              Number(
                booking.participant_count || 0
              ),
            0
          );

        const minors =
          allParticipants.filter(
            person => person.is_minor
          );

        const adults = Math.max(
          0,
          totalParticipants - minors.length
        );

        const composition =
          minors.length
            ? ` (${
                [
                  adults > 0
                    ? `${adults} adulto${
                        adults === 1 ? '' : 's'
                      }`
                    : null,

                  ...minors.map(
                    person =>
                      person.age
                        ? `${Number(
                            person.age
                          )} años`
                        : 'menor'
                  )
                ]
                  .filter(Boolean)
                  .join(', ')
              })`
            : '';

        const summary =
          document.createElement('div');

        summary.className =
          'calendar-session-summary';

        summary.innerHTML = `
          Ocupación:
          ${totalParticipants}/6
          ·
          ${totalParticipants}
          participante${
            totalParticipants === 1
              ? ''
              : 's'
          }
          ${composition}
        `;

        const occupancy =
          host.querySelector('.notice');

        if (occupancy) {

          occupancy.style.display = 'none';

          occupancy.insertAdjacentElement(
            'beforebegin',
            list
          );

          list.insertAdjacentElement(
            'beforebegin',
            summary
          );

        } else {

          host.appendChild(summary);
          host.appendChild(list);

        }

        slot.dataset.bookingDetailsLoaded = '1';
      }

      /*
       * BOTONES DEL CALENDARIO
       */

      content.querySelectorAll(
        '[data-calendar-booking-detail]'
      ).forEach(button => {

        if (button.dataset.bound === '1') {
          return;
        }

        button.dataset.bound = '1';

        button.onclick = () => {

          bookingDetailOrigin = 'calendar';

          openBookingDetail(
            button.dataset.calendarBookingDetail
          );

        };

      });

    } catch (error) {

      console.error(
        'Error enriqueciendo el calendario:',
        error
      );

    } finally {

      enriching = false;

    }
  }

  /*
   * RESUMEN DE PARTICIPANTES
   */

  function participantSummary(
    booking,
    participants
  ) {
    const total = Number(
      booking.participant_count ||
      participants.length ||
      1
    );

    const minors =
      (participants || []).filter(
        person => person.is_minor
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

    const parts = [];

    if (adults > 0) {
      parts.push(
        `${adults} adulto${
          adults === 1 ? '' : 's'
        }`
      );
    }

    minors.forEach(person => {
      parts.push(
        person.age
          ? `${Number(person.age)} años`
          : 'menor'
      );
    });

    return `
      ${total} participantes
      (${parts.join(', ')})
    `;
  }

  /*
   * ==========================================
   * ABRIR DESDE DASHBOARD
   * ==========================================
   */

  window.openBookingDetailFromHome =
    async function (bookingId) {

      bookingDetailOrigin = 'home';

      await openBookingDetail(bookingId);

    };

  /*
   * ==========================================
   * DETALLE DE RESERVA
   * ==========================================
   */

  async function openBookingDetail(bookingId) {

    if (!isStaff()) {
      return notify(
        'No tienes permisos para consultar reservas.'
      );
    }

    returnCalendarDate =
      lastCalendarDate;

    returnCalendarMode =
      document.querySelector(
        '[data-calendar-mode].secondary'
      )?.dataset.calendarMode ||
      'today';

    const sourceButton =
      document.querySelector(
        `[data-calendar-booking-detail="${bookingId}"]`
      );

    const sourceSlot =
      sourceButton?.closest(
        '.calendar-slot'
      );

    returnCalendarTime =
      sourceSlot
        ?.querySelector(
          '.calendar-slot-time'
        )
        ?.textContent
        ?.trim() ||
      null;

    content.innerHTML = `
      <div class="card muted">
        Cargando reserva…
      </div>
    `;

    /*
     * CONSULTAS DE LA RESERVA
     *
     * Conservamos las consultas
     * de garantía y consentimientos.
     */

    const [
      bookingResult,
      participantsResult,
      rawBookingResult,
      guaranteeResult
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

    ]);

    if (
      bookingResult.error ||
      participantsResult.error ||
      rawBookingResult.error ||
      guaranteeResult.error
    ) {

      console.error(
        'Error cargando detalle:',
        bookingResult.error,
        participantsResult.error,
        rawBookingResult.error,
        guaranteeResult.error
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

    const booking =
      bookingResult.data;

    const participants =
      participantsResult.data || [];

    const rawBooking =
      rawBookingResult.data;

    const guarantee =
      guaranteeResult.data?.[0] || null;

    /*
     * MODALIDAD DE PAGO
     */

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
        ·
        ${Number(
          rawBooking.credit_cost || 0
        ).toLocaleString('es-ES')}
        crédito(s)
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

    /*
     * ======================================
     * CONSTRUIR FICHA
     * ======================================
     *
     * El panel operativo de consentimientos
     * ocupa una única posición.
     *
     * No existe liabilityHtml.
     */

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
          safeHtml(booking.booking_id)
        }"
        hidden
      ></div>

      <h2>
        Detalle de reserva
      </h2>

      <!-- DATOS GENERALES -->

      <section class="card">

        <div class="row">

          <div>

            <h3>
              ${safeHtml(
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
                    year: 'numeric',
                    timeZone: 'Europe/Madrid'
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
            class="status ${
              safeHtml(booking.status)
            }"
          >
            ${safeHtml(
              STATUS_LABELS[
                booking.status
              ] ||
              booking.status
            )}
          </span>

        </div>

        <div class="booking-detail-grid">

          <div>

            <strong>Cliente</strong>

            <div>
              ${safeHtml(
                booking.client_name ||
                'No informado'
              )}
            </div>

          </div>

          <div>

            <strong>Teléfono</strong>

            <div>
              ${safeHtml(
                booking.client_phone ||
                booking.contact_phone ||
                'No informado'
              )}
            </div>

          </div>

          <div>

            <strong>Participantes</strong>

            <div>
              ${safeHtml(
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
              ${safeHtml(
                booking.booking_source ||
                'No informado'
              )}
            </div>

          </div>

          <div>

            <strong>Duración</strong>

            <div>
              ${Number(
                booking.duration_minutes || 0
              )}
              min
            </div>

          </div>

          ${
            hasStripeGuarantee
              ? `

                <div>

                  <strong>
                    Política de garantía
                  </strong>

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
                    )}
                    €

                    · No presentado:

                    ${Number(
                      guarantee.no_show_amount || 0
                    ).toLocaleString(
                      'es-ES',
                      {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2
                      }
                    )}
                    €

                  </div>

                </div>

              `
              : ''
          }

          <div>

            <strong>
              Modalidad
            </strong>

            <div>
              ${paymentModeHtml}
            </div>

          </div>

        </div>

        ${
          booking.customer_notes
            ? `

              <h3>
                Observaciones
              </h3>

              <p>
                ${safeHtml(
                  booking.customer_notes
                )}
              </p>

            `
            : ''
        }

      </section>

      <!-- CONSENTIMIENTOS UNIFICADOS -->

      <section
        id="bookingConsentActionsPanel"
        class="card"
        aria-live="polite"
      >

        <h3>
          📄 Consentimientos
        </h3>

        <p class="muted">
          Cargando consentimientos…
        </p>

      </section>

      <!-- PARTICIPANTES -->

      <h2>
        Participantes
      </h2>

      ${
        participants.length
          ? participants.map(
              (person, index) => `

                <article class="card">

                  <h3>
                    ${index + 1}.
                    ${safeHtml(
                      person.full_name ||
                      'Participante'
                    )}
                  </h3>

                  <div class="booking-detail-grid">

                    <div>

                      <strong>
                        Nivel
                      </strong>

                      <div>
                        ${safeHtml(
                          LEVEL_LABELS[
                            person.rider_level
                          ] ||
                          person.rider_level ||
                          'No informado'
                        )}
                      </div>

                    </div>

                    <div>

                      <strong>
                        Menor
                      </strong>

                      <div>
                        ${
                          person.is_minor
                            ? `Sí${
                                person.age
                                  ? ` · ${Number(
                                      person.age
                                    )} años`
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
                          ${safeHtml(
                            person.notes
                          )}
                        </p>

                      `
                      : ''
                  }

                </article>

              `
            ).join('')

          : `

              <div class="card muted">
                No hay detalle individual
                de participantes.
              </div>

            `
      }

    `;

    /*
     * BOTÓN VOLVER
     */

    document.getElementById(
      'bookingDetailBack'
    ).onclick = returnToCalendar;

    /*
     * ======================================
     * ACTIVAR CONSENTIMIENTOS
     * ======================================
     *
     * El panel ya existe en su posición.
     *
     * admin-booking-consent-actions.js
     * lo localizará y completará.
     */

    if (
      typeof window.installBookingConsentActions ===
      'function'
    ) {

      await window.installBookingConsentActions(
        bookingId,

        async () => {

          /*
           * Recargar la ficha después
           * de una modificación real.
           */

          await openBookingDetail(
            bookingId
          );

        }
      );

    } else {

      const panel =
        document.getElementById(
          'bookingConsentActionsPanel'
        );

      if (panel) {
        panel.innerHTML = `

          <h3>
            📄 Consentimientos
          </h3>

          <p class="error">
            No se ha cargado el módulo
            de gestión de consentimientos.
          </p>

        `;
      }

    }
  }

  /*
   * ==========================================
   * REGRESAR AL CALENDARIO
   * ==========================================
   */

  function scrollBackToSlot() {
    if (!returnCalendarTime) {
      return;
    }

    let attempts = 0;

    const findAndScroll = () => {

      attempts += 1;

      const slot = [
        ...content.querySelectorAll(
          '.calendar-slot'
        )
      ].find(item =>

        item.querySelector(
          '.calendar-slot-time'
        )?.textContent?.trim() ===
        returnCalendarTime

      );

      if (slot) {

        slot.scrollIntoView({
          behavior: 'smooth',
          block: 'center'
        });

        slot.style.transition =
          'box-shadow .25s ease';

        slot.style.boxShadow =
          '0 0 0 3px rgba(23,107,58,.22)';

        setTimeout(() => {
          slot.style.boxShadow = '';
        }, 1600);

        return;
      }

      if (attempts < 12) {
        setTimeout(
          findAndScroll,
          100
        );
      }
    };

    setTimeout(
      findAndScroll,
      80
    );
  }

  /*
   * REGRESO CONTEXTUAL
   */

  function returnToCalendar() {

    if (
      bookingDetailOrigin === 'home'
    ) {

      bookingDetailOrigin = 'calendar';

      if (
        typeof window.openSharedHomeV3 ===
        'function'
      ) {
        window.openSharedHomeV3();
        return;
      }

      if (
        typeof window.openStaffHome ===
        'function'
      ) {
        window.openStaffHome();
        return;
      }

      if (
        typeof window.renderStaffHomeV2 ===
        'function'
      ) {
        window.renderStaffHomeV2();
        return;
      }

    }

    /*
     * REGRESO AL CALENDARIO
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
   * ==========================================
   * FUNCIONES PÚBLICAS
   * ==========================================
   */

  window.openCalendarBookingDetail =
    function (bookingId) {

      bookingDetailOrigin = 'calendar';

      return openBookingDetail(
        bookingId
      );

    };

  /*
   * ==========================================
   * INSTALACIÓN
   * ==========================================
   */

  installStyles();

  const observer =
    new MutationObserver(() => {

      setTimeout(
        enrichCalendar,
        0
      );

    });

  observer.observe(
    content,
    {
      childList: true,
      subtree: true
    }
  );

  const timer = setInterval(() => {

    if (state?.profile) {

      enrichCalendar();

      clearInterval(timer);

    }

  }, 250);

})();
