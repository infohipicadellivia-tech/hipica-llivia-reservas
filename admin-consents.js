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
      Solo creamos el botón.
      admin-dashboard-layout.js
      se encargará de moverlo
      dentro de Gestión.
    */
    hero.insertAdjacentElement(
      'afterend',
      button
    );
  };

  const observer =
    new MutationObserver(
      check
    );

  observer.observe(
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
    value === null ||
    value === undefined
  ) {
    return Number.parseFloat(
      version || '0'
    ) >= 1.1
      ? '⚪ No consta'
      : 'No incluido en esta versión';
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
  data-consent-link-participant="${
    item.booking_participant_id
  }"
  data-consent-link-booking="${
    item.booking_id
  }"
  data-consent-link-name="${esc(
    item.participant_name ||
    'Participante'
  )}"
  data-consent-link-minor="${
    item.is_minor
      ? 'true'
      : 'false'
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

  /*
    ========================================
    VER PDF
    ========================================
  */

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
              'Error abriendo PDF:',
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
    ========================================
    GENERAR ENLACE DIGITAL
    ========================================
  */

  content
    .querySelectorAll(
      '[data-consent-result-link]'
    )
    .forEach(button => {
      button.onclick =
        async () => {

          const participantId =
            button.dataset
              .consentResultLink;

          const originalText =
            button.textContent;

          button.disabled = true;

          button.textContent =
            'Generando enlace…';

          const {
            data,
            error
          } = await db.rpc(
            'admin_create_consent_signing_token',
            {
              p_booking_participant_id:
                participantId,

              p_valid_hours:
                72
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
                'ACTIVE_LIABILITY_DOCUMENT_NOT_FOUND'
              )
            ) {
              return toast(
                'El documento de consentimiento no está activo.'
              );
            }


            if (
              error.message?.includes(
                'CONSENT_ALREADY_ACCEPTED'
              )
            ) {
              await openAdminConsents();

              return toast(
                'Esta persona ya tiene el consentimiento digital firmado.'
              );
            }


            if (
              error.message?.includes(
                'PARTICIPANT_IDENTITY_REQUIRED'
              )
            ) {
              await openAdminConsents();

              return toast(
                'Primero debes vincular este participante.'
              );
            }


            return toast(
              'No se pudo generar el enlace.'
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
            window.location.origin +
            window.location.pathname +
            '?consent=' +
            encodeURIComponent(
              result.token
            );


          let copied = false;


          try {
            await navigator
              .clipboard
              .writeText(
                url
              );

            copied = true;

          } catch (
            clipboardError
          ) {
            console.warn(
              'No se pudo copiar automáticamente:',
              clipboardError
            );
          }


          alert(
            'Enlace de consentimiento generado.\n\n' +

            `Participante: ${
              result.participant_name ||
              'Participante'
            }\n` +

            `Versión: ${
              result.document_version ||
              '-'
            }\n` +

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


  /*
    ========================================
    REGISTRAR FIRMA EN PAPEL
    ========================================
  */

  content
    .querySelectorAll(
      '[data-consent-result-paper]'
    )
    .forEach(button => {
      button.onclick =
        async () => {

          const participantId =
            button.dataset
              .consentResultPaper;


          const confirmed =
            confirm(
              '¿Confirmas que has comprobado físicamente el consentimiento firmado en papel?\n\n' +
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
            'admin_register_paper_consent',
            {
              p_booking_participant_id:
                participantId
            }
          );


          if (error) {
            console.error(
              'Error registrando consentimiento en papel:',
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
              await openAdminConsents();

              return toast(
                'Esta persona ya tiene consentimiento digital.'
              );
            }


            if (
              error.message?.includes(
                'PARTICIPANT_IDENTITY_REQUIRED'
              )
            ) {
              await openAdminConsents();

              return toast(
                'Primero debes vincular este participante.'
              );
            }


            return toast(
              'No se pudo registrar el consentimiento en papel.'
            );
          }


          const result =
            Array.isArray(data)
              ? data[0]
              : data;


          toast(
            result?.participant_name
              ? `Consentimiento en papel registrado para ${result.participant_name}.`
              : 'Consentimiento en papel registrado.'
          );


          /*
            Recarga manteniendo:
            - búsqueda
            - fechas
            - estado
          */
          await openAdminConsents();
        };
    });


  /*
    ========================================
    NO PARTICIPÓ
    ========================================
  */

  content
    .querySelectorAll(
      '[data-consent-result-absent]'
    )
    .forEach(button => {
      button.onclick =
        async () => {

          const participantId =
            button.dataset
              .consentResultAbsent;


          const confirmed =
            confirm(
              '¿Confirmas que esta persona finalmente NO participó en esta actividad?\n\n' +
              'Este cambio afecta únicamente a esta reserva.'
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
            'admin_mark_booking_participant_not_participating',
            {
              p_booking_participant_id:
                participantId
            }
          );


          if (error) {
            console.error(
              'Error registrando no participación:',
              error
            );

            button.disabled = false;

            button.textContent =
              originalText;

            return toast(
              'No se pudo registrar que la persona no participó.'
            );
          }


          const result =
            Array.isArray(data)
              ? data[0]
              : data;


          toast(
            result?.participant_name
              ? `${result.participant_name} marcado como no participante.`
              : 'No participación registrada.'
          );


          /*
            El resultado debe cambiar
            inmediatamente de estado.
          */
          await openAdminConsents();
        };
    });


  /*
    ========================================
    VINCULACIÓN

    Por ahora mantenemos esta acción
    en Gestión porque tiene selección
    entre identidades habituales y creación
    de una identidad nueva.
    ========================================
  */

 /*
  ========================================
  VINCULAR O CREAR IDENTIDAD HABITUAL
  ========================================
*/

content
  .querySelectorAll(
    '[data-consent-link-participant]'
  )
  .forEach(button => {
    button.onclick =
      async () => {

        const bookingParticipantId =
          button.dataset
            .consentLinkParticipant;

        const participantName =
          button.dataset
            .consentLinkName ||
          'Participante';

        const isMinor =
          button.dataset
            .consentLinkMinor ===
          'true';

        const originalText =
          button.textContent;

        button.disabled = true;

        button.textContent =
          'Cargando identidades…';


        /*
          Recuperamos únicamente las
          identidades habituales compatibles
          con este participante de reserva.
        */
        const {
          data: candidateRows,
          error: candidatesError
        } = await db.rpc(
          'admin_get_participant_link_candidates',
          {
            p_booking_participant_id:
              bookingParticipantId
          }
        );


        if (candidatesError) {
          console.error(
            'Error cargando candidatos de vinculación:',
            candidatesError
          );

          button.disabled = false;

          button.textContent =
            originalText;

          return toast(
            'No se pudieron cargar las identidades habituales.'
          );
        }


        const candidates =
          candidateRows || [];


        const options =
          candidates.length
            ? candidates
                .map(
                  (
                    participant,
                    index
                  ) =>
                    `${index + 1}. ${
                      participant.full_name
                    }`
                )
                .join('\n')
            : 'No hay identidades habituales compatibles.';


        const choice =
          window.prompt(
            'Participante de la reserva:\n' +
            `${participantName}\n\n` +

            'Selecciona la identidad habitual correcta:\n\n' +

            options +

            '\n\n' +

            `0. ➕ Crear "${participantName}" como participante habitual\n\n` +

            'Escribe el número:'
          );


        if (choice === null) {
          button.disabled = false;

          button.textContent =
            originalText;

          return;
        }


        /*
          0 = crear una identidad habitual
          y vincularla inmediatamente.
        */
        if (
          choice.trim() === '0'
        ) {
          const confirmedCreate =
            confirm(
              '¿Crear un nuevo participante habitual?\n\n' +

              `Nombre: ${participantName}\n` +

              `Tipo: ${
                isMinor
                  ? 'Menor'
                  : 'Adulto'
              }\n\n` +

              'Antes de continuar, comprueba que esta persona no aparece ya en la lista anterior.\n\n' +

              'Se creará en la ficha del cliente y se vinculará a esta reserva.'
            );


          if (!confirmedCreate) {
            button.disabled = false;

            button.textContent =
              originalText;

            return;
          }


          button.textContent =
            'Creando participante…';


          const {
            data: createRows,
            error: createError
          } = await db.rpc(
            'admin_create_and_link_booking_participant',
            {
              p_booking_participant_id:
                bookingParticipantId
            }
          );


          if (createError) {
            console.error(
              'Error creando y vinculando participante:',
              createError
            );

            button.disabled = false;

            button.textContent =
              originalText;


            if (
              createError.message?.includes(
                'PARTICIPANT_ALREADY_LINKED'
              )
            ) {
              await openAdminConsents();

              return toast(
                'Este participante ya estaba vinculado.'
              );
            }


            return toast(
              'No se pudo crear y vincular el participante habitual.'
            );
          }


          const created =
            Array.isArray(
              createRows
            )
              ? createRows[0]
              : createRows;


          toast(
            created?.participant_name
              ? `${created.participant_name} creado y vinculado correctamente.`
              : 'Participante creado y vinculado correctamente.'
          );


          /*
            Conserva búsqueda, fechas
            y filtro de estado.
          */
          await openAdminConsents();

          return;
        }


        const optionNumber =
          Number(
            choice.trim()
          );


        if (
          !Number.isInteger(
            optionNumber
          ) ||
          optionNumber < 1 ||
          optionNumber >
            candidates.length
        ) {
          button.disabled = false;

          button.textContent =
            originalText;

          return toast(
            'Selecciona un número válido.'
          );
        }


        const selectedParticipant =
          candidates[
            optionNumber - 1
          ];


        const confirmedLink =
          confirm(
            '¿Confirmas la vinculación?\n\n' +

            `Participante de la reserva: ${participantName}\n` +

            `Identidad habitual: ${
              selectedParticipant
                .full_name
            }\n\n` +

            'La vinculación permitirá reutilizar un consentimiento vigente de esta identidad cuando corresponda.'
          );


        if (!confirmedLink) {
          button.disabled = false;

          button.textContent =
            originalText;

          return;
        }


        button.textContent =
          'Vinculando…';


        const {
          error: linkError
        } = await db.rpc(
          'admin_link_booking_participant',
          {
            p_booking_participant_id:
              bookingParticipantId,

            p_customer_participant_id:
              selectedParticipant
                .customer_participant_id
          }
        );


        if (linkError) {
          console.error(
            'Error vinculando participante:',
            linkError
          );

          button.disabled = false;

          button.textContent =
            originalText;


          if (
            linkError.message?.includes(
              'PARTICIPANT_CUSTOMER_MISMATCH'
            )
          ) {
            return toast(
              'La identidad seleccionada pertenece a otra ficha de cliente.'
            );
          }


          if (
            linkError.message?.includes(
              'PARTICIPANT_MINOR_STATUS_MISMATCH'
            )
          ) {
            return toast(
              'No se puede vincular porque la condición de adulto o menor no coincide.'
            );
          }


          if (
            linkError.message?.includes(
              'PARTICIPANT_ALREADY_LINKED'
            )
          ) {
            await openAdminConsents();

            return toast(
              'Este participante ya estaba vinculado.'
            );
          }


          return toast(
            'No se pudo vincular el participante.'
          );
        }


        toast(
          `${participantName} vinculado correctamente.`
        );


        /*
          El resultado se recalcula:

          - si la identidad tiene un
            consentimiento vigente, puede
            aparecer como Digital;

          - si no lo tiene, pasa a Pendiente.
        */
        await openAdminConsents();
      };
  });
}
/*
  Permite abrir este módulo
  desde otros módulos administrativos.
*/
window.openAdminConsents =
  openAdminConsents;


/*
  El contenido de Gestión se reconstruye
  muchas veces mediante content.innerHTML.

  Por eso comprobamos periódicamente si
  el botón de Consentimientos necesita
  volver a instalarse.

  NO limpiamos este intervalo.
*/
const consentSearchTimer =
  setInterval(
    () => {
      if (
        state.profile &&
        isAdmin() &&
        state.view === 'admin'
      ) {
        installConsentSearchButton();
      }
    },
    250
  );


})();
