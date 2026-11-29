(() => {
  const params =
    new URLSearchParams(
      window.location.search
    );

  const guaranteeToken =
    String(
      params.get('guarantee') || ''
    ).trim();

  /*
    Si no hay token, este módulo no hace nada
    y la aplicación funciona normalmente.
  */
  if (!guaranteeToken) {
    return;
  }

  let stripe = null;
  let elements = null;
  let paymentElement = null;
  let preparation = null;
  let submitting = false;

  function money(
    value,
    currency = 'EUR'
  ) {
    return new Intl.NumberFormat(
      'es-ES',
      {
        style: 'currency',
        currency,
      }
    ).format(
      Number(value || 0)
    );
  }

  function localDate(value) {
    if (!value) {
      return '';
    }

    return new Intl.DateTimeFormat(
      'es-ES',
      {
        timeZone:
          'Europe/Madrid',

        weekday:
          'long',

        day:
          'numeric',

        month:
          'long',

        year:
          'numeric',
      }
    ).format(
      new Date(value)
    );
  }

  function localTime(value) {
    if (!value) {
      return '';
    }

    return new Intl.DateTimeFormat(
      'es-ES',
      {
        timeZone:
          'Europe/Madrid',

        hour:
          '2-digit',

        minute:
          '2-digit',
      }
    ).format(
      new Date(value)
    );
  }

  function escapeHtml(value) {
    return String(
      value ?? ''
    )
      .replaceAll(
        '&',
        '&amp;'
      )
      .replaceAll(
        '<',
        '&lt;'
      )
      .replaceAll(
        '>',
        '&gt;'
      )
      .replaceAll(
        '"',
        '&quot;'
      )
      .replaceAll(
        "'",
        '&#039;'
      );
  }

  function createScreen() {
    const current =
      document.querySelector(
        '#phoneGuaranteeScreen'
      );

    if (current) {
      return current;
    }

    const screen =
      document.createElement('div');

    screen.id =
      'phoneGuaranteeScreen';

    screen.style.cssText = `
      position:fixed;
      inset:0;
      z-index:100000;
      overflow:auto;
      padding:18px;
      background:#f3f6f4;
      color:#24332d;
      font-family:Arial,sans-serif;
    `;

    screen.innerHTML = `
      <main
        style="
          width:min(100%,620px);
          margin:18px auto;
        "
      >
        <section
          style="
            padding:22px;
            border:1px solid #dfe7e2;
            border-radius:18px;
            background:#ffffff;
            box-shadow:
              0 16px 50px
              rgba(20,50,35,.12);
          "
        >
          <header
            style="
              margin-bottom:20px;
              text-align:center;
            "
          >
            <h1
              style="
                margin:0;
                color:#176b3a;
                font-size:26px;
              "
            >
              Hípica de Llívia
            </h1>

            <p
              style="
                margin:8px 0 0;
                color:#68756f;
              "
            >
              Garantía segura de la reserva
            </p>
          </header>

          <div
            id="phoneGuaranteeContent"
            aria-live="polite"
          >
            <div
              style="
                padding:24px;
                text-align:center;
              "
            >
              Cargando los datos
              de la reserva…
            </div>
          </div>
        </section>

        <p
          style="
            margin:14px auto;
            color:#68756f;
            font-size:12px;
            line-height:1.5;
            text-align:center;
          "
        >
          Los datos de la tarjeta se procesan
          de forma segura mediante Stripe.
          La Hípica de Llívia no recibe ni
          almacena el número completo de tarjeta
          ni el CVC.
        </p>
      </main>
    `;

    document.body.appendChild(
      screen
    );

    return screen;
  }

  function getContent() {
    return document.querySelector(
      '#phoneGuaranteeContent'
    );
  }

  function renderError(
    title,
    message
  ) {
    createScreen();

    const content =
      getContent();

    content.innerHTML = `
      <div
        style="
          padding:18px;
          border-radius:12px;
          background:#fdeaea;
          color:#842323;
          line-height:1.55;
        "
      >
        <h2
          style="
            margin:0 0 8px;
            font-size:20px;
          "
        >
          ${escapeHtml(title)}
        </h2>

        <p style="margin:0">
          ${escapeHtml(message)}
        </p>
      </div>

      <p
        style="
          margin-top:18px;
          color:#68756f;
          line-height:1.5;
        "
      >
        Si necesitas ayuda, contacta con
        la Hípica de Llívia para solicitar
        un nuevo enlace.
      </p>
    `;
  }

  function messageForError(code) {
    const messages = {
      INVALID_GUARANTEE_TOKEN:
        'El enlace de garantía no es válido.',

      GUARANTEE_LINK_NOT_FOUND:
        'No encontramos este enlace de garantía.',

      GUARANTEE_LINK_CANCELLED:
        'Este enlace ha sido cancelado.',

      GUARANTEE_LINK_ALREADY_USED:
        'Esta garantía ya se ha completado.',

      GUARANTEE_LINK_EXPIRED:
        'El enlace ha caducado.',

      GUARANTEE_ALREADY_COMPLETED:
        'La garantía de esta reserva ya está completada.',

      BOOKING_NOT_FOUND:
        'No encontramos la reserva asociada.',

      BOOKING_NOT_ACTIVE:
        'La reserva ya no está activa.',

      BOOKING_USES_PASS:
        'Esta reserva utiliza un bono y no necesita garantía con tarjeta.',

      GUARANTEE_NOT_REQUIRED:
        'Esta reserva no necesita garantía con tarjeta.',

      CUSTOMER_NOT_FOUND:
        'No encontramos los datos del cliente.',

      STRIPE_CUSTOMER_LOOKUP_FAILED:
        'No se pudo consultar la información segura de pago.',

      STRIPE_CUSTOMER_SAVE_FAILED:
        'No se pudo preparar la información segura de pago.',

      SETUP_INTENT_NOT_SUCCEEDED:
        'La tarjeta todavía no ha quedado confirmada.',

      SETUP_INTENT_CUSTOMER_MISMATCH:
        'No se ha podido validar la relación entre la tarjeta y la reserva.',

      SETUP_INTENT_BOOKING_MISMATCH:
        'No se ha podido validar la reserva asociada.',

      SETUP_INTENT_LINK_MISMATCH:
        'No se ha podido validar el enlace de garantía.',

      PAYMENT_METHOD_NOT_FOUND:
        'Stripe no ha devuelto un método de pago válido.',

      GUARANTEE_SAVE_FAILED:
        'La tarjeta se ha validado, pero no se pudo registrar la garantía.',

      STRIPE_NOT_CONFIGURED:
        'El formulario seguro de tarjeta no está disponible.',
    };

    return (
      messages[code] ||
      'No se ha podido completar la garantía. Inténtalo de nuevo.'
    );
  }

  async function invokeFunction(
    functionName,
    body
  ) {
    const {
      data,
      error,
    } = await db.functions.invoke(
      functionName,
      {
        body,
      }
    );

    if (error) {
      let code =
        error.message ||
        'EDGE_FUNCTION_ERROR';

      /*
        En algunas versiones del cliente,
        la respuesta JSON está en context.
      */
      try {
        if (
          error.context &&
          typeof error.context.json ===
            'function'
        ) {
          const details =
            await error.context.json();

          code =
            details?.error ||
            code;
        }
      } catch (
        contextError
      ) {
        console.warn(
          'No se pudo leer el error de la función:',
          contextError
        );
      }

      throw new Error(code);
    }

    if (
      !data ||
      data.error
    ) {
      throw new Error(
        data?.error ||
        'INVALID_FUNCTION_RESPONSE'
      );
    }

    return data;
  }

  async function prepareGuarantee() {
    return invokeFunction(
      'prepare-booking-guarantee',
      {
        token:
          guaranteeToken,
      }
    );
  }

  async function completeGuarantee(
    setupIntentId
  ) {
    return invokeFunction(
      'complete-booking-guarantee',
      {
        token:
          guaranteeToken,

        setup_intent_id:
          setupIntentId,
      }
    );
  }

  function renderSuccess() {
    createScreen();

    const content =
      getContent();

    content.innerHTML = `
      <div
        style="
          padding:20px;
          border-radius:14px;
          background:#e9f8ef;
          color:#175b32;
          line-height:1.55;
          text-align:center;
        "
      >
        <div
          style="
            font-size:42px;
            margin-bottom:8px;
          "
          aria-hidden="true"
        >
          ✓
        </div>

        <h2
          style="
            margin:0 0 10px;
            font-size:22px;
          "
        >
          Garantía completada
        </h2>

        <p style="margin:0">
          La tarjeta ha quedado registrada
          correctamente como garantía.
        </p>

        <p
          style="
            margin:10px 0 0;
            font-weight:bold;
          "
        >
          No se ha realizado ningún cobro.
        </p>
      </div>

      <div
        style="
          margin-top:18px;
          padding:14px;
          border-radius:12px;
          background:#f3f8f5;
          line-height:1.55;
        "
      >
        La Hípica de Llívia ya puede continuar
        con la gestión de la reserva.
        Puedes cerrar esta página.
      </div>
    `;

    /*
      Eliminamos de la URL los parámetros
      devueltos por Stripe, pero mantenemos
      la página actual.
    */
    try {
      const url =
        new URL(
          window.location.href
        );

      url.searchParams.delete(
        'setup_intent'
      );

      url.searchParams.delete(
        'setup_intent_client_secret'
      );

      url.searchParams.delete(
        'redirect_status'
      );

      window.history.replaceState(
        {},
        '',
        url.toString()
      );
    } catch (error) {
      console.warn(
        'No se pudo limpiar la URL:',
        error
      );
    }
  }

  function renderGuaranteeForm(
    data
  ) {
    createScreen();

    const content =
      getContent();

    const booking =
      data.booking;

    const guarantee =
      data.guarantee;

    content.innerHTML = `
      <div
        style="
          margin-bottom:16px;
          padding:15px;
          border-radius:12px;
          background:#f3f8f5;
          line-height:1.55;
        "
      >
        <h2
          style="
            margin:0 0 10px;
            color:#176b3a;
            font-size:21px;
          "
        >
          Datos de la reserva
        </h2>

        <div>
          <strong>Actividad:</strong>
          ${escapeHtml(
            booking.service_name
          )}
        </div>

        <div>
          <strong>Fecha:</strong>
          ${escapeHtml(
            localDate(
              booking.starts_at
            )
          )}
        </div>

        <div>
          <strong>Hora:</strong>
          ${escapeHtml(
            localTime(
              booking.starts_at
            )
          )}
        </div>

        <div>
          <strong>Duración:</strong>
          ${Number(
            booking.duration_minutes
          )} minutos
        </div>

        <div>
          <strong>Participantes:</strong>
          ${Number(
            booking.participant_count
          )}
        </div>
      </div>

      <div
        style="
          margin-bottom:16px;
          padding:15px;
          border-radius:12px;
          background:#fff8e6;
          border-left:4px solid #9a6e08;
          line-height:1.55;
        "
      >
        <h2
          style="
            margin:0 0 10px;
            font-size:20px;
          "
        >
          Condiciones de la garantía
        </h2>

        <div>
          Precio por persona:
          <strong>
            ${money(
              guarantee.price_per_person,
              guarantee.currency
            )}
          </strong>
        </div>

        <div>
          Importe total:
          <strong>
            ${money(
              guarantee.total_amount,
              guarantee.currency
            )}
          </strong>
        </div>

        <ul
          style="
            margin:12px 0 0;
            padding-left:20px;
          "
        >
          <li>
            Cancelación con más de 6 horas:
            <strong>sin cargo</strong>.
          </li>

          <li>
            Cancelación con 6 horas o menos:
            <strong>
              ${money(
                guarantee.late_cancel_amount,
                guarantee.currency
              )}
            </strong>.
          </li>

          <li>
            No presentación:
            <strong>
              ${money(
                guarantee.no_show_amount,
                guarantee.currency
              )}
            </strong>.
          </li>

          <li>
            Excepción autorizada por la Hípica:
            <strong>sin cargo</strong>.
          </li>
        </ul>
      </div>

      <p
        style="
          line-height:1.55;
        "
      >
        Introduce una tarjeta como garantía.
        <strong>
          No se realizará ningún cobro ahora.
        </strong>
      </p>

      <div
        id="phoneGuaranteePaymentElement"
        style="
          margin:16px 0;
          padding:14px;
          min-height:90px;
          border:1px solid #dfe7e2;
          border-radius:12px;
          background:#ffffff;
        "
      ></div>

      <label
        style="
          display:flex;
          align-items:flex-start;
          gap:10px;
          margin:16px 0;
          line-height:1.5;
          cursor:pointer;
        "
      >
        <input
          id="phoneGuaranteeConsent"
          type="checkbox"
          style="
            width:auto;
            margin-top:4px;
            flex:0 0 auto;
          "
        >

        <span>
          Acepto guardar esta tarjeta como
          garantía y autorizo a la Hípica de
          Llívia a realizar los cargos indicados
          en caso de cancelación tardía o
          no presentación.
        </span>
      </label>

      <div
        id="phoneGuaranteeError"
        aria-live="polite"
        style="
          display:none;
          margin:12px 0;
          padding:11px;
          border-radius:9px;
          background:#fde1e1;
          color:#8f1d1d;
          line-height:1.45;
        "
      ></div>

      <button
        id="phoneGuaranteeSubmit"
        type="button"
        style="
          width:100%;
          margin:6px 0 0;
          padding:14px 18px;
          border:0;
          border-radius:10px;
          background:#176b3a;
          color:#ffffff;
          font-weight:bold;
          font-size:16px;
          cursor:pointer;
        "
      >
        Guardar tarjeta como garantía
      </button>

      <p
        style="
          margin:12px 0 0;
          color:#68756f;
          font-size:12px;
          line-height:1.5;
        "
      >
        Enlace válido hasta:
        ${escapeHtml(
          localDate(
            data.link.expires_at
          )
        )}
        a las
        ${escapeHtml(
          localTime(
            data.link.expires_at
          )
        )}.
      </p>
    `;

    stripe =
      window.Stripe(
        window.STRIPE_PUBLISHABLE_KEY
      );

    elements =
      stripe.elements({
        clientSecret:
          data.client_secret,

        appearance: {
          theme:
            'stripe',

          variables: {
            colorPrimary:
              '#176b3a',

            colorText:
              '#24332d',

            borderRadius:
              '10px',
          },
        },
      });

    paymentElement =
      elements.create(
        'payment',
        {
          layout:
            'tabs',

          paymentMethodOrder: [
            'card',
          ],
        }
      );

    paymentElement.mount(
      '#phoneGuaranteePaymentElement'
    );

    const submitButton =
      document.querySelector(
        '#phoneGuaranteeSubmit'
      );

    const consent =
      document.querySelector(
        '#phoneGuaranteeConsent'
      );

    const errorBox =
      document.querySelector(
        '#phoneGuaranteeError'
      );

    function showFormError(
      message
    ) {
      errorBox.textContent =
        message;

      errorBox.style.display =
        'block';
    }

    submitButton.onclick =
      async () => {
        if (submitting) {
          return;
        }

        errorBox.style.display =
          'none';

        if (!consent.checked) {
          showFormError(
            'Debes aceptar las condiciones de la garantía.'
          );

          return;
        }

        submitting =
          true;

        submitButton.disabled =
          true;

        submitButton.textContent =
          'Guardando tarjeta…';

        try {
          const {
            error,
            setupIntent,
          } =
            await stripe.confirmSetup({
              elements,

              confirmParams: {
                return_url:
                  window.location.href,
              },

              redirect:
                'if_required',
            });

          if (error) {
            throw new Error(
              error.message ||
              'No se pudo guardar la tarjeta.'
            );
          }

          if (
            !setupIntent ||
            setupIntent.status !==
              'succeeded'
          ) {
            throw new Error(
              'La tarjeta todavía no ha quedado confirmada.'
            );
          }

          const completed =
            await completeGuarantee(
              setupIntent.id
            );

          if (!completed.success) {
            throw new Error(
              completed.error ||
              'No se pudo completar la garantía.'
            );
          }

          renderSuccess();

        } catch (error) {
          console.error(
            'Error completando la garantía:',
            error
          );

          const code =
            error instanceof Error
              ? error.message
              : 'GUARANTEE_COMPLETION_FAILED';

          showFormError(
            messageForError(code)
          );

          submitting =
            false;

          submitButton.disabled =
            false;

          submitButton.textContent =
            'Guardar tarjeta como garantía';
        }
      };
  }

  async function completeAfterRedirect(
    setupIntentId
  ) {
    createScreen();

    getContent().innerHTML = `
      <div
        style="
          padding:24px;
          text-align:center;
          line-height:1.55;
        "
      >
        Validando la tarjeta
        y completando la garantía…
      </div>
    `;

    try {
      const completed =
        await completeGuarantee(
          setupIntentId
        );

      if (!completed.success) {
        throw new Error(
          completed.error ||
          'GUARANTEE_COMPLETION_FAILED'
        );
      }

      renderSuccess();

    } catch (error) {
      console.error(
        'Error después de la autenticación Stripe:',
        error
      );

      const code =
        error instanceof Error
          ? error.message
          : 'GUARANTEE_COMPLETION_FAILED';

      renderError(
        'No se pudo completar la garantía',
        messageForError(code)
      );
    }
  }

  async function initialize() {
    createScreen();

    if (
      typeof window.Stripe !==
      'function'
    ) {
      renderError(
        'Formulario no disponible',
        'No se ha podido cargar el formulario seguro de Stripe.'
      );

      return;
    }

    if (
      !window
        .STRIPE_PUBLISHABLE_KEY ||
      !String(
        window
          .STRIPE_PUBLISHABLE_KEY
      ).startsWith(
        'pk_test_'
      )
    ) {
      renderError(
        'Configuración incompleta',
        messageForError(
          'STRIPE_NOT_CONFIGURED'
        )
      );

      return;
    }

    /*
      Si Stripe ha redirigido de vuelta
      tras una autenticación bancaria,
      finalizamos el SetupIntent existente
      sin crear uno nuevo.
    */
    const returnedSetupIntent =
      String(
        params.get(
          'setup_intent'
        ) || ''
      ).trim();

    const redirectStatus =
      String(
        params.get(
          'redirect_status'
        ) || ''
      ).trim();

    if (
      returnedSetupIntent
        .startsWith('seti_')
    ) {
      if (
        redirectStatus &&
        redirectStatus !==
          'succeeded'
      ) {
        renderError(
          'Tarjeta no confirmada',
          'La entidad bancaria no ha completado la validación de la tarjeta.'
        );

        return;
      }

      await completeAfterRedirect(
        returnedSetupIntent
      );

      return;
    }

    try {
      preparation =
        await prepareGuarantee();

      renderGuaranteeForm(
        preparation
      );

    } catch (error) {
      console.error(
        'Error preparando garantía telefónica:',
        error
      );

      const code =
        error instanceof Error
          ? error.message
          : 'GUARANTEE_PREPARATION_FAILED';

      renderError(
        'No se puede abrir la garantía',
        messageForError(code)
      );
    }
  }

  /*
    Este archivo se carga al final del HTML,
    pero mantenemos la comprobación por seguridad.
  */
  if (
    document.readyState ===
    'loading'
  ) {
    document.addEventListener(
      'DOMContentLoaded',
      initialize,
      {
        once: true,
      }
    );
  } else {
    initialize();
  }
})();
