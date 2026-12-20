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
