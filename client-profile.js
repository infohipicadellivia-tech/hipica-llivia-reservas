(() => {
  const isCustomer = () =>
    state.profile?.role === 'customer';

  let client = null;

  function installProfileNav() {
    if (
      !isCustomer() ||
      document.querySelector('[data-view="profile"]')
    ) return;

    const nav = document.querySelector('.bottom-nav');
    if (!nav) return;

    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.view = 'profile';
    b.innerHTML =
      '<span class="nav-icon">👤</span><span>Perfil</span>';

    b.onclick = () => setView('profile');

    nav.appendChild(b);

    nav.style.setProperty(
      '--nav-items',
      nav.querySelectorAll('button').length
    );
  }

  async function loadClient() {
    const r = await db
      .from('customers')
      .select('*')
      .eq('auth_user_id', state.user.id)
      .single();

    if (r.error) throw r.error;

    client = r.data;
  }

  function validParticipantDate(value, isMinor) {
    if (!value) return !isMinor;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [y,m,d] = value.split('-').map(Number);
    const parsed = new Date(Date.UTC(y,m-1,d));
    if (parsed.getUTCFullYear() !== y || parsed.getUTCMonth() !== m-1 || parsed.getUTCDate() !== d) return false;
    const today = new Date();
    const now = new Date(Date.UTC(today.getFullYear(),today.getMonth(),today.getDate()));
    if (parsed > now) return false;
    const eighteen = new Date(Date.UTC(y+18,m-1,d));
    return isMinor ? eighteen > now : eighteen <= now;
  }

  async function loadMyParticipants() {
    const { data, error } = await db.rpc('get_my_customer_participants_for_edit');
    if (error) throw error;
    return Array.isArray(data) ? data : [];
  }

  async function renderMyParticipants() {
    const panel = document.getElementById('cpParticipantsList');
    if (!panel) return;
    panel.textContent = 'Cargando participantes…';
    try {
      const participants = await loadMyParticipants();
      if (!panel.isConnected) return;
      panel.innerHTML = participants.length ? participants.map(p => `
        <article class="card" style="margin:10px 0;padding:12px">
          <h4 style="margin:0 0 8px">${esc(p.full_name)}</h4>
          <p class="muted">${p.is_minor ? 'Menor' : 'Adulto'}</p>
          <label>Nombre y apellidos
            <input type="text" maxlength="120" data-participant-name="${esc(p.id)}" value="${esc(p.full_name)}" autocomplete="off">
          </label>
          <label>Fecha de nacimiento
            <input type="date" data-participant-birth="${esc(p.id)}" value="${esc(p.birth_date || '')}">
          </label>
          <button type="button" class="secondary" data-save-participant="${esc(p.id)}">Guardar participante</button>
        </article>`).join('') : '<p class="muted">No tienes participantes habituales registrados.</p>';
      panel.querySelectorAll('[data-save-participant]').forEach(button => {
        button.addEventListener('click', async () => {
          const participant = participants.find(p => p.id === button.dataset.saveParticipant);
          if (!participant) return;
          const name = panel.querySelector(`[data-participant-name="${participant.id}"]`).value.trim().replace(/\s+/g,' ');
          const birth = panel.querySelector(`[data-participant-birth="${participant.id}"]`).value || null;
          if (name.length > 120 || name.split(' ').length < 2) return toast('Indica nombre y al menos un apellido.');
          if (!validParticipantDate(birth, participant.is_minor)) return toast('Revisa la fecha de nacimiento y la condición de menor o adulto.');
          if (name === participant.full_name && birth === (participant.birth_date || null)) return toast('No hay cambios que guardar.');
          if (!confirm('¿Confirmas la corrección? Las firmas anteriores se conservarán y pueden requerir subsanación.')) return;
          button.disabled = true;
          const previous = button.textContent;
          button.textContent = 'Guardando…';
          try {
            const { error } = await db.rpc('update_customer_participant', {
              p_participant_id: participant.id,
              p_full_name: name,
              p_birth_date: birth,
              p_reason: null
            });
            if (error) throw error;
            toast('Participante actualizado. Revisa si su consentimiento requiere corrección.');
            await renderMyParticipants();
          } catch (error) {
            console.error('No se pudo actualizar participante:', error);
            toast('No se pudo guardar. Comprueba permisos y datos.');
          } finally {
            if (button.isConnected) { button.disabled = false; button.textContent = previous; }
          }
        });
      });
    } catch (error) {
      console.error('Error cargando participantes:', error);
      if (panel.isConnected) panel.innerHTML = '<p class="error">No se pudieron cargar los participantes. Comprueba que está instalada la función de lectura.</p>';
    }
  }

  async function renderProfile() {
    content.innerHTML =
      '<div class="card muted">Cargando perfil…</div>';

    try {
      await loadClient();
    } catch (e) {
      console.error(e);

      content.innerHTML =
        '<div class="card error">No se pudo cargar tu ficha de cliente.</div>';

      return;
    }

    content.innerHTML = `
      <h2>Mi perfil</h2>

      <section class="card">
        <h3>Datos de contacto</h3>

        <label>
          Nombre y apellidos *
          <input
            id="cpName"
            value="${esc(client.full_name || '')}"
          >
        </label>

        <label>
          Teléfono *
          <input
            id="cpContactPhone"
            type="tel"
            value="${esc(client.phone || '')}"
          >
        </label>

        <label>
          Email
          <input
            id="cpContactEmail"
            type="email"
            value="${esc(client.email || '')}"
          >
        </label>

        <button
          id="cpSaveData"
          class="secondary"
          type="button"
        >
          Guardar datos
        </button>
      </section>

      <div class="notice">
        Estas preferencias se utilizan únicamente para
        comunicaciones relacionadas con tus reservas y bonos.
      </div>

      <section class="card">
        <h3>Cómo quiero recibir avisos</h3>

        <label>
          <input
            id="cpWhatsapp"
            type="checkbox"
            style="width:auto"
            ${client.booking_whatsapp_enabled ? 'checked' : ''}
          >
          WhatsApp
        </label>

        <label>
          <input
            id="cpEmail"
            type="checkbox"
            style="width:auto"
            ${client.booking_email_enabled ? 'checked' : ''}
            ${client.email ? '' : 'disabled'}
          >
          Email
          ${client.email ? '' : '(no tienes email informado)'}
        </label>

        <label>
          <input
            id="cpPhone"
            type="checkbox"
            style="width:auto"
            ${client.booking_phone_enabled ? 'checked' : ''}
          >
          Teléfono
        </label>

        <label>
          Canal preferido
          <select id="cpPreferred">
            <option value="whatsapp">WhatsApp</option>
            <option value="email">Email</option>
            <option value="phone">Teléfono</option>
          </select>
        </label>

        <button
          id="cpSave"
          class="primary"
          type="button"
        >
          Guardar preferencias
        </button>
      </section>
    `;

    const participantsSection = document.createElement('section');
    participantsSection.className = 'card';
    participantsSection.innerHTML = `
      <h3>🐴 Mis participantes</h3>
      <p class="muted">Puedes corregir los datos de los participantes habituales vinculados a tu cuenta. Los consentimientos ya firmados no cambian.</p>
      <div id="cpParticipantsList" aria-live="polite">Cargando participantes…</div>`;
    content.appendChild(participantsSection);
    renderMyParticipants();

    // Añadimos esta sección fuera del template anterior
    // para no volver a romper el HTML del perfil.
    const accountSection =
      document.createElement('section');

    accountSection.className = 'card';

    accountSection.innerHTML = `
      <h3>Mi cuenta</h3>

      <p class="muted">
        Si eliminas tu cuenta, dejarás de poder acceder
        a la web de cliente.
      </p>

      <p class="muted">
        La Hípica conservará la información necesaria
        de tus reservas, bonos y actividades.
      </p>

      <button
        id="cpDeleteAccount"
        class="danger"
        type="button"
      >
        Eliminar mi cuenta
      </button>
    `;

    content.appendChild(accountSection);

    $('#cpPreferred').value =
      client.preferred_contact_channel || 'whatsapp';

    $('#cpSave').onclick = save;
    $('#cpSaveData').onclick = saveContactData;

    $('#cpDeleteAccount').onclick = deleteMyAccount;
  }
async function deleteMyAccount() {
  const firstConfirm = confirm(
    '¿Seguro que quieres eliminar tu cuenta?\n\n' +
    'Dejarás de poder acceder a la web de cliente.\n\n' +
    'Tus reservas, bonos, caballos y el histórico necesario ' +
    'se conservarán en la Hípica.'
  );

  if (!firstConfirm) return;

  const secondConfirm = confirm(
    'Esta acción eliminará tu acceso web.\n\n' +
    '¿Confirmas que quieres continuar?'
  );

  if (!secondConfirm) return;

  const btn = $('#cpDeleteAccount');

  btn.disabled = true;
  btn.textContent = 'Eliminando cuenta…';

  const { data, error } = await db.functions.invoke(
    'customer-delete-own-account',
    {
      body: {}
    }
  );

  if (error || !data?.ok) {
    console.error(
      'Error eliminando cuenta:',
      error,
      data
    );

    btn.disabled = false;
    btn.textContent = 'Eliminar mi cuenta';

    return toast(
      'No se pudo eliminar la cuenta. Inténtalo de nuevo.'
    );
  }

  // Limpiar la sesión local después de eliminar
  // el usuario de Authentication.
  await db.auth.signOut();

  state.user = null;
  state.profile = null;

  $('#privateView').classList.add('hidden');
  $('#loginView').classList.remove('hidden');

  toast('Tu cuenta ha sido eliminada.');
}
  async function saveContactData() {
    const name = $('#cpName').value.trim();

    const phone =
      $('#cpContactPhone').value.trim();

    const email =
      $('#cpContactEmail').value.trim() || null;

    if (!name) {
      return toast('Indica tu nombre.');
    }

    if (
      phone.replace(/\D/g, '').length < 9
    ) {
      return toast('Indica un teléfono válido.');
    }

    const btn = $('#cpSaveData');

    btn.disabled = true;
    btn.textContent = 'Guardando…';

    const { error } = await db.rpc(
      'customer_update_profile',
      {
        p_full_name: name,
        p_phone: phone,
        p_email: email
      }
    );

    btn.disabled = false;
    btn.textContent = 'Guardar datos';

    if (error) {
      console.error(error);

      return toast(
        (error.message || '').includes('INVALID_EMAIL')
          ? 'El email no es válido.'
          : 'No se pudieron guardar los datos.'
      );
    }

    if (state.profile) {
      state.profile.full_name = name;
      state.profile.phone = phone;
    }

    toast('Datos de contacto actualizados.');

    await renderProfile();
  }

  async function save() {
    const whatsapp =
      $('#cpWhatsapp').checked;

    const email =
      $('#cpEmail').checked;

    const phone =
      $('#cpPhone').checked;

    const preferred =
      $('#cpPreferred').value;

    if (!whatsapp && !email && !phone) {
      return toast(
        'Debes mantener al menos un canal habilitado.'
      );
    }

    if (
      (preferred === 'whatsapp' && !whatsapp) ||
      (preferred === 'email' && !email) ||
      (preferred === 'phone' && !phone)
    ) {
      return toast(
        'El canal preferido debe estar habilitado.'
      );
    }

    const btn = $('#cpSave');

    btn.disabled = true;
    btn.textContent = 'Guardando…';

    const { error } = await db.rpc(
      'customer_update_contact_preferences',
      {
        p_whatsapp: whatsapp,
        p_email: email,
        p_phone: phone,
        p_preferred: preferred
      }
    );

    btn.disabled = false;
    btn.textContent = 'Guardar preferencias';

    if (error) {
      console.error(error);

      return toast(
        (error.message || '').includes(
          'EMAIL_REQUIRED'
        )
          ? 'Necesitas informar un email antes de activar ese canal.'
          : 'No se pudieron guardar las preferencias.'
      );
    }

    toast('Preferencias actualizadas.');

    await renderProfile();
  }

  const oldSetView = setView;

  setView = function (v) {
    if (
      v === 'profile' &&
      isCustomer()
    ) {
      state.view = 'profile';

      document
        .querySelectorAll('.bottom-nav button')
        .forEach(x =>
          x.classList.toggle(
            'active',
            x.dataset.view === 'profile'
          )
        );

      $('#pageTitle').textContent =
        'Mi perfil';

      renderProfile();

      return;
    }

    return oldSetView(v);
  };

  const timer = setInterval(() => {
    if (state?.profile) {
      installProfileNav();
      clearInterval(timer);
    }
  }, 150);
})();
