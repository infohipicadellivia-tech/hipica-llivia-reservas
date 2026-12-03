(() => {
  'use strict';

  /*
   * HÍPICA DE LLÍVIA
   * ACCIONES DE CONSENTIMIENTO EN RESERVAS
   * V1.0
   *
   * Reutiliza las RPC existentes.
   *
   * No modifica admin.js.
   * No modifica las reglas de consentimiento.
   */

  const BASE_URL =
    'https://infohipicadellivia-tech.github.io/hipica-llivia-reservas/';

  const RESOLVED = [
    'accepted',
    'accepted_paper',
    'not_participating'
  ];

  const STATUS_LABELS = {
    accepted: '✅ Firmado digitalmente',
    accepted_paper: '📄 Firmado en papel',
    pending: '⚠️ Pendiente de firma',
    identity_required: '🔗 Falta vincular participante',
    document_not_active: '⚠️ Documento no activo',
    not_participating: '🚫 No participó'
  };

  let currentBookingId = null;
  let refreshCallback = null;
  let loadingId = 0;

  function allowed() {
    return (
      state?.profile?.active === true &&
      ['admin', 'staff'].includes(
        state.profile.role
      )
    );
  }

  function escapeHtml(value) {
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

  function resultRow(data) {
    return Array.isArray(data)
      ? data[0]
      : data;
  }

  function getPanel() {
    return document.getElementById(
      'bookingConsentActionsPanel'
    );
  }

  /*
   * REFRESCAR ESTADOS
   */

  async function refresh() {
    if (
      typeof refreshCallback === 'function'
    ) {
      await refreshCallback();
    } else if (currentBookingId) {
      await render(currentBookingId);
    }
  }

  /*
   * GENERAR ENLACE DIGITAL
   */

  async function generateLink(participantId) {
    const { data, error } = await db.rpc(
      'admin_create_consent_signing_token',
      {
        p_booking_participant_id: participantId,
        p_valid_hours: 72
      }
    );

    if (error) throw error;

    const result = resultRow(data);

    if (!result?.token) {
      throw new Error(
        'No se recibió el enlace de firma.'
      );
    }

    const url =
      BASE_URL +
      '?consent=' +
      encodeURIComponent(result.token);

    try {
      await navigator.clipboard.writeText(url);
    } catch (error) {
      console.warn(
        'No se pudo copiar automáticamente:',
        error
      );
    }

    window.prompt(
      'Enlace de firma digital (72 horas):',
      url
    );
  }

  /*
   * REGISTRAR FIRMA EN PAPEL
   */

  async function registerPaper(participantId) {
    const confirmed = confirm(
      '¿Has comprobado físicamente el consentimiento firmado en papel?\n\n' +
      'Se registrarán la fecha, la hora y tu usuario.'
    );

    if (!confirmed) return false;

    const { error } = await db.rpc(
      'admin_register_paper_consent',
      {
        p_booking_participant_id:
          participantId
      }
    );

    if (error) throw error;

    notify(
      'Consentimiento en papel registrado.'
    );

    return true;
  }

  /*
   * NO PARTICIPÓ
   */

  async function markNotParticipating(
    participantId
  ) {
    if (!confirm(
      '¿Confirmas que esta persona no participó?\n\n' +
      'El cambio afectará únicamente a esta reserva.'
    )) {
      return false;
    }

    const { error } = await db.rpc(
      'admin_mark_booking_participant_not_participating',
      {
        p_booking_participant_id:
          participantId
      }
    );

    if (error) throw error;

    notify('No participación registrada.');

    return true;
  }

  /*
   * VINCULAR PARTICIPANTE
   */

  async function linkParticipant(
    participantId,
    participantName,
    isMinor
  ) {
    const { data, error } = await db.rpc(
      'admin_get_participant_link_candidates',
      {
        p_booking_participant_id:
          participantId
      }
    );

    if (error) throw error;

    const candidates = data || [];

    const options = candidates.length
      ? candidates.map(
          (person, index) =>
            `${index + 1}. ${person.full_name}`
        ).join('\n')
      : 'No hay participantes habituales compatibles.';

    const choice = prompt(
      `Participante: ${participantName}\n\n` +
      'Selecciona la identidad habitual:\n\n' +
      options +
      '\n\n' +
      '0. Crear participante habitual nuevo\n\n' +
      'Escribe el número:'
    );

    if (choice === null) return false;

    /*
     * CREAR NUEVA IDENTIDAD
     */

    if (choice.trim() === '0') {
      if (!confirm(
        '¿Crear y vincular un participante habitual?\n\n' +
        `Nombre: ${participantName}\n` +
        `Tipo: ${isMinor ? 'Menor' : 'Adulto'}\n\n` +
        'Comprueba que no exista previamente.'
      )) {
        return false;
      }

      const result = await db.rpc(
        'admin_create_and_link_booking_participant',
        {
          p_booking_participant_id:
            participantId
        }
      );

      if (result.error) throw result.error;

      notify(
        'Participante creado y vinculado.'
      );

      return true;
    }

    /*
     * VINCULAR IDENTIDAD EXISTENTE
     */

    const number = Number(choice);

    if (
      !Number.isInteger(number) ||
      number < 1 ||
      number > candidates.length
    ) {
      notify('Selecciona una opción válida.');
      return false;
    }

    const selected = candidates[number - 1];

    if (!selected.customer_participant_id) {
      throw new Error(
        'No se pudo identificar al participante habitual.'
      );
    }

    if (!confirm(
      '¿Confirmas esta vinculación?\n\n' +
      `Reserva: ${participantName}\n` +
      `Identidad habitual: ${selected.full_name}`
    )) {
      return false;
    }

    const result = await db.rpc(
      'admin_link_booking_participant',
      {
        p_booking_participant_id:
          participantId,

        p_customer_participant_id:
          selected.customer_participant_id
      }
    );

    if (result.error) throw result.error;

    notify('Participante vinculado correctamente.');

    return true;
  }

  /*
   * RENDERIZAR ACCIONES
   */

  async function render(bookingId) {
    if (!allowed() || !bookingId) return;

    currentBookingId = bookingId;

    const requestId = ++loadingId;

    let panel = getPanel();

    if (!panel) {
      panel = document.createElement('section');

      panel.id = 'bookingConsentActionsPanel';
      panel.className = 'card';

      panel.style.marginTop = '14px';

      const marker = document.querySelector(
        '[data-current-booking-id]'
      );

      if (!marker) return;

      const bookingRoot = marker.parentElement;

      if (!bookingRoot) return;

      bookingRoot.appendChild(panel);
    }

    panel.innerHTML = `
      <h3>📄 Gestionar consentimientos</h3>
      <p class="muted">
        Consultando participantes…
      </p>
    `;

    const { data, error } = await db.rpc(
      'get_booking_liability_status',
      {
        p_booking_id: bookingId
      }
    );

    if (
      requestId !== loadingId ||
      !panel.isConnected
    ) {
      return;
    }

    if (error) {
      console.error(error);

      panel.innerHTML = `
        <h3>📄 Gestionar consentimientos</h3>
        <p class="error">
          No se pudieron consultar los consentimientos.
        </p>
      `;

      return;
    }

    const rows = data || [];

    const effective = rows.filter(
      item =>
        item.consent_status !==
        'not_participating'
    );

    const covered = effective.filter(
      item =>
        ['accepted', 'accepted_paper'].includes(
          item.consent_status
        )
    ).length;

    panel.innerHTML = `
      <h3>📄 Gestionar consentimientos</h3>

      <p class="muted">
        ${covered}/${effective.length}
        participantes efectivos cubiertos
      </p>

      ${
        rows.length
          ? rows.map(item => {

              const participantId =
                item.booking_participant_id;

              const status =
                item.consent_status;

              let buttons = '';

              if (
                status === 'identity_required' &&
                participantId
              ) {
                buttons = `
                  <button
                    class="secondary"
                    type="button"
                    data-consent-action="link"
                    data-participant-id="${escapeHtml(participantId)}"
                  >
                    Vincular participante
                  </button>

                  <button
                    class="ghost"
                    type="button"
                    data-consent-action="absent"
                    data-participant-id="${escapeHtml(participantId)}"
                  >
                    No participó
                  </button>
                `;
              }

              if (
                status === 'pending' &&
                participantId
              ) {
                buttons = `
                  <button
                    class="secondary"
                    type="button"
                    data-consent-action="link-sign"
                    data-participant-id="${escapeHtml(participantId)}"
                  >
                    Generar enlace
                  </button>

                  <button
                    class="secondary"
                    type="button"
                    data-consent-action="paper"
                    data-participant-id="${escapeHtml(participantId)}"
                  >
                    Firmado en papel
                  </button>

                  <button
                    class="ghost"
                    type="button"
                    data-consent-action="absent"
                    data-participant-id="${escapeHtml(participantId)}"
                  >
                    No participó
                  </button>
                `;
              }

              if (
                status === 'accepted_paper' &&
                participantId
              ) {
                buttons = `
                  <button
                    class="ghost"
                    type="button"
                    data-consent-action="link-sign"
                    data-participant-id="${escapeHtml(participantId)}"
                  >
                    Solicitar firma digital
                  </button>
                `;
              }

              return `
                <article
                  class="notice"
                  style="margin-top:10px"
                  data-consent-participant="${escapeHtml(participantId || '')}"
                >
                  <strong>
                    ${escapeHtml(
                      item.participant_name ||
                      'Participante'
                    )}
                  </strong>

                  <div class="muted">
                    ${
                      escapeHtml(
                        STATUS_LABELS[status] ||
                        status ||
                        'Sin comprobar'
                      )
                    }
                  </div>

                  <div
                    class="admin-actions"
                    style="margin-top:9px"
                  >
                    ${buttons}
                  </div>
                </article>
              `;
            }).join('')
          : `
            <p class="muted">
              No hay participantes con información
              de consentimiento disponible.
            </p>
          `
      }
    `;

    /*
     * ASOCIAR ACCIONES
     */

    panel.querySelectorAll(
      '[data-consent-action]'
    ).forEach(button => {

      button.onclick = async () => {
        if (!allowed()) return;

        const action =
          button.dataset.consentAction;

        const participantId =
          button.dataset.participantId;

        const item = rows.find(
          row =>
            row.booking_participant_id ===
            participantId
        );

        if (!item) {
          notify(
            'No se pudo identificar al participante.'
          );
          return;
        }

        button.disabled = true;

        const originalText =
          button.textContent;

        button.textContent = 'Procesando…';

        try {
          let changed = false;

          if (action === 'link') {
            changed = await linkParticipant(
              participantId,
              item.participant_name ||
                'Participante',
              item.is_minor === true
            );
          }

          if (action === 'link-sign') {
            await generateLink(participantId);
          }

          if (action === 'paper') {
            changed = await registerPaper(
              participantId
            );
          }

          if (action === 'absent') {
            changed = await markNotParticipating(
              participantId
            );
          }

          if (changed) {
            await refresh();
          }

        } catch (error) {
          console.error(
            'Error gestionando consentimiento:',
            error
          );

          const message =
            error?.message || '';

          if (
            message.includes(
              'PARTICIPANT_IDENTITY_REQUIRED'
            )
          ) {
            notify(
              'Primero debes vincular al participante.'
            );
          } else if (
            message.includes(
              'CONSENT_ALREADY_ACCEPTED'
            )
          ) {
            notify(
              'El consentimiento ya está firmado.'
            );
          } else if (
            message.includes(
              'ACTIVE_LIABILITY_DOCUMENT_NOT_FOUND'
            )
          ) {
            notify(
              'No existe un documento de consentimiento activo.'
            );
          } else {
            notify(
              'No se pudo completar la operación. ' +
              message
            );
          }

        } finally {
          if (button.isConnected) {
            button.disabled = false;
            button.textContent = originalText;
          }
        }
      };
    });
  }

  /*
   * FUNCIÓN PÚBLICA
   *
   * Se conectará desde
   * admin-calendar-details.js.
   */

  window.installBookingConsentActions =
    async function (
      bookingId,
      onUpdated = null
    ) {
      if (!allowed()) return;

      refreshCallback =
        typeof onUpdated === 'function'
          ? onUpdated
          : null;

      await render(bookingId);
    };

})();
