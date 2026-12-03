(() => {
  'use strict';
  let horseClientId = null;
  let currentHorseId = null;
  const isStaff = () => state?.profile && ['staff', 'admin'].includes(state.profile.role);
  const sexLabel = { mare: 'Yegua', stallion: 'Caballo', gelding: 'Castrado', unknown: 'Sin especificar' };
  const healthLabel = { vaccine: 'Vacuna', deworming: 'Desparasitación', farrier: 'Herrador', dentist: 'Dentista', veterinary: 'Veterinario', medication: 'Medicación', other: 'Otro' };
  const e = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = value => value == null ? 'No informada' : Number(value).toLocaleString('es-ES', {style:'currency',currency:'EUR'});
  const date = value => value ? new Date(String(value).slice(0,10)+'T12:00:00').toLocaleDateString('es-ES') : 'Sin fecha';
  const $h = selector => document.querySelector(selector);

  async function openHorses(clientId) {
    if (!isStaff()) return;
    horseClientId = clientId;
    const [c,h] = await Promise.all([
      db.from('customers').select('id,full_name').eq('id',clientId).single(),
      db.from('horse_admin_summary').select('*').eq('client_id',clientId).order('name')
    ]);
    if(c.error || h.error) { console.error(c.error || h.error); return toast('No se pudieron cargar los caballos.'); }
    content.innerHTML = `
      <button id="horseBack" class="ghost" type="button">← Volver al cliente</button>
      <h2>🐴 Caballos · ${e(c.data.full_name)}</h2>
      <button id="addHorse" class="primary calendar-launch" type="button">＋ Añadir caballo</button>
      ${(h.data || []).map(x => `<button class="service-card" data-open-horse="${e(x.horse_id)}" type="button"><div class="row"><div><h3>${e(x.name)}</h3><div class="muted">${e(sexLabel[x.sex] || x.sex)}${x.breed ? ' · '+e(x.breed) : ''}${x.coat ? ' · '+e(x.coat) : ''}</div></div><span class="status ${x.boarding_status === 'active' ? 'confirmed':'completed'}">${x.boarding_status === 'active' ? 'Pupilaje activo' : e(x.boarding_status || 'Sin pupilaje')}</span></div></button>`).join('') || '<div class="card muted">Este cliente todavía no tiene caballos registrados.</div>'}`;
    $h('#horseBack').onclick = () => window.openClientFromPreferences ? window.openClientFromPreferences(clientId) : setView('admin');
    $h('#addHorse').onclick = renderNewHorse;
    content.querySelectorAll('[data-open-horse]').forEach(b => b.onclick = () => openHorse(b.dataset.openHorse));
  }

  function renderNewHorse() {
    content.innerHTML = `
      <button id="newHorseBack" class="ghost" type="button">← Caballos</button><h2>Nuevo caballo</h2>
      <label>Nombre *<input id="hName"></label><div class="grid"><label>Fecha de nacimiento<input id="hBirth" type="date"></label><label>Edad aproximada<input id="hAge" type="number" min="0" max="50"></label></div>
      <label>Sexo<select id="hSex"><option value="unknown">Sin especificar</option><option value="mare">Yegua</option><option value="stallion">Caballo</option><option value="gelding">Castrado</option></select></label>
      <label>Raza<input id="hBreed"></label><label>Capa<input id="hCoat"></label><label>Microchip<input id="hChip"></label><label>Pasaporte<input id="hPassport"></label><label>Observaciones<textarea id="hNotes" rows="3"></textarea></label>
      <h3>Pupilaje</h3><label>Fecha de inicio<input id="hBoardStart" type="date"></label><label>Tipo de pupilaje<input id="hBoardType" placeholder="Ej. Pupilaje completo"></label><label>Precio mensual (€)<input id="hPrice" type="number" min="0" step="0.01"></label>
      <button id="hCreate" class="primary" type="button">Crear caballo</button>`;
    $h('#newHorseBack').onclick = () => openHorses(horseClientId);
    $h('#hCreate').onclick = createHorse;
  }

  async function createHorse() {
    const name = $h('#hName').value.trim(), birth = $h('#hBirth').value || null;
    const age = $h('#hAge').value ? Number($h('#hAge').value) : null;
    if(!name) return toast('Indica el nombre del caballo.');
    if(birth && age !== null) return toast('Indica fecha de nacimiento o edad aproximada, no ambas.');
    if(age !== null && (!Number.isInteger(age) || age < 0 || age > 50)) return toast('Edad aproximada no válida.');
    const priceRaw = $h('#hPrice').value;
    const price = priceRaw === '' ? null : Number(priceRaw);
    if(price !== null && (!Number.isFinite(price) || price < 0)) return toast('Indica una cuota válida.');
    const {error} = await db.rpc('admin_create_horse', {
      p_client_id:horseClientId,p_name:name,p_birth_date:birth,
      p_approximate_birth_year:age === null ? null : new Date().getFullYear()-age,
      p_sex:$h('#hSex').value,p_breed:$h('#hBreed').value.trim() || null,
      p_coat:$h('#hCoat').value.trim() || null,p_microchip_number:$h('#hChip').value.trim() || null,
      p_passport_number:$h('#hPassport').value.trim() || null,p_general_notes:$h('#hNotes').value.trim() || null,
      p_boarding_starts_on:$h('#hBoardStart').value || null,p_boarding_type:$h('#hBoardType').value.trim() || null,
      p_monthly_price:price
    });
    if(error) {console.error(error);return toast('No se pudo crear el caballo.');}
    toast('Caballo creado.'); openHorses(horseClientId);
  }

  async function openHorse(horseId) {
    if (!isStaff()) return;
    currentHorseId = horseId;
    const [h,health,docs,charges,boarding] = await Promise.all([
      db.from('horses').select('*').eq('id',horseId).single(),
      db.from('horse_health_events').select('*').eq('horse_id',horseId).order('event_date',{ascending:false}),
      db.from('horse_documents').select('*').eq('horse_id',horseId).order('created_at',{ascending:false}),
      db.from('horse_charges').select('*').eq('horse_id',horseId).order('charge_date',{ascending:false}),
      db.from('boarding_contracts').select('id,boarding_type,starts_on,ends_on,monthly_price,status').eq('horse_id',horseId).eq('status','active').order('starts_on',{ascending:false}).limit(1).maybeSingle()
    ]);
    const failure = [h,health,docs,charges,boarding].find(r => r.error);
    if(failure) {console.error(failure.error);return toast('No se pudo cargar la ficha del caballo.');}
    const horse=h.data, boardingContract=boarding.data, horseCharges=charges.data || [], allDocs=docs.data || [];
    // Consultar histórico de tarifas de pupilaje
let boardingPriceHistory = [];

if (
  boardingContract &&
  state.profile?.role === 'admin'
) {
  const { data, error } = await db.rpc(
    'admin_get_boarding_price_history',
    {
      p_contract_id: boardingContract.id
    }
  );

  if (error) {
    console.error(
      'Error consultando tarifas:',
      error
    );
  } else {
    boardingPriceHistory = data || [];
  }
}
    const photos=allDocs.filter(x=>x.document_type==='photo');
    const documents=allDocs.filter(x=>x.document_type!=='photo');
    const photo=photos.find(x=>x.id===horse.primary_photo_document_id) || photos[0];
    const docLabels={passport:'Pasaporte',vaccine:'Vacunación',veterinary_report:'Informe veterinario',insurance:'Seguro',authorization:'Autorización',other:'Otro'};
    content.innerHTML = `
      <button id="horseDetailBack" class="ghost" type="button">← Caballos</button>
      <h2>🐴 ${e(horse.name)}</h2>
      <section class="card"><h3>🐴 Datos del caballo</h3><div class="grid">
        <div><strong>Sexo</strong><div class="muted">${e(sexLabel[horse.sex] || horse.sex)}</div></div>
        <div><strong>Raza</strong><div class="muted">${e(horse.breed || 'No informada')}</div></div>
        <div><strong>Capa</strong><div class="muted">${e(horse.coat || 'No informada')}</div></div>
        <div><strong>Microchip</strong><div class="muted">${e(horse.microchip_number || 'No informado')}</div></div>
        <div><strong>Pasaporte</strong><div class="muted">${e(horse.passport_number || 'No informado')}</div></div>
        <div><strong>Nacimiento</strong><div class="muted">${horse.birth_date ? date(horse.birth_date) : horse.approximate_birth_year ? 'Aprox. '+e(horse.approximate_birth_year) : 'No informado'}</div></div>
      </div>${horse.general_notes ? `<p class="muted">${e(horse.general_notes)}</p>` : ''}
      <button id="editHorseData" class="secondary" type="button">✏️ Editar datos</button></section>

      <section class="card" id="horseBoardingCard"><h3>💶 Pupilaje</h3>
        ${boardingContract ? `<div class="grid">
          <div><strong>Estado</strong><div class="muted">Activo</div></div>
          <div><strong>Tipo</strong><div class="muted">${e(boardingContract.boarding_type || 'No informado')}</div></div>
          <div><strong>Fecha de inicio</strong><div class="muted">${date(boardingContract.starts_on)}</div></div>
          <div><strong>Fecha de finalización</strong><div class="muted">${date(boardingContract.ends_on)}</div></div>
          <div>   <strong>Cuota mensual vigente</strong>   <div class="muted">     <strong>       ${e(money(         boardingPriceHistory           .filter(x =>             x.valid_from <= new Intl.DateTimeFormat(               'sv-SE',               { timeZone: 'Europe/Madrid' }             ).format(new Date())           )           .sort((a, b) =>             b.valid_from.localeCompare(a.valid_from)           )[0]?.monthly_price           ?? boardingContract.monthly_price       ))}     </strong>   </div> </div>
        </div><div style="margin-top:16px">    <h4>📋 Histórico de cuotas</h4>    ${     boardingPriceHistory.length       ? boardingPriceHistory.map(item => {            const today = new Intl.DateTimeFormat(             'sv-SE',             { timeZone: 'Europe/Madrid' }           ).format(new Date());            const future = item.valid_from > today;            return `             <div class="card" style="margin:8px 0">                <strong>                 ${e(money(item.monthly_price))}               </strong>                <div class="muted">                 Vigente desde:                 ${date(item.valid_from)}               </div>                ${                 future                   ? '<span class="status pending">📅 Programada</span>'                   : ''               }              </div>           `;          }).join('')       : '<p class="muted">Sin histórico registrado.</p>'   }  </div>`
        : '<p class="muted">No hay contrato de pupilaje activo.</p>'}
      ${
  boardingContract &&
  state.profile?.role === 'admin'
    ? `
      <div style="margin-top:16px">

        <button
          id="editBoardingPrice"
          class="secondary"
          type="button"
        >
          ✏️ Cambiar cuota mensual
        </button>

        <div
          id="boardingPriceEditor"
          class="hidden"
          style="margin-top:14px"
        >

          <label>
            Nueva cuota mensual (€)
            <input
              id="newBoardingPrice"
              type="number"
              min="0"
              step="0.01"
              required
            >
          </label>

          <p class="muted">
            El nuevo importe se aplicará
            el primer día del mes siguiente.
            Los cargos anteriores no cambiarán.
          </p>

          <button
            id="saveBoardingPrice"
            class="primary"
            type="button"
          >
            Guardar nueva cuota
          </button>

        </div>

      </div>
    `
    : ''
}
      </section>

      <section class="card"><h3>📷 Foto principal</h3><div id="horsePhoto">${photo ? '<div class="muted">Cargando foto…</div>' : '<div class="muted">Sin foto principal</div>'}</div>
        <label>Seleccionar foto<input id="horsePhotoInput" type="file" accept="image/jpeg,image/png,image/webp"></label><button id="uploadHorsePhoto" class="secondary" type="button">Subir foto</button></section>
      <h2>💶 Cargos y pagos</h2><section class="card">
        <label>Concepto<select id="chargeType"><option value="boarding">Pupilaje</option><option value="vaccine">Vacuna</option><option value="deworming">Desparasitación</option><option value="farrier">Herrador</option><option value="dentist">Dentista</option><option value="veterinary">Veterinario</option><option value="medication">Medicación</option><option value="other">Otro</option></select></label>
        <label>Descripción<input id="chargeDescription" placeholder="Ej. Pupilaje noviembre"></label>
        <div class="grid"><label>Fecha<input id="chargeDate" type="date"></label><label>Importe (€)<input id="chargeAmount" type="number" min="0" step="0.01"></label></div>
        <label>Estado<select id="chargeStatus"><option value="pending">Pendiente</option><option value="paid">Pagado</option></select></label>
        <label>Notas<textarea id="chargeNotes" rows="2"></textarea></label><button id="addCharge" class="primary" type="button">Añadir cargo</button>
      </section>
      ${horseCharges.length ? horseCharges.map(x => `<article class="card"><div class="row"><div><strong>${e(({boarding:'Pupilaje',vaccine:'Vacuna',deworming:'Desparasitación',farrier:'Herrador',dentist:'Dentista',veterinary:'Veterinario',medication:'Medicación',other:'Otro'})[x.charge_type] || x.charge_type)}</strong><div class="muted">${date(x.charge_date)}${x.description ? ' · '+e(x.description) : ''}</div></div><span class="status ${x.status==='paid'?'confirmed':'pending'}">${x.status==='paid'?'✅ Pagado':'⏳ Pendiente'}</span></div><h3>${e(money(x.amount))}</h3>${x.status==='pending' ? `<button class="secondary" type="button" data-charge-paid="${e(x.id)}">✅ Marcar como pagado</button>` : `<button class="secondary" type="button" data-charge-pending="${e(x.id)}">↩️ Volver a pendiente</button>`}${x.notes ? `<p class="muted">${e(x.notes)}</p>` : ''}</article>`).join('') : '<div class="card muted">Todavía no hay cargos registrados.</div>'}
      <h2>🩺 Salud</h2><section class="card"><label>Tipo<select id="healthType">${Object.entries(healthLabel).map(([v,l])=>`<option value="${e(v)}">${e(l)}</option>`).join('')}</select></label>
        <div class="grid"><label>Fecha<input id="healthDate" type="date"></label><label>Próxima fecha<input id="healthNext" type="date"></label></div>
        <label>Profesional<input id="healthProfessional"></label><label>Descripción<input id="healthDescription"></label><label>Notas<textarea id="healthNotes" rows="2"></textarea></label>
        <label><input id="healthVisible" type="checkbox" style="width:auto"> Visible para propietario</label><button id="addHealth" class="primary" type="button">Añadir evento</button></section>
      ${(health.data || []).map(x=>`<article class="card"><div class="row"><div><strong>${e(healthLabel[x.event_type] || x.event_type)}</strong><div class="muted">${date(x.event_date)}${x.next_due_date?' · Próxima '+date(x.next_due_date):''}</div></div><span>${x.visible_to_customer?'👤':'🔒'}</span></div>${x.description?`<p>${e(x.description)}</p>`:''}${x.notes?`<p class="muted">${e(x.notes)}</p>`:''}<button class="danger" type="button" data-delete-health="${e(x.id)}">Eliminar</button></article>`).join('') || '<div class="card muted">Sin eventos de salud.</div>'}
      <h2>🌾 Cuidados y alimentación</h2><section class="card"><label>Observaciones<textarea id="horseCareNotes" rows="5" placeholder="Pienso, heno, suplementos, medicación habitual, ejercicio, restricciones…">${e(horse.care_and_feeding_notes || '')}</textarea></label><button id="saveHorseCare" class="secondary" type="button">Guardar observaciones</button></section>
      <h2>📎 Documentos</h2><section class="card"><label>Tipo<select id="horseDocType">${Object.entries(docLabels).map(([v,l])=>`<option value="${e(v)}">${e(l)}</option>`).join('')}</select></label><label>Archivo<input id="horseDocFile" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"></label><label>Nota opcional<input id="horseDocNote"></label><label><input id="horseDocVisible" type="checkbox" style="width:auto"> Visible para propietario</label><button id="uploadHorseDoc" class="primary" type="button">Subir documento</button></section>
      ${documents.map(x=>`<article class="card"><div class="row"><div><strong>${e(x.original_name)}</strong><div class="muted">${e(docLabels[x.document_type] || x.document_type)} · ${(Number(x.size_bytes)/1024/1024).toFixed(2)} MB · ${date(x.created_at)}</div></div><span>${x.visible_to_customer?'👤':'🔒'}</span></div>${x.notes?`<p>${e(x.notes)}</p>`:''}<div class="admin-actions"><button class="secondary" type="button" data-hdoc-view="${e(x.id)}">Ver</button><button class="danger" type="button" data-hdoc-delete="${e(x.id)}">Eliminar</button></div></article>`).join('') || '<div class="card muted">Sin documentos.</div>'}`;
    $h('#chargeDate').value = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid'}).format(new Date());
    $h('#horseDetailBack').onclick = () => openHorses(horseClientId);
    $h('#editHorseData').onclick = () => renderEditHorse(horse);
    const editPriceButton =
  document.getElementById('editBoardingPrice');

if (editPriceButton) {

  editPriceButton.onclick = () => {

    document
      .getElementById('boardingPriceEditor')
      .classList.toggle('hidden');

  };

  document.getElementById(
    'saveBoardingPrice'
  ).onclick = async () => {

    const input =
      document.getElementById('newBoardingPrice');

    const rawValue = input.value.trim();
    const newPrice = Number(rawValue);

    if (
      rawValue === '' ||
      !Number.isFinite(newPrice) ||
      newPrice < 0 ||
      Math.round(newPrice * 100) !==
        newPrice * 100
    ) {
      return toast('Indica una cuota válida.');
    }

    const confirmed = confirm(
      '¿Programar la nueva cuota de ' +
      newPrice.toLocaleString('es-ES', {
        style: 'currency',
        currency: 'EUR'
      }) +
      ' para el mes siguiente?'
    );

    if (!confirmed) return;

    const saveButton =
      document.getElementById('saveBoardingPrice');

    saveButton.disabled = true;
    saveButton.textContent = 'Guardando…';

    const { data, error } = await db.rpc(
      'admin_schedule_boarding_price',
      {
        p_contract_id: boardingContract.id,
        p_new_price: newPrice
      }
    );

    if (error) {
      console.error(error);

      saveButton.disabled = false;
      saveButton.textContent = 'Guardar nueva cuota';

      return toast(
        'No se pudo programar la nueva cuota.'
      );
    }

    toast(
      'Nueva cuota programada desde ' +
      new Date(data + 'T12:00:00')
        .toLocaleDateString('es-ES')
    );

    await openHorse(currentHorseId);
  };
}
    $h('#uploadHorsePhoto').onclick = uploadPhoto;
    $h('#addCharge').onclick = addCharge;
    content.querySelectorAll('[data-charge-paid]').forEach(b=>b.onclick=()=>markChargePaid(b.dataset.chargePaid));
    content.querySelectorAll('[data-charge-pending]').forEach(b=>b.onclick=()=>markChargePending(b.dataset.chargePending));
    $h('#addHealth').onclick = addHealth;
    $h('#saveHorseCare').onclick = saveCareNotes;
    $h('#uploadHorseDoc').onclick = uploadHorseDocument;
    content.querySelectorAll('[data-delete-health]').forEach(b=>b.onclick=()=>deleteHealth(b.dataset.deleteHealth));
    content.querySelectorAll('[data-hdoc-view]').forEach(b=>b.onclick=()=>viewHorseDocument(b.dataset.hdocView,documents));
    content.querySelectorAll('[data-hdoc-delete]').forEach(b=>b.onclick=()=>deleteHorseDocument(b.dataset.hdocDelete,documents));
    if(photo) renderSignedPhoto(photo);
  }

  function renderEditHorse(horse) {
    content.innerHTML = `
      <button id="editHorseBack" class="ghost" type="button">← Volver a la ficha</button><h2>✏️ Editar datos de ${e(horse.name)}</h2>
      <section class="card"><label>Nombre *<input id="editHorseName" value="${e(horse.name || '')}"></label>
      <div class="grid"><label>Fecha de nacimiento<input id="editHorseBirthDate" type="date" value="${e(horse.birth_date || '')}"></label><label>Año aproximado de nacimiento<input id="editHorseBirthYear" type="number" min="1970" max="${new Date().getFullYear()}" value="${e(horse.approximate_birth_year || '')}"></label></div>
      <div class="notice">Indica la fecha exacta o el año aproximado, pero no ambos.</div>
      <label>Sexo<select id="editHorseSex"><option value="unknown">Sin especificar</option><option value="mare">Yegua</option><option value="stallion">Caballo</option><option value="gelding">Castrado</option></select></label>
      <label>Raza<input id="editHorseBreed" value="${e(horse.breed || '')}"></label><label>Capa<input id="editHorseCoat" value="${e(horse.coat || '')}"></label>
      <label>Microchip<input id="editHorseMicrochip" value="${e(horse.microchip_number || '')}"></label><label>Pasaporte<input id="editHorsePassport" value="${e(horse.passport_number || '')}"></label>
      <label>Observaciones generales<textarea id="editHorseNotes" rows="4">${e(horse.general_notes || '')}</textarea></label>
      <button id="saveHorseData" class="primary" type="button">Guardar cambios</button></section>`;
    $h('#editHorseSex').value=horse.sex || 'unknown';
    $h('#editHorseBack').onclick=()=>openHorse(horse.id);
    $h('#saveHorseData').onclick=saveHorseData;
  }

  async function saveHorseData() {
    const name=$h('#editHorseName').value.trim(), birthDate=$h('#editHorseBirthDate').value || null;
    const birthYearValue=$h('#editHorseBirthYear').value;
    const approximateBirthYear=birthYearValue ? Number(birthYearValue) : null;
    if(!name) return toast('Indica el nombre del caballo.');
    if(birthDate && approximateBirthYear!==null) return toast('Indica la fecha de nacimiento o el año aproximado, no ambos.');
    if(approximateBirthYear!==null && (!Number.isInteger(approximateBirthYear)||approximateBirthYear<1970||approximateBirthYear>new Date().getFullYear())) return toast('Indica un año aproximado válido.');
    const button=$h('#saveHorseData');button.disabled=true;button.textContent='Guardando…';
    const {error}=await db.rpc('admin_update_horse',{
      p_horse_id:currentHorseId,p_name:name,p_birth_date:birthDate,p_approximate_birth_year:approximateBirthYear,
      p_sex:$h('#editHorseSex').value,p_breed:$h('#editHorseBreed').value.trim()||null,
      p_coat:$h('#editHorseCoat').value.trim()||null,p_microchip_number:$h('#editHorseMicrochip').value.trim()||null,
      p_passport_number:$h('#editHorsePassport').value.trim()||null,p_general_notes:$h('#editHorseNotes').value.trim()||null
    });
    button.disabled=false;button.textContent='Guardar cambios';
    if(error){console.error('Error actualizando el caballo:',error);return toast('No se pudieron guardar los datos del caballo.');}
    toast('Datos del caballo actualizados correctamente.');await openHorse(currentHorseId);
  }

  async function markChargePaid(chargeId) {
    if(!confirm('¿Marcar este cargo como pagado?'))return;
    const {error}=await db.from('horse_charges').update({status:'paid',paid_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',chargeId);
    if(error){console.error(error);return toast('No se pudo marcar el cargo como pagado.');}
    toast('Cargo marcado como pagado.');await openHorse(currentHorseId);
  }
  async function markChargePending(chargeId) {
    if(!confirm('¿Volver a marcar este cargo como pendiente?'))return;
    const {error}=await db.from('horse_charges').update({status:'pending',paid_at:null,updated_at:new Date().toISOString()}).eq('id',chargeId);
    if(error){console.error(error);return toast('No se pudo volver el cargo a pendiente.');}
    toast('Cargo marcado como pendiente.');await openHorse(currentHorseId);
  }
  async function addCharge() {
    const chargeDate=$h('#chargeDate').value, amountValue=$h('#chargeAmount').value, amount=Number(amountValue), status=$h('#chargeStatus').value;
    if(!chargeDate)return toast('Indica la fecha del cargo.');
    if(amountValue===''||!Number.isFinite(amount)||amount<0)return toast('Indica un importe válido.');
    const charge={horse_id:currentHorseId,charge_type:$h('#chargeType').value,description:$h('#chargeDescription').value.trim()||null,charge_date:chargeDate,amount,status,paid_at:status==='paid'?new Date().toISOString():null,notes:$h('#chargeNotes').value.trim()||null,created_by:state.user.id};
    const {error}=await db.from('horse_charges').insert(charge);
    if(error){console.error(error);return toast('No se pudo añadir el cargo: '+(error.message||'Error desconocido'));}
    toast('Cargo añadido correctamente.');await openHorse(currentHorseId);
  }
  async function saveCareNotes() {
    const {error}=await db.rpc('admin_update_horse_care_notes',{p_horse_id:currentHorseId,p_notes:$h('#horseCareNotes').value.trim()||null});
    if(error){console.error(error);return toast('No se pudieron guardar las observaciones.');}
    toast('Observaciones guardadas.');
  }
  async function uploadHorseDocument() {
    const f=$h('#horseDocFile').files[0];if(!f)return toast('Selecciona un archivo.');
    if(f.size>10*1024*1024)return toast('Máximo 10 MB.');
    if(!['image/jpeg','image/png','image/webp','application/pdf'].includes(f.type))return toast('Formato no permitido.');
    const ext=(f.name.split('.').pop()||'file').toLowerCase(),path=`${currentHorseId}/${crypto.randomUUID()}.${ext}`;
    const u=await db.storage.from('horse-files').upload(path,f,{contentType:f.type});
    if(u.error){console.error(u.error);return toast('No se pudo subir el documento.');}
    const m=await db.from('horse_documents').insert({horse_id:currentHorseId,storage_path:path,document_type:$h('#horseDocType').value,original_name:f.name,mime_type:f.type,size_bytes:f.size,notes:$h('#horseDocNote').value.trim()||null,visible_to_customer:$h('#horseDocVisible').checked,uploaded_by:state.user.id});
    if(m.error){await db.storage.from('horse-files').remove([path]);console.error(m.error);return toast('No se pudo registrar el documento.');}
    toast('Documento subido.');openHorse(currentHorseId);
  }
  async function viewHorseDocument(id,documents) {
    const x=documents.find(r=>r.id===id);if(!x)return;
    const r=await db.storage.from('horse-files').createSignedUrl(x.storage_path,300);
    if(r.error)return toast('No se pudo abrir el documento.');
    window.open(r.data.signedUrl,'_blank','noopener');
  }
  async function deleteHorseDocument(id,documents) {
    const x=documents.find(r=>r.id===id);if(!x||!confirm(`¿Eliminar ${x.original_name}?`))return;
    const r=await db.storage.from('horse-files').remove([x.storage_path]);if(r.error)return toast('No se pudo eliminar el archivo.');
    const d=await db.from('horse_documents').delete().eq('id',id);if(d.error)return toast('No se pudo eliminar el registro.');
    toast('Documento eliminado.');openHorse(currentHorseId);
  }
  async function uploadPhoto() {
    const f=$h('#horsePhotoInput').files[0];if(!f)return toast('Selecciona una foto.');
    if(f.size>10*1024*1024)return toast('Máximo 10 MB.');
    if(!['image/jpeg','image/png','image/webp'].includes(f.type))return toast('Formato no permitido.');
    const ext=(f.name.split('.').pop()||'jpg').toLowerCase(),path=`${currentHorseId}/${crypto.randomUUID()}.${ext}`;
    const u=await db.storage.from('horse-files').upload(path,f,{contentType:f.type});if(u.error)return toast('No se pudo subir la foto.');
    const m=await db.from('horse_documents').insert({horse_id:currentHorseId,storage_path:path,document_type:'photo',original_name:f.name,mime_type:f.type,size_bytes:f.size,visible_to_customer:true,uploaded_by:state.user.id}).select().single();
    if(m.error){await db.storage.from('horse-files').remove([path]);return toast('No se pudo registrar la foto.');}
    await db.from('horses').update({primary_photo_document_id:m.data.id}).eq('id',currentHorseId);
    toast('Foto actualizada.');openHorse(currentHorseId);
  }
  async function renderSignedPhoto(photo) {
    const r=await db.storage.from('horse-files').createSignedUrl(photo.storage_path,300);
    if(!r.error && $h('#horsePhoto')){
      const img=document.createElement('img');img.src=r.data.signedUrl;img.alt='Foto del caballo';img.style.cssText='width:100%;max-height:320px;object-fit:cover;border-radius:12px';
      $h('#horsePhoto').replaceChildren(img);
    }
  }
  async function addHealth() {
    const eventDate=$h('#healthDate').value;if(!eventDate)return toast('Indica la fecha del evento.');
    const {error}=await db.rpc('admin_add_horse_health_event',{p_horse_id:currentHorseId,p_event_type:$h('#healthType').value,p_event_date:eventDate,p_next_due_date:$h('#healthNext').value||null,p_professional:$h('#healthProfessional').value.trim()||null,p_description:$h('#healthDescription').value.trim()||null,p_notes:$h('#healthNotes').value.trim()||null,p_visible_to_customer:$h('#healthVisible').checked});
    if(error){console.error(error);return toast('No se pudo añadir el evento.');}
    toast('Evento añadido.');openHorse(currentHorseId);
  }
  async function deleteHealth(id) {
    if(!confirm('¿Eliminar este evento de salud?'))return;
    const {error}=await db.rpc('admin_delete_horse_health_event',{p_event_id:id});
    if(error){console.error(error);return toast('No se pudo eliminar.');}
    openHorse(currentHorseId);
  }
  async function endBoarding(horseId) {
    const today=new Date().toISOString().slice(0,10),endDate=prompt('Fecha fin de pupilaje (AAAA-MM-DD):',today);
    if(!endDate)return;if(!confirm(`¿Finalizar el pupilaje el ${endDate}?`))return;
    const {error}=await db.rpc('admin_end_boarding',{p_horse_id:horseId,p_ends_on:endDate});
    if(error){console.error(error);return toast('No se pudo finalizar el pupilaje.');}
    toast('Pupilaje finalizado.');openHorses(horseClientId);
  }
  window.reopenHorseDetail=openHorse;
  window.openCustomerHorses=openHorses;
  window.openNewHorseForClient=async clientId=>{horseClientId=clientId;renderNewHorse();};
})();
