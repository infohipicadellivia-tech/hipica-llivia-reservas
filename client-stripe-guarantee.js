(() => {
  const ROUTE_SERVICE_ID =
    '27224e65-e695-4904-8fc4-5240fa1c2286';

  let stripeInstance = null;
  let activeElements = null;
  let activePaymentElement = null;

  function getStripe() {
    if (stripeInstance) {
      return stripeInstance;
    }

    if (typeof window.Stripe !== 'function') {
      throw new Error(
        'STRIPE_JS_NOT_LOADED'
      );
    }

    const publishableKey =
      window.STRIPE_PUBLISHABLE_KEY;

    if (
      !publishableKey ||
      !publishableKey.startsWith('pk_test_')
    ) {
      throw new Error(
        'STRIPE_PUBLISHABLE_KEY_NOT_CONFIGURED'
      );
    }

    stripeInstance =
      window.Stripe(publishableKey);

    return stripeInstance;
  }

  function money(value, currency = 'EUR') {
    return new Intl.NumberFormat(
      'es-ES',
      {
        style: 'currency',
        currency,
      }
    ).format(Number(value || 0));
  }

  function removeStripeModal() {
    if (activePaymentElement) {
      try {
        activePaymentElement.unmount();
      } catch (error) {
        console.warn(
          'No se pudo desmontar Stripe Elements:',
          error
        );
      }
    }

    activePaymentElement = null;
    activeElements = null;

    const modal = document.querySelector(
      '#stripeGuaranteeModal'
    );

    if (modal) {
      modal.remove();
    }
  }

  function createStripeModal(guarantee) {
    removeStripeModal();

    const overlay =
      document.createElement('div');

    overlay.id =
      'stripeGuaranteeModal';

    overlay.setAttribute(
      'role',
      'dialog'
    );

    overlay.setAttribute(
      'aria-modal',
      'true'
    );

    overlay.setAttribute(
      'aria-labelledby',
      'stripeGuaranteeTitle'
    );

    overlay.style.cssText = `
      position:fixed;
      inset:0;
      z-index:9999;
      display:flex;
      align-items:flex-start;
      justify-content:center;
      padding:20px;
      overflow:auto;
      background:rgba(20,35,28,.72);
    `;

    const panel =
      document.createElement('section');

    panel.style.cssText = `
      width:min(100%,560px);
      margin:auto;
      padding:22px;
      border-radius:16px;
      background:#fff;
      color:#24332d;
      box-shadow:0 24px 70px rgba(0,0,0,.28);
    `;

    const title =
      document.createElement('h2');

    title.id =
      'stripeGuaranteeTitle';

    title.textContent =
      '💳 Garantía de la reserva';

    title.style.marginTop = '0';

    const description =
      document.createElement('p');

    description.textContent =
      'Esta ruta requiere una tarjeta como garantía. ' +
      'No se realizará ningún cobro ahora.';

    const summary =
      document.createElement('div');

    summary.style.cssText = `
      margin:14px 0;
      padding:14px;
      border-radius:12px;
      background:#f3f8f5;
      line-height:1.55;
    `;

    const participants =
      Number(
        guarantee.participant_count || 1
      );

    summary.innerHTML = `
      <strong>Resumen de la garantía</strong>
      <div style="margin-top:8px">
        Duración:
        ${Number(
          guarantee.duration_minutes
        )} minutos
      </div>
      <div>
        Participantes:
        ${participants}
      </div>
      <div>
        Precio por persona:
        ${money(
          guarantee.price_per_person,
          guarantee.currency
        )}
      </div>
      <div>
        Importe total de la ruta:
        <strong>
          ${money(
            guarantee.total_amount,
            guarantee.currency
          )}
        </strong>
      </div>
      <div>
        Cancelación con 6 horas o menos:
        <strong>
          ${money(
            guarantee.late_cancel_amount,
            guarantee.currency
          )}
        </strong>
      </div>
      <div>
        No presentado:
        <strong>
          ${money(
            guarantee.no_show_amount,
            guarantee.currency
          )}
        </strong>
      </div>
    `;

    const conditions =
      document.createElement('div');

    conditions.style.cssText = `
      margin:14px 0;
      padding:14px;
      border-left:4px solid #755817;
      border-radius:8px;
      background:#fff8e6;
      line-height:1.55;
    `;

    conditions.innerHTML = `
      <strong>Condiciones</strong>
      <ul style="margin:8px 0 0;padding-left:20px">
        <li>
          Cancelación con más de 6 horas:
          sin cargo.
        </li>
        <li>
          Cancelación con 6 horas o menos:
          50% del importe total.
        </li>
        <li>
          No presentación:
          100% del importe total.
        </li>
        <li>
          Una excepción autorizada por la Hípica:
          sin cargo.
        </li>
      </ul>
    `;

    const paymentContainer =
      document.createElement('div');

    paymentContainer.id =
      'stripePaymentElement';

    paymentContainer.style.cssText = `
      margin:16px 0;
      padding:14px;
      border:1px solid #dfe7e2;
      border-radius:12px;
      min-height:80px;
    `;

    const consentLabel =
      document.createElement('label');

    consentLabel.style.cssText = `
      display:flex;
      align-items:flex-start;
      gap:10px;
      margin:16px 0;
      line-height:1.45;
      cursor:pointer;
    `;

    const consent =
      document.createElement('input');

    consent.id =
      'stripeGuaranteeConsent';

    consent.type = 'checkbox';

    consent.style.cssText = `
      width:auto;
      margin-top:4px;
      flex:0 0 auto;
    `;

    const consentText =
      document.createElement('span');

    consentText.textContent =
      'Acepto guardar esta tarjeta como garantía y ' +
      'autorizo a la Hípica de Llívia a realizar los ' +
      'cargos indicados en caso de cancelación tardía ' +
      'o no presentación.';

    consentLabel.append(
      consent,
      consentText
    );

    const errorBox =
      document.createElement('div');

    errorBox.id =
      'stripeGuaranteeError';

    errorBox.setAttribute(
      'aria-live',
      'polite'
    );

    errorBox.style.cssText = `
      display:none;
      margin:12px 0;
      padding:11px;
      border-radius:9px;
      background:#fde1e1;
      color:#8f1d1d;
    `;

    const actions =
      document.createElement('div');

    actions.style.cssText = `
      display:flex;
      gap:10px;
      flex-wrap:wrap;
      margin-top:16px;
    `;

    const cancelButton =
      document.createElement('button');

    cancelButton.id =
      'stripeGuaranteeCancel';

    cancelButton.type = 'button';

    cancelButton.className =
      'secondary';

    cancelButton.textContent =
      'Cancelar';

    cancelButton.style.cssText = `
      flex:1 1 150px;
      margin:0;
    `;

    const confirmButton =
      document.createElement('button');

    confirmButton.id =
      'stripeGuaranteeConfirm';

    confirmButton.type = 'button';

    confirmButton.className =
      'primary';

    confirmButton.textContent =
      'Guardar tarjeta como garantía';

    confirmButton.style.cssText = `
      flex:2 1 250px;
      margin:0;
    `;

    actions.append(
      cancelButton,
      confirmButton
    );

    panel.append(
      title,
      description,
      summary,
      conditions,
      paymentContainer,
      consentLabel,
      errorBox,
      actions
    );

    overlay.appendChild(panel);
    document.body.appendChild(overlay);

    return {
      overlay,
      paymentContainer,
      consent,
      errorBox,
      cancelButton,
      confirmButton,
    };
  }

  function showError(
    errorBox,
    message
  ) {
    errorBox.textContent =
      message;

    errorBox.style.display =
      'block';
  }

  async function getGuarantee({
    serviceId,
    durationMinutes,
    participantCount,
  }) {
    const {
      data,
      error,
    } = await db.rpc(
      'get_stripe_guarantee',
      {
        p_service_id:
          serviceId,

        p_duration_minutes:
          Number(durationMinutes),

        p_participant_count:
          Number(participantCount),
      }
    );

    if (error) {
      console.error(
        'Error calculando garantía:',
        error
      );

      throw new Error(
        'GUARANTEE_CALCULATION_FAILED'
      );
    }

    const guarantee =
      Array.isArray(data)
        ? data[0]
        : data;

    if (!guarantee) {
      throw new Error(
        'GUARANTEE_NOT_FOUND'
      );
    }

    return {
      ...guarantee,

      service_id:
        serviceId,

      duration_minutes:
        Number(durationMinutes),

      participant_count:
        Number(participantCount),

      requires_card:
        guarantee.requires_card === true,

      price_per_person:
        Number(
          guarantee.price_per_person || 0
        ),

      total_amount:
        Number(
          guarantee.total_amount || 0
        ),

      late_cancel_amount:
        Number(
          guarantee.late_cancel_amount || 0
        ),

      no_show_amount:
        Number(
          guarantee.no_show_amount || 0
        ),

      currency:
        guarantee.currency || 'EUR',
    };
  }

  async function createSetupIntent() {
    const {
      data,
      error,
    } = await db.functions.invoke(
      'create-stripe-setup-intent',
      {
        body: {},
      }
    );

    if (error) {
      console.error(
        'Error creando SetupIntent:',
        error
      );

      throw new Error(
        'SETUP_INTENT_FAILED'
      );
    }

    if (
      !data?.success ||
      !data?.client_secret ||
      !data?.customer_id ||
      !data?.setup_intent_id
    ) {
      console.error(
        'Respuesta incompleta de SetupIntent:',
        data
      );

      throw new Error(
        data?.error ||
        'INVALID_SETUP_INTENT_RESPONSE'
      );
    }

    return data;
  }

  async function collectCard(
    guarantee
  ) {
    const stripe =
      getStripe();

    const setup =
      await createSetupIntent();

    const ui =
      createStripeModal(
        guarantee
      );

    activeElements =
      stripe.elements({
        clientSecret:
          setup.client_secret,

        appearance: {
          theme: 'stripe',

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

    activePaymentElement =
      activeElements.create(
        'payment',
        {
          layout: 'tabs',

          paymentMethodOrder: [
            'card',
          ],
        }
      );

    activePaymentElement.mount(
      ui.paymentContainer
    );

    return new Promise(
      (resolve, reject) => {
        let submitting = false;

        const cancel = () => {
          if (submitting) {
            return;
          }

          removeStripeModal();

          reject(
            new Error(
              'STRIPE_GUARANTEE_CANCELLED'
            )
          );
        };

        ui.cancelButton.addEventListener(
          'click',
          cancel
        );

        ui.overlay.addEventListener(
          'click',
          event => {
            if (
              event.target ===
              ui.overlay
            ) {
              cancel();
            }
          }
        );

        const keyHandler =
          event => {
            if (
              event.key === 'Escape' &&
              !submitting
            ) {
              document.removeEventListener(
                'keydown',
                keyHandler
              );

              cancel();
            }
          };

        document.addEventListener(
          'keydown',
          keyHandler
        );

        ui.confirmButton.addEventListener(
          'click',
          async () => {
            if (submitting) {
              return;
            }

            ui.errorBox.style.display =
              'none';

            if (!ui.consent.checked) {
              showError(
                ui.errorBox,
                'Debes aceptar las condiciones de la garantía.'
              );

              return;
            }

            submitting = true;

            ui.confirmButton.disabled =
              true;

            ui.cancelButton.disabled =
              true;

            ui.confirmButton.textContent =
              'Guardando tarjeta…';

            try {
              const {
                error,
                setupIntent,
              } =
                await stripe.confirmSetup({
                  elements:
                    activeElements,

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
                  'La tarjeta no ha quedado confirmada.'
                );
              }

              const paymentMethod =
                typeof setupIntent.payment_method ===
                'string'
                  ? setupIntent.payment_method
                  : setupIntent
                      .payment_method
                      ?.id;

              if (!paymentMethod) {
                throw new Error(
                  'Stripe no devolvió el método de pago.'
                );
              }

              document.removeEventListener(
                'keydown',
                keyHandler
              );

              removeStripeModal();

              resolve({
                required: true,

                consentAccepted:
                  true,

                consentAcceptedAt:
                  new Date()
                    .toISOString(),

                stripeCustomerId:
                  setup.customer_id,

                setupIntentId:
                  setup.setup_intent_id,

                paymentMethodId:
                  paymentMethod,

                serviceId:
                  guarantee.service_id,

                durationMinutes:
                  guarantee.duration_minutes,

                participantCount:
                  guarantee.participant_count,

                pricePerPerson:
                  guarantee.price_per_person,

                totalAmount:
                  guarantee.total_amount,

                lateCancelAmount:
                  guarantee
                    .late_cancel_amount,

                noShowAmount:
                  guarantee.no_show_amount,

                currency:
                  guarantee.currency,
              });
            } catch (error) {
              console.error(
                'Error confirmando tarjeta:',
                error
              );

              showError(
                ui.errorBox,
                error instanceof Error
                  ? error.message
                  : 'No se pudo guardar la tarjeta.'
              );

              submitting = false;

              ui.confirmButton.disabled =
                false;

              ui.cancelButton.disabled =
                false;

              ui.confirmButton.textContent =
                'Guardar tarjeta como garantía';
            }
          }
        );
      }
    );
  }

  /*
    Función pública que utilizará
    client-booking-v3.js.

    Si la reserva no necesita tarjeta,
    devuelve required:false.

    Si requiere tarjeta, abre Stripe
    Elements y devuelve el pm_...
  */
  async function prepareGuarantee({
    serviceId,
    durationMinutes,
    participantCount,
  }) {
    if (
      !serviceId ||
      !Number.isInteger(
        Number(durationMinutes)
      ) ||
      !Number.isInteger(
        Number(participantCount)
      ) ||
      Number(participantCount) < 1
    ) {
      throw new Error(
        'INVALID_GUARANTEE_ARGUMENTS'
      );
    }

    const guarantee =
      await getGuarantee({
        serviceId,
        durationMinutes,
        participantCount,
      });

    if (
      guarantee.requires_card !== true
    ) {
      return {
        required: false,

        serviceId:
          guarantee.service_id,

        durationMinutes:
          guarantee.duration_minutes,

        participantCount:
          guarantee.participant_count,

        pricePerPerson:
          guarantee.price_per_person,

        totalAmount:
          guarantee.total_amount,

        currency:
          guarantee.currency,
      };
    }

    return collectCard(
      guarantee
    );
  }

  window.HipicaStripeGuarantee = {
    ROUTE_SERVICE_ID,

    prepare:
      prepareGuarantee,

    close:
      removeStripeModal,
  };
})();
