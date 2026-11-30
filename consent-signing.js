(() => {
  const consentToken =
    new URLSearchParams(
      window.location.search
    ).get('consent');

  if (!consentToken) return;

  let initialized = false;

  function safeText(value) {
    return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }

  function documentHtml(text) {
    return safeText(text).replaceAll(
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
      bottomNav.style.display = 'none';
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

  function installStyles() {
    if (
      document.querySelector(
        '#consentSigningStyles'
      )
    ) {
      return;
    }

    const style =
      document.createElement('style');

    style.id =
      'consentSigningStyles';

    style.textContent = `
      .consent-signature-wrap{
        margin-top:18px
      }

      .consent-signature-frame{
        width:100%;
        border:2px solid var(--line);
        border-radius:12px;
        overflow:hidden;
        background:#fff;
        touch-action:none
      }

      .consent-signature-canvas{
        display:block;
        width:100%;
        height:190px;
        background:#fff;
        cursor:crosshair;
        touch-action:none
      }

      .consent-signature-help{
        margin-top:7px;
        color:var(--muted);
        font-size:13px
      }

      .consent-signature-actions{
        display:flex;
        gap:8px;
        flex-wrap:wrap;
        margin-top:10px
      }

      .consent-signature-actions button{
        width:auto;
        margin:0
      }

      .consent-document-text{
        margin-top:16px;
        line-height:1.55
      }

      @media(max-width:600px){
        .consent-signature-canvas{
          height:170px
        }
      }
    `;

    document.head.appendChild(style);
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
          haber sido revocado o haberse
          utilizado anteriormente.
        </p>

        <p class="muted">
          Solicita a Hípica de Llívia
          un nuevo enlace.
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
          ${safeText(participantName)}
        </div>
      </section>

      <div
        class="card"
        style="border-left:5px solid #176b3a"
      >
        <strong>
          La aceptación y la firma se han
          registrado correctamente.
        </strong>

        <div
          class="muted"
          style="margin-top:8px"
        >
          Documento · versión
          ${safeText(documentVersion)}
        </div>

        <div
          class="muted"
          style="margin-top:5px"
        >
          Fecha y hora:
          ${new Date(
            acceptedAt
          ).toLocaleString('es-ES')}
        </div>

        <p style="margin-top:14px">
          Ya puedes cerrar esta página.
        </p>
      </div>
    `;
  }

  function setupSignatureCanvas() {
    const canvas =
      document.querySelector(
        '#consentSignatureCanvas'
      );

    const clearButton =
      document.querySelector(
        '#consentSignatureClear'
      );

    if (!canvas || !clearButton) {
      return null;
    }

    const ctx =
      canvas.getContext('2d');

    let drawing = false;
    let hasSignature = false;

    let lastX = 0;
    let lastY = 0;

    function prepare() {
      const rect =
        canvas.getBoundingClientRect();

      const ratio =
        Math.max(
          1,
          window.devicePixelRatio || 1
        );

      canvas.width =
        Math.max(
          1,
          Math.round(
            rect.width * ratio
          )
        );

      canvas.height =
        Math.max(
          1,
          Math.round(
            rect.height * ratio
          )
        );

      ctx.setTransform(
        ratio,
        0,
        0,
        ratio,
        0,
        0
      );

      ctx.fillStyle = '#ffffff';

      ctx.fillRect(
        0,
        0,
        rect.width,
        rect.height
      );

      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#18241f';

      hasSignature = false;
    }

    function point(event) {
      const rect =
        canvas.getBoundingClientRect();

      return {
        x:
          event.clientX -
          rect.left,

        y:
          event.clientY -
          rect.top
      };
    }

    function start(event) {
      event.preventDefault();

      drawing = true;

      const p = point(event);

      lastX = p.x;
      lastY = p.y;

      try {
        canvas.setPointerCapture(
          event.pointerId
        );
      } catch {
        // No es necesario en todos los navegadores.
      }
    }

    function draw(event) {
      if (!drawing) return;

      event.preventDefault();

      const p = point(event);

      ctx.beginPath();

      ctx.moveTo(
        lastX,
        lastY
      );

      ctx.lineTo(
        p.x,
        p.y
      );

      ctx.stroke();

      lastX = p.x;
      lastY = p.y;

      hasSignature = true;
    }

    function stop(event) {
      if (!drawing) return;

      event.preventDefault();

      drawing = false;

      try {
        canvas.releasePointerCapture(
          event.pointerId
        );
      } catch {
        // Sin acción.
      }
    }

    function clear() {
      prepare();
    }

    canvas.addEventListener(
      'pointerdown',
      start
    );

    canvas.addEventListener(
      'pointermove',
      draw
    );

    canvas.addEventListener(
      'pointerup',
      stop
    );

    canvas.addEventListener(
      'pointercancel',
      stop
    );

    clearButton.onclick = clear;

    prepare();

    return {
      hasSignature() {
        return hasSignature;
      },

      toDataUrl() {
        return canvas.toDataURL(
          'image/png'
        );
      }
    };
  }

  function renderConsent(data) {
    const isMinor =
      data.participant_scope ===
      'minor';

    hideApplicationNavigation();
    installStyles();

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
          class="consent-document-text"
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
              ? 'Datos del adulto que autoriza'
              : 'Datos de la persona que firma'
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

        <label>
          Tipo de documento *

          <select
            id="consentDocumentType"
          >
            <option value="">
              Selecciona una opción
            </option>

            <option value="dni">
              DNI
            </option>

            <option value="nie">
              NIE
            </option>

            <option value="passport">
              Pasaporte
            </option>

            <option value="other">
              Otro documento oficial
            </option>
          </select>
        </label>

        <label>
          Número de documento *

          <input
            id="consentDocumentNumber"
            type="text"
            maxlength="50"
            autocomplete="off"
            placeholder="Número de identificación"
          >
        </label>

        <div
          class="consent-signature-wrap"
        >
          <strong>
            Firma *
          </strong>

          <div
            class="consent-signature-frame"
          >
            <canvas
              id="consentSignatureCanvas"
              class="consent-signature-canvas"
              aria-label="Zona para dibujar la firma"
            ></canvas>
          </div>

          <div
            class="consent-signature-help"
          >
            Dibuja la firma con el dedo,
            el ratón o un lápiz digital.
          </div>

          <div
            class="consent-signature-actions"
          >
            <button
              id="consentSignatureClear"
              class="ghost"
              type="button"
            >
              Limpiar firma
            </button>
          </div>
        </div>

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

    const signature =
      setupSignatureCanvas();

    const submitButton =
      document.querySelector(
        '#consentSubmit'
      );

    const validation =
      document.querySelector(
        '#consentValidation'
      );

    function showValidation(message) {
      validation.textContent =
        message;

      validation.style.display =
        'block';
    }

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

        const documentType =
          document.querySelector(
            '#consentDocumentType'
          ).value;

        const documentNumber =
          document.querySelector(
            '#consentDocumentNumber'
          ).value
            .trim()
            .toUpperCase();

        const explicitAcceptance =
          document.querySelector(
            '#consentExplicitAcceptance'
          ).checked;

        validation.style.display =
          'none';

        validation.textContent = '';

        if (!signerName) {
          showValidation(
            'Indica el nombre y los apellidos de la persona que firma.'
          );

          return;
        }

        if (
          isMinor &&
          !signerRole
        ) {
          showValidation(
            'Indica la relación de la persona adulta con el menor.'
          );

          return;
        }

        if (!documentType) {
          showValidation(
            'Selecciona el tipo de documento de identidad.'
          );

          return;
        }

        if (!documentNumber) {
          showValidation(
            'Indica el número del documento de identidad.'
          );

          return;
        }

        if (
          !signature ||
          !signature.hasSignature()
        ) {
          showValidation(
            'Dibuja la firma antes de continuar.'
          );

          return;
        }

        if (!explicitAcceptance) {
          showValidation(
            'Debes marcar la aceptación expresa del documento.'
          );

          return;
        }

        if (
          !confirm(
            isMinor
              ? '¿Confirmas la firma, la autorización y la aceptación del documento para el participante menor?'
              : '¿Confirmas la firma y la aceptación del documento?'
          )
        ) {
          return;
        }

        submitButton.disabled = true;

        submitButton.textContent =
          'Subiendo firma…';

        /*
          1. Subimos la firma.

          La Edge Function valida el token
          y guarda el PNG en el bucket privado.
        */
        const {
          data: signatureData,
          error: signatureError
        } = await db.functions.invoke(
          'upload-consent-signature',
          {
            body: {
              token:
                consentToken,

              signature_data_url:
                signature.toDataUrl()
            }
          }
        );

        if (
          signatureError ||
          signatureData?.success !== true
        ) {
          console.error(
            'Error subiendo firma:',
            signatureError,
            signatureData
          );

          const signatureMessage =
            signatureData?.error ||
            signatureError?.message ||
            '';

          if (
            signatureMessage.includes(
              'CONSENT_TOKEN_EXPIRED'
            )
          ) {
            showValidation(
              'El enlace ha caducado. Solicita uno nuevo a Hípica de Llívia.'
            );
          } else if (
            signatureMessage.includes(
              'CONSENT_TOKEN_ALREADY_USED'
            )
          ) {
            showValidation(
              'Este enlace ya había sido utilizado.'
            );
          } else if (
            signatureMessage.includes(
              'CONSENT_TOKEN_REVOKED'
            )
          ) {
            showValidation(
              'Este enlace ha sido revocado. Solicita uno nuevo.'
            );
          } else if (
            signatureMessage.includes(
              'ACTIVE_LIABILITY_DOCUMENT_NOT_FOUND'
            )
          ) {
            showValidation(
              'El documento de consentimiento no está disponible.'
            );
          } else {
            showValidation(
              'No se pudo guardar la firma. Revisa la conexión y vuelve a intentarlo.'
            );
          }

          submitButton.disabled = false;

          submitButton.textContent =
            isMinor
              ? 'Firmar y autorizar'
              : 'Firmar y aceptar';

          return;
        }

        /*
          2. Con la firma ya vinculada
          al token, registramos el consentimiento.
        */
        submitButton.textContent =
          'Registrando consentimiento…';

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

            p_signer_document_type:
              documentType,

            p_signer_document_number:
              documentNumber,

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
              'SIGNATURE_REQUIRED'
            )
          ) {
            showValidation(
              'La firma no quedó vinculada correctamente. Vuelve a intentarlo.'
            );
          } else if (
            message.includes(
              'INVALID_SIGNER_DOCUMENT_TYPE'
            )
          ) {
            showValidation(
              'El tipo de documento indicado no es válido.'
            );
          } else if (
            message.includes(
              'SIGNER_DOCUMENT_NUMBER_REQUIRED'
            )
          ) {
            showValidation(
              'Debes indicar el número del documento.'
            );
          } else if (
            message.includes(
              'CONSENT_TOKEN_EXPIRED'
            )
          ) {
            showValidation(
              'El enlace ha caducado. Solicita uno nuevo a Hípica de Llívia.'
            );
          } else if (
            message.includes(
              'CONSENT_TOKEN_ALREADY_USED'
            ) ||
            message.includes(
              'CONSENT_ALREADY_ACCEPTED'
            )
          ) {
            showValidation(
              'Este consentimiento ya había sido registrado.'
            );
          } else if (
            message.includes(
              'CONSENT_TOKEN_REVOKED'
            )
          ) {
            showValidation(
              'Este enlace ha sido revocado. Solicita uno nuevo.'
            );
          } else {
            showValidation(
              'No se pudo registrar el consentimiento. Revisa el enlace o solicita uno nuevo.'
            );
          }

          submitButton.disabled = false;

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
