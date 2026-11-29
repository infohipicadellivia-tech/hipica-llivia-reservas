(() => {
  let horseClientId = null;
  let currentHorseId = null;

  const isStaff = () =>
    state.profile && ['staff', 'admin'].includes(state.profile.role);

  const sexLabel = {
    mare: 'Yegua',
    stallion: 'Caballo',
    gelding: 'Castrado',
    unknown: 'Sin especificar'
  };

  const healthLabel = {
    vaccine: 'Vacuna',
    deworming: 'Desparasitación',
    farrier: 'Herrador',
    dentist: 'Dentista',
    veterinary: 'Veterinario',
    medication: 'Medicación',
    other: 'Otro'
  };

  async function openHorses(clientId) {
    if (!isStaff()) return;
    horseClientId = clientId;

    const [c, h] = await Promise.all([
      db.from('customers').select('id,full_name').eq('id', clientId).single(),
      db.from('horse_admin_summary').select('*').eq('client_id', clientId).order('name')
    ]);

    if (c.error || h.error) {
      console.error(c.error || h.error);
      return toast('No se pudieron cargar los caballos.');
    }

    content.innerHTML = `
      <button id="horseBack" class="ghost">← Volver al cliente</button>
      <h2>🐴 Caballos · ${esc(c.data.full_name)}</h2>
      <button id="addHorse" class="primary calendar-launch">＋ Añadir caballo</button>
      ${(h.data || []).map(x => `
        <button class="service-card" data-open-horse="${x.horse_id}" type="button">
          <div class="row">
            <div>
              <h3>${esc(x.name)}</h3>
              <div class="muted">${sexLabel[x.sex] || x.sex}${x.breed ? ' · ' + esc(x.breed) : ''}${x.coat ? ' · ' + esc(x.coat) : ''}</div>
            </div>
            <span class="status ${x.boarding_status === 'active' ? 'confirmed' : 'completed'}">
              ${x.boarding_status === 'active' ? 'Pupilaje activo' : (x.boarding_status || 'Sin pupilaje')}
            </span>
          </div>
        </button>
      `).join('') || '<div class="card muted">Este cliente todavía no tiene caballos registrados.</div>'}
    `;

    $('#horseBack').onclick = () =>
      window.openClientFromPreferences
        ? window.openClientFromPreferences(clientId)
        : setView('admin');

    $('#addHorse').onclick = renderNewHorse;

    content.querySelectorAll('[data-open-horse]').forEach(
      b => b.onclick = () => openHorse(b.dataset.openHorse)
    );
  }

  function renderNewHorse() {
    content.innerHTML = `
      <button id="newHorseBack" class="ghost">← Caballos</button>
      <h2>Nuevo caballo</h2>
      <label>Nombre *<input id="hName"></label>
      <div class="grid">
        <label>Fecha de nacimiento<input id="hBirth" type="date"></label>
        <label>Edad aproximada<input id="hAge" type="number" min="0" max="50"></label>
      </div>
      <label>Sexo
        <select id="hSex">
          <option value="unknown">Sin especificar</option>
          <option value="mare">Yegua</option>
          <option value="stallion">Caballo</option>
          <option value="gelding">Castrado</option>
        </select>
      </label>
      <label>Raza<input id="hBreed"></label>
      <label>Capa<input id="hCoat"></label>
      <label>Microchip<input id="hChip"></label>
      <label>Pasaporte<input id="hPassport"></label>
      <label>Observaciones<textarea id="hNotes" rows="3"></textarea></label>
      <h3>Pupilaje</h3>
      <label>Fecha de inicio<input id="hBoardStart" type="date"></label>
      <label>Tipo de pupilaje<input id="hBoardType" placeholder="Ej. Pupilaje completo"></label>
      <label>Precio mensual (€)<input id="hPrice" type="number" min="0" step="0.01"></label>
      <button id="hCreate" class="primary">Crear caballo</button>
    `;

    $('#newHorseBack').onclick = () => openHorses(horseClientId);
    $('#hCreate').onclick = createHorse;
  }

  async function createHorse() {
    const name = $('#hName').value.trim();
    const birth = $('#hBirth').value || null;
    const age = $('#hAge').value ? Number($('#hAge').value) : null;

    if (!name) return toast('Indica el nombre del caballo.');
    if (birth && age !== null) return toast('Indica fecha de nacimiento o edad aproximada, no ambas.');

    const year = age === null ? null : (new Date().getFullYear() - age);

    const { error } = await db.rpc('admin_create_horse', {
      p_client_id: horseClientId,
      p_name: name,
      p_birth_date: birth,
      p_approximate_birth_year: year,
      p_sex: $('#hSex').value,
      p_breed: $('#hBreed').value.trim() || null,
      p_coat: $('#hCoat').value.trim() || null,
      p_microchip_number: $('#hChip').value.trim() || null,
      p_passport_number: $('#hPassport').value.trim() || null,
      p_general_notes: $('#hNotes').value.trim() || null,
      p_boarding_starts_on: $('#hBoardStart').value || null,
      p_boarding_type: $('#hBoardType').value.trim() || null,
      p_monthly_price: $('#hPrice').value ? Number($('#hPrice').value) : null
    });

    if (error) {
      console.error(error);
      return toast('No se pudo crear el caballo.');
    }

    toast('Caballo creado.');
    openHorses(horseClientId);
  }

  async function openHorse(horseId) {
    currentHorseId = horseId;

const [h, health, docs, charges] = await Promise.all([
  db.from('horses')
    .select('*')
    .eq('id', horseId)
    .single(),

  db.from('horse_health_events')
    .select('*')
    .eq('horse_id', horseId)
    .order('event_date', { ascending: false }),

  db.from('horse_documents')
    .select('*')
    .eq('horse_id', horseId)
    .order('created_at', { ascending: false }),

  db.from('horse_charges')
    .select('*')
    .eq('horse_id', horseId)
    .order('charge_date', { ascending: false })
]);

if (h.error || health.error || docs.error || charges.error) {
  console.error(h.error || health.error || docs.error || charges.error);
  return toast('No se pudo cargar la ficha del caballo.');
}

    const horse = h.data;
const horseCharges = charges.data || [];
const allDocs = docs.data || [];
    const photos = allDocs.filter(x => x.document_type === 'photo');
    const documents = allDocs.filter(x => x.document_type !== 'photo');
    const photo = photos.find(x => x.id === horse.primary_photo_document_id) || photos[0];
    const docLabels = {
  passport: 'Pasaporte',
  vaccine: 'Vacunación',
  veterinary_report: 'Informe veterinario',
  insurance: 'Seguro',
  authorization: 'Autorización',
  other: 'Otro'
};

content.innerHTML = `
  <button id="horseDetailBack" class="ghost" type="button">
    ← Caballos
  </button>

  <h2>🐴 ${esc(horse.name)}</h2>

<section class="card">
  <h3>🐴 Datos del caballo</h3>

  <div class="grid">
    <div>
      <strong>Sexo</strong>
      <div class="muted">${sexLabel[horse.sex] || horse.sex}</div>
    </div>

    <div>
      <strong>Raza</strong>
      <div class="muted">${esc(horse.breed || 'No informada')}</div>
    </div>

    <div>
      <strong>Capa</strong>
      <div class="muted">${esc(horse.coat || 'No informada')}</div>
    </div>

    <div>
      <strong>Microchip</strong>
      <div class="muted">${esc(horse.microchip_number || 'No informado')}</div>
    </div>

    <div>
      <strong>Pasaporte</strong>
      <div class="muted">${esc(horse.passport_number || 'No informado')}</div>
    </div>

    <div>
      <strong>Nacimiento</strong>
      <div class="muted">
        ${
          horse.birth_date
            ? new Date(horse.birth_date + 'T12:00:00').toLocaleDateString('es-ES')
            : horse.approximate_birth_year
              ? 'Aprox. ' + horse.approximate_birth_year
              : 'No informado'
        }
      </div>
    </div>
  </div>

  ${
    horse.general_notes
      ? `<p class="muted">${esc(horse.general_notes)}</p>`
      : ''
  }

  <button id="editHorseData" class="secondary" type="button">
    ✏️ Editar datos
  </button>
</section>

<section class="card">
  <h3>📷 Foto principal</h3>
        <div id="horsePhoto">${photo ? '<div class="muted">Cargando foto…</div>' : '<div class="muted">Sin foto principal</div>'}</div>
        <label>Seleccionar foto<input id="horsePhotoInput" type="file" accept="image/jpeg,image/png,image/webp"></label>
        <button id="uploadHorsePhoto" class="secondary">Subir foto</button>
      </section>
<h2>💶 Cargos y pagos</h2>

<section class="card">
  <label>Concepto
    <select id="chargeType">
      <option value="boarding">Pupilaje</option>
      <option value="vaccine">Vacuna</option>
      <option value="deworming">Desparasitación</option>
      <option value="farrier">Herrador</option>
      <option value="dentist">Dentista</option>
      <option value="veterinary">Veterinario</option>
      <option value="medication">Medicación</option>
      <option value="other">Otro</option>
    </select>
  </label>

  <label>Descripción
    <input id="chargeDescription" placeholder="Ej. Pupilaje noviembre">
  </label>

  <div class="grid">
    <label>Fecha
      <input id="chargeDate" type="date">
    </label>

    <label>Importe (€)
      <input id="chargeAmount" type="number" min="0" step="0.01">
    </label>
  </div>

  <label>Estado
    <select id="chargeStatus">
      <option value="pending">Pendiente</option>
      <option value="paid">Pagado</option>
    </select>
  </label>

  <label>Notas
    <textarea id="chargeNotes" rows="2"></textarea>
  </label>

  <button id="addCharge" class="primary" type="button">
    Añadir cargo
  </button>
</section>

${horseCharges.length
  ? horseCharges.map(x => `
      <article class="card">
        <div class="row">
          <div>
            <strong>${({
              boarding: 'Pupilaje',
              vaccine: 'Vacuna',
              deworming: 'Desparasitación',
              farrier: 'Herrador',
              dentist: 'Dentista',
              veterinary: 'Veterinario',
              medication: 'Medicación',
              other: 'Otro'
            })[x.charge_type] || x.charge_type}</strong>

            <div class="muted">
              ${new Date(x.charge_date + 'T12:00:00').toLocaleDateString('es-ES')}
              ${x.description ? ' · ' + esc(x.description) : ''}
            </div>
          </div>

          <span class="status ${x.status === 'paid' ? 'confirmed' : 'pending'}">
            ${x.status === 'paid' ? '✅ Pagado' : '⏳ Pendiente'}
          </span>
        </div>

        <h3>${Number(x.amount).toFixed(2)} €</h3>
${x.status === 'pending' ? `
  <button
    class="secondary"
    type="button"
    data-charge-paid="${x.id}">
    ✅ Marcar como pagado
  </button>
` : `
  <button
    class="secondary"
    type="button"
    data-charge-pending="${x.id}">
    ↩️ Volver a pendiente
  </button>
`}

        ${x.notes ? `<p class="muted">${esc(x.notes)}</p>` : ''}
      </article>
    `).join('')
  : '<div class="card muted">Todavía no hay cargos registrados.</div>'
}

      <h2>🩺 Salud</h2>
      <section class="card">
        <label>Tipo<select id="healthType">${Object.entries(healthLabel).map(([v,l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
        <div class="grid"><label>Fecha<input id="healthDate" type="date"></label><label>Próxima fecha<input id="healthNext" type="date"></label></div>
        <label>Profesional<input id="healthProfessional"></label>
        <label>Descripción<input id="healthDescription"></label>
        <label>Notas<textarea id="healthNotes" rows="2"></textarea></label>
        <label><input id="healthVisible" type="checkbox" style="width:auto"> Visible para propietario</label>
        <button id="addHealth" class="primary">Añadir evento</button>
      </section>

      ${(health.data || []).map(e => `<article class="card"><div class="row"><div><strong>${healthLabel[e.event_type] || e.event_type}</strong><div class="muted">${new Date(e.event_date+'T12:00:00').toLocaleDateString('es-ES')}${e.next_due_date?' · Próxima '+new Date(e.next_due_date+'T12:00:00').toLocaleDateString('es-ES'):''}</div></div><span>${e.visible_to_customer?'👤':'🔒'}</span></div>${e.description?`<p>${esc(e.description)}</p>`:''}${e.notes?`<p class="muted">${esc(e.notes)}</p>`:''}<button class="danger" data-delete-health="${e.id}">Eliminar</button></article>`).join('') || '<div class="card muted">Sin eventos de salud.</div>'}

      <h2>🌾 Cuidados y alimentación</h2>
      <section class="card">
        <label>Observaciones<textarea id="horseCareNotes" rows="5" placeholder="Pienso, heno, suplementos, medicación habitual, ejercicio, restricciones…">${esc(horse.care_and_feeding_notes || '')}</textarea></label>
        <button id="saveHorseCare" class="secondary" type="button">Guardar observaciones</button>
      </section>

      <h2>📎 Documentos</h2>
      <section class="card">
        <label>Tipo<select id="horseDocType">${Object.entries(docLabels).map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></label>
        <label>Archivo<input id="horseDocFile" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"></label>
        <label>Nota opcional<input id="horseDocNote"></label>
        <label><input id="horseDocVisible" type="checkbox" style="width:auto"> Visible para propietario</label>
        <button id="uploadHorseDoc" class="primary" type="button">Subir documento</button>
      </section>

      ${documents.map(x=>`<article class="card"><div class="row"><div><strong>${esc(x.original_name)}</strong><div class="muted">${docLabels[x.document_type]||x.document_type} · ${(Number(x.size_bytes)/1024/1024).toFixed(2)} MB · ${new Date(x.created_at).toLocaleDateString('es-ES')}</div></div><span>${x.visible_to_customer?'👤':'🔒'}</span></div>${x.notes?`<p>${esc(x.notes)}</p>`:''}<div class="admin-actions"><button class="secondary" data-hdoc-view="${x.id}">Ver</button><button class="danger" data-hdoc-delete="${x.id}">Eliminar</button></div></article>`).join('') || '<div class="card muted">Sin documentos.</div>'}
    `;
$('#chargeDate').value = new Intl.DateTimeFormat('sv-SE').format(new Date());
  


    $('#horseDetailBack').onclick = () => openHorses(horseClientId);
    $('#editHorseData').onclick = () => renderEditHorse(horse);
    $('#uploadHorsePhoto').onclick = uploadPhoto;
    $('#addCharge').onclick = addCharge;
   content.querySelectorAll('[data-charge-paid]').forEach(b => {
  b.onclick = () => markChargePaid(b.dataset.chargePaid);
});
    content.querySelectorAll('[data-charge-pending]').forEach(b => {
  b.onclick = () => markChargePending(b.dataset.chargePending);
});
    $('#addHealth').onclick = addHealth;
    $('#saveHorseCare').onclick = saveCareNotes;
    $('#uploadHorseDoc').onclick = uploadHorseDocument;
    content.querySelectorAll('[data-delete-health]').forEach(b => b.onclick = () => deleteHealth(b.dataset.deleteHealth));
    content.querySelectorAll('[data-hdoc-view]').forEach(b => b.onclick = () => viewHorseDocument(b.dataset.hdocView, documents));
    content.querySelectorAll('[data-hdoc-delete]').forEach(b => b.onclick = () => deleteHorseDocument(b.dataset.hdocDelete, documents));
    if (photo) renderSignedPhoto(photo);
  }
function renderEditHorse(horse) {
  content.innerHTML = `
    <button
      id="editHorseBack"
      class="ghost"
      type="button"
    >
      ← Volver a la ficha
    </button>

    <h2>✏️ Editar datos de ${esc(horse.name)}</h2>

    <section class="card">
      <label>
        Nombre *
        <input
          id="editHorseName"
          value="${esc(horse.name || '')}"
        >
      </label>

      <div class="grid">
        <label>
          Fecha de nacimiento
          <input
            id="editHorseBirthDate"
            type="date"
            value="${horse.birth_date || ''}"
          >
        </label>

        <label>
          Año aproximado de nacimiento
          <input
            id="editHorseBirthYear"
            type="number"
            min="1970"
            max="${new Date().getFullYear()}"
            value="${horse.approximate_birth_year || ''}"
          >
        </label>
      </div>

      <div class="notice">
        Indica la fecha exacta o el año aproximado,
        pero no ambos.
      </div>

      <label>
        Sexo
        <select id="editHorseSex">
          <option value="unknown">
            Sin especificar
          </option>

          <option value="mare">
            Yegua
          </option>

          <option value="stallion">
            Caballo
          </option>

          <option value="gelding">
            Castrado
          </option>
        </select>
      </label>

      <label>
        Raza
        <input
          id="editHorseBreed"
          value="${esc(horse.breed || '')}"
        >
      </label>

      <label>
        Capa
        <input
          id="editHorseCoat"
          value="${esc(horse.coat || '')}"
        >
      </label>

      <label>
        Microchip
        <input
          id="editHorseMicrochip"
          value="${esc(horse.microchip_number || '')}"
        >
      </label>

      <label>
        Pasaporte
        <input
          id="editHorsePassport"
          value="${esc(horse.passport_number || '')}"
        >
      </label>

      <label>
        Observaciones generales
        <textarea
          id="editHorseNotes"
          rows="4"
        >${esc(horse.general_notes || '')}</textarea>
      </label>

      <button
        id="saveHorseData"
        class="primary"
        type="button"
      >
        Guardar cambios
      </button>
    </section>
  `;

  $('#editHorseSex').value =
    horse.sex || 'unknown';

  $('#editHorseBack').onclick = () =>
    openHorse(horse.id);

  $('#saveHorseData').onclick =
    saveHorseData;
}

async function saveHorseData() {
  const name =
    $('#editHorseName').value.trim();

  const birthDate =
    $('#editHorseBirthDate').value || null;

  const birthYearValue =
    $('#editHorseBirthYear').value;

  const approximateBirthYear =
    birthYearValue
      ? Number(birthYearValue)
      : null;

  if (!name) {
    return toast(
      'Indica el nombre del caballo.'
    );
  }

  if (
    birthDate &&
    approximateBirthYear !== null
  ) {
    return toast(
      'Indica la fecha de nacimiento o el año aproximado, no ambos.'
    );
  }

  if (
    approximateBirthYear !== null &&
    (
      !Number.isInteger(approximateBirthYear) ||
      approximateBirthYear < 1970 ||
      approximateBirthYear >
        new Date().getFullYear()
    )
  ) {
    return toast(
      'Indica un año aproximado válido.'
    );
  }

  const button = $('#saveHorseData');

  button.disabled = true;
  button.textContent = 'Guardando…';

  const { error } = await db.rpc(
    'admin_update_horse',
    {
      p_horse_id: currentHorseId,
      p_name: name,
      p_birth_date: birthDate,
      p_approximate_birth_year:
        approximateBirthYear,
      p_sex: $('#editHorseSex').value,
      p_breed:
        $('#editHorseBreed').value.trim() ||
        null,
      p_coat:
        $('#editHorseCoat').value.trim() ||
        null,
      p_microchip_number:
        $('#editHorseMicrochip').value.trim() ||
        null,
      p_passport_number:
        $('#editHorsePassport').value.trim() ||
        null,
      p_general_notes:
        $('#editHorseNotes').value.trim() ||
        null
    }
  );

  button.disabled = false;
  button.textContent = 'Guardar cambios';

  if (error) {
    console.error(
      'Error actualizando el caballo:',
      error
    );

    return toast(
      'No se pudieron guardar los datos del caballo.'
    );
  }

  toast(
    'Datos del caballo actualizados correctamente.'
  );

  await openHorse(currentHorseId);
}
  
async function markChargePaid(chargeId) {
  if (!confirm('¿Marcar este cargo como pagado?')) return;

  const { error } = await db
    .from('horse_charges')
    .update({
      status: 'paid',
      paid_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    })
    .eq('id', chargeId);

  if (error) {
    console.error('Error al marcar el cargo como pagado:', error);
    return toast('No se pudo marcar el cargo como pagado.');
  }

  toast('Cargo marcado como pagado.');
  await openHorse(currentHorseId);
}
 
  async function markChargePending(chargeId) {
  if (!confirm('¿Volver a marcar este cargo como pendiente?')) return;

  const { error } = await db
    .from('horse_charges')
    .update({
      status: 'pending',
      paid_at: null,
      updated_at: new Date().toISOString()
    })
    .eq('id', chargeId);

  if (error) {
    console.error('Error al volver el cargo a pendiente:', error);
    return toast('No se pudo volver el cargo a pendiente.');
  }

  toast('Cargo marcado como pendiente.');
  await openHorse(currentHorseId);
}
  async function addCharge() {
  const chargeDate = $('#chargeDate').value;
  const amountValue = $('#chargeAmount').value;
  const amount = Number(amountValue);
  const status = $('#chargeStatus').value;

  if (!chargeDate) {
    return toast('Indica la fecha del cargo.');
  }

  if (amountValue === '' || !Number.isFinite(amount) || amount < 0) {
    return toast('Indica un importe válido.');
  }

  const charge = {
    horse_id: currentHorseId,
    charge_type: $('#chargeType').value,
    description: $('#chargeDescription').value.trim() || null,
    charge_date: chargeDate,
    amount: amount,
    status: status,
    paid_at: status === 'paid' ? new Date().toISOString() : null,
    notes: $('#chargeNotes').value.trim() || null,
    created_by: state.user.id
  };

  const { error } = await db
    .from('horse_charges')
    .insert(charge);

  if (error) {
    console.error('Error al crear el cargo:', error);
    return toast('No se pudo añadir el cargo: ' + (error.message || 'Error desconocido'));
  }

  toast('Cargo añadido correctamente.');
  await openHorse(currentHorseId);
}
  async function saveCareNotes() {
    const { error } = await db.rpc('admin_update_horse_care_notes', {
      p_horse_id: currentHorseId,
      p_notes: $('#horseCareNotes').value.trim() || null
    });
    if (error) { console.error(error); return toast('No se pudieron guardar las observaciones.'); }
    toast('Observaciones guardadas.');
  }

  async function uploadHorseDocument() {
    const f = $('#horseDocFile').files[0];
    if (!f) return toast('Selecciona un archivo.');
    if (f.size > 10 * 1024 * 1024) return toast('Máximo 10 MB.');
    if (!['image/jpeg','image/png','image/webp','application/pdf'].includes(f.type)) return toast('Formato no permitido.');
    const ext = (f.name.split('.').pop() || 'file').toLowerCase();
    const path = `${currentHorseId}/${crypto.randomUUID()}.${ext}`;
    const u = await db.storage.from('horse-files').upload(path, f, {contentType:f.type});
    if (u.error) { console.error(u.error); return toast('No se pudo subir el documento.'); }
    const m = await db.from('horse_documents').insert({horse_id:currentHorseId,storage_path:path,document_type:$('#horseDocType').value,original_name:f.name,mime_type:f.type,size_bytes:f.size,notes:$('#horseDocNote').value.trim()||null,visible_to_customer:$('#horseDocVisible').checked,uploaded_by:state.user.id});
    if (m.error) { await db.storage.from('horse-files').remove([path]); console.error(m.error); return toast('No se pudo registrar el documento.'); }
    toast('Documento subido.');
    openHorse(currentHorseId);
  }

  async function viewHorseDocument(id, documents) {
    const x = documents.find(r => r.id === id); if (!x) return;
    const r = await db.storage.from('horse-files').createSignedUrl(x.storage_path,300);
    if (r.error) return toast('No se pudo abrir el documento.');
    window.open(r.data.signedUrl,'_blank','noopener');
  }

  async function deleteHorseDocument(id, documents) {
    const x = documents.find(r => r.id === id); if (!x || !confirm(`¿Eliminar ${x.original_name}?`)) return;
    const r = await db.storage.from('horse-files').remove([x.storage_path]);
    if (r.error) return toast('No se pudo eliminar el archivo.');
    const d = await db.from('horse_documents').delete().eq('id',id);
    if (d.error) return toast('No se pudo eliminar el registro.');
    toast('Documento eliminado.');
    openHorse(currentHorseId);
  }

  async function uploadPhoto() {
    const f = $('#horsePhotoInput').files[0];
    if (!f) return toast('Selecciona una foto.');
    if (f.size > 10 * 1024 * 1024) return toast('Máximo 10 MB.');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) return toast('Formato no permitido.');

    const ext = (f.name.split('.').pop() || 'jpg').toLowerCase();
    const path = `${currentHorseId}/${crypto.randomUUID()}.${ext}`;

    const u = await db.storage.from('horse-files').upload(path, f, { contentType: f.type });
    if (u.error) return toast('No se pudo subir la foto.');

    const m = await db.from('horse_documents').insert({
      horse_id: currentHorseId,
      storage_path: path,
      document_type: 'photo',
      original_name: f.name,
      mime_type: f.type,
      size_bytes: f.size,
      visible_to_customer: true,
      uploaded_by: state.user.id
    }).select().single();

    if (m.error) {
      await db.storage.from('horse-files').remove([path]);
      return toast('No se pudo registrar la foto.');
    }

    await db.from('horses').update({ primary_photo_document_id: m.data.id }).eq('id', currentHorseId);
    toast('Foto actualizada.');
    openHorse(currentHorseId);
  }

  async function renderSignedPhoto(photo) {
    const r = await db.storage.from('horse-files').createSignedUrl(photo.storage_path, 300);
    if (!r.error && $('#horsePhoto')) {
      $('#horsePhoto').innerHTML = `<img src="${r.data.signedUrl}" alt="Foto del caballo" style="width:100%;max-height:320px;object-fit:cover;border-radius:12px">`;
    }
  }

  async function addHealth() {
    const date = $('#healthDate').value;
    if (!date) return toast('Indica la fecha del evento.');

    const { error } = await db.rpc('admin_add_horse_health_event', {
      p_horse_id: currentHorseId,
      p_event_type: $('#healthType').value,
      p_event_date: date,
      p_next_due_date: $('#healthNext').value || null,
      p_professional: $('#healthProfessional').value.trim() || null,
      p_description: $('#healthDescription').value.trim() || null,
      p_notes: $('#healthNotes').value.trim() || null,
      p_visible_to_customer: $('#healthVisible').checked
    });

    if (error) {
      console.error(error);
      return toast('No se pudo añadir el evento.');
    }

    toast('Evento añadido.');
    openHorse(currentHorseId);
  }

  async function deleteHealth(id) {
    if (!confirm('¿Eliminar este evento de salud?')) return;

    const { error } = await db.rpc('admin_delete_horse_health_event', { p_event_id: id });
    if (error) {
      console.error(error);
      return toast('No se pudo eliminar.');
    }

    openHorse(currentHorseId);
  }

  async function endBoarding(horseId) {
    const today = new Date().toISOString().slice(0, 10);
    const date = prompt('Fecha fin de pupilaje (AAAA-MM-DD):', today);
    if (!date) return;
    if (!confirm(`¿Finalizar el pupilaje el ${date}?`)) return;

    const { error } = await db.rpc('admin_end_boarding', {
      p_horse_id: horseId,
      p_ends_on: date
    });

    if (error) {
      console.error(error);
      return toast('No se pudo finalizar el pupilaje.');
    }

    toast('Pupilaje finalizado.');
    openHorses(horseClientId);
  }

  window.reopenHorseDetail = openHorse;
window.openCustomerHorses = openHorses;

window.openNewHorseForClient = async (clientId) => {
  horseClientId = clientId;
  renderNewHorse();
};

})();
