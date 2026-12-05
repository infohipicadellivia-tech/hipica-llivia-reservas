(() => {
  'use strict';

  /*
   * HÍPICA DE LLÍVIA
   * GESTIÓN DE CONSENTIMIENTOS EN RESERVAS
   * V1.1
   *
   * Información y acciones por participante.
   * Reutiliza las RPC existentes.
   */

  const BASE_URL =
    'https://infohipicadellivia-tech.github.io/hipica-llivia-reservas/';

  const STATUS_LABELS = {
    accepted: 'Firmado digitalmente',
    accepted_paper: 'Firmado en papel',
    pending: 'Pendiente de firma',
    identity_required: 'Falta vincular participante',
    document_not_active: 'Documento no activo',
    not_participating: 'No participó'
  };

  const STATUS_ICONS = {
    accepted: '✅',
    accepted_paper: '📄',
    pending: '🟠',
    identity_required: '🟠',
    document_not_active: '⚠️',
    not_participating: '🚫'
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

  function formatDate(value) {
    if (!value) return '';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return '';
    }

    return date.toLocaleString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Madrid'
    });
  }

  /*
   * ESTILOS
   */

  function installStyles() {
    const id = 'bookingConsentActionsStyles';

    let style = document.getElementById(id);

    if (!style) {
      style = document.createElement('style');
      style.id = id;
      document.head.appendChild(style);
    }

    style.textContent = `
      #bookingConsentActionsPanel {
        margin-top: 14px;
      }

      .booking-consent-card {
        margin-top: 10px;
        padding: 13px;
        border: 1px solid #e5ede7;
        border-radius: 12px;
        background: #fff;
      }

      .booking-consent-card.complete {
        border-left: 4px solid #176b3a;
      }

      .booking-consent-card.pending,
      .booking-consent-card.review {
        border-left: 4px solid #c58a16;
      }

      .booking-consent-card.inactive {
        border-left: 4px solid #a0a8a2;
      }

      .booking-consent-name {
        font-size: 15px;
        font-weight: 800;
        color: #214d3d;
      }

      .booking-consent-status {
        margin-top: 7px;
        font-size: 13px;
        font-weight: 700;
      }

      .booking-consent-meta {
        margin-top: 6px;
        font-size: 12px;
        line-height: 1.5;
        color: #58675e;
      }

      .booking-consent-actions {
        display: flex;
        gap: 7px;
        flex-wrap: wrap;
        margin-top: 11px;
      }

      .booking-consent-actions button {
        width: auto;
        min-height: 36px;
        padding: 7px 11px;
        margin: 0;
        font-size: 12px;
        border-radius: 9px;
      }
    `;
  }

  /*
   * ACTUALIZAR FICHA
   */

  async function refresh() {
    if (typeof refreshCallback === 'function') {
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
        'No se recibió el token de firma.'
      );
    }

    const url =
      BASE_URL +
      '?consent=' +
      encodeURIComponent(result.token);

    let copied = false;

    try {
      await navigator.clipboard.writeText(url);
      copied = true;
    } catch (error) {
      console.warn(
        'No se pudo copiar el enlace:',
        error
      );
    }

    alert(
      'Enlace de consentimiento generado.\n\n' +
      `Participante: ${result.participant_name || ''}\n` +
      `Versión: ${result.document_version || '-'}\n` +
      'Caducidad: 72 horas.\n\n' +
      (
        copied
          ? 'Enlace copiado al portapapeles.'
          : 'Copia el enlace de la siguiente ventana.'
      )
    );

    window.prompt(
      'Enlace de firma digital:',
      url
    );
  }

  /*
   * FIRMA EN PAPEL
   */

  async function registerPaper(participantId) {
    if (!confirm(
      '¿Has comprobado físicamente el consentimiento firmado en papel?\n\n' +
      'Se registrarán la fecha, la hora y tu usuario.'
    )) {
      return false;
    }

    const { error } = await db.rpc(
      'admin_register_paper_consent',
      {
        p_booking_participant_id: participantId
      }
    );

    if (error) throw error;

    notify('Consentimiento en papel registrado.');

    return true;
  }

  /*
   * NO PARTICIPÓ
   */

  async function markNotParticipating(participantId) {
    if (!confirm(
      '¿Confirmas que esta persona no participó?\n\n' +
      'El cambio afectará únicamente a esta reserva.'
    )) {
      return false;
    }

    const { error } = await db.rpc(
      'admin_mark_booking_participant_not_participating',
      {
        p_booking_participant_id: participantId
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
        p_booking_participant_id: participantId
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
          p_booking_participant_id: participantId
        }
      );

      if (result.error) throw result.error;

      notify('Participante creado y vinculado.');

      return true;
    }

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
        p_booking_participant_id: participantId,
        p_customer_participant_id:
          selected.customer_participant_id
      }
    );

    if (result.error) throw result.error;

    notify('Participante vinculado correctamente.');

    return true;
  }

  /*
   * INFORMACIÓN DE FIRMA
   */

  function buildConsentMetadata(item) {
    const lines = [];

    lines.push(
      item.is_minor
        ? 'Participante menor'
        : 'Participante adulto'
    );

    if (item.document_version) {
      lines.push(
        'Versión del documento: ' +
        escapeHtml(item.document_version)
      );
    }

    if (item.consent_status === 'accepted') {
      if (item.accepted_at) {
        lines.push(
          'Firmado: ' +
          formatDate(item.accepted_at)
        );
      }

      if (item.signer_name) {
        lines.push(
          'Firmante: ' +
          escapeHtml(item.signer_name)
        );
      }

      if (item.signer_role) {
        const roles = {
          self: 'Firma propia',
          parent: 'Padre o madre',
          guardian: 'Tutor/a legal',
          authorized_adult:
            'Persona adulta autorizada'
        };

        lines.push(
          'Responsabilidad: ' +
          escapeHtml(
            roles[item.signer_role] ||
            item.signer_role
          )
        );
      }
    }

    if (item.consent_status === 'accepted_paper') {
      if (item.paper_recorded_at) {
        lines.push(
          'Registrado: ' +
          formatDate(item.paper_recorded_at)
        );
      }

      if (item.paper_recorded_by_name) {
        lines.push(
          'Registrado por: ' +
          escapeHtml(item.paper_recorded_by_name)
        );
      }
    }

    if (item.consent_status === 'not_participating') {
      if (item.attendance_recorded_at) {
        lines.push(
          'No participación registrada: ' +
          formatDate(item.attendance_recorded_at)
        );
      }

      if (item.attendance_recorded_by_name) {
        lines.push(
          'Registrado por: ' +
          escapeHtml(item.attendance_recorded_by_name)
        );
      }
    }

    return lines.map(
      line => `<div>${line}</div>`
    ).join('');
  }

  /*
   * BOTONES POR ESTADO
   */

  async function viewSignedPdf(acceptanceId, popup) {
    const { data, error } = await db.functions.invoke('generate-consent-pdf', {
      body: { acceptance_id: acceptanceId }
    });
    if (error || data?.success !== true || !data?.signed_url) {
      console.error('No se pudo generar/abrir PDF:', error, data);
      throw new Error(data?.error || 'PDF_NOT_AVAILABLE');
    }
    const url = new URL(data.signed_url);
    if (url.protocol !== 'https:') throw new Error('INVALID_PDF_URL');
    if (popup && !popup.closed) popup.location.replace(url.href);
    else {
      // No exponer el enlace temporal en un servicio externo.
      const link = document.createElement('a');
      link.href = url.href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Abrir PDF firmado';
      const panel = getPanel();
      panel?.prepend(link);
      notify('El navegador ha bloqueado la pestaña. Usa el enlace «Abrir PDF firmado».');
    }
  }

  function buildActionButtons(item) {
    const id = item.booking_participant_id;
    const status = item.consent_status;

    if (!id) return '';

    const participantId = escapeHtml(id);

    if (status === 'identity_required') {
      return `
        <button
          class="secondary"
          type="button"
          data-consent-action="link"
          data-participant-id="${participantId}"
        >
          Vincular participante
        </button>

        <button
          class="ghost"
          type="button"
          data-consent-action="absent"
          data-participant-id="${participantId}"
        >
          No participó
        </button>
      `;
    }

    if (status === 'pending') {
      return `
        <button
          class="secondary"
          type="button"
          data-consent-action="link-sign"
          data-participant-id="${participantId}"
        >
          Generar enlace
        </button>

        <button
          class="secondary"
          type="button"
          data-consent-action="paper"
          data-participant-id="${participantId}"
        >
          Firmado en papel
        </button>

        <button
          class="ghost"
          type="button"
          data-consent-action="absent"
          data-participant-id="${participantId}"
        >
          No participó
        </button>
      `;
    }

    if (status === 'accepted_paper') {
      return `
        <button
          class="ghost"
          type="button"
          data-consent-action="link-sign"
          data-participant-id="${participantId}"
        >
          Solicitar firma digital
        </button>
      `;
    }

    return '';
  }

  /*
   * RENDERIZAR PANEL
   */

  async function render(bookingId) {
    if (!allowed() || !bookingId) return;

    currentBookingId = bookingId;

    installStyles();

    const requestId = ++loadingId;

    let panel = getPanel();

    if (!panel) {
      panel = document.createElement('section');
      panel.id = 'bookingConsentActionsPanel';
      panel.className = 'card';

      const marker = document.querySelector(
        '[data-current-booking-id]'
      );

      if (!marker?.parentElement) return;

      marker.parentElement.appendChild(panel);
    }

    panel.innerHTML = `
      <h3>📄 Consentimientos</h3>
      <p class="muted">Consultando participantes…</p>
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
        <h3>📄 Consentimientos</h3>
        <p class="error">
          No se pudieron consultar los consentimientos.
        </p>
      `;

      return;
    }

    const rows = data || [];
    // Alertas exclusivamente administrativas; nunca exponer documentos de identidad.
    const reviewsResult = await db.rpc('admin_get_booking_signature_reviews', {
      p_booking_id: bookingId
    });
    if (requestId !== loadingId || !panel.isConnected) return;
    if (reviewsResult.error) console.error('No se pudieron cargar alertas de firma:', reviewsResult.error);
    const reviews = new Map((reviewsResult.data || []).map(r => [r.booking_participant_id, r]));


    const effective = rows.filter(
      item =>
        item.consent_status !== 'not_participating'
    );

    const covered = effective.filter(
      item =>
        ['accepted', 'accepted_paper'].includes(
          item.consent_status
        )
    ).length;

    panel.innerHTML = `
      <h3>📄 Consentimientos</h3>

      <p class="muted">
        ${covered}/${effective.length}
        participantes efectivos cubiertos
      </p>

      ${
        rows.length
          ? rows.map(item => {
              const status = item.consent_status;

              const complete = [
                'accepted',
                'accepted_paper'
              ].includes(status);

              const cardClass =
                complete
                  ? 'complete'
                  : status === 'not_participating'
                    ? 'inactive'
                    : status === 'identity_required' ||
                      status === 'document_not_active'
                      ? 'review'
                      : 'pending';

              return `
                <article
                  class="
                    booking-consent-card
                    ${cardClass}
                  "
                >
                  <div class="booking-consent-name">
                    ${escapeHtml(
                      item.participant_name ||
                      'Participante'
                    )}
                  </div>

                  <div class="booking-consent-status">
                    ${
                      STATUS_ICONS[status] || '⚪'
                    }

                    ${escapeHtml(
                      STATUS_LABELS[status] ||
                      status ||
                      'Sin comprobar'
                    )}
                  </div>

                  <div class="booking-consent-meta">
                    ${buildConsentMetadata(item)}
                  </div>
                  ${reviews.get(item.booking_participant_id)?.signature_review_required
                    ? '<div class="notice" style="margin-top:8px">⚠️ Firma repetida atribuida a firmantes distintos: revisar identidad y documentación.</div>'
                    : ''}
                  ${reviews.get(item.booking_participant_id)?.replacement_pending
                    ? '<div class="muted" style="margin-top:8px">Corrección solicitada, pendiente de nueva firma.</div>'
                    : ''}

                  <div class="booking-consent-actions">
                                          ${buildActionButtons(item)}
                      ${item.consent_status === 'accepted' && (reviews.get(item.booking_participant_id)?.acceptance_id || item.acceptance_id)
                        ? `<button class="secondary" type="button" data-consent-pdf="${escapeHtml(item.booking_participant_id)}">📄 Ver consentimiento firmado</button>`
                        : ''}
                    ${item.consent_status === 'accepted' && reviews.get(item.booking_participant_id)?.acceptance_id && !reviews.get(item.booking_participant_id)?.replacement_pending
                      ? `<button class="ghost" type="button" data-consent-correction="${escapeHtml(item.booking_participant_id)}">✏️ Solicitar nueva firma</button>`
                      : ''}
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

    panel.querySelectorAll('[data-consent-pdf]').forEach(button => {
      button.onclick = async () => {
        if (!allowed()) return;
        const participantId = button.dataset.consentPdf;
        const item = rows.find(row => row.booking_participant_id === participantId);
        const acceptanceId = reviews.get(participantId)?.acceptance_id || item?.acceptance_id;
        if (item?.consent_status !== 'accepted' || !acceptanceId) {
          return notify('No se ha localizado una aceptación digital para este participante.');
        }
        button.disabled = true;
        const previousText = button.textContent;
        button.textContent = 'Preparando PDF…';
        // La pestaña se abre durante el clic para evitar el bloqueo de ventanas emergentes.
        const popup = window.open('', '_blank');
        if (popup) {
          popup.opener = null;
          popup.document.title = 'Preparando PDF firmado';
          popup.document.body.textContent = 'Preparando documento firmado…';
        }
        try {
          await viewSignedPdf(acceptanceId, popup);
        } catch (error) {
          console.error('Error consultando consentimiento firmado:', error);
          if (popup && !popup.closed) popup.close();
          notify('No se pudo abrir el PDF firmado. Comprueba el documento y vuelve a intentarlo.');
        } finally {
          if (button.isConnected) {
            button.disabled = false;
            button.textContent = previousText;
          }
        }
      };
    });

    panel.querySelectorAll('[data-consent-correction]').forEach(button => {
      button.onclick = async () => {
        if (!allowed()) return;
        const participantId = button.dataset.consentCorrection;
        const review = reviews.get(participantId);
        if (!review?.acceptance_id || review.replacement_pending) return;
        const reason = prompt('Motivo de la nueva firma (mínimo 10 caracteres):');
        if (reason === null) return;
        if (reason.trim().length < 10 || reason.trim().length > 1000) {
          return notify('Indica un motivo de entre 10 y 1000 caracteres.');
        }
        if (!confirm('¿Solicitar una nueva firma? La firma anterior se conservará en el histórico.')) return;
        button.disabled = true;
        try {
          const {data: requestId, error: requestError} = await db.rpc(
            'admin_request_consent_correction', {
              p_acceptance_id: review.acceptance_id, p_reason: reason.trim()
            });
          if (requestError) throw requestError;
          const {data: linkRows, error: linkError} = await db.rpc(
            'admin_create_consent_correction_token', {
              p_request_id: requestId, p_valid_hours: 72
            });
          if (linkError) throw linkError;
          const row = Array.isArray(linkRows) ? linkRows[0] : linkRows;
          if (!row?.token) throw new Error('No se generó el enlace de corrección.');
          const url = BASE_URL + '?consent=' + encodeURIComponent(row.token);
          try { await navigator.clipboard.writeText(url); } catch {}
          window.prompt('Enlace de nueva firma (caduca en 72 horas). Cópialo para enviarlo al firmante:', url);
          await refresh();
        } catch (error) {
          console.error('Error solicitando corrección:', error);
          notify('No se completó la solicitud. Revisa el estado antes de repetirla.');
        } finally {
          if (button.isConnected) button.disabled = false;
        }
      };
    });

    panel.querySelectorAll(
      '[data-consent-action]'
    ).forEach(button => {
      button.onclick = async () => {
        if (!allowed()) return;

        const action = button.dataset.consentAction;
        const participantId = button.dataset.participantId;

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

        const originalText = button.textContent;

        button.textContent = 'Procesando…';

        try {
          let changed = false;

          if (action === 'link') {
            changed = await linkParticipant(
              participantId,
              item.participant_name || 'Participante',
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

          const message = error?.message || '';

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
