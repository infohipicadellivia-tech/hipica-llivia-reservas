(() => {
  'use strict';

  let setupOpen = false;
  let saving = false;
  let checking = false;

  const css = document.createElement('style');

  css.textContent = `
    #staffFirstLoginOverlay {
      position: fixed;
      inset: 0;
      z-index: 99999;
      background: #f4f7f5;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      overflow-y: auto;
    }

    #staffFirstLoginCard {
      width: 100%;
      max-width: 440px;
      background: white;
      padding: 26px;
      border-radius: 16px;
      box-shadow: 0 8px 30px rgba(0,0,0,.12);
    }

    #staffFirstLoginCard h2 {
      color: #176b3a;
      margin-top: 0;
    }

    #staffFirstLoginCard label {
      display: block;
      margin-top: 15px;
    }

    #staffFirstLoginCard input {
      width: 100%;
      box-sizing: border-box;
      margin-top: 6px;
    }

    #staffFirstLoginCard button {
      width: 100%;
      margin-top: 20px;
    }

    #staffFirstLoginError {
      color: #b42318;
      margin-top: 12px;
    }
  `;

  document.head.appendChild(css);

  function showSetup() {
    if (setupOpen) return;

    setupOpen = true;

    const overlay = document.createElement('div');

    overlay.id = 'staffFirstLoginOverlay';

    overlay.innerHTML = `
      <div id="staffFirstLoginCard">

        <h2>
          🐴 Bienvenido a la Hípica
        </h2>

        <p>
          Tu cuenta de trabajador está preparada.
        </p>

        <p class="muted">
          Para completar la activación,
          establece tu contraseña personal.
        </p>

        <form id="staffFirstLoginForm">

          <label>
            Nueva contraseña
            <input
              id="staffFirstPassword"
              type="password"
              autocomplete="new-password"
              minlength="8"
              required
            >
          </label>

          <label>
            Repetir contraseña
            <input
              id="staffFirstPasswordConfirm"
              type="password"
              autocomplete="new-password"
              minlength="8"
              required
            >
          </label>

          <div
            id="staffFirstLoginError"
            role="alert"
          ></div>

          <button
            id="staffFirstLoginSave"
            class="primary"
            type="submit"
          >
            🔐 Guardar contraseña
          </button>

        </form>

      </div>
    `;

    document.body.appendChild(overlay);

    document
      .getElementById('staffFirstLoginForm')
      .addEventListener('submit', savePassword);
  }

  async function savePassword(event) {
    event.preventDefault();

    if (saving) return;

    const password =
      document.getElementById(
        'staffFirstPassword'
      ).value;

    const confirmation =
      document.getElementById(
        'staffFirstPasswordConfirm'
      ).value;

    const errorBox =
      document.getElementById(
        'staffFirstLoginError'
      );

    errorBox.textContent = '';

    if (password.length < 12) {
      errorBox.textContent =
        'La contraseña debe tener al menos 12 caracteres.';
      return;
    }

    if (password !== confirmation) {
      errorBox.textContent =
        'Las contraseñas no coinciden.';
      return;
    }

    saving = true;

    const button =
      document.getElementById(
        'staffFirstLoginSave'
      );

    button.disabled = true;
    button.textContent = 'Guardando…';

    try {

      /*
       * 1. Guardar contraseña en Supabase Auth.
       */
      const { error: passwordError } =
        await db.auth.updateUser({
      /*
 * Activación segura del trabajador.
 *
 * La Edge Function:
 * - Comprueba la identidad.
 * - Comprueba la invitación.
 * - Guarda la contraseña.
 * - Marca la invitación como aceptada.
 */

const { data, error } =
  await db.functions.invoke(
    'staff-activate-account',
    {
      body: {
        password
      }
    }
  );

if (error) {
  console.error(
    'Error activando cuenta:',
    error
  );

  let detail = null;

  try {
    if (error.context instanceof Response) {
      detail = await error.context.clone().json();
    }
  } catch (e) {
    console.warn(
      'No se pudo leer el detalle del error:',
      e
    );
  }

  if (
    detail?.error ===
    'ACTIVATION_REQUIRES_REVIEW'
  ) {
    throw new Error(
      'La contraseña se ha actualizado, pero la activación necesita revisión administrativa. No repitas el proceso.'
    );
  }

  throw new Error(
    detail?.message ||
    detail?.error ||
    error.message ||
    'No se pudo activar la cuenta.'
  );
}

if (
  data?.ok !== true ||
  data?.status !== 'accepted'
) {
  throw new Error(
    'La activación no se ha confirmado.'
  );
}

      if (data !== true) {
        throw new Error(
          'INVITATION_COMPLETION_FAILED'
        );
      }

      /*
       * 3. Confirmación.
       */
      alert(
        '✅ Contraseña configurada correctamente.\n\n' +
        'Tu cuenta de trabajador está activada.\n\n' +
        'Ahora podrás iniciar sesión con tu correo y contraseña.'
      );

      /*
       * 4. Cerrar sesión.
       */
      const { error: signOutError } =
        await db.auth.signOut();

      if (signOutError) {
        throw signOutError;
      }

      /*
       * 5. Volver al inicio.
       */
      window.location.replace(
        window.location.origin +
        window.location.pathname
      );

    } catch (error) {

      console.error(
        'Error activando trabajador:',
        error
      );

      errorBox.textContent =
        'No se pudo completar la activación. ' +
        'Comprueba tu conexión y vuelve a intentarlo.';

      button.disabled = false;
      button.textContent =
        '🔐 Guardar contraseña';

    } finally {
      saving = false;
    }
  }

  async function checkInvitation() {
    if (checking || setupOpen) return;

    checking = true;

    try {

      const {
        data: { session },
        error: sessionError
      } = await db.auth.getSession();

      if (sessionError || !session) {
        return;
      }

      const { data, error } =
        await db.rpc(
          'staff_get_my_invitation_status'
        );

      if (error) {
        console.error(
          'Error consultando invitación:',
          error
        );
        return;
      }

      const invitation =
        Array.isArray(data)
          ? data[0]
          : data;

      if (
        invitation?.requires_password_setup === true
      ) {
        showSetup();
      }

    } catch (error) {

      console.error(
        'Error comprobando primer acceso:',
        error
      );

    } finally {
      checking = false;
    }
  }

  /*
   * Comprobar al cargar la aplicación.
   */
  setTimeout(checkInvitation, 500);

  /*
   * Comprobar nuevos inicios de sesión.
   */
  db.auth.onAuthStateChange((event) => {

    if (
      event === 'SIGNED_IN' ||
      event === 'INITIAL_SESSION'
    ) {
      setTimeout(checkInvitation, 0);
    }

  });

})();
