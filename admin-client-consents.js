(() => {
  const isStaff = () =>
    state.profile &&
    ['staff', 'admin'].includes(
      state.profile.role
    );

  const roleLabels = {
    self: 'Firma propia',
    parent: 'Padre o madre',
    guardian: 'Tutor/a legal',
    authorized_adult:
      'Persona adulta autorizada'
  };

  const statusLabels = {
    valid: '✅ Vigente',
    historical: '📚 Histórico',
    not_signed: '⚠️ Pendiente'
  };

  async function openCustomerConsents(
    clientId
  ) {
    if (!isStaff()) {
      return toast(
        'No tienes permisos de administración.'
      );
    }

    content.innerHTML = `
      <div class="card muted">
        Cargando consentimientos…
      </div>
    `;

    const {
      data,
      error
    } = await db.rpc(
      'admin_get_client_consents',
      {
        p_client_id: clientId
      }
    );

    if (error) {
      console.error(
        'Error cargando consentimientos:',
        error
      );

      content.innerHTML = `
        <button
          id="clientConsentsBackError"
          class="ghost"
          type="button"
        >
          ← Volver al cliente
        </button>

        <div class="card error">
          No se pudieron cargar los consentimientos.
        </div>
      `;

      $('#clientConsentsBackError')
        .onclick = () =>
          window.openAdminClient?.(
            clientId
          );

      return;
    }

    const rows = data || [];
    // Consultamos solicitudes existentes antes de ofrecer acciones que escriben datos.
    const acceptanceIds = [...new Set(rows.map(x => x.acceptance_id).filter(Boolean))];
    let correctionReadOk = true;
    const pendingByAcceptance = new Map();
    if (acceptanceIds.length) {
      const pendingResult = await db.rpc('admin_get_pending_consent_corrections', {p_client_id: clientId});
      if (pendingResult.error) {
        correctionReadOk = false;
        console.error('No se pudieron consultar las correcciones:', pendingResult.error);
      } else {
        (pendingResult.data || []).forEach(request =>
          pendingByAcceptance.set(request.acceptance_id, request));
      }
    }
    const correctionButton = item => {
      if (!item.acceptance_id || item.consent_status !== 'valid') return '';
      if (!correctionReadOk) return `<p class="muted">No se pudo consultar el estado de corrección. Recarga antes de gestionarla.</p>`;
      const pending = pendingByAcceptance.get(item.acceptance_id);
      if (pending) return `
        <div class="notice" style="margin-top:12px;background:#fff4d6;color:#6e5019">
          ⏳ Corrección pendiente de nueva firma. La aceptación original todavía no está sustituida.
          <div class="muted" style="margin-top:4px">Motivo: ${esc(pending.reason || '')}</div>
        </div>
        <button class="secondary" type="button" data-consent-correction-link="${esc(pending.request_id)}" style="width:100%;margin-top:8px">
          🔗 Generar nuevo enlace de corrección
        </button>`;
      return `<button class="ghost" type="button" data-consent-correction-request="${esc(item.acceptance_id)}" style="width:100%;margin-top:8px">
        ✏️ Solicitar corrección
      </button>`;
    };

    const validCount =
      rows.filter(
        item =>
          item.consent_status ===
          'valid'
      ).length;

    content.innerHTML = `
      <button
        id="clientConsentsBack"
        class="ghost"
        type="button"
      >
        ← Volver al cliente
      </button>

      <section class="hero">
        <h2>
          📄 Consentimientos
        </h2>

        <div>
          ${validCount}/${rows.length}
          vigente(s)
        </div>
      </section>

      <div
        style="
          display:grid;
          gap:12px;
        "
      >
        ${
          rows.length
            ? rows
                .map(item => `
                  <article
                    class="card"
                    style="
                      border-left:5px solid ${
                        item.consent_status ===
                        'valid'
                          ? '#176b3a'
                          : item.consent_status ===
                            'historical'
                            ? '#755817'
                            : '#b42318'
                      };
                    "
                  >
                    <div class="row">
                      <div>
                        <h3
                          style="margin-bottom:4px"
                        >
                          ${esc(
                            item.participant_name ||
                            'Participante'
                          )}
                        </h3>

                        <div class="muted">
                          ${
                            item.is_minor
                              ? 'Menor'
                              : 'Adulto'
                          }
                        </div>
                      </div>

                      <strong>
                        ${
                          statusLabels[
                            item.consent_status
                          ] ||
                          esc(
                            item.consent_status
                          )
                        }
                      </strong>
                    </div>

                    ${
                      item.acceptance_id
                        ? `
                          <div
                            style="
                              margin-top:12px;
                              display:flex;
                              gap:7px;
                              flex-wrap:wrap;
                              align-items:center;
                            "
                          >
                            <span
                              class="status confirmed"
                            >
                              v${esc(
                                item.document_version ||
                                '-'
                              )}
                            </span>

                            <span class="muted">
                              ${
                                item.accepted_at
                                  ? new Date(
                                      item.accepted_at
                                    ).toLocaleDateString(
                                      'es-ES'
                                    )
                                  : ''
                              }
                            </span>
                          </div>

                          <div
                            class="muted"
                            style="margin-top:7px"
                          >
                            ${
                              item.is_minor
                                ? `
                                  Autorizado por
                                  ${esc(
                                    item.signer_name ||
                                    'adulto responsable'
                                  )}
                                  ·
                                  ${esc(
                                    roleLabels[
                                      item.signer_role
                                    ] ||
                                    item.signer_role ||
                                    ''
                                  )}
                                `
                                : `
                                  Firmado por
                                  ${esc(
                                    item.signer_name ||
                                    item.participant_name ||
                                    ''
                                  )}
                                `
                            }
                          </div>
<div
  style="
    margin-top:14px;
    display:grid;
    gap:7px;
  "
>
  <div>
    🐴 <strong>Actividad y riesgos:</strong>
    ${
      item.explicit_acceptance === true
        ? '✅ Aceptados'
        : '⚠️ No consta aceptación'
    }
  </div>

  ${
    Number.parseFloat(item.document_version) >= 1.1
      ? `
        <div>
          🔐 <strong>Privacidad:</strong>
          ${
            item.privacy_acknowledged === true
              ? '✅ Información recibida y leída'
              : '⚠️ No consta confirmación'
          }
        </div>

        <div>
          📣 <strong>Comunicaciones comerciales:</strong>
          ${
            item.marketing_consent === true
              ? '✅ Autorizadas'
              : item.marketing_consent === false
                ? '⛔ No autorizadas'
                : '⚪ Sin información'
          }
        </div>

        <div>
          📷 <strong>Imagen, fotografía y vídeo:</strong>
          ${
            item.image_consent === true
              ? '✅ Autorizados'
              : item.image_consent === false
                ? '⛔ No autorizados'
                : '⚪ Sin información'
          }
        </div>
      `
      : `
        <div class="muted">
          🔐 Privacidad · No incluida en esta versión
        </div>

        <div class="muted">
          📣 Comunicaciones comerciales · No incluidas en esta versión
        </div>

        <div class="muted">
          📷 Imagen/fotografía/vídeo · No incluida en esta versión
        </div>
      `
  }
</div>

                          <button
                            class="secondary"
                            type="button"
                            data-consent-pdf="${
                              item.acceptance_id
                            }"
                            style="
                              width:100%;
                              margin-top:14px;
                            "
                          >
                            📄 Ver PDF firmado
                          </button>
                          ${correctionButton(item)}
                        `
                       : `
  <div
    class="muted"
    style="margin-top:12px"
  >
    Esta persona todavía no
    tiene un consentimiento firmado.
  </div>

  <div
    style="
      display:flex;
      flex-wrap:wrap;
      gap:8px;
      margin-top:14px;
    "
  >
    <button
      class="secondary"
      type="button"
      data-client-consent-link="${
        item.customer_participant_id
      }"
      style="flex:1"
    >
      🔗 Generar enlace de firma
    </button>

    <button
      class="ghost"
      type="button"
      data-client-consent-paper="${
        item.customer_participant_id
      }"
      style="flex:1"
    >
      📄 Está firmado en papel
    </button>
  </div>
`
                    }
                  </article>
                `)
                .join('')
            : `
              <div class="card muted">
                Este cliente todavía no tiene
                participantes habituales.
              </div>
            `
        }
      </div>
    `;

    $('#pageTitle').textContent =
      'Consentimientos';

    $('#clientConsentsBack')
      .onclick = () =>
        window.openAdminClient?.(
          clientId
        );

    content
      .querySelectorAll(
        '[data-consent-pdf]'
      )
      .forEach(button => {
        button.onclick = () =>
          openConsentPdf(
            button,
            button.dataset
              .consentPdf
          );
      });
    content.querySelectorAll('[data-consent-correction-request]').forEach(button => {
      button.onclick = async () => {
        if (!isStaff() || !correctionReadOk) return;
        const acceptanceId = button.dataset.consentCorrectionRequest;
        const reasonInput = window.prompt(
          'Motivo de la corrección (10 a 1000 caracteres):\n\n' +
          'Ejemplo: El firmante registró únicamente su nombre, sin apellido.'
        );
        if (reasonInput === null) return;
        const reason = reasonInput.trim();
        if (reason.length < 10 || reason.length > 1000) {
          return toast('El motivo debe tener entre 10 y 1000 caracteres.');
        }
        if (!window.confirm('¿Registrar esta solicitud de corrección?\n\n' +
          'La firma anterior se conservará y no quedará sustituida hasta recibir una nueva firma.')) return;
        button.disabled = true;
        button.textContent = 'Solicitando corrección…';
        try {
          // Comprobación fresca para evitar duplicados si otro usuario actuó antes.
          const existing = await db.rpc('admin_get_pending_consent_corrections', {p_client_id: clientId});
          if (existing.error) throw existing.error;
          if ((existing.data || []).some(r => r.acceptance_id === acceptanceId)) {
            toast('Ya existe una solicitud pendiente.');
            return await openCustomerConsents(clientId);
          }
          const { data: requestId, error } = await db.rpc('admin_request_consent_correction', {
            p_acceptance_id: acceptanceId, p_reason: reason
          });
          if (error) {
            if (error.code === '23505') {
              toast('Ya existe una solicitud pendiente para esta firma.');
              return await openCustomerConsents(clientId);
            }
            throw error;
          }
          if (!requestId) throw new Error('REQUEST_ID_MISSING');
          toast('Solicitud registrada. Vamos a generar el enlace de corrección.');
          await createCorrectionLink(requestId);
          await openCustomerConsents(clientId);
        } catch (error) {
          console.error('Error solicitando corrección:', error);
          toast('No se pudo completar la solicitud. Revisa el estado antes de repetirla.');
          await openCustomerConsents(clientId);
        } finally {
          if (button.isConnected) {
            button.disabled = false;
            button.textContent = '✏️ Solicitar corrección';
          }
        }
      };
    });
    content.querySelectorAll('[data-consent-correction-link]').forEach(button => {
      button.onclick = async () => {
        if (!isStaff() || !correctionReadOk) return;
        if (!confirm('Se revocará cualquier enlace de corrección anterior sin utilizar. ¿Generar uno nuevo?')) return;
        button.disabled = true;
        const original = button.textContent;
        button.textContent = 'Generando enlace…';
        try { await createCorrectionLink(button.dataset.consentCorrectionLink); }
        finally { if (button.isConnected) { button.disabled = false; button.textContent = original; } }
      };
    });
    content
  .querySelectorAll(
    '[data-client-consent-link]'
  )
  .forEach(button => {
    button.onclick = async () => {
      const participantId =
        button.dataset
          .clientConsentLink;

      const originalText =
        button.textContent;

      button.disabled = true;
      button.textContent =
        'Generando enlace…';

      const {
        data,
        error
      } = await db.rpc(
        'admin_create_customer_participant_consent_token',
        {
          p_customer_participant_id:
            participantId,

          p_valid_hours: 72
        }
      );

      if (error) {
        console.error(
          'Error generando enlace:',
          error
        );

        button.disabled = false;
        button.textContent =
          originalText;

        if (
          error.message?.includes(
            'CONSENT_ALREADY_ACCEPTED'
          )
        ) {
          return toast(
            'Esta persona ya tiene el consentimiento digital firmado.'
          );
        }

        if (
          error.message?.includes(
            'ACTIVE_LIABILITY_DOCUMENT_NOT_FOUND'
          )
        ) {
          return toast(
            'No existe un documento de consentimiento activo.'
          );
        }

        return toast(
          'No se pudo generar el enlace de firma.'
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
            ? 'El enlace se ha copiado al portapapeles.'
            : 'Copia el enlace en la siguiente ventana.'
        )
      );

      window.prompt(
        'Copia este enlace de consentimiento:',
        url
      );

      button.disabled = false;
      button.textContent =
        originalText;
    };
  });
    content
  .querySelectorAll(
    '[data-client-consent-paper]'
  )
  .forEach(button => {
    button.onclick = async () => {
      const participantId =
        button.dataset
          .clientConsentPaper;

      const confirmed =
        confirm(
          '¿Confirmas que has comprobado el consentimiento firmado en papel?\n\n' +
          'Se registrarán automáticamente la fecha, la hora y tu usuario.'
        );

      if (!confirmed) {
        return;
      }

      const originalText =
        button.textContent;

      button.disabled = true;
      button.textContent =
        'Registrando…';

      const {
        data,
        error
      } = await db.rpc(
        'admin_register_customer_participant_paper_consent',
        {
          p_customer_participant_id:
            participantId
        }
      );

      if (error) {
        console.error(
          'Error registrando papel:',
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

        return toast(
          'No se pudo registrar el consentimiento en papel.'
        );
      }

      toast(
        'Consentimiento en papel registrado.'
      );

      await openCustomerConsents(
        clientId
      );
    };
  });
  }

  async function createCorrectionLink(requestId) {
    try {
      const { data, error } = await db.rpc('admin_create_consent_correction_token', {
        p_request_id: requestId, p_valid_hours: 72
      });
      if (error) throw error;
      const result = Array.isArray(data) ? data[0] : data;
      if (!result?.token) throw new Error('CORRECTION_TOKEN_MISSING');
      const url = new URL(window.location.pathname, window.location.origin);
      url.searchParams.set('consent', result.token);
      let copied = false;
      try { await navigator.clipboard.writeText(url.href); copied = true; }
      catch (clipboardError) { console.warn('No se pudo copiar:', clipboardError); }
      alert('Enlace de corrección generado para ' + (result.participant_name || 'participante') +
        '.\nVersión: ' + (result.document_version || '-') +
        '.\nCaduca: ' + new Date(result.expires_at).toLocaleString('es-ES') +
        '.\n' + (copied ? 'Enlace copiado al portapapeles.' : 'Copia el enlace en la siguiente ventana.') +
        '\nNo se envía automáticamente al cliente.');
      window.prompt('Copia y conserva el enlace de corrección:', url.href);
      return true;
    } catch (error) {
      console.error('Error generando enlace de corrección:', error);
      toast('La solicitud puede estar pendiente, pero no se generó el enlace. Recarga la ficha y utiliza «Generar nuevo enlace de corrección».');
      return false;
    }
  }

  async function openConsentPdf(
    button,
    acceptanceId
  ) {
    /*
      Abrimos primero una pestaña vacía
      para evitar que el navegador bloquee
      la apertura después de la llamada
      asíncrona.
    */
    const pdfWindow =
      window.open(
        '',
        '_blank'
      );

    if (pdfWindow) {
      pdfWindow.document.write(`
        <div
          style="
            font-family:Arial,sans-serif;
            padding:30px;
          "
        >
          Generando documento firmado…
        </div>
      `);
    }

    const originalText =
      button.textContent;

    button.disabled = true;
    button.textContent =
      'Preparando PDF…';

    try {
      const {
        data,
        error
      } = await db.functions.invoke(
        'generate-consent-pdf',
        {
          body: {
            acceptance_id:
              acceptanceId
          }
        }
      );

      if (
        error ||
        data?.success !== true ||
        !data?.signed_url
      ) {
        console.error(
          'Error generando PDF:',
          error,
          data
        );

        if (pdfWindow) {
          pdfWindow.close();
        }

        const detail =
          data?.error ||
          error?.message ||
          'Error desconocido';

        return toast(
          'No se pudo preparar el PDF: ' +
          detail
        );
      }

      /*
        La URL es temporal y caduca en
        aproximadamente cinco minutos.
      */
      if (pdfWindow) {
        pdfWindow.location.href =
          data.signed_url;
      } else {
        window.location.href =
          data.signed_url;
      }

      toast(
        data.reused
          ? 'PDF firmado abierto.'
          : 'PDF firmado generado y guardado.'
      );

    } catch (error) {
      console.error(
        'Error abriendo PDF:',
        error
      );

      if (pdfWindow) {
        pdfWindow.close();
      }

      toast(
        'No se pudo abrir el PDF firmado.'
      );

    } finally {
      button.disabled = false;
      button.textContent =
        originalText;
    }
  }

  window.openCustomerConsents =
    openCustomerConsents;
})();
