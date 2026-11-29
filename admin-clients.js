(() => {
  let clients=[],selected=null;
  const isStaff=()=>state.profile&&['staff','admin'].includes(state.profile.role);

  function install(){
    if(!isStaff()||document.querySelector('#openClients'))return;
    const check=()=>{
      if(state.view!=='admin')return;
      const hero=content.querySelector('.hero');
      if(!hero||document.querySelector('#openClients'))return;
      const b=document.createElement('button');
      b.id='openClients';b.type='button';b.className='secondary calendar-launch';
      b.textContent='👥 Clientes';b.onclick=openClients;
      hero.insertAdjacentElement('afterend',b);
    };
    new MutationObserver(check).observe(content,{childList:true,subtree:true});check();
  }

  async function openClients(){
    content.innerHTML='<div class="card muted">Cargando clientes…</div>';
    const r=await db.from('customer_admin_summary').select('*').eq('active',true).order('full_name');
    if(r.error){console.error(r.error);return toast('No se pudieron cargar los clientes.');}
    clients=r.data||[];renderList();
  }

  function renderList(filter=''){
    const f=filter.toLowerCase();
    const rows=clients.filter(c=>!f||c.full_name?.toLowerCase().includes(f)||c.phone?.includes(filter)||c.email?.toLowerCase().includes(f));
   content.innerHTML=`<button id="clBack" class="ghost">← Volver</button>
<h2>Clientes</h2>

<button id="newAdminClient" class="primary calendar-launch" type="button">
  ＋ Nuevo cliente
</button>
      <label>Buscar por nombre, teléfono o email<input id="clSearch" value="${esc(filter)}" placeholder="Ej. Maria o 600123123"></label>
      <div id="clRows">${rows.map(c=>`<button class="service-card" data-client="${c.client_id}" type="button"><div class="row"><div><h3>${esc(c.full_name)}</h3><div class="muted">${esc(c.phone||'Sin teléfono')}${c.email?' · '+esc(c.email):''}</div><div class="muted">
  ${c.auth_user_id ? '🌐 Usuario web: Sí' : 'Usuario web: No'}
</div></div><div style="text-align:right"><strong>${Number(c.visible_credit_total||0)} créditos</strong><div class="muted">${c.active_pass_count} bono(s)</div></div></div></button>`).join('')||'<div class="card muted">No hay clientes.</div>'}</div>`;
    $('#clBack').onclick=()=>setView('admin');
    $('#newAdminClient').onclick = renderNewClient;
    $('#clSearch').oninput=e=>renderList(e.target.value);
    content.querySelectorAll('[data-client]').forEach(b=>b.onclick=()=>openClient(b.dataset.client));
  }

  async function openClient(id){
    selected=clients.find(x=>x.client_id===id);
    if(!selected){await openClients();selected=clients.find(x=>x.client_id===id);if(!selected)return;}
    const [bookings,passes,products]=await Promise.all([
      db.from('booking_schedule').select('*').eq('client_id',selected.client_id).order('starts_at',{ascending:false}).limit(20),
      db.from('passes').select('*').eq('client_id',selected.client_id).order('created_at',{ascending:false}),
      db.from('pass_products').select('*').eq('active',true).order('price')
    ]);
    content.innerHTML=`<button id="clientBack" class="ghost">← Clientes</button>
      <section class="hero"><h2>${esc(selected.full_name)}</h2><div>${esc(selected.phone||'')}${selected.email?' · '+esc(selected.email):''}</div></section>
      <div class="grid">
        <button id="editClient" class="secondary service-card" type="button"><strong>✏️ Editar datos</strong><div class="muted">Nombre, teléfono, email y observaciones</div></button>
        <button id="contactPrefs" class="secondary service-card" type="button"><strong>📞 Preferencias de contacto</strong><div class="muted">Canales para reservas y bonos</div></button>
        <button id="clientFiles" class="secondary service-card" type="button"><strong>📎 Archivos</strong><div class="muted">Fotos y documentos internos</div></button>
        <button id="clientHorses" class="secondary service-card" type="button"><strong>🐴 Caballos</strong><div class="muted">Pupilaje y ficha equina</div></button>
      </div>
      ${selected.auth_user_id ? `
  <button id="deleteWebAccess" class="secondary service-card" type="button">
    <strong>🌐 Usuario web: Sí</strong>
    <div class="muted">Eliminar acceso a la web de cliente</div>
  </button>
` : `
  <div class="service-card">
    <strong>🌐 Usuario web: No</strong>
    <div class="muted">Este cliente no tiene cuenta para acceder a la web</div>
  </div>
`}
      <div class="grid"><div class="card"><div class="metric">${Number(selected.visible_credit_total||0)}</div><strong>Créditos disponibles</strong></div><div class="card"><div class="metric">${selected.booking_count||0}</div><strong>Reservas</strong></div></div>
      <h2>Bonos</h2>
      <div class="card"><label>Crear bono<select id="productSelect">${(products.data||[]).map(p=>`<option value="${p.code}">${esc(p.name)} · ${p.price} €</option>`).join('')}</select></label><label>Caducidad opcional<input id="passExpiry" type="date"></label><button id="issuePass" class="primary" type="button">Crear bono</button></div>
      ${(passes.data||[]).map(p=>`<article class="card"><div class="row"><div><h3>${esc(p.name)}</h3><div class="muted">${p.purchase_price!=null?Number(p.purchase_price)+' € · ':''}${esc(p.status)}</div></div><div class="metric">${Number(p.remaining_credits)}</div></div><div class="muted">de ${Number(p.initial_credits)} créditos${p.expires_at?' · caduca '+new Date(p.expires_at+'T12:00:00').toLocaleDateString('es-ES'):''}</div><div class="admin-actions"><button class="secondary" data-adjust="${p.id}" data-delta="1" type="button">+1 crédito</button><button class="ghost" data-adjust="${p.id}" data-delta="-1" type="button">-1 crédito</button><button class="ghost" data-moves="${p.id}" type="button">Movimientos</button></div></article>`).join('')||'<div class="card muted">Sin bonos.</div>'}
      <h2>Últimas reservas</h2>${(bookings.data||[]).map(b=>`<div class="card row"><div><strong>${esc(b.service_name)}</strong><div class="muted">${formatDate(b.starts_at)} · ${formatHour(b.starts_at)} · ${b.participant_count||1} persona(s)</div></div><span class="status ${b.status}">${esc(b.status)}</span></div>`).join('')||'<div class="card muted">Sin reservas.</div>'}`;

    $('#clientBack').onclick=()=>renderList();
    $('#editClient').onclick=()=>window.openAdminCustomerEditor?window.openAdminCustomerEditor(id):toast('No se ha cargado el módulo de edición de clientes.');
    $('#contactPrefs').onclick=()=>window.openCustomerContactPreferences?window.openCustomerContactPreferences(id):toast('No se ha cargado Preferencias de contacto.');
    $('#clientFiles').onclick=()=>window.openCustomerFiles?window.openCustomerFiles(id):toast('No se ha cargado el módulo de archivos. Revisa index.html.');
    $('#clientHorses').onclick=()=>window.openCustomerHorses?window.openCustomerHorses(id):toast('No se ha cargado el módulo de Caballos. Revisa index.html.');
    if (selected.auth_user_id) {
  $('#deleteWebAccess').onclick = async () => {
    const confirmed = confirm(
      `¿Seguro que quieres eliminar el acceso web de ${selected.full_name}?\n\n` +
      `La ficha del cliente, sus reservas, bonos, caballos e historial se conservarán.`
    );

    if (!confirmed) return;

    const button = $('#deleteWebAccess');
    button.disabled = true;

    const originalHtml = button.innerHTML;
    button.innerHTML = '<strong>Eliminando acceso…</strong>';

    const { data, error } = await db.functions.invoke(
      'admin-delete-web-user',
      {
        body: {
          client_id: selected.client_id
        }
      }
    );

    if (error || !data?.ok) {
  console.error('Error eliminando acceso web:', error, data);

  button.disabled = false;
  button.innerHTML = originalHtml;

  const detail =
    data?.message ||
    data?.error ||
    error?.message ||
    'Error desconocido';

  toast(`No se pudo eliminar el acceso web: ${detail}`);
  return;
}

    toast('Acceso web eliminado correctamente.');

    await openClients();
    await openClient(id);
  };
}
    $('#issuePass').onclick=()=>issuePass(id);
    content.querySelectorAll('[data-adjust]').forEach(b=>b.onclick=()=>adjustPass(b.dataset.adjust,Number(b.dataset.delta)));
    content.querySelectorAll('[data-moves]').forEach(b=>b.onclick=()=>showMovements(b.dataset.moves));
  }
function renderNewClient() {
  content.innerHTML = `
    <button id="newClientBack" class="ghost" type="button">
      ← Clientes
    </button>

    <h2>＋ Nuevo cliente</h2>

    <section class="card">
      <label>
        Nombre y apellidos *
        <input id="adminNewClientName">
      </label>

      <label>
        Teléfono *
        <input id="adminNewClientPhone" type="tel">
      </label>

      <label>
        Email
        <input id="adminNewClientEmail" type="email">
      </label>

      <label>
        Observaciones
        <textarea id="adminNewClientNotes" rows="3"></textarea>
      </label>

      <button id="adminCreateClient" class="primary" type="button">
        Crear cliente
      </button>
    </section>
  `;

  $('#newClientBack').onclick = () => renderList();

  $('#adminCreateClient').onclick = createAdminClient;
}

async function createAdminClient() {
  const name = $('#adminNewClientName').value.trim();
  const phone = $('#adminNewClientPhone').value.trim();
  const email =
    $('#adminNewClientEmail').value.trim() || null;
  const notes =
    $('#adminNewClientNotes').value.trim() || null;

  if (!name) {
    return toast('Indica el nombre y apellidos.');
  }

  if (!phone) {
    return toast('Indica el teléfono.');
  }

  const button = $('#adminCreateClient');
  button.disabled = true;
  button.textContent = 'Creando…';

  const { data, error } = await db.rpc(
    'admin_create_customer',
    {
      p_full_name: name,
      p_phone: phone,
      p_email: email,
      p_notes: notes
    }
  );

  button.disabled = false;
  button.textContent = 'Crear cliente';

  if (error) {
    console.error(error);

    const message = error.message || '';

    if (message.includes('INVALID_EMAIL')) {
      return toast('El email no es válido.');
    }

    return toast('No se pudo crear el cliente.');
  }

  const customer = Array.isArray(data)
    ? data[0]
    : data;

  toast('Cliente creado correctamente.');

  await openClients();

  if (customer?.id) {
    await openClient(customer.id);
  }
}
  async function issuePass(clientId){
    const code=$('#productSelect').value,expiry=$('#passExpiry').value||null;
    if(!confirm('¿Crear este bono para el cliente?'))return;
    const {error}=await db.rpc('admin_issue_customer_pass',{p_client_id:clientId,p_product_code:code,p_expires_at:expiry});
    if(error){console.error(error);return toast('No se pudo crear el bono.');}
    toast('Bono creado.');await openClients();await openClient(clientId);
  }

  async function adjustPass(passId,delta){
    const reason=prompt(`Motivo del ajuste de ${delta>0?'+':''}${delta} crédito:`);if(!reason)return;
    const {error}=await db.rpc('adjust_pass_balance',{p_pass_id:passId,p_delta:delta,p_reason:reason});
    if(error){console.error(error);return toast('No se pudo ajustar el saldo.');}
    toast('Saldo actualizado.');const id=selected.client_id;await openClients();await openClient(id);
  }

  async function showMovements(passId){
    const r=await db.from('pass_movements').select('*').eq('pass_id',passId).order('created_at',{ascending:false});
    if(r.error)return toast('No se cargaron los movimientos.');
    content.innerHTML=`<button id="moveBack" class="ghost">← Volver al cliente</button><h2>Movimientos del bono</h2>${(r.data||[]).map(m=>`<div class="card row"><div><strong>${esc(m.reason)}</strong><div class="muted">${new Date(m.created_at).toLocaleString('es-ES')} · ${esc(m.movement_type)}</div></div><div><strong>${Number(m.credits)>0?'+':''}${Number(m.credits)}</strong><div class="muted">Saldo ${Number(m.balance_after)}</div></div></div>`).join('')||'<div class="card muted">Sin movimientos.</div>'}`;
    $('#moveBack').onclick=()=>openClient(selected.client_id);
  }

  const timer=setInterval(()=>{if(state.profile){install();clearInterval(timer)}},250);
  window.openAdminClients=openClients;
  window.openAdminClient=openClient;
  window.openClientFromPreferences=(clientId)=>openClient(clientId);
})();

