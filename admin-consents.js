(() => {
  const ADMIN_ROLES = [
    'staff',
    'admin'
  ];

  let currentSearch = '';
  let currentFrom = '';
  let currentTo = '';
  let currentStatus = '';

  const isAdmin = () =>
    !!state.profile &&
    ADMIN_ROLES.includes(
      state.profile.role
    );
function installConsentSearchButton() {
  if (
    !isAdmin() ||
    document.querySelector(
      '#openAdminConsents'
    )
  ) {
    return;
  }

  const check = () => {
    if (
      state.view !== 'admin'
    ) {
      return;
    }

    const hero =
      content.querySelector(
        '.hero'
      );

    if (
      !hero ||
      document.querySelector(
        '#openAdminConsents'
      )
    ) {
      return;
    }

    const button =
      document.createElement(
        'button'
      );

    button.id =
      'openAdminConsents';

    button.type =
      'button';

    button.className =
      'secondary calendar-launch';

    button.textContent =
      '📄 Consentimientos';

    button.onclick = () =>
      openAdminConsents();

    /*
      Orden preferido:
      Clientes
      Bonos
      Consentimientos

      Si Bonos todavía no se ha cargado,
      intentamos colocarlo después de Clientes.
    */
    const passes =
      document.querySelector(
        '#openPasses'
      );

    const clients =
      document.querySelector(
        '#openClients'
      );

    if (passes) {
      passes.insertAdjacentElement(
        'afterend',
        button
      );
    } else if (clients) {
      clients.insertAdjacentElement(
        'afterend',
        button
      );
    } else {
      hero.insertAdjacentElement(
        'afterend',
        button
      );
    }
  };

  new MutationObserver(
    check
  ).observe(
    content,
    {
      childList: true,
      subtree: true
    }
  );

  check();
}
  function todayKey() {
    const now = new Date();

    return [
      now.getFullYear(),
      String(
        now.getMonth() + 1
      ).padStart(2, '0'),
      String(
        now.getDate()
      ).padStart(2, '0')
    ].join('-');
  }

  function formatConsentStatus(
    status
  ) {
    const labels = {
      accepted:
        '✅ Digital',

      accepted_paper:
        '📄 Papel',

      pending:
        '⚠️ Pendiente',

      not_participating:
        '🚫 No participó',

      identity_required:
        '🔗 Falta vincular',

      document_not_active:
        '⚪ Sin documento activo'
    };

    return labels[status] ||
      status ||
      '-';
  }

  function decisionLabel(
    value,
    version
  ) {
    if (
      version === '1.0' ||
      value === null ||
      value === undefined
    ) {
      return 'No incluido';
    }

    return value
      ? '✅ Sí'
      : '⛔ No';
  }

  async function openAdminConsents(
    options = {}
  ) {
    if (!isAdmin()) {
      return toast(
        'No tienes permisos de administración.'
      );
    }

    if (options.today) {
      currentFrom =
        todayKey();

      currentTo =
        todayKey();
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
      'admin_search_consents',
      {
        p_search:
          currentSearch || null,

        p_from:
          currentFrom || null,

        p_to:
          currentTo || null,

        p_status:
          currentStatus || null
      }
    );

    if (error) {
      console.error(
        'Error cargando consentimientos:',
        error
      );

      content.innerHTML = `
        <button
          id="adminConsentsBack"
          class="ghost"
          type="button"
        >
          ← Volver a Gestión
        </button>

        <div class="card error">
          No se pudieron cargar los
          consentimientos.
        </div>
      `;

      $('#adminConsentsBack')
        .onclick = () =>
          setView('admin');

      return;
    }

    const rows =
      data || [];

    renderConsentSearch(
      rows
    );
  }

  function renderConsentSearch(
    rows
  ) {
    const pendingCount =
      rows.filter(
        row =>
          [
            'pending',
            'identity_required',
            'document_not_active'
          ].includes(
            row.consent_status
          )
      ).length;

    const digitalCount =
      rows.filter(
        row =>
          row.consent_status ===
          'accepted'
      ).length;

    const paperCount =
      rows.filter(
        row =>
          row.consent_status ===
          'accepted_paper'
      ).length;

    const absentCount =
      rows.filter(
        row =>
          row.consent_status ===
          'not_participating'
      ).length;

    content.innerHTML = `
      <button
        id="adminConsentsBack"
        class="ghost"
        type="button"
      >
        ← Volver a Gestión
      </button>

      <section class="hero">
        <h2>
          📄 Consentimientos
        </h2>

        <div>
          ${rows.length}
          resultado(s)
        </div>
      </section>

      <div
        class="admin-meta"
        style="margin-bottom:12px"
      >
        <div>
          <strong>✅ Digital</strong>
          <br>
          ${digitalCount}
        </div>

        <div>
          <strong>📄 Papel</strong>
          <br>
          ${paperCount}
        </div>

        <div>
          <strong>⚠️ Pendientes</strong>
          <br>
          ${pendingCount}
        </div>

        <div>
          <strong>🚫 No participó</strong>
          <br>
          ${absentCount}
        </div>
      </div>

      <section class="card">
        <label>
          🔎 Cliente o participante

          <input
            id="consentSearchText"
            type="search"
            placeholder="Nombre"
            value="${esc(
              currentSearch
            )}"
          >
        </label>

        <div class="admin-meta">
          <div>
            <label>
              Desde

              <input
                id="consentSearchFrom"
                type="date"
                value="${esc(
                  currentFrom
                )}"
              >
            </label>
          </div>

          <div>
            <label>
              Hasta

              <input
                id="consentSearchTo"
                type="date"
                value="${esc(
                  currentTo
                )}"
              >
            </label>
          </div>
        </div>

        <label>
          Estado

          <select
            id="consentSearchStatus"
          >
            <option value="">
              Todos
            </option>

            <option value="pending">
              ⚠️ Pendiente
            </option>

            <option value="accepted">
              ✅ Digital
            </option>

            <option value="accepted_paper">
              📄 Papel
            </option>

            <option value="identity_required">
              🔗 Falta vincular
            </option>

            <option value="not_participating">
              🚫 No participó
            </option>
          </select>
        </label>

        <div
          style="
            display:flex;
            gap:8px;
            flex-wrap:wrap;
            margin-top:12px;
          "
        >
          <button
            id="consentSearchApply"
            class="primary"
            type="button"
          >
            Buscar
          </button>

          <button
            id="consentSearchToday"
            class="secondary"
            type="button"
          >
            📅 Hoy
          </button>

          <button
            id="consentSearchClear"
            class="ghost"
            type="button"
          >
            Limpiar
          </button>
        </div>
      </section>

      ${
        rows.length
          ? rows
              .map(
                consentResultCard
              )
              .join('')
          : `
            <div class="card muted">
              No hay consentimientos que
              coincidan con los filtros.
            </div>
          `
      }
    `;

    $('#pageTitle')
      .textContent =
      'Consentimientos';

    $('#adminConsentsBack')
      .onclick = () =>
        setView('admin');

    $('#consentSearchStatus')
      .value =
      currentStatus;

    $('#consentSearchApply')
      .onclick = async () => {
        currentSearch =
          $('#consentSearchText')
            .value
            .trim();

        currentFrom =
          $('#consentSearchFrom')
            .value;

        currentTo =
          $('#consentSearchTo')
            .value;

        currentStatus =
          $('#consentSearchStatus')
            .value;

        await openAdminConsents();
      };

    $('#consentSearchToday')
      .onclick = async () => {
        currentFrom =
          todayKey();

        currentTo =
          todayKey();

        await openAdminConsents();
      };

    $('#consentSearchClear')
      .onclick = async () => {
        currentSearch = '';
        currentFrom = '';
        currentTo = '';
        currentStatus = '';

        await openAdminConsents();
      };

    bindConsentResultActions();
  }

  function consentResultCard(
    item
  ) {
    const date =
      item.starts_at
        ? new Date(
            item.starts_at
          ).toLocaleDateString(
            'es-ES'
          )
        : '-';

    const hour =
      item.starts_at
        ? new Intl.DateTimeFormat(
            'es-ES',
            {
              hour:
                '2-digit',

              minute:
                '2-digit'
            }
          ).format(
            new Date(
              item.starts_at
            )
          )
        : '-';

    const isDigital =
      item.consent_status ===
      'accepted';

    return `
      <article
        class="card"
        style="
          border-left:5px solid ${
            isDigital
              ? '#176b3a'
              : item.consent_status ===
                  'accepted_paper'
                ? '#176b3a'
                : item.consent_status ===
                    'not_participating'
                  ? '#52605a'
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
              Cliente:
              ${esc(
                item.client_name ||
                '-'
              )}
            </div>
          </div>

          <strong>
            ${esc(
              formatConsentStatus(
                item.consent_status
              )
            )}
          </strong>
        </div>

        <div
          class="muted"
          style="margin-top:8px"
        >
          ${esc(
            item.service_name ||
            'Actividad'
          )}
          · ${date}
          · ${hour}
        </div>

        ${
          item.document_version
            ? `
              <div
                style="margin-top:8px"
              >
                <strong>
                  Versión
                  ${esc(
                    item.document_version
                  )}
                </strong>
              </div>
            `
            : ''
        }

        ${
          isDigital
            ? `
              <div
                style="
                  margin-top:10px;
                  display:grid;
                  gap:5px;
                "
              >
                <div>
                  🐴
                  <strong>
                    Riesgos:
                  </strong>
                  ${
                    item
                      .explicit_acceptance
                      ? '✅ Sí'
                      : '⚠️ No consta'
                  }
                </div>

                <div>
                  🔐
                  <strong>
                    Privacidad:
                  </strong>
                  ${
                    decisionLabel(
                      item
                        .privacy_acknowledged,
                      item
                        .document_version
                    )
                  }
                </div>

                <div>
                  📣
                  <strong>
                    Comercial:
                  </strong>
                  ${
                    decisionLabel(
                      item
                        .marketing_consent,
                      item
                        .document_version
                    )
                  }
                </div>

                <div>
                  📷
                  <strong>
                    Imagen:
                  </strong>
                  ${
                    decisionLabel(
                      item.image_consent,
                      item
                        .document_version
                    )
                  }
                </div>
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
                style="margin-top:8px"
              >
                Registrado:
                ${
                  item
                    .paper_recorded_at
                    ? new Date(
                        item
                          .paper_recorded_at
                      )
                      .toLocaleString(
                        'es-ES'
                      )
                    : '-'
                }

                ${
                  item
                    .paper_recorded_by_name
                    ? ` · Por ${esc(
                        item
                          .paper_recorded_by_name
                      )}`
                    : ''
                }
              </div>
            `
            : ''
        }

        ${
          item.consent_status ===
            'not_participating'
            ? `
              <div
                class="muted"
                style="margin-top:8px"
              >
                Registrado:
                ${
                  item
                    .attendance_recorded_at
                    ? new Date(
                        item
                          .attendance_recorded_at
                      )
                      .toLocaleString(
                        'es-ES'
                      )
                    : '-'
                }

                ${
                  item
                    .attendance_recorded_by_name
                    ? ` · Por ${esc(
                        item
                          .attendance_recorded_by_name
                      )}`
                    : ''
                }
              </div>
            `
            : ''
        }

        <div
          class="admin-actions"
          style="margin-top:12px"
        >
          ${
            item.acceptance_id
              ? `
                <button
                  class="secondary"
                  type="button"
                  data-consent-result-pdf="${
                    item.acceptance_id
                  }"
                >
                  📄 Ver PDF
                </button>
              `
              : ''
          }

          ${
            item.consent_status ===
              'pending'
              ? `
                <button
                  class="ghost"
                  type="button"
                  data-consent-result-link="${
                    item
                      .booking_participant_id
                  }"
                >
                  🔗 Generar enlace
                </button>

                <button
                  class="ghost"
                  type="button"
                  data-consent-result-paper="${
                    item
                      .booking_participant_id
                  }"
                >
                  📄 Papel
                </button>

                <button
                  class="ghost"
                  type="button"
                  data-consent-result-absent="${
                    item
                      .booking_participant_id
                  }"
                >
                  🚫 No participó
                </button>
              `
              : ''
          }

          ${
            item.consent_status ===
              'identity_required'
              ? `
                <button
                  class="secondary"
                  type="button"
                  data-consent-open-booking="${
                    item.booking_id
                  }"
                >
                  🔗 Gestionar vinculación
                </button>

                <button
                  class="ghost"
                  type="button"
                  data-consent-result-absent="${
                    item
                      .booking_participant_id
                  }"
                >
                  🚫 No participó
                </button>
              `
              : ''
          }
        </div>
      </article>
    `;
  }

  function bindConsentResultActions() {
    content
      .querySelectorAll(
        '[data-consent-result-pdf]'
      )
      .forEach(button => {
        button.onclick =
          async () => {
            const acceptanceId =
              button.dataset
                .consentResultPdf;

            const pdfWindow =
              window.open(
                '',
                '_blank'
              );

            const originalText =
              button.textContent;

            button.disabled = true;
            button.textContent =
              'Preparando PDF…';

            const {
              data,
              error
            } =
              await db.functions.invoke(
                'generate-consent-pdf',
                {
                  body: {
                    acceptance_id:
                      acceptanceId
                  }
                }
              );

            button.disabled = false;
            button.textContent =
              originalText;

            if (
              error ||
              !data?.signed_url
            ) {
              pdfWindow?.close();

              console.error(
                error,
                data
              );

              return toast(
                'No se pudo abrir el PDF.'
              );
            }

            if (pdfWindow) {
              pdfWindow.location.href =
                data.signed_url;
            } else {
              window.location.href =
                data.signed_url;
            }
          };
      });

    /*
      De momento reutilizamos Gestión
      para las acciones que ya están
      totalmente probadas allí.
    */
    content
      .querySelectorAll(
        '[data-consent-open-booking]'
      )
      .forEach(button => {
        button.onclick = () => {
          toast(
            'Abre esta reserva desde Gestión para vincular el participante.'
          );

          setView('admin');
        };
      });

    content
      .querySelectorAll(
        '[data-consent-result-link], ' +
        '[data-consent-result-paper], ' +
        '[data-consent-result-absent]'
      )
      .forEach(button => {
        button.onclick = () => {
          toast(
            'Abre esta reserva desde Gestión para realizar esta acción.'
          );

          setView('admin');
        };
      });
  }

  window.openAdminConsents =
    openAdminConsents;

const consentSearchTimer =
  setInterval(
    () => {
      if (
        state.profile &&
        isAdmin()
      ) {
        installConsentSearchButton();

        clearInterval(
          consentSearchTimer
        );
      }
    },
    250
  );
})();
