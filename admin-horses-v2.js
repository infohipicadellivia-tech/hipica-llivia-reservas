(() => {
'use strict';
let horseClientId=null,currentHorseId=null,returnToInventory=false;
const isStaff=()=>!!state?.profile?.active&&['staff','admin'].includes(state.profile.role);
const isAdmin=()=>!!state?.profile?.active&&state.profile.role==='admin';
const sexLabel={mare:'Yegua',stallion:'Caballo',gelding:'Castrado',unknown:'Sin especificar'};
const healthLabel={vaccine:'Vacuna',deworming:'Desparasitación',farrier:'Herrador',dentist:'Dentista',veterinary:'Veterinario',medication:'Medicación',other:'Otro'};
const docLabels={passport:'Pasaporte',vaccine:'Vacunación',veterinary_report:'Informe veterinario',insurance:'Seguro',authorization:'Autorización',other:'Otro'};
const chargeLabels={boarding:'Pupilaje',vaccine:'Vacuna',deworming:'Desparasitación',farrier:'Herrador',dentist:'Dentista',veterinary:'Veterinario',medication:'Medicación',other:'Otro'};
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>v==null?'No informada':Number(v).toLocaleString('es-ES',{style:'currency',currency:'EUR'});
const date=v=>v?new Date(String(v).slice(0,10)+'T12:00:00').toLocaleDateString('es-ES'):'Sin fecha';
const todayKey=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid'}).format(new Date());
const monthStart=d=>String(d).slice(0,7)+'-01';
const previousMonth=d=>{const [y,m]=d.slice(0,7).split('-').map(Number);return `${m===1?y-1:y}-${String(m===1?12:m-1).padStart(2,'0')}-01`;};
const $h=s=>document.querySelector(s);
const row=(label,value)=>`<div><strong>${e(label)}</strong><div class="muted">${e(value)}</div></div>`;
const errorMessage=err=>{const t=String(err?.message||'');const map={ACTIVE_BOARDING_ALREADY_EXISTS:'Ya existe un pupilaje activo.',BOARDING_PERIOD_OVERLAP:'Las fechas se solapan con otro contrato.',BOARDING_CHARGES_REQUIRE_REVIEW:'Hay cuotas generadas. Revisa los cargos antes de cambiar fechas.',BOARDING_PRICE_HISTORY_REQUIRES_REVIEW:'La fecha de inicio tiene historial de tarifas. Requiere revisión.',END_BEFORE_START:'La fecha final no puede ser anterior al inicio.',FUTURE_END_NOT_SUPPORTED:'No se puede finalizar con una fecha futura.',FUTURE_CHARGES_REQUIRE_REVIEW:'Hay cargos posteriores que requieren revisión.',BOARDING_CONTRACT_NOT_ACTIVE:'El contrato ya no está activo.'};return Object.entries(map).find(([k])=>t.includes(k))?.[1]||'No se pudo completar la operación. Revisa la consola.';};
const validPrice=raw=>raw!==''&&Number.isFinite(Number(raw))&&Number(raw)>=0&&Math.round(Number(raw)*100)===Number(raw)*100;

// Consultas de lectura: los códigos importados se conservan como referencia.
async function loadOwnerNames(){
 const {data,error}=await db.rpc('staff_get_horse_owner_names');
 if(error){console.warn('No se pudieron consultar los nombres de propietarios:',error);return new Map();}
 return new Map((data||[]).map(x=>[x.owner_code,x]));
}
async function loadResponsibleNames(ids){
 const unique=[...new Set(ids.filter(Boolean))];
 if(!unique.length)return new Map();
 const {data,error}=await db.from('customers').select('id,full_name').in('id',unique);
 if(error){console.warn('No se pudieron consultar los responsables:',error);return new Map();}
 return new Map((data||[]).map(x=>[x.id,x.full_name]));
}
const ownerDisplay=(code,owners)=>owners.get(code)?.full_name||(code==='HIPICA'?'Hípica de Llívia':code||'No registrado');
const responsibleCode=(id,owners)=>[...owners.values()].find(x=>x.customer_id===id)?.owner_code||'';

async function openAllHorses(){
 if(!isStaff())return;
 returnToInventory=true;
 const [horsesResult,ownershipResult]=await Promise.all([
  db.from('horse_admin_summary').select('*').order('name'),
  db.from('horse_ownership').select('horse_id,owner_code,ownership_type,responsible_client_id')
 ]);
 if(horsesResult.error){console.error(horsesResult.error);return toast('No se pudo cargar el inventario.');}
 // La clasificación debe proceder de horse_ownership, nunca de client_id.
 if(ownershipResult.error){console.error(ownershipResult.error);return toast('No se pudo consultar la propiedad de los caballos.');}
 const horses=horsesResult.data||[];
 const ownership=new Map((ownershipResult.data||[]).map(x=>[x.horse_id,x]));
 const [ownerNames,responsibleNames]=await Promise.all([
  loadOwnerNames(),
  loadResponsibleNames((ownershipResult.data||[]).map(x=>x.responsible_client_id))
 ]);
 content.innerHTML=`<button id="horseInventoryBack" class="ghost" type="button">← Administración</button><h2>🐴 Todos los caballos</h2><section class="card"><strong>${horses.length} caballos registrados</strong><label>Buscar<input id="horseInventorySearch" placeholder="Nombre o microchip"></label><label>Tipo<select id="horseInventoryFilter"><option value="all">Todos</option><option value="hipica">Hípica</option><option value="private">Particulares</option><option value="hipica_loan">Cedidos</option></select></label></section><div id="horseInventoryList"></div>`;
 $h('#horseInventoryBack').onclick=()=>setView('admin');
 const list=$h('#horseInventoryList');
 const renderList=()=>{
  const term=$h('#horseInventorySearch').value.toLocaleLowerCase('es').trim();
  const filter=$h('#horseInventoryFilter').value;
  const filtered=horses.filter(h=>{
   const o=ownership.get(h.horse_id);
   const kind=o?.ownership_type||'unclassified';
   const matches=filter==='all'||(filter==='hipica'&&['hipica','hipica_loan'].includes(kind))||kind===filter;
   const searchable=[h.name,h.microchip_number,o?.owner_code,ownerDisplay(o?.owner_code,ownerNames),responsibleNames.get(o?.responsible_client_id)].join(' ').toLocaleLowerCase('es');
   return matches&&searchable.includes(term);
  });
  list.innerHTML=filtered.map(h=>{
   const o=ownership.get(h.horse_id);
   const kind=o?.ownership_type;
   const type=kind==='hipica_loan'?'Hípica · cedido':kind==='hipica'?'Hípica':kind==='private'?'Particular':'Propiedad por revisar';
   const owner=ownerDisplay(o?.owner_code,ownerNames);
   const responsible=responsibleNames.get(o?.responsible_client_id)||'Responsable pendiente';
   const ownershipText=kind==='hipica_loan'
    ? `Propietario: ${owner} · Cedido a: ${responsible}${responsibleCode(o?.responsible_client_id,ownerNames)?' ('+responsibleCode(o?.responsible_client_id,ownerNames)+')':''}`
    : `Propietario: ${owner}${o?.owner_code?' ('+o.owner_code+')':''}`;
   return `<button class="service-card" type="button" data-inventory-horse="${e(h.horse_id)}"><div class="row"><div><h3>🐴 ${e(h.name)}</h3><div class="muted">${e(h.breed||'Raza no informada')}${h.coat?' · '+e(h.coat):''}</div><div class="muted">${e(type)} · ${e(ownershipText)}</div>${h.microchip_number?`<div class="muted">Microchip: ${e(h.microchip_number)}</div>`:''}</div><span class="status ${h.boarding_status==='active'?'confirmed':'completed'}">${h.boarding_status==='active'?'Pupilaje activo':'Sin pupilaje activo'}</span></div></button>`;
  }).join('')||'<div class="card muted">No hay caballos que coincidan.</div>';
  list.querySelectorAll('[data-inventory-horse]').forEach(b=>b.onclick=()=>openHorse(b.dataset.inventoryHorse,true));
 };
 $h('#horseInventorySearch').addEventListener('input',renderList);
 $h('#horseInventoryFilter').addEventListener('change',renderList);
 renderList();
}
async function openHorses(clientId){
 if(!isStaff())return;
 horseClientId=clientId;
 returnToInventory=false;
 content.innerHTML='<div class="card muted">Cargando caballos del cliente…</div>';

 const [customerResult,ownResult,loanResult]=await Promise.all([
  db.from('customers').select('id,full_name').eq('id',clientId).single(),
  db.from('horse_admin_summary').select('*').eq('client_id',clientId).order('name'),
  db.from('horse_ownership').select('horse_id,ownership_type').eq('ownership_type','hipica_loan').eq('responsible_client_id',clientId)
 ]);

 const failure=[customerResult,ownResult,loanResult].find(result=>result.error);
 if(failure){console.error('Error cargando caballos del cliente:',failure.error);return toast('No se pudieron cargar los caballos.');}

 const loanIds=[...new Set((loanResult.data||[]).map(item=>item.horse_id).filter(Boolean))];
 let loanHorses=[];
 if(loanIds.length){
  const {data,error}=await db.from('horse_admin_summary').select('*').in('horse_id',loanIds).order('name');
  if(error){console.error('Error cargando caballos cedidos:',error);return toast('No se pudieron cargar los caballos cedidos.');}
  loanHorses=data||[];
 }

 const loanSet=new Set(loanIds);
 const unique=new Map();
 for(const horse of [...(ownResult.data||[]),...loanHorses]) unique.set(horse.horse_id,horse);
 const rows=[...unique.values()].sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'es'));

 content.innerHTML=`<button id="horseBack" class="ghost" type="button">← Volver al cliente</button><h2>🐴 Caballos · ${e(customerResult.data.full_name)}</h2><button id="allHorsesFromClient" class="secondary" type="button">🐴 Todos los caballos</button><button id="addHorse" class="primary calendar-launch" type="button">＋ Añadir caballo</button>${rows.map(x=>`<button class="service-card" data-open-horse="${e(x.horse_id)}" type="button"><div class="row"><div><h3>${e(x.name)}</h3><div class="muted">${e(sexLabel[x.sex]||x.sex)}${x.breed?' · '+e(x.breed):''}${x.coat?' · '+e(x.coat):''}</div>${loanSet.has(x.horse_id)?'<div class="muted">🤝 Cedido por la Hípica</div>':''}</div><span class="status ${x.boarding_status==='active'?'confirmed':'completed'}">${x.boarding_status==='active'?'Pupilaje activo':e(x.boarding_status||'Sin pupilaje')}</span></div></button>`).join('')||'<div class="card muted">Este cliente todavía no tiene caballos registrados.</div>'}`;

 $h('#horseBack').onclick=()=>window.openClientFromPreferences?window.openClientFromPreferences(clientId):setView('admin');
 $h('#allHorsesFromClient').onclick=openAllHorses;
 $h('#addHorse').onclick=renderNewHorse;
 content.querySelectorAll('[data-open-horse]').forEach(button=>button.onclick=()=>openHorse(button.dataset.openHorse,false));
}

