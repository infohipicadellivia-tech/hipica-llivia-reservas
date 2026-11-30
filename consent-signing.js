(() => {
  const consentToken =
    new URLSearchParams(
      window.location.search
    ).get('consent');

  /*
    Si la URL no contiene ?consent=...
    este módulo no hace nada y la aplicación
    continúa funcionando normalmente.
  */
  if (!consentToken) {
    return;
  }

  let initialized = false;

  function safeText(value) {
    return String(
      value ?? ''
    )
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }

  function documentHtml(text) {
    return safeText(text)
      .replaceAll(
        '\n',
        '<br>'
      );
  }

  function hideApplicationNavigation() {
    const bottomNav =
      document.querySelector(
        '.bottom-nav'
      );

    if (bottomNav) {
      bottomNav.style.display =
        'none';
    }

    const pageTitle =
      document.querySelector(
        '#pageTitle'
      );

    if (pageTitle) {
      pageTitle.textContent =
        'Consentimiento';
    }
  }

  function renderLoading() {
    hideApplicationNavigation();

    content.innerHTML = `
      <section class="hero">
        <h2>
          Consentimiento de actividad ecuestre
        </h2>

        <div>
          Comprobando el enlace…
        </div>
      </section>

      <div class="card muted">
        Cargando el documento de consentimiento.
      </div>
    `;
  }

  function renderUnavailable() {
    hideApplicationNavigation();

    content.innerHTML = `
      <section class="hero">
        <h2>
          Enlace no disponible
        </h2>
      </section>

      <div class="card error">
        <strong>
          No se puede abrir este consentimiento.
        </strong>

        <p>
          El enlace puede haber caducado,
          haber sido revocado, haberse utilizado
          anteriormente o corresponder a un
          documento que todavía no está activo.
        </p>

        <p class="muted">
          Solicita a Hípica de Llívia un nuevo
          enlace de consentimiento.
        </p>
      </div>
    `;
  }

  function renderCompleted(
    participantName,
    documentVersion,
    acceptedAt
  ) {
    hideApplicationNavigation();

    content.innerHTML = `
      <section class="hero">
        <h2>
          ✅ Consentimiento registrado
        </h2>

        <div>
          ${safeText(
            participantName
          )}
        </div>
      </section>

      <div
        class="card"
        style="
          border-left:5px solid #176b3a;
        "
      >
        <strong>
          La aceptación se ha registrado
          correctamente.
        </strong>

        <div
          class="muted"
          style="margin-top:8px"
        >
          Documento:
          versión
          ${safeText(
            documentVersion
          )}
        </div>

        <div
          class="muted"
          style="margin-top:5px"
        >
          Fecha y hora:
          ${new Date(
            acceptedAt
          ).toLocaleString(
            'es-ES'
          )}
        </div>

        <p style="margin-top:14px">
          Ya puedes cerrar esta página.
        </p>
      </div>
    `;
  }

  function renderConsent(data) {
    const isMinor =
      data.participant_scope ===
      'minor';

    hideApplicationNavigation();

    content.innerHTML = `
      <section class="hero">
        <h2>
          ${
            isMinor
              ? 'Autorización para participante menor'
              : 'Aceptación de riesgos'
          }
        </h2>

        <div>
          Participante:
          <strong>
            ${safeText(
              data.participant_name
            )}
          </strong>
        </div>
      </section>

      <article class="card">
        <h2>
          ${safeText(
            data.document_title
          )}
        </h2>

        <div class="muted">
          Versión
          ${safeText(
            data.document_version
          )}
        </div>

        <div
          style="
            margin-top:16px;
            line-height:1.55;
            white-space:normal;
          "
        >
          ${documentHtml(
            data.document_text
          )}
        </div>
      </article>

      <section class="card">
        <h3>
          ${
            isMinor
              ? 'Adulto que autoriza'
              : 'Persona que acepta'
          }
        </h3>

        <label>
          Nombre y apellidos *

          <input
            id="consentSignerName"
            type="text"
            autocomplete="name"
            placeholder="Nombre completo"
          >
        </label>

        ${
          isMinor
            ? `
              <label>
                Relación con el menor *

                <select
                  id="consentSignerRole"
                >
                  <option value="">
                    Selecciona una opción
                  </option>

                  <option value="parent">
                    Padre o madre
                  </option>

                  <option value="guardian">
                    Tutor/a legal
                  </option>

                  <option value="authorized_adult">
                    Persona adulta autorizada
                  </option>
                </select>
              </label>
            `
            : `
              <input
                id="consentSignerRole"
                type="hidden"
                value="self"
              >
            `
        }

        <label
          style="
            display:flex;
            align-items:flex-start;
            gap:10px;
            margin-top:18px;
          "
        >
          <input
            id="consentExplicitAcceptance"
            type="checkbox"
            style="
              width:auto;
              margin-top:3px;
            "
          >

          <span>
            ${
              isMinor
                ? `
                  He leído y acepto expresamente
                  esta declaración y autorizo la
                  participación del menor en la
                  actividad ecuestre.
                `
                : `
                  He leído, comprendo y acepto
                  expresamente la declaración de
                  riesgos y las normas de la
                  actividad ecuestre.
                `
            }
          </span>
        </label>

        <div
          id="consentValidation"
          class="error"
          style="
            display:none;
            margin-top:12px;
          "
        ></div>

        <button
          id="consentSubmit"
          class="primary"
          type="button"
          style="margin-top:16px"
        >
          ${
            isMinor
              ? 'Firmar y autorizar'
              : 'Firmar y aceptar'
          }
        </button>
      </section>
    `;

    const submitButton =
      document.querySelector(
        '#consentSubmit'
      );

    const validation =
      document.querySelector(
        '#consentValidation'
      );

    submitButton.onclick =
      async () => {
        const signerName =
          document.querySelector(
            '#consentSignerName'
          ).value.trim();

        const signerRole =
          document.querySelector(
            '#consentSignerRole'
          ).value;

        const explicitAcceptance =
          document.querySelector(
            '#consentExplicitAcceptance'
          ).checked;

        validation.style.display =
          'none';

        validation.textContent =
          '';

        if (!signerName) {
          validation.textContent =
            'Indica el nombre y los apellidos de la persona que firma.';

          validation.style.display =
            'block';

          return;
        }

        if (
          isMinor &&
          !signerRole
        ) {
          validation.textContent =
            'Indica la relación de la persona adulta con el menor.';

          validation.style.display =
            'block';

          return;
        }

        if (!explicitAcceptance) {
          validation.textContent =
            'Debes marcar la aceptación expresa del documento.';

          validation.style.display =
            'block';

          return;
        }

        if (
          !confirm(
            isMinor
              ? '¿Confirmas la autorización y aceptación del documento para el participante menor?'
              : '¿Confirmas la aceptación del documento?'
          )
        ) {
          return;
        }

        submitButton.disabled =
          true;

        submitButton.textContent =
          'Registrando…';

        const {
          data: acceptanceRows,
          error: acceptanceError
        } = await db.rpc(
          'accept_activity_liability_by_token',
          {
            p_token:
              consentToken,

            p_signer_name:
              signerName,

            p_signer_role:
              signerRole,

            p_explicit_acceptance:
              true
          }
        );

        if (acceptanceError) {
          console.error(
            'Error registrando consentimiento:',
            acceptanceError
          );

          const message =
            acceptanceError.message ||
            '';

          if (
            message.includes(
              'CONSENT_TOKEN_EXPIRED'
            )
          ) {
            validation.textContent =
              'El enlace ha caducado. Solicita uno nuevo a Hípica de Llívia.';
          } else if (
            message.includes(
              'CONSENT_TOKEN_ALREADY_USED'
            ) ||
            message.includes(
              'CONSENT_ALREADY_ACCEPTED'
            )
          ) {
            validation.textContent =
              'Este consentimiento ya había sido registrado.';
          } else if (
            message.includes(
              'CONSENT_TOKEN_REVOKED'
            )
          ) {
            validation.textContent =
              'Este enlace ha sido revocado. Solicita uno nuevo.';
          } else {
            validation.textContent =
              'No se pudo registrar el consentimiento. Revisa el enlace o solicita uno nuevo.';
          }

          validation.style.display =
            'block';

          submitButton.disabled =
            false;

          submitButton.textContent =
            isMinor
              ? 'Firmar y autorizar'
              : 'Firmar y aceptar';

          return;
        }

        const acceptance =
          Array.isArray(
            acceptanceRows
          )
            ? acceptanceRows[0]
            : acceptanceRows;

        renderCompleted(
          acceptance
            ?.participant_name ||
            data.participant_name,

          acceptance
            ?.document_version ||
            data.document_version,

          acceptance
            ?.accepted_at ||
            new Date().toISOString()
        );
      };
  }

  async function loadConsent() {
    renderLoading();

    const {
      data,
      error
    } = await db.rpc(
      'get_consent_signing_token',
      {
        p_token:
          consentToken
      }
    );

    if (error) {
      console.error(
        'Error cargando consentimiento:',
        error
      );

      renderUnavailable();

      return;
    }

    const consent =
      Array.isArray(data)
        ? data[0]
        : data;

    if (!consent) {
      renderUnavailable();

      return;
    }

    renderConsent(consent);
  }

  function initialize() {
    if (initialized) return;

    if (
      typeof db === 'undefined' ||
      typeof content === 'undefined'
    ) {
      setTimeout(
        initialize,
        100
      );

      return;
    }

    initialized = true;

    loadConsent();
  }

  initialize();
})();
