(() => {
  'use strict';

  const consentToken = new URLSearchParams(
    window.location.search
  ).get('consent');

  if (!consentToken) return;

  let initialized = false;
  let tokenMode = null;

  const safeText = value =>
    String(value ?? '').replace(
      /[&<>"']/g,
      c => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[c])
    );

  const documentHtml = text =>
    safeText(text).replace(/\r\n|\r|\n/g, '<br>');

  // Aviso legal público de la Hípica.
  const legalNoticeUrl =
    'https://es.hipicadellivia.com/aviso-legal';

  const legalNoticeHtml = () => `
    <p class="consent-legal-link">
      <a
        href="${safeText(legalNoticeUrl)}"
        target="_blank"
        rel="noopener noreferrer"
      >
        📜 Consultar el aviso legal
      </a>
    </p>
  `;

  const backUrl = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('consent');
    url.searchParams.set('view', 'bookings');
    return url.toString();
  };

  const backButton = () => `
    <button
      id="consentBackToBookings"
      class="secondary"
      type="button"
    >
      ← Volver a mis reservas
    </button>
  `;

  function wireBack() {
    const button = document.getElementById(
      'consentBackToBookings'
    );

    if (button) {
      button.addEventListener(
        'click',
        () => window.location.assign(backUrl())
      );
    }
  }

  function hideApplicationNavigation() {
    const nav = document.querySelector('.bottom-nav');

    if (nav) {
      nav.style.display = 'none';
    }

    const title = document.getElementById('pageTitle');

    if (title) {
      title.textContent = 'Consentimiento';
    }
  }

  function installStyles() {
    if (
      document.getElementById('consentSigningStyles')
    ) return;

    const style = document.createElement('style');

    style.id = 'consentSigningStyles';

    style.textContent = `
      .consent-signature-wrap {
        margin-top: 18px;
      }

      .consent-signature-frame {
        width: 100%;
        border: 2px solid var(--line);
        border-radius: 12px;
        overflow: hidden;
        background: #fff;
        touch-action: none;
      }

      .consent-signature-canvas {
        display: block;
        width: 100%;
        height: 190px;
        background: #fff;
        cursor: crosshair;
        touch-action: none;
      }

      .consent-signature-help {
        margin-top: 7px;
        color: var(--muted);
        font-size: 13px;
      }

      .consent-signature-actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        margin-top: 10px;
      }

      .consent-signature-actions button {
        width: auto;
        margin: 0;
      }

      .consent-document-text {
        margin-top: 16px;
        line-height: 1.55;
      }

      .consent-choice-block {
        margin-top: 18px;
        padding: 14px;
        border: 1px solid var(--line);
        border-radius: 12px;
        background: #f7f9f8;
      }

      .consent-choice-block legend {
        font-weight: 850;
        padding: 0 6px;
      }

      .consent-choice-options {
        display: flex;
        gap: 14px;
        flex-wrap: wrap;
        margin-top: 10px;
      }

      .consent-choice-options label {
        display: flex;
        align-items: center;
        gap: 7px;
        margin: 0;
      }

      .consent-choice-options input {
        width: auto;
        margin: 0;
      }

      .consent-privacy-note {
        margin-top: 7px;
        color: var(--muted);
        font-size: 13px;
      }

      .consent-prefill-note {
        margin-top: 6px;
        margin-bottom: 12px;
        color: var(--muted);
        font-size: 13px;
      }

      #consentBackToBookings {
        width: auto;
        margin-top: 14px;
      }

      @media (max-width: 600px) {
        .consent-signature-canvas {
          height: 170px;
        }
      }
    `;

    document.head.appendChild(style);
  }

  function renderLoading() {
    hideApplicationNavigation();

    content.innerHTML = `
      <section class="hero">
        <h2>Consentimiento de actividad ecuestre</h2>
        <div>Comprobando el enlace…</div>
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
        <h2>Enlace no disponible</h2>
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

        ${backButton()}
      </div>
    `;

    wireBack();
  }

  function renderCompleted(
    participantName,
    documentVersion,
    acceptedAt
  ) {
    hideApplicationNavigation();

    const when =
      acceptedAt &&
      !Number.isNaN(new Date(acceptedAt).getTime())
        ? new Date(acceptedAt).toLocaleString('es-ES')
        : 'Registrada';

    content.innerHTML = `
      <section class="hero">
        <h2>✅ Consentimiento registrado</h2>
        <div>${safeText(participantName)}</div>
      </section>

      <div
        class="card"
        style="border-left:5px solid #176b3a"
      >
        <strong>
          La aceptación y la firma se han
          registrado correctamente.
        </strong>

        <div class="muted" style="margin-top:8px">
          Documento · versión
          ${safeText(documentVersion)}
        </div>

        <div class="muted" style="margin-top:5px">
          Fecha y hora: ${safeText(when)}
        </div>

        <p style="margin-top:14px">
          Puedes volver a tus reservas para
          consultar el estado de los demás
          participantes.
        </p>

        ${backButton()}
      </div>
    `;

    wireBack();
  }

  function setupSignatureCanvas() {
    const canvas = document.getElementById(
      'consentSignatureCanvas'
    );

    const clearButton = document.getElementById(
      'consentSignatureClear'
    );

    if (!canvas || !clearButton) return null;

    const ctx = canvas.getContext('2d');

    if (!ctx) return null;

    let drawing = false;
    let hasSignature = false;
    let lastX = 0;
    let lastY = 0;

    function prepare() {
      const rect = canvas.getBoundingClientRect();

      const ratio = Math.max(
        1,
        window.devicePixelRatio || 1
      );

      canvas.width = Math.max(
        1,
        Math.round(rect.width * ratio)
      );

      canvas.height = Math.max(
        1,
        Math.round(rect.height * ratio)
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
      const rect = canvas.getBoundingClientRect();

      return {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top
      };
    }

    function start(event) {
      event.preventDefault();

      drawing = true;

      const p = point(event);

      lastX = p.x;
      lastY = p.y;

      try {
        canvas.setPointerCapture(event.pointerId);
      } catch (_) {}
    }

    function draw(event) {
      if (!drawing) return;

      event.preventDefault();

      const p = point(event);

      ctx.beginPath();
      ctx.moveTo(lastX, lastY);
      ctx.lineTo(p.x, p.y);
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
        canvas.releasePointerCapture(event.pointerId);
      } catch (_) {}
    }

    canvas.addEventListener('pointerdown', start);
    canvas.addEventListener('pointermove', draw);
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);

    clearButton.addEventListener('click', prepare);

    prepare();

    return {
      hasSignature: () => hasSignature,
      toDataUrl: () => canvas.toDataURL('image/png')
    };
  }

  // Validación de formato.
  // No verifica la identidad real del firmante.

  const DNI_LETTERS = 'TRWAGMYFPDXBNJZSQVHLCKE';

  function normalizeDocument(value) {
    return String(value || '')
      .toUpperCase()
      .replace(/[\s.-]/g, '');
  }

  function documentError(type, value) {
    const number = normalizeDocument(value);

    if (!number) {
      return 'Indica el número del documento de identidad.';
    }

    if (type === 'dni') {
      if (!/^\d{8}[A-Z]$/.test(number)) {
        return 'El DNI debe tener 8 números y una letra.';
      }

      if (
        DNI_LETTERS[
          Number(number.slice(0, 8)) % 23
        ] !== number[8]
      ) {
        return 'La letra de control del DNI no es correcta.';
      }

      return '';
    }

    if (type === 'nie') {
      if (!/^[XYZ]\d{7}[A-Z]$/.test(number)) {
        return 'El NIE debe empezar por X, Y o Z, seguido de 7 números y una letra.';
      }

      const prefix = {
        X: '0',
        Y: '1',
        Z: '2'
      }[number[0]];

      if (
        DNI_LETTERS[
          Number(prefix + number.slice(1, 8)) % 23
        ] !== number[8]
      ) {
        return 'La letra de control del NIE no es correcta.';
      }

      return '';
    }

    if (
      type === 'passport' ||
      type === 'other'
    ) {
      if (!/^[A-Z0-9]{4,20}$/.test(number)) {
        return 'Introduce entre 4 y 20 caracteres alfanuméricos. Si tu documento utiliza otro formato, consulta con la Hípica.';
      }

      return '';
    }

    return 'Selecciona un tipo de documento válido.';
  }

  function renderConsent(data) {
    const isMinor =
      data.participant_scope === 'minor';

    const requiresPrivacyChoices =
      Number.parseFloat(data.document_version) >= 1.1;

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
            ${safeText(data.participant_name)}
          </strong>
        </div>
      </section>

      <article class="card">
        <h2>${safeText(data.document_title)}</h2>

        <div class="muted">
          Versión ${safeText(data.document_version)}
        </div>

        <div class="consent-document-text">
          ${documentHtml(data.document_text)}
        </div>

        ${legalNoticeHtml()}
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
          !isMinor
            ? `
              <p class="consent-prefill-note">
                Hemos completado tu nombre con los
                datos de la reserva. Revísalo y
                corrígelo si es necesario.
              </p>
            `
            : `
              <p class="consent-prefill-note">
                Indica los datos de la persona adulta
                que firma la autorización.
              </p>
            `
        }

        ${
          isMinor
            ? `
              <label>
                Relación con el menor *

                <select id="consentSignerRole">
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

          <select id="consentDocumentType">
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

        <div class="consent-signature-wrap">
          <strong>Firma *</strong>

          <div class="consent-signature-frame">
            <canvas
              id="consentSignatureCanvas"
              class="consent-signature-canvas"
              aria-label="Zona para dibujar la firma"
            ></canvas>
          </div>

          <div class="consent-signature-help">
            Dibuja la firma con el dedo,
            el ratón o un lápiz digital.
          </div>

          <div class="consent-signature-actions">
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
            margin-top:18px
          "
        >
          <input
            id="consentExplicitAcceptance"
            type="checkbox"
            style="width:auto;margin-top:3px"
          >

          <span>
            ${
              isMinor
                ? 'He leído y acepto expresamente esta declaración y autorizo la participación del menor en la actividad ecuestre.'
                : 'He leído, comprendo y acepto expresamente la declaración de riesgos y las normas de la actividad ecuestre.'
            }
          </span>
        </label>

        ${
          requiresPrivacyChoices
            ? `
              <div class="consent-choice-block">
                <label
                  style="
                    display:flex;
                    align-items:flex-start;
                    gap:10px;
                    margin:0
                  "
                >
                  <input
                    id="consentPrivacyAcknowledged"
                    type="checkbox"
                    style="width:auto;margin-top:3px"
                  >

                  <span>
                    He recibido y leído la información
                    sobre protección de datos incluida
                    en este documento. *
                  </span>
                </label>
              </div>

              <fieldset class="consent-choice-block">
                <legend>
                  Comunicaciones comerciales *
                </legend>

                <div class="consent-privacy-note">
                  Esta decisión es opcional para participar,
                  pero debes indicar expresamente Sí o No.
                </div>

                <div class="consent-choice-options">
                  <label>
                    <input
                      type="radio"
                      name="consentMarketing"
                      value="true"
                    >
                    Sí autorizo
                  </label>

                  <label>
                    <input
                      type="radio"
                      name="consentMarketing"
                      value="false"
                    >
                    No autorizo
                  </label>
                </div>
              </fieldset>

              <fieldset class="consent-choice-block">
                <legend>
                  Uso de imagen, fotografía y vídeo *
                </legend>

                <div class="consent-privacy-note">
                  Esta decisión es opcional para participar,
                  pero debes indicar expresamente Sí o No.
                </div>

                <div class="consent-choice-options">
                  <label>
                    <input
                      id="consentImageYes"
                      type="radio"
                      name="consentImage"
                      value="true"
                    >
                    Sí autorizo
                  </label>

                  <label>
                    <input
                      id="consentImageNo"
                      type="radio"
                      name="consentImage"
                      value="false"
                    >
                    No autorizo
                  </label>
                </div>

                <div
                  id="consentImageRoleNote"
                  class="consent-privacy-note"
                  style="display:none;color:#755817"
                >
                  Una persona adulta autorizada puede
                  autorizar la actividad, pero no el
                  uso de la imagen del menor.

                  Selecciona “No autorizo” o solicita
                  la firma de padre, madre o tutor/a legal.
                </div>
              </fieldset>
            `
            : ''
        }

        <div
          id="consentValidation"
          class="error"
          style="display:none;margin-top:12px"
          role="alert"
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

        <div>
          ${backButton()}
        </div>
      </section>
    `;

    wireBack();

    // NUEVO: precargado del nombre del adulto.
    // Utilizamos únicamente el nombre que ya
    // devuelve get_consent_signing_token.

    const signerNameInput =
      document.getElementById('consentSignerName');

    if (!isMinor && signerNameInput) {
      signerNameInput.value =
        String(data.participant_name || '').trim();
    }

    // No precargamos el firmante de menores.
    // Puede ser una persona distinta en cada firma.

    // La firma manuscrita siempre será nueva.
    const signature = setupSignatureCanvas();

    const submitButton = document.getElementById(
      'consentSubmit'
    );

    const validation = document.getElementById(
      'consentValidation'
    );

    const signerRoleSelect = document.getElementById(
      'consentSignerRole'
    );

    const docInput = document.getElementById(
      'consentDocumentNumber'
    );

    const docType = document.getElementById(
      'consentDocumentType'
    );

    docInput.addEventListener('blur', () => {
      docInput.value = normalizeDocument(docInput.value);

      const issue =
        docType.value && docInput.value
          ? documentError(
              docType.value,
              docInput.value
            )
          : '';

      docInput.setCustomValidity(issue);

      docInput.setAttribute(
        'aria-invalid',
        issue ? 'true' : 'false'
      );
    });

    docInput.addEventListener('input', () => {
      docInput.setCustomValidity('');
      docInput.removeAttribute('aria-invalid');
    });

    docType.addEventListener(
      'change',
      () => docInput.dispatchEvent(new Event('blur'))
    );

    const originalLabel = isMinor
      ? 'Firmar y autorizar'
      : 'Firmar y aceptar';

    function showValidation(message) {
      validation.textContent = message;
      validation.style.display = 'block';
    }

    function updateImageChoiceForRole() {
      if (!requiresPrivacyChoices || !isMinor) {
        return;
      }

      const imageYes = document.getElementById(
        'consentImageYes'
      );

      const imageNote = document.getElementById(
        'consentImageRoleNote'
      );

      const authorizedAdult =
        signerRoleSelect.value === 'authorized_adult';

      if (imageYes) {
        imageYes.disabled = authorizedAdult;

        if (authorizedAdult) {
          imageYes.checked = false;
        }
      }

      if (imageNote) {
        imageNote.style.display =
          authorizedAdult ? 'block' : 'none';
      }
    }

    if (requiresPrivacyChoices && isMinor) {
      signerRoleSelect.addEventListener(
        'change',
        updateImageChoiceForRole
      );

      updateImageChoiceForRole();
    }

    submitButton.addEventListener(
      'click',
      async () => {
        const signerName =
          document.getElementById(
            'consentSignerName'
          ).value.trim();

        const signerRole = signerRoleSelect.value;

        const documentType =
          document.getElementById(
            'consentDocumentType'
          ).value;

        const documentNumber = normalizeDocument(
          document.getElementById(
            'consentDocumentNumber'
          ).value
        );

        const explicitAcceptance =
          document.getElementById(
            'consentExplicitAcceptance'
          ).checked;

        const privacyAcknowledged =
          requiresPrivacyChoices
            ? document.getElementById(
                'consentPrivacyAcknowledged'
              ).checked
            : null;

        const marketingChoice =
          requiresPrivacyChoices
            ? document.querySelector(
                'input[name="consentMarketing"]:checked'
              )?.value
            : null;

        const imageChoice =
          requiresPrivacyChoices
            ? document.querySelector(
                'input[name="consentImage"]:checked'
              )?.value
            : null;

        const marketingConsent =
          marketingChoice == null
            ? null
            : marketingChoice === 'true';

        const imageConsent =
          imageChoice == null
            ? null
            : imageChoice === 'true';

        validation.style.display = 'none';
        validation.textContent = '';

        if (!signerName) {
          return showValidation(
            'Indica el nombre y los apellidos de la persona que firma.'
          );
        }

        if (isMinor && !signerRole) {
          return showValidation(
            'Indica la relación de la persona adulta con el menor.'
          );
        }

        if (!documentType) {
          return showValidation(
            'Selecciona el tipo de documento de identidad.'
          );
        }

        if (!documentNumber) {
          return showValidation(
            'Indica el número del documento de identidad.'
          );
        }

        const invalidDocument = documentError(
          documentType,
          documentNumber
        );

        if (invalidDocument) {
          return showValidation(invalidDocument);
        }

        document.getElementById(
          'consentDocumentNumber'
        ).value = documentNumber;

        if (!signature || !signature.hasSignature()) {
          return showValidation(
            'Dibuja la firma antes de continuar.'
          );
        }

        if (!explicitAcceptance) {
          return showValidation(
            'Debes marcar la aceptación expresa del documento.'
          );
        }

        if (
          requiresPrivacyChoices &&
          !privacyAcknowledged
        ) {
          return showValidation(
            'Debes confirmar que has recibido y leído la información sobre protección de datos.'
          );
        }

        if (
          requiresPrivacyChoices &&
          marketingConsent === null
        ) {
          return showValidation(
            'Indica si autorizas o no las comunicaciones comerciales.'
          );
        }

        if (
          requiresPrivacyChoices &&
          imageConsent === null
        ) {
          return showValidation(
            'Indica si autorizas o no el uso de imagen, fotografía y vídeo.'
          );
        }

        if (
          requiresPrivacyChoices &&
          isMinor &&
          signerRole === 'authorized_adult' &&
          imageConsent === true
        ) {
          return showValidation(
            'La autorización de imagen del menor debe prestarla el padre, la madre o el tutor/a legal.'
          );
        }

        const confirmationMessage = isMinor
          ? '¿Confirmas la firma, la autorización y la aceptación del documento para el participante menor?'
          : '¿Confirmas la firma y la aceptación del documento?';

        if (!confirm(confirmationMessage)) {
          return;
        }

        submitButton.disabled = true;
        submitButton.textContent = 'Subiendo firma…';

        try {
          const {
            data: signatureData,
            error: signatureError
          } = await db.functions.invoke(
            'upload-consent-signature',
            {
              body: {
                token: consentToken,
                signature_data_url:
                  signature.toDataUrl()
              }
            }
          );

          if (
            signatureError ||
            signatureData?.success !== true
          ) {
            const message =
              signatureData?.error ||
              signatureError?.message ||
              '';

            if (
              message.includes('CONSENT_TOKEN_EXPIRED')
            ) {
              return showValidation(
                'El enlace ha caducado. Solicita uno nuevo a Hípica de Llívia.'
              );
            }

            if (
              message.includes('CONSENT_TOKEN_ALREADY_USED')
            ) {
              return showValidation(
                'Este enlace ya había sido utilizado.'
              );
            }

            if (
              message.includes('CONSENT_TOKEN_REVOKED')
            ) {
              return showValidation(
                'Este enlace ha sido revocado. Solicita uno nuevo.'
              );
            }

            if (
              message.includes(
                'ACTIVE_LIABILITY_DOCUMENT_NOT_FOUND'
              )
            ) {
              return showValidation(
                'El documento de consentimiento no está disponible.'
              );
            }

            console.error(
              'Error subiendo firma:',
              signatureError,
              signatureData
            );

            return showValidation(
              'No se pudo guardar la firma. Revisa la conexión y vuelve a intentarlo.'
            );
          }

          submitButton.textContent =
            'Registrando consentimiento…';

          const {
            data: acceptanceRows,
            error: acceptanceError
          } = await db.rpc(
            tokenMode === 'correction'
              ? 'accept_activity_liability_correction_by_token'
              : 'accept_activity_liability_by_token',
            {
              p_token: consentToken,
              p_signer_name: signerName,
              p_signer_role: signerRole,
              p_signer_document_type: documentType,
              p_signer_document_number: documentNumber,
              p_explicit_acceptance: true,
              p_privacy_acknowledged:
                privacyAcknowledged,
              p_marketing_consent:
                marketingConsent,
              p_image_consent:
                imageConsent
            }
          );

          if (acceptanceError) {
            console.error(
              'Error registrando consentimiento:',
              acceptanceError
            );

            const message =
              acceptanceError.message || '';

            const known = [
              [
                'SIGNATURE_REQUIRED',
                'La firma no quedó vinculada correctamente. Vuelve a intentarlo.'
              ],
              [
                'INVALID_SIGNER_DOCUMENT_TYPE',
                'El tipo de documento indicado no es válido.'
              ],
              [
                'SIGNER_DOCUMENT_NUMBER_REQUIRED',
                'Debes indicar el número del documento.'
              ],
              [
                'CONSENT_TOKEN_EXPIRED',
                'El enlace ha caducado. Solicita uno nuevo a Hípica de Llívia.'
              ],
              [
                'CONSENT_TOKEN_ALREADY_USED',
                'Este enlace ya había sido utilizado.'
              ],
              [
                'CONSENT_ALREADY_ACCEPTED',
                'Este consentimiento ya había sido registrado.'
              ],
              [
                'CONSENT_TOKEN_REVOKED',
                'Este enlace ha sido revocado. Solicita uno nuevo.'
              ],
              [
                'PRIVACY_ACKNOWLEDGEMENT_REQUIRED',
                'Debes confirmar la lectura de la información sobre protección de datos.'
              ],
              [
                'MARKETING_CHOICE_REQUIRED',
                'Debes indicar Sí o No para las comunicaciones comerciales.'
              ],
              [
                'IMAGE_CHOICE_REQUIRED',
                'Debes indicar Sí o No para el uso de imagen.'
              ],
              [
                'IMAGE_CONSENT_REQUIRES_PARENT_OR_GUARDIAN',
                'La autorización de imagen del menor debe prestarla el padre, la madre o el tutor/a legal.'
              ]
            ];

            const found = known.find(
              ([code]) => message.includes(code)
            );

            return showValidation(
              found?.[1] ||
              'No se pudo registrar el consentimiento. Revisa el enlace o solicita uno nuevo.'
            );
          }

          const acceptance =
            Array.isArray(acceptanceRows)
              ? acceptanceRows[0]
              : acceptanceRows;

          renderCompleted(
            acceptance?.participant_name ||
              data.participant_name,

            acceptance?.document_version ||
              data.document_version,

            acceptance?.accepted_at ||
              new Date().toISOString()
          );

        } catch (error) {
          console.error(
            'Error inesperado al firmar:',
            error
          );

          showValidation(
            'No se pudo completar la firma. Comprueba tu conexión y vuelve a intentarlo.'
          );

        } finally {
          if (submitButton.isConnected) {
            submitButton.disabled = false;
            submitButton.textContent =
              originalLabel;
          }
        }
      }
    );
  }

  async function loadConsent() {
    renderLoading();

    // Nunca enviar un token de corrección
    // a la función de aceptación normal.

    const modeResult = await db.rpc(
      'get_consent_token_mode',
      {
        p_token: consentToken
      }
    );

    if (
      modeResult.error ||
      !['normal', 'correction'].includes(
        modeResult.data
      )
    ) {
      console.error(
        'No se pudo clasificar el enlace:',
        modeResult.error
      );

      return renderUnavailable();
    }

    tokenMode = modeResult.data;

    const {
      data,
      error
    } = await db.rpc(
      'get_consent_signing_token',
      {
        p_token: consentToken
      }
    );

    if (error) {
      console.error(
        'Error cargando consentimiento:',
        error
      );

      return renderUnavailable();
    }

    const consent = Array.isArray(data)
      ? data[0]
      : data;

    if (!consent) {
      return renderUnavailable();
    }

    renderConsent(consent);
  }

  function initialize() {
    if (initialized) return;

    if (
      typeof db === 'undefined' ||
      typeof content === 'undefined'
    ) {
      setTimeout(initialize, 100);
      return;
    }

    initialized = true;

    loadConsent().catch(error => {
      console.error(
        'Error inicializando consentimiento:',
        error
      );

      renderUnavailable();
    });
  }

  initialize();

})();
