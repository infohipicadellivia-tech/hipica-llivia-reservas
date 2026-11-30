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
                            tiene un consentimiento
                            firmado.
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