function renderNewHorse(){
 if(!horseClientId)return toast('Selecciona primero un cliente para dar de alta el caballo.');
 content.innerHTML=`<button id="newHorseBack" class="ghost" type="button">← Caballos</button><h2>Nuevo caballo</h2><label>Nombre *<input id="hName"></label><div class="grid"><label>Fecha de nacimiento<input id="hBirth" type="date"></label><label>Edad aproximada<input id="hAge" type="number" min="0" max="50"></label></div><label>Sexo<select id="hSex"><option value="unknown">Sin especificar</option><option value="mare">Yegua</option><option value="stallion">Caballo</option><option value="gelding">Castrado</option></select></label><label>Raza<input id="hBreed"></label><label>Capa<input id="hCoat"></label><label>Microchip<input id="hChip"></label><label>Pasaporte<input id="hPassport"></label><label>Observaciones<textarea id="hNotes" rows="3"></textarea></label><h3>Pupilaje</h3><label>Fecha de inicio<input id="hBoardStart" type="date"></label><label>Tipo de pupilaje<input id="hBoardType" placeholder="Ej. Pupilaje completo"></label><label>Precio mensual (€)<input id="hPrice" type="number" min="0" step="0.01"></label><button id="hCreate" class="primary" type="button">Crear caballo</button>`;
 $h('#newHorseBack').onclick=()=>openHorses(horseClientId);$h('#hCreate').onclick=createHorse;
}
async function createHorse(){
 const name=$h('#hName').value.trim(),birth=$h('#hBirth').value||null,age=$h('#hAge').value?Number($h('#hAge').value):null;
 if(!name)return toast('Indica el nombre del caballo.');if(birth&&age!==null)return toast('Indica fecha o edad aproximada, no ambas.');
 if(age!==null&&(!Number.isInteger(age)||age<0||age>50))return toast('Edad aproximada no válida.');
 const raw=$h('#hPrice').value,price=raw===''?null:Number(raw);if(price!==null&&!validPrice(raw))return toast('Indica una cuota válida.');
 const {error}=await db.rpc('admin_create_horse',{p_client_id:horseClientId,p_name:name,p_birth_date:birth,p_approximate_birth_year:age===null?null:new Date().getFullYear()-age,p_sex:$h('#hSex').value,p_breed:$h('#hBreed').value.trim()||null,p_coat:$h('#hCoat').value.trim()||null,p_microchip_number:$h('#hChip').value.trim()||null,p_passport_number:$h('#hPassport').value.trim()||null,p_general_notes:$h('#hNotes').value.trim()||null,p_boarding_starts_on:$h('#hBoardStart').value||null,p_boarding_type:$h('#hBoardType').value.trim()||null,p_monthly_price:price});
 if(error){console.error(error);return toast('No se pudo crear el caballo.');}toast('Caballo creado.');openHorses(horseClientId);
}
async function openHorse(horseId,fromInventory=returnToInventory){
 if(!isStaff())return;currentHorseId=horseId;returnToInventory=fromInventory;
 const [h,health,docs,charges,contracts,ownership]=await Promise.all([
 db.from('horses').select('*').eq('id',horseId).single(),
 db.from('horse_health_events').select('*').eq('horse_id',horseId).order('event_date',{ascending:false}),
 db.from('horse_documents').select('*').eq('horse_id',horseId).order('created_at',{ascending:false}),
 db.from('horse_charges').select('*').eq('horse_id',horseId).order('charge_date',{ascending:false}),
 db.from('boarding_contracts').select('id,boarding_type,starts_on,ends_on,monthly_price,status,created_at').eq('horse_id',horseId).order('starts_on',{ascending:false}),
 db.from('horse_ownership').select('owner_code,ownership_type,responsible_client_id').eq('horse_id',horseId).maybeSingle()
 ]);
 const failure=[h,health,docs,charges,contracts,ownership].find(r=>r.error);if(failure){console.error(failure.error);return toast('No se pudo cargar la ficha del caballo.');}
 const horse=h.data,history=contracts.data||[],boardingContract=history.find(c=>c.status==='active'),horseCharges=charges.data||[],allDocs=docs.data||[];
 const ownerNames=await loadOwnerNames();
 const responsibleNames=await loadResponsibleNames([ownership.data?.responsible_client_id]);
 const ownerName=ownerDisplay(ownership.data?.owner_code,ownerNames);
 const loan=ownership.data?.ownership_type==='hipica_loan';
 const responsibleName=responsibleNames.get(ownership.data?.responsible_client_id)||'Pendiente de identificar';
 const loanCode=responsibleCode(ownership.data?.responsible_client_id,ownerNames);
 let boardingPriceHistory=[];
 if(boardingContract&&isAdmin()){const {data,error}=await db.rpc('admin_get_boarding_price_history',{p_contract_id:boardingContract.id});if(error)console.error('Error consultando tarifas:',error);else boardingPriceHistory=data||[];}
 const photos=allDocs.filter(x=>x.document_type==='photo'),documents=allDocs.filter(x=>x.document_type!=='photo');
 const photo=photos.find(x=>x.id===horse.primary_photo_document_id)||photos[0];
 const today=todayKey(),currentMonth=monthStart(today),startMonth=boardingContract?monthStart(boardingContract.starts_on):null;
 const createdMonth=boardingContract?monthStart(new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid'}).format(new Date(boardingContract.created_at))):null;
 const hasFirstCharge=boardingContract&&horseCharges.some(c=>c.boarding_contract_id===boardingContract.id&&c.charge_type==='boarding'&&c.billing_month===startMonth);
 const canGenerateRetro=Boolean(isAdmin()&&boardingContract&&boardingContract.monthly_price!=null&&startMonth===previousMonth(today)&&createdMonth===currentMonth&&!hasFirstCharge);
 const currentTariff=boardingPriceHistory.filter(x=>x.valid_from<=today).sort((a,b)=>b.valid_from.localeCompare(a.valid_from))[0]?.monthly_price??boardingContract?.monthly_price;
 content.innerHTML=`
 <button id="horseDetailBack" class="ghost" type="button">← ${fromInventory?'Todos los caballos':'Caballos'}</button><h2>🐴 ${e(horse.name)}</h2>
 <section class="card"><h3>🐴 Datos del caballo</h3><div class="grid">${row('Sexo',sexLabel[horse.sex]||horse.sex)}${row('Raza',horse.breed||'No informada')}${row('Capa',horse.coat||'No informada')}${row('Microchip',horse.microchip_number||'No informado')}${row('Pasaporte',horse.passport_number||'No informado')}${row('Nacimiento',horse.birth_date?date(horse.birth_date):horse.approximate_birth_year?'Aprox. '+horse.approximate_birth_year:'No informado')}${row('Propietario legal',ownerName)}${ownership.data?.owner_code?row('Código de propietario',ownership.data.owner_code):''}${row('Tipo de propiedad',({private:'Particular',hipica:'Hípica',hipica_loan:'Cedido a cliente'})[ownership.data?.ownership_type]||'Pendiente')}${loan?row('Responsable de la cesión',responsibleName):''}${loan&&loanCode?row('Código del responsable',loanCode):''}</div>${horse.general_notes?`<p class="muted">${e(horse.general_notes)}</p>`:''}<button id="editHorseData" class="secondary" type="button">✏️ Editar datos</button></section>
 <section class="card" id="horseBoardingCard"><h3>💶 Pupilaje</h3>
 ${boardingContract?`<div class="grid">${row('Estado','Activo')}${row('Tipo',boardingContract.boarding_type||'No informado')}${row('Fecha de inicio',date(boardingContract.starts_on))}${row('Fecha de finalización',date(boardingContract.ends_on))}${row('Cuota mensual vigente',money(currentTariff))}</div>
 ${isAdmin()?`<div style="margin-top:16px"><h4>📋 Histórico de cuotas</h4>${boardingPriceHistory.length?boardingPriceHistory.map(item=>`<div class="card" style="margin:8px 0"><strong>${e(money(item.monthly_price))}</strong><div class="muted">Vigente desde: ${date(item.valid_from)}</div>${item.valid_from>today?'<span class="status pending">📅 Programada</span>':''}</div>`).join(''):'<p class="muted">Sin histórico registrado.</p>'}</div>`:''}`:'<p class="muted">No hay contrato de pupilaje activo.</p>'}
 ${isAdmin()?`<div class="admin-actions" style="margin-top:16px;display:flex;flex-wrap:wrap;gap:8px">${boardingContract?`<button id="editBoardingContract" class="secondary" type="button">✏️ Editar pupilaje</button><button id="finishBoarding" class="secondary" type="button">🛑 Finalizar pupilaje</button><button id="editBoardingPrice" class="secondary" type="button">💶 Cambiar cuota mensual</button>`:'<button id="startBoarding" class="primary" type="button">➕ Iniciar pupilaje</button>'}<button id="showBoardingHistory" class="secondary" type="button">📋 Historial de contratos</button></div><div id="boardingContractEditor" class="hidden" style="margin-top:14px"></div>${boardingContract?`<div id="boardingPriceEditor" class="hidden" style="margin-top:14px"><label>Nueva cuota mensual (€)<input id="newBoardingPrice" type="number" min="0" step="0.01"></label><p class="muted">El nuevo importe se aplicará el primer día del mes siguiente. Los cargos anteriores no cambiarán.</p><button id="saveBoardingPrice" class="primary" type="button">Guardar nueva cuota</button></div>`:''}<div id="boardingHistoryPanel" class="hidden" style="margin-top:14px"></div>`:''}
 ${canGenerateRetro?`<div class="notice" style="margin-top:16px"><strong>Primera cuota del mes de entrada pendiente</strong><p>El contrato se registró este mes, pero la entrada fue el mes anterior.</p><button id="generateRetroBoarding" class="secondary" type="button">💶 Generar primera cuota pendiente</button></div>`:''}</section>
 <section class="card"><h3>📷 Foto principal</h3><div id="horsePhoto">${photo?'<div class="muted">Cargando foto…</div>':'<div class="muted">Sin foto principal</div>'}</div><label>Seleccionar foto<input id="horsePhotoInput" type="file" accept="image/jpeg,image/png,image/webp"></label><button id="uploadHorsePhoto" class="secondary" type="button">Subir foto</button></section>
 <h2>💶 Cargos y pagos</h2><section class="card"><label>Concepto<select id="chargeType">${Object.entries(chargeLabels).map(([v,l])=>`<option value="${e(v)}">${e(l)}</option>`).join('')}</select></label><label>Descripción<input id="chargeDescription" placeholder="Ej. Pupilaje noviembre"></label><div class="grid"><label>Fecha<input id="chargeDate" type="date"></label><label>Importe (€)<input id="chargeAmount" type="number" min="0" step="0.01"></label></div><label>Estado<select id="chargeStatus"><option value="pending">Pendiente</option><option value="paid">Pagado</option></select></label><label>Notas<textarea id="chargeNotes" rows="2"></textarea></label><button id="addCharge" class="primary" type="button">Añadir cargo</button></section>
 ${horseCharges.length?horseCharges.map(x=>`<article class="card"><div class="row"><div><strong>${e(chargeLabels[x.charge_type]||x.charge_type)}</strong><div class="muted">${date(x.charge_date)}${x.description?' · '+e(x.description):''}</div></div><span class="status ${x.status==='paid'?'confirmed':'pending'}">${x.status==='paid'?'✅ Pagado':'⏳ Pendiente'}</span></div><h3>${e(money(x.amount))}</h3>${x.status==='pending'?`<button class="secondary" type="button" data-charge-paid="${e(x.id)}">✅ Marcar como pagado</button>`:`<button class="secondary" type="button" data-charge-pending="${e(x.id)}">↩️ Volver a pendiente</button>`}${x.notes?`<p class="muted">${e(x.notes)}</p>`:''}</article>`).join(''):'<div class="card muted">Todavía no hay cargos registrados.</div>'}
 <h2>🩺 Salud</h2><section class="card"><label>Tipo<select id="healthType">${Object.entries(healthLabel).map(([v,l])=>`<option value="${e(v)}">${e(l)}</option>`).join('')}</select></label><div class="grid"><label>Fecha<input id="healthDate" type="date"></label><label>Próxima fecha<input id="healthNext" type="date"></label></div><label>Profesional<input id="healthProfessional"></label><label>Descripción<input id="healthDescription"></label><label>Notas<textarea id="healthNotes" rows="2"></textarea></label><label><input id="healthVisible" type="checkbox" style="width:auto"> Visible para propietario</label><button id="addHealth" class="primary" type="button">Añadir evento</button></section>
 ${(health.data||[]).map(x=>`<article class="card"><div class="row"><div><strong>${e(healthLabel[x.event_type]||x.event_type)}</strong><div class="muted">${date(x.event_date)}${x.next_due_date?' · Próxima '+date(x.next_due_date):''}</div></div><span>${x.visible_to_customer?'👤':'🔒'}</span></div>${x.description?`<p>${e(x.description)}</p>`:''}${x.notes?`<p class="muted">${e(x.notes)}</p>`:''}<button class="danger" type="button" data-delete-health="${e(x.id)}">Eliminar</button></article>`).join('')||'<div class="card muted">Sin eventos de salud.</div>'}
 <h2>🌾 Cuidados y alimentación</h2><section class="card"><label>Observaciones<textarea id="horseCareNotes" rows="5" placeholder="Pienso, heno, suplementos, medicación habitual, ejercicio, restricciones…">${e(horse.care_and_feeding_notes||'')}</textarea></label><button id="saveHorseCare" class="secondary" type="button">Guardar observaciones</button></section>
 <h2>📎 Documentos</h2><section class="card"><label>Tipo<select id="horseDocType">${Object.entries(docLabels).map(([v,l])=>`<option value="${e(v)}">${e(l)}</option>`).join('')}</select></label><label>Archivo<input id="horseDocFile" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"></label><label>Nota opcional<input id="horseDocNote"></label><label><input id="horseDocVisible" type="checkbox" style="width:auto"> Visible para propietario</label><button id="uploadHorseDoc" class="primary" type="button">Subir documento</button></section>
 ${documents.map(x=>`<article class="card"><div class="row"><div><strong>${e(x.original_name)}</strong><div class="muted">${e(docLabels[x.document_type]||x.document_type)} · ${(Number(x.size_bytes)/1024/1024).toFixed(2)} MB · ${date(x.created_at)}</div></div><span>${x.visible_to_customer?'👤':'🔒'}</span></div>${x.notes?`<p>${e(x.notes)}</p>`:''}<div class="admin-actions"><button class="secondary" type="button" data-hdoc-view="${e(x.id)}">Ver</button><button class="danger" type="button" data-hdoc-delete="${e(x.id)}">Eliminar</button></div></article>`).join('')||'<div class="card muted">Sin documentos.</div>'}`;
 $h('#chargeDate').value=today;
 if (typeof window.setBoardingDocumentHorse === 'function') {
  window.setBoardingDocumentHorse(horseId);
}
 $h('#horseDetailBack').onclick=()=>fromInventory?openAllHorses():openHorses(horseClientId);
 $h('#editHorseData').onclick=()=>renderEditHorse(horse);
 if(isAdmin())bindBoardingActions(horse,boardingContract,history);
 const retro=$h('#generateRetroBoarding');
 if(retro)retro.onclick=async()=>{
  const label=new Date(startMonth+'T12:00:00').toLocaleDateString('es-ES',{month:'long',year:'numeric'});
  if(!confirm(`¿Generar la primera cuota proporcional de ${label} para ${horse.name}? Se creará un cargo pendiente y no se modificarán cargos existentes.`))return;
  retro.disabled=true;retro.textContent='Generando…';
  try{const {data,error}=await db.rpc('admin_generate_retroactive_boarding_charge',{p_contract_id:boardingContract.id});if(error)throw error;toast(Number(data)===1?'Primera cuota generada correctamente.':'Ya existía la cuota o no se generó ningún cargo.');await openHorse(horseId);}catch(err){console.error(err);toast('No se pudo generar la cuota.');retro.disabled=false;retro.textContent='💶 Generar primera cuota pendiente';}
 };
 const editPrice=$h('#editBoardingPrice');
 if(editPrice){editPrice.onclick=()=>$h('#boardingPriceEditor').classList.toggle('hidden');$h('#saveBoardingPrice').onclick=async()=>{
  const raw=$h('#newBoardingPrice').value.trim();if(!validPrice(raw))return toast('Indica una cuota válida.');
  const price=Number(raw);if(!confirm(`¿Programar la nueva cuota de ${money(price)} para el mes siguiente?`))return;
  const button=$h('#saveBoardingPrice');button.disabled=true;button.textContent='Guardando…';
  try{const {data,error}=await db.rpc('admin_schedule_boarding_price',{p_contract_id:boardingContract.id,p_new_price:price});if(error)throw error;toast('Nueva cuota programada desde '+date(data));await openHorse(horseId);}catch(err){console.error(err);toast('No se pudo programar la nueva cuota.');button.disabled=false;button.textContent='Guardar nueva cuota';}
 };}
 $h('#uploadHorsePhoto').onclick=uploadPhoto;$h('#addCharge').onclick=addCharge;
 content.querySelectorAll('[data-charge-paid]').forEach(b=>b.onclick=()=>markChargePaid(b.dataset.chargePaid));
 content.querySelectorAll('[data-charge-pending]').forEach(b=>b.onclick=()=>markChargePending(b.dataset.chargePending));
 $h('#addHealth').onclick=addHealth;$h('#saveHorseCare').onclick=saveCareNotes;$h('#uploadHorseDoc').onclick=uploadHorseDocument;
 content.querySelectorAll('[data-delete-health]').forEach(b=>b.onclick=()=>deleteHealth(b.dataset.deleteHealth));
 content.querySelectorAll('[data-hdoc-view]').forEach(b=>b.onclick=()=>viewHorseDocument(b.dataset.hdocView,documents));
 content.querySelectorAll('[data-hdoc-delete]').forEach(b=>b.onclick=()=>deleteHorseDocument(b.dataset.hdocDelete,documents));
 if(photo)renderSignedPhoto(photo);
}
function bindBoardingActions(horse,contract,history){
 const editor=$h('#boardingContractEditor');
 const showForm=(mode)=>{
  const starting=mode==='start';editor.classList.remove('hidden');
  editor.innerHTML=`<h4>${starting?'➕ Iniciar pupilaje':'✏️ Editar pupilaje'}</h4><label>Tipo de pupilaje *<input id="boardingEditType" value="${e(starting?'':contract.boarding_type||'')}"></label><div class="grid"><label>Fecha de inicio *<input id="boardingEditStart" type="date" value="${e(starting?'':contract.starts_on)}"></label><label>Fecha de finalización (opcional)<input id="boardingEditEnd" type="date" value="${e(starting?'':contract.ends_on||'')}"></label></div>${starting?'<label>Cuota mensual (€) *<input id="boardingEditPrice" type="number" min="0" step="0.01"></label>':''}<div class="notice">${starting?'Se aplicará la lógica existente de primera cuota. No utilices este formulario para importar contratos antiguos ya cobrados.':'Los cambios de fechas pueden bloquearse si existen cuotas o historial de tarifas. Para dar de baja, utiliza Finalizar pupilaje.'}</div><button id="saveBoardingContract" class="primary" type="button">${starting?'Iniciar pupilaje':'Guardar cambios'}</button><button id="cancelBoardingEditor" class="ghost" type="button">Cancelar</button>`;
  $h('#cancelBoardingEditor').onclick=()=>{editor.classList.add('hidden');editor.innerHTML='';};
  $h('#saveBoardingContract').onclick=async()=>{
   const type=$h('#boardingEditType').value.trim(),start=$h('#boardingEditStart').value,end=$h('#boardingEditEnd').value||null;
   if(!type)return toast('Indica el tipo de pupilaje.');if(!start)return toast('Indica la fecha de inicio.');if(end&&end<start)return toast('La fecha final no puede ser anterior al inicio.');
   let price=null;if(starting){const raw=$h('#boardingEditPrice').value.trim();if(!validPrice(raw))return toast('Indica una cuota mensual válida.');price=Number(raw);}
   if(!confirm(starting?`¿Iniciar pupilaje de ${horse.name} desde ${date(start)}?`:`¿Guardar los cambios de pupilaje de ${horse.name}?`))return;
   const button=$h('#saveBoardingContract');button.disabled=true;button.textContent='Guardando…';
   try{const rpc=starting?'admin_start_boarding':'admin_update_boarding_contract';const args=starting?{p_horse_id:horse.id,p_starts_on:start,p_ends_on:end,p_boarding_type:type,p_monthly_price:price}:{p_contract_id:contract.id,p_boarding_type:type,p_starts_on:start,p_ends_on:end};const {error}=await db.rpc(rpc,args);if(error)throw error;toast(starting?'Pupilaje iniciado.':'Pupilaje actualizado.');await openHorse(horse.id);}catch(err){console.error('Error guardando pupilaje:',err);toast(errorMessage(err));button.disabled=false;button.textContent=starting?'Iniciar pupilaje':'Guardar cambios';}
  };
 };
 const start=$h('#startBoarding');if(start)start.onclick=()=>showForm('start');
 const edit=$h('#editBoardingContract');if(edit)edit.onclick=()=>showForm('edit');
 const finish=$h('#finishBoarding');if(finish)finish.onclick=()=>endBoarding(horse.id);
 const historyButton=$h('#showBoardingHistory');historyButton.onclick=()=>{const panel=$h('#boardingHistoryPanel');panel.classList.toggle('hidden');panel.innerHTML=`<h4>📋 Historial de contratos</h4>${history.length?history.map(c=>`<article class="card" style="margin:8px 0"><strong>${e(c.boarding_type||'Pupilaje sin tipo')}</strong><div class="muted">Estado: ${e(c.status)} · Inicio: ${date(c.starts_on)} · Fin: ${date(c.ends_on)}</div><div class="muted">Cuota de referencia: ${e(money(c.monthly_price))}</div></article>`).join(''):'<p class="muted">Sin contratos registrados.</p>'}`;};
}
function renderEditHorse(horse){
 content.innerHTML=`<button id="editHorseBack" class="ghost" type="button">← Volver a la ficha</button><h2>✏️ Editar datos de ${e(horse.name)}</h2><section class="card"><label>Nombre *<input id="editHorseName" value="${e(horse.name||'')}"></label><div class="grid"><label>Fecha de nacimiento<input id="editHorseBirthDate" type="date" value="${e(horse.birth_date||'')}"></label><label>Año aproximado de nacimiento<input id="editHorseBirthYear" type="number" min="1970" max="${new Date().getFullYear()}" value="${e(horse.approximate_birth_year||'')}"></label></div><div class="notice">Indica fecha exacta o año aproximado, no ambos.</div><label>Sexo<select id="editHorseSex"><option value="unknown">Sin especificar</option><option value="mare">Yegua</option><option value="stallion">Caballo</option><option value="gelding">Castrado</option></select></label><label>Raza<input id="editHorseBreed" value="${e(horse.breed||'')}"></label><label>Capa<input id="editHorseCoat" value="${e(horse.coat||'')}"></label><label>Microchip<input id="editHorseMicrochip" value="${e(horse.microchip_number||'')}"></label><label>Pasaporte<input id="editHorsePassport" value="${e(horse.passport_number||'')}"></label><label>Observaciones generales<textarea id="editHorseNotes" rows="4">${e(horse.general_notes||'')}</textarea></label><button id="saveHorseData" class="primary" type="button">Guardar cambios</button></section>`;
 $h('#editHorseSex').value=horse.sex||'unknown';$h('#editHorseBack').onclick=()=>openHorse(horse.id);$h('#saveHorseData').onclick=saveHorseData;
}
async function saveHorseData(){
 const name=$h('#editHorseName').value.trim(),birthDate=$h('#editHorseBirthDate').value||null,raw=$h('#editHorseBirthYear').value,birthYear=raw?Number(raw):null;
 if(!name)return toast('Indica el nombre del caballo.');if(birthDate&&birthYear!==null)return toast('Indica fecha o año aproximado, no ambos.');if(birthYear!==null&&(!Number.isInteger(birthYear)||birthYear<1970||birthYear>new Date().getFullYear()))return toast('Año aproximado no válido.');
 const button=$h('#saveHorseData');button.disabled=true;button.textContent='Guardando…';
 const {error}=await db.rpc('admin_update_horse',{p_horse_id:currentHorseId,p_name:name,p_birth_date:birthDate,p_approximate_birth_year:birthYear,p_sex:$h('#editHorseSex').value,p_breed:$h('#editHorseBreed').value.trim()||null,p_coat:$h('#editHorseCoat').value.trim()||null,p_microchip_number:$h('#editHorseMicrochip').value.trim()||null,p_passport_number:$h('#editHorsePassport').value.trim()||null,p_general_notes:$h('#editHorseNotes').value.trim()||null});
 button.disabled=false;button.textContent='Guardar cambios';if(error){console.error(error);return toast('No se pudieron guardar los datos.');}toast('Datos del caballo actualizados.');await openHorse(currentHorseId);
}
async function markChargePaid(id){if(!confirm('¿Marcar este cargo como pagado?'))return;const {error}=await db.from('horse_charges').update({status:'paid',paid_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',id);if(error){console.error(error);return toast('No se pudo marcar como pagado.');}toast('Cargo pagado.');await openHorse(currentHorseId);}
async function markChargePending(id){if(!confirm('¿Volver a marcar este cargo como pendiente?'))return;const {error}=await db.from('horse_charges').update({status:'pending',paid_at:null,updated_at:new Date().toISOString()}).eq('id',id);if(error){console.error(error);return toast('No se pudo marcar como pendiente.');}toast('Cargo pendiente.');await openHorse(currentHorseId);}
async function addCharge(){
 const chargeDate=$h('#chargeDate').value,raw=$h('#chargeAmount').value,amount=Number(raw),status=$h('#chargeStatus').value;
 if(!chargeDate)return toast('Indica la fecha del cargo.');if(!validPrice(raw))return toast('Indica un importe válido.');
 const charge={horse_id:currentHorseId,charge_type:$h('#chargeType').value,description:$h('#chargeDescription').value.trim()||null,charge_date:chargeDate,amount,status,paid_at:status==='paid'?new Date().toISOString():null,notes:$h('#chargeNotes').value.trim()||null,created_by:state.user.id};
 const {error}=await db.from('horse_charges').insert(charge);if(error){console.error(error);return toast('No se pudo añadir el cargo: '+(error.message||'Error desconocido'));}toast('Cargo añadido.');await openHorse(currentHorseId);
}
async function saveCareNotes(){const {error}=await db.rpc('admin_update_horse_care_notes',{p_horse_id:currentHorseId,p_notes:$h('#horseCareNotes').value.trim()||null});if(error){console.error(error);return toast('No se pudieron guardar las observaciones.');}toast('Observaciones guardadas.');}
async function uploadHorseDocument(){
 const f=$h('#horseDocFile').files[0];if(!f)return toast('Selecciona un archivo.');if(f.size>10*1024*1024)return toast('Máximo 10 MB.');if(!['image/jpeg','image/png','image/webp','application/pdf'].includes(f.type))return toast('Formato no permitido.');
 const ext=(f.name.split('.').pop()||'file').toLowerCase(),path=`${currentHorseId}/${crypto.randomUUID()}.${ext}`;
 const u=await db.storage.from('horse-files').upload(path,f,{contentType:f.type});if(u.error){console.error(u.error);return toast('No se pudo subir el documento.');}
 const m=await db.from('horse_documents').insert({horse_id:currentHorseId,storage_path:path,document_type:$h('#horseDocType').value,original_name:f.name,mime_type:f.type,size_bytes:f.size,notes:$h('#horseDocNote').value.trim()||null,visible_to_customer:$h('#horseDocVisible').checked,uploaded_by:state.user.id});
 if(m.error){await db.storage.from('horse-files').remove([path]);console.error(m.error);return toast('No se pudo registrar el documento.');}toast('Documento subido.');openHorse(currentHorseId);
}
async function viewHorseDocument(id,documents){const x=documents.find(r=>r.id===id);if(!x)return;const r=await db.storage.from('horse-files').createSignedUrl(x.storage_path,300);if(r.error)return toast('No se pudo abrir el documento.');window.open(r.data.signedUrl,'_blank','noopener');}
async function deleteHorseDocument(id,documents){const x=documents.find(r=>r.id===id);if(!x||!confirm(`¿Eliminar ${x.original_name}?`))return;const r=await db.storage.from('horse-files').remove([x.storage_path]);if(r.error)return toast('No se pudo eliminar el archivo.');const d=await db.from('horse_documents').delete().eq('id',id);if(d.error)return toast('No se pudo eliminar el registro.');toast('Documento eliminado.');openHorse(currentHorseId);}
async function uploadPhoto(){
 const f=$h('#horsePhotoInput').files[0];if(!f)return toast('Selecciona una foto.');if(f.size>10*1024*1024)return toast('Máximo 10 MB.');if(!['image/jpeg','image/png','image/webp'].includes(f.type))return toast('Formato no permitido.');
 const ext=(f.name.split('.').pop()||'jpg').toLowerCase(),path=`${currentHorseId}/${crypto.randomUUID()}.${ext}`;
 const u=await db.storage.from('horse-files').upload(path,f,{contentType:f.type});if(u.error)return toast('No se pudo subir la foto.');
 const m=await db.from('horse_documents').insert({horse_id:currentHorseId,storage_path:path,document_type:'photo',original_name:f.name,mime_type:f.type,size_bytes:f.size,visible_to_customer:true,uploaded_by:state.user.id}).select().single();
 if(m.error){await db.storage.from('horse-files').remove([path]);return toast('No se pudo registrar la foto.');}
 await db.from('horses').update({primary_photo_document_id:m.data.id}).eq('id',currentHorseId);toast('Foto actualizada.');openHorse(currentHorseId);
}
async function renderSignedPhoto(photo){const r=await db.storage.from('horse-files').createSignedUrl(photo.storage_path,300);if(!r.error&&$h('#horsePhoto')){const img=document.createElement('img');img.src=r.data.signedUrl;img.alt='Foto del caballo';img.style.cssText='width:100%;max-height:320px;object-fit:cover;border-radius:12px';$h('#horsePhoto').replaceChildren(img);}}
async function addHealth(){const eventDate=$h('#healthDate').value;if(!eventDate)return toast('Indica la fecha del evento.');const {error}=await db.rpc('admin_add_horse_health_event',{p_horse_id:currentHorseId,p_event_type:$h('#healthType').value,p_event_date:eventDate,p_next_due_date:$h('#healthNext').value||null,p_professional:$h('#healthProfessional').value.trim()||null,p_description:$h('#healthDescription').value.trim()||null,p_notes:$h('#healthNotes').value.trim()||null,p_visible_to_customer:$h('#healthVisible').checked});if(error){console.error(error);return toast('No se pudo añadir el evento.');}toast('Evento añadido.');openHorse(currentHorseId);}
async function deleteHealth(id){if(!confirm('¿Eliminar este evento de salud?'))return;const {error}=await db.rpc('admin_delete_horse_health_event',{p_event_id:id});if(error){console.error(error);return toast('No se pudo eliminar.');}openHorse(currentHorseId);}
async function endBoarding(horseId){
 if(!isAdmin())return;const endDate=prompt('Fecha fin de pupilaje (AAAA-MM-DD):',todayKey());if(!endDate)return;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(endDate)||Number.isNaN(new Date(`${endDate}T12:00:00`).getTime()))return toast('Indica una fecha válida.');
 if(!confirm(`¿Finalizar el pupilaje el ${endDate}? Se calculará la cuota proporcional del último mes.`))return;
 const {error}=await db.rpc('admin_end_boarding',{p_horse_id:horseId,p_ends_on:endDate});if(error){console.error(error);return toast(errorMessage(error));}toast('Pupilaje finalizado.');await openHorse(horseId);
}
window.reopenHorseDetail=openHorse;
window.openCustomerHorses=openHorses;
window.openAllHorses=openAllHorses;
window.openNewHorseForClient=async clientId=>{horseClientId=clientId;returnToInventory=false;renderNewHorse();};
})();

