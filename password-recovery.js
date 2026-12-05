(() => {
  'use strict';

  // Recuperación habitual y primera contraseña de usuarios invitados.
  // La invitación debe redirigir a la aplicación con ?web_invite=1.
  const inviteMode = new URLSearchParams(window.location.search).get('web_invite') === '1';
  const initialHash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const hashInvite = initialHash.get('type') === 'invite';
  let mode = null;
  let checkingInvite = false;

  function installForgotPassword() {
    const loginForm = document.querySelector('#loginForm');
    if (!loginForm || document.querySelector('#forgotPasswordBtn')) return;
    const btn = document.createElement('button');
    btn.id = 'forgotPasswordBtn';
    btn.type = 'button';
    btn.className = 'ghost';
    btn.textContent = 'He olvidado mi contraseña';
    btn.style.width = '100%';
    btn.style.marginTop = '8px';
    btn.addEventListener('click', showForgotPassword);
    loginForm.appendChild(btn);
  }

  function showForgotPassword() {
    const email = prompt('Indica el email de tu cuenta:');
    if (email) sendReset(email.trim().toLowerCase());
  }

  async function sendReset(email) {
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return toast('Indica un email válido.');
    }
    const redirectTo = `${window.location.origin}${window.location.pathname}`;
    const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) {
      console.error('Error solicitando recuperación:', error);
      return toast('No se pudo solicitar el cambio de contraseña.');
    }
    alert('Si existe una cuenta con ese email, recibirás un enlace para cambiar la contraseña. Revisa también el correo no deseado.');
  }

  function showPasswordForm(nextMode) {
    if (mode || document.querySelector('#passwordRecoveryCard')) return;
    mode = nextMode;
    const invited = nextMode === 'invite';
    const card = document.createElement('section');
    card.id = 'passwordRecoveryCard';
    card.className = 'card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'passwordRecoveryTitle');
    card.style.cssText = 'position:fixed;inset:12px;z-index:99999;max-width:440px;max-height:calc(100dvh - 24px);overflow:auto;margin:auto;padding:24px;background:#fff;color:#243d32;border:1px solid #dce8e2;border-radius:16px;box-shadow:0 0 0 100vmax rgba(12,31,21,.70);box-sizing:border-box;height:max-content';
    card.innerHTML = `
      <h2 id="passwordRecoveryTitle">${invited ? 'Activar mi cuenta web' : 'Nueva contraseña'}</h2>
      <p class="muted">${invited ? 'Establece una contraseña para acceder a la Hípica de Llívia.' : 'Introduce una nueva contraseña para tu cuenta.'}</p>
      <label>Nueva contraseña
        <input id="newPassword" type="password" autocomplete="new-password" minlength="12" maxlength="128" required>
      </label>
      <label>Repetir contraseña
        <input id="newPassword2" type="password" autocomplete="new-password" minlength="12" maxlength="128" required>
      </label>
      <p class="muted" style="font-size:12px">Mínimo 12 caracteres.</p>
      <p id="passwordFormMessage" role="status" aria-live="polite"></p>
      <button id="saveNewPassword" class="primary" type="button">${invited ? 'Activar cuenta' : 'Guardar nueva contraseña'}</button>
    `;
    document.body.appendChild(card);
    card.querySelector('#saveNewPassword').addEventListener('click', updatePassword);
    card.querySelector('#newPassword').focus();
  }

  async function updatePassword() {
    const card = document.querySelector('#passwordRecoveryCard');
    if (!card) return;
    const p1 = card.querySelector('#newPassword').value;
    const p2 = card.querySelector('#newPassword2').value;
    const msg = card.querySelector('#passwordFormMessage');
    if (p1.length < 12 || p1.length > 128) {
      msg.textContent = 'La contraseña debe tener entre 12 y 128 caracteres.';
      return;
    }
    if (p1 !== p2) {
      msg.textContent = 'Las contraseñas no coinciden.';
      return;
    }
    const button = card.querySelector('#saveNewPassword');
    button.disabled = true;
    button.textContent = 'Guardando…';
    try {
      const { data: { session }, error: sessionError } = await db.auth.getSession();
      if (sessionError || !session) {
        msg.textContent = 'El enlace ha caducado o no se ha podido verificar. Solicita uno nuevo.';
        return;
      }
      const { error } = await db.auth.updateUser({ password: p1 });
      if (error) throw error;
      alert(mode === 'invite' ? 'Cuenta activada. Ya puedes iniciar sesión con tu contraseña.' : 'Contraseña actualizada. Ya puedes iniciar sesión.');
      mode = null;
      card.remove();
      await db.auth.signOut();
      window.location.replace(`${window.location.origin}${window.location.pathname}`);
    } catch (error) {
      console.error('Error estableciendo contraseña:', error);
      msg.textContent = 'No se pudo guardar la contraseña. No vuelvas a usar el enlace sin revisar el error.';
    } finally {
      if (button.isConnected) {
        button.disabled = false;
        button.textContent = mode === 'invite' ? 'Activar cuenta' : 'Guardar nueva contraseña';
      }
    }
  }

  async function checkInvitationSession() {
    if ((!inviteMode && !hashInvite) || mode || checkingInvite) return;
    checkingInvite = true;
    try {
      const { data: { session }, error } = await db.auth.getSession();
      if (error) throw error;
      if (session) showPasswordForm('invite');
      else {
        // La sesión puede tardar unos instantes en establecerse al seguir el enlace.
        setTimeout(async () => {
          if (mode) return;
          const result = await db.auth.getSession();
          if (result.data?.session) showPasswordForm('invite');
          else showInvitationError();
        }, 1000);
      }
    } catch (error) {
      console.error('No se pudo verificar la invitación:', error);
      showInvitationError();
    } finally {
      checkingInvite = false;
    }
  }

  function showInvitationError() {
    if (mode || document.querySelector('#passwordInviteError')) return;
    const notice = document.createElement('div');
    notice.id = 'passwordInviteError';
    notice.className = 'card';
    notice.style.cssText = 'position:fixed;z-index:99999;top:16px;left:16px;right:16px;max-width:450px;margin:auto;padding:20px;background:#fff;color:#243d32;border:1px solid #dce8e2;border-radius:12px';
    notice.textContent = 'No se ha podido validar el enlace de invitación. Contacta con la Hípica para revisarlo antes de solicitar otro.';
    document.body.prepend(notice);
  }

  db.auth.onAuthStateChange(event => {
    if (event === 'PASSWORD_RECOVERY') setTimeout(() => showPasswordForm('recovery'), 0);
    if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && (inviteMode || hashInvite)) {
      setTimeout(checkInvitationSession, 0);
    }
  });

  const observer = new MutationObserver(installForgotPassword);
  observer.observe(document.body, { childList: true, subtree: true });
  installForgotPassword();
  if (inviteMode || hashInvite) setTimeout(checkInvitationSession, 0);
})();
