(() => {
  const isStaff = () =>
    state.profile &&
    ['staff', 'admin'].includes(
      state.profile.role
    );

  const roleLabels = {
    self: 'La propia persona',
    parent: 'Padre o madre',
    guardian: 'Tutor/a legal',
    authorized_adult:
      'Persona adulta autorizada'
  };

  const documentTypeLabels = {
    dni: 'DNI',
    nie: 'NIE',
    passport: 'Pasaporte',
    other: 'Otro documento oficial'
  };

  const statusLabels = {
    valid: '✅ Consentimiento vigente',
    historical: '📚 Consentimiento histórico',
    not_signed: '⚠️ Sin consentimiento firmado'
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
        'Error cargando consentimientos del cliente:',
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
          participante(s) con consentimiento vigente
        </div>
      </section>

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
                      <h3>
                        ${esc(
                          item.participant_name ||
                          'Participante'
                        )}
                      </h3>

                      <div class="muted">
                        ${
                          item.is_minor
                            ? 'Participante menor'
                            : 'Participante adulto'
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
                          class="admin-meta"
                          style="margin-top:12px"
                        >
                          <div>
                            <strong>
                              Documento
                            </strong>
                            <br>
                            ${esc(
                              item.document_title ||
                              'Consentimiento'
                            )}
                          </div>

                          <div>
                            <strong>
                              Versión
                            </strong>
                            <br>
                            ${esc(
                              item.document_version ||
                              '-'
                            )}
                          </div>

                          <div>
                            <strong>
                              Firmado
                            </strong>
                            <br>
                            ${
                              item.accepted_at
                                ? new Date(
                                    item.accepted_at
                                  )
                                    .toLocaleString(
                                      'es-ES'
                                    )
                                : '-'
                            }
                          </div>

                          <div>
                            <strong>
                              Firmante
                            </strong>
                            <br>
                            ${esc(
                              item.signer_name ||
                              '-'
                            )}
                          </div>

                          <div>
                            <strong>
                              Relación
                            </strong>
                            <br>
                            ${esc(
                              roleLabels[
                                item.signer_role
                              ] ||
                              item.signer_role ||
                              '-'
                            )}
                          </div>

                          <div>
                            <strong>
                              Identificación
                            </strong>
                            <br>
                            ${esc(
                              documentTypeLabels[
                                item
                                  .signer_document_type
                              ] ||
                              item
                                .signer_document_type ||
                              '-'
                            )}
                            ${
                              item
                                .signer_document_number
                                ? ` · ${esc(
                                    item
                                      .signer_document_number
                                  )}`
                                : ''
                            }
                          </div>
                        </div>

                        <div class="admin-actions">
                          <button
                            class="secondary"
                            type="button"
                            data-consent-view="${
                              item.acceptance_id
                            }"
                          >
                            📄 Ver consentimiento firmado
                          </button>
                        </div>
                      `
                      : `
                        <div
                          class="notice"
                          style="margin-top:12px"
                        >
                          Todavía no existe un
                          consentimiento firmado para
                          esta persona.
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
        '[data-consent-view]'
      )
      .forEach(button => {
        button.onclick = () =>
          openConsentAcceptance(
            button.dataset
              .consentView,
            clientId
          );
      });
  }

  async function openConsentAcceptance(
    acceptanceId,
    clientId
  ) {
    content.innerHTML = `
      <div class="card muted">
        Cargando consentimiento firmado…
      </div>
    `;

    const {
      data,
      error
    } = await db.rpc(
      'admin_get_consent_acceptance',
      {
        p_acceptance_id:
          acceptanceId
      }
    );

    if (error) {
      console.error(
        'Error cargando consentimiento firmado:',
        error
      );

      toast(
        'No se pudo cargar el consentimiento firmado.'
      );

      return openCustomerConsents(
        clientId
      );
    }

    const acceptance =
      Array.isArray(data)
        ? data[0]
        : data;

    if (!acceptance) {
      toast(
        'No se encontró el consentimiento.'
      );

      return openCustomerConsents(
        clientId
      );
    }

    content.innerHTML = `
      <button
        id="consentAcceptanceBack"
        class="ghost"
        type="button"
      >
        ← Consentimientos
      </button>

      <section class="hero">
        <h2>
          📄 Consentimiento firmado
        </h2>

        <div>
          ${esc(
            acceptance.participant_name
          )}
        </div>
      </section>

      <section class="card">
        <h3>
          ${esc(
            acceptance.document_title
          )}
        </h3>

        <div class="muted">
          Versión
          ${esc(
            acceptance.document_version
          )}
        </div>

        <div
          class="admin-meta"
          style="margin-top:14px"
        >
          <div>
            <strong>
              Participante
            </strong>
            <br>
            ${esc(
              acceptance.participant_name
            )}
          </div>

          <div>
            <strong>
              Tipo
            </strong>
            <br>
            ${
              acceptance.is_minor
                ? 'Menor'
                : 'Adulto'
            }
          </div>

          <div>
            <strong>
              Firmante
            </strong>
            <br>
            ${esc(
              acceptance.signer_name ||
              '-'
            )}
          </div>

          <div>
            <strong>
              Relación
            </strong>
            <br>
            ${esc(
              roleLabels[
                acceptance.signer_role
              ] ||
              acceptance.signer_role ||
              '-'
            )}
          </div>

          <div>
            <strong>
              Documento
            </strong>
            <br>
            ${esc(
              documentTypeLabels[
                acceptance
                  .signer_document_type
              ] ||
              acceptance
                .signer_document_type ||
              '-'
            )}

            ${
              acceptance
                .signer_document_number
                ? ` · ${esc(
                    acceptance
                      .signer_document_number
                  )}`
                : ''
            }
          </div>

          <div>
            <strong>
              Fecha de aceptación
            </strong>
            <br>
            ${
              new Date(
                acceptance.accepted_at
              ).toLocaleString(
                'es-ES'
              )
            }
          </div>
        </div>
      </section>

      <section class="card">
        <h3>
          Texto aceptado
        </h3>

        <div
          style="
            margin-top:12px;
            line-height:1.55;
          "
        >
          ${esc(
            acceptance.document_text ||
            ''
          ).replaceAll(
            '\n',
            '<br>'
          )}
        </div>
      </section>

      ${
        acceptance.signature_path
          ? `
            <section class="card">
              <h3>
                ✍️ Firma
              </h3>

              <div class="muted">
                La firma está almacenada de
                forma privada.
              </div>

              <div
                style="margin-top:10px"
              >
                ${
                  acceptance.signature_path
                    ? '✅ Firma disponible'
                    : 'Firma no disponible'
                }
              </div>
            </section>
          `
          : ''
      }
    `;

    $('#pageTitle').textContent =
      'Consentimiento firmado';

    $('#consentAcceptanceBack')
      .onclick = () =>
        openCustomerConsents(
          clientId
        );
  }

  window.openCustomerConsents =
    openCustomerConsents;
})();
