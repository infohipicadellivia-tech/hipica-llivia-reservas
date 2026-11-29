(() => {
  const STAFF_ROLES = ['staff', 'admin'];

  let horses = [];
  let customers = [];

  const isStaff = () =>
    state.profile &&
    STAFF_ROLES.includes(state.profile.role);

  function installHorseDirectoryButton() {
    if (!isStaff()) return;

    const check = () => {
      if (state.view !== 'admin') return;
      if (document.querySelector('#openHorseDirectory')) return;

      const clientsButton =
        document.querySelector('#openClients');

      if (!clientsButton) return;

      const button = document.createElement('button');

      button.id = 'openHorseDirectory';
      button.type = 'button';
      button.className = 'secondary calendar-launch';
      button.textContent = '🐴 Caballos';
      button.onclick = openHorseDirectory;

      clientsButton.insertAdjacentElement(
        'afterend',
        button
      );
    };

    new MutationObserver(check).observe(content, {
      childList: true,
      subtree: true
    });

    check();
  }

  async function openHorseDirectory() {
    content.innerHTML =
      '<div class="card muted">Cargando caballos…</div>';

    const [horsesResult, customersResult] =
      await Promise.all([
        db
          .from('horse_admin_summary')
          .select('*')
          .order('name'),

        db
          .from('customer_admin_summary')
          .select('client_id,full_name,phone,email')
          .eq('active', true)
          .order('full_name')
      ]);

    if (horsesResult.error || customersResult.error) {
      console.error(
        horsesResult.error,
        customersResult.error
      );

      return toast(
        'No se pudo cargar el directorio de caballos.'
      );
    }

    horses = horsesResult.data || [];
    customers = customersResult.data || [];

    renderHorseDirectory();
  }

  function renderHorseDirectory(filter = '') {
    const normalizedFilter =
      filter.trim().toLowerCase();

    const customersById = Object.fromEntries(
      customers.map(customer => [
        customer.client_id,
        customer
      ])
    );

    const rows = horses.filter(horse => {
      const customer =
        customersById[horse.client_id] || {};

      return (
        !normalizedFilter ||
        horse.name
          ?.toLowerCase()
          .includes(normalizedFilter) ||
        customer.full_name
          ?.toLowerCase()
          .includes(normalizedFilter) ||
        customer.phone
          ?.includes(filter.trim())
      );
    });

    content.innerHTML = `
      <button
        id="horseDirectoryBack"
        class="ghost"
        type="button">
        ← Volver
      </button>

      <h2>🐴 Caballos</h2>

      <button
        id="horseDirectoryNew"
        class="primary calendar-launch"
        type="button">
        ＋ Nuevo caballo
      </button>

      <label>
        Buscar por caballo, cliente o teléfono

        <input
          id="horseDirectorySearch"
          value="${esc(filter)}"
          placeholder="Ej. Tornado, María o 600123123">
      </label>

      <div id="horseDirectoryRows">
        ${
          rows.length
            ? rows.map(horse => {
                const customer =
                  customersById[horse.client_id] || {};

                return `
                  <button
                    class="service-card"
                    type="button"
                    data-directory-horse="${horse.horse_id}"
                    data-directory-client="${horse.client_id}">

                    <div class="row">
                      <div>
                        <h3>${esc(horse.name)}</h3>

                        <div class="muted">
                          ${
                            horse.breed
                              ? esc(horse.breed)
                              : 'Raza no informada'
                          }
                          ${
                            horse.coat
                              ? ' · ' + esc(horse.coat)
                              : ''
                          }
                        </div>

                        <div class="muted">
                          👤 ${
                            customer.full_name
                              ? esc(customer.full_name)
                              : 'Cliente no encontrado'
                          }
                        </div>
                      </div>

                      <span class="status ${
                        horse.boarding_status === 'active'
                          ? 'confirmed'
                          : 'completed'
                      }">
                        ${
                          horse.boarding_status === 'active'
                            ? 'Pupilaje activo'
                            : 'Sin pupilaje activo'
                        }
                      </span>
                    </div>
                  </button>
                `;
              }).join('')
            : `
              <div class="card muted">
                No hay caballos que coincidan con la búsqueda.
              </div>
            `
        }
      </div>
    `;

    $('#horseDirectoryBack').onclick = () =>
      setView('admin');

   const newHorseButton = document.querySelector('#horseDirectoryNew');

if (newHorseButton) {
  newHorseButton.onclick = () => {
    openCustomerPickerForHorse('');
  };
}

    $('#horseDirectorySearch').oninput = event =>
      renderHorseDirectory(event.target.value);

    content
      .querySelectorAll('[data-directory-horse]')
      .forEach(button => {
        button.onclick = async () => {
          const horseId =
            button.dataset.directoryHorse;

          const clientId =
            button.dataset.directoryClient;

          if (
            !window.openCustomerHorses ||
            !window.reopenHorseDetail
          ) {
            return toast(
              'No se ha cargado el módulo de caballos.'
            );
          }

          await window.openCustomerHorses(clientId);
          await window.reopenHorseDetail(horseId);
        };
      });
  }

  function openCustomerPickerForHorse(filter = '') {
    const normalizedFilter =
      filter.trim().toLowerCase();

    const rows = customers.filter(customer =>
      !normalizedFilter ||
      customer.full_name
        ?.toLowerCase()
        .includes(normalizedFilter) ||
      customer.phone
        ?.includes(filter.trim()) ||
      customer.email
        ?.toLowerCase()
        .includes(normalizedFilter)
    );

    content.innerHTML = `
      <button
        id="newHorseCustomerBack"
        class="ghost"
        type="button">
        ← Caballos
      </button>

      <h2>Nuevo caballo</h2>

      <div class="notice">
        Selecciona el cliente al que pertenece
        el caballo.
      </div>

      <label>
        Buscar cliente

        <input
          id="newHorseCustomerSearch"
          value="${esc(filter)}"
          placeholder="Nombre, teléfono o email">
      </label>

      <div>
        ${
          rows.length
            ? rows.map(customer => `
                <button
                  class="service-card"
                  type="button"
                  data-new-horse-client="${customer.client_id}">

                  <h3>${esc(customer.full_name)}</h3>

                  <div class="muted">
                    ${esc(customer.phone || 'Sin teléfono')}
                    ${
                      customer.email
                        ? ' · ' + esc(customer.email)
                        : ''
                    }
                  </div>
                </button>
              `).join('')
            : `
              <div class="card muted">
                No hay clientes que coincidan.
              </div>
            `
        }
      </div>
    `;

    $('#newHorseCustomerBack').onclick =
      openHorseDirectory;

    $('#newHorseCustomerSearch').oninput =
      event =>
        openCustomerPickerForHorse(
          event.target.value
        );

    content
      .querySelectorAll('[data-new-horse-client]')
      .forEach(button => {
        button.onclick = async () => {
          const clientId =
            button.dataset.newHorseClient;

          if (!window.openNewHorseForClient) {
            return toast(
              'No se ha cargado el formulario de caballos.'
            );
          }

          await window.openNewHorseForClient(clientId);
        };
      });
  }

  const timer = setInterval(() => {
    if (state?.profile) {
      installHorseDirectoryButton();
      clearInterval(timer);
    }
  }, 250);

  window.openAdminHorseDirectory =
    openHorseDirectory;
})();
