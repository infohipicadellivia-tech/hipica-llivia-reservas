(() => {
  let clients=[],selected=null;
  const isStaff=()=>!!state?.profile?.active&&['staff','admin'].includes(state.profile.role);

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


      <label>Buscar por nombre, teléfono o email<input id="clSearch" value="${esc(filter)}" placeholder="Ej. Maria o 600123123"></label>
      <div id="clRows">${rows.map(c=>`<button class="service-card" data-client="${c.client_id}" type="button"><div class="row"><div><h3>${esc(c.full_name)}</h3><div class="muted">${esc(c.phone||'Sin teléfono')}${c.email?' · '+esc(c.email):''}</div><div class="muted">
  ${c.auth_user_id ? '🌐 Usuario web: Sí' : 'Usuario web: No'}
</div></div><div style="text-align:right"><strong>${Number(c.visible_credit_total||0)} créditos</strong><div class="muted">${c.active_pass_count} bono(s)</div></div></div></button>`).join('')||'<div class="card muted">No hay clientes.</div>'}</div>`;
    $('#clBack').onclick=()=>setView('admin');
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
        ${isStaff()?'<button id="linkHorseOwner" class="secondary" type="button" style="width:100%;min-height:48px;padding:11px 14px;border:1px solid #dce8e2;border-radius:12px;background:#eef6f1;color:#245844;text-align:left;display:flex;align-items:center;gap:10px;font-size:13px;font-weight:700;line-height:1.35;box-shadow:none"><span aria-hidden="true" style="font-size:18px">🔗</span><span>Vincular propietario de pupilaje</span><span aria-hidden="true" style="margin-left:auto;color:#648675">›</span></button>':''}
        <button
  id="clientConsents"
  class="secondary service-card"
  type="button"
>
  <strong>
    📄 Consentimientos
  </strong>

  <div class="muted">
    Participantes, autorizaciones y documentos firmados
  </div>
</button>
      </div>
      ${selected.auth_user_id ? `
  <button id="deleteWebAccess" class="secondary service-card" type="button">
    <strong>🌐 Usuario web: Sí</strong>
    <div class="muted">Eliminar acceso a la web de cliente</div>
  </button>
` : `
  <div class="service-card">
    <strong>🌐 Usuario web: No</strong>
    <div class="muted">Este cliente no tiene cuenta para acceder a la web.</div>
    <button id="inviteWebUser" class="secondary" type="button" style="width:auto;max-width:100%;margin-top:10px;padding:9px 13px;border-radius:11px;background:#eef6f1;color:#245844;border:1px solid #dce8e2;font-size:13px;font-weight:700">📧 Enviar invitación web</button>
  </div>
`}
      <div class="grid"><div class="card"><div class="metric">${Number(selected.visible_credit_total||0)}</div><strong>Créditos disponibles</strong></div><div class="card"><div class="metric">${selected.booking_count||0}</div><strong>Reservas</strong></div></div>
      <h2>Bonos</h2>
      <div class="card"><label>Crear bono<select id="productSelect">${(products.data||[]).map(p=>`<option value="${p.code}">${esc(p.name)} · ${p.price} €</option>`).join('')}</select></label><label>Caducidad opcional<input id="passExpiry" type="date"></label><button id="issuePass" class="primary" type="button">Crear bono</button></div>
      ${(passes.data||[]).map(p=>`<article class="card"><div class="row"><div><h3>${esc(p.name)}</h3><div class="muted">${p.purchase_price!=null?Number(p.purchase_price)+' € · ':''}${esc(p.status)}</div></div><div class="metric">${Number(p.remaining_credits)}</div></div><div class="muted">de ${Number(p.initial_credits)} créditos${p.expires_at?' · caduca '+new Date(p.expires_at+'T12:00:00').toLocaleDateString('es-ES'):''}</div><div class="admin-actions"><button class="secondary" data-adjust="${p.id}" data-delta="1" type="button">+1 crédito</button><button class="ghost" data-adjust="${p.id}" data-delta="-1" type="button">-1 crédito</button><button class="ghost" data-moves="${p.id}" type="button">Movimientos</button></div></article>`).join('')||'<div class="card muted">Sin bonos.</div>'}
      <h2>Últimas reservas</h2>${(bookings.data||[]).map(b=>`<article class="card"><div class="row"><div><strong>${esc(b.service_name)}</strong><div class="muted">${formatDate(b.starts_at)} · ${formatHour(b.starts_at)} · ${b.participant_count||1} persona(s)</div></div><span class="status ${esc(b.status)}">${esc(b.status)}</span></div>${b.booking_id?`<button class="secondary" type="button" data-client-booking-detail="${esc(b.booking_id)}" style="margin-top:10px">Ver detalle</button>`:''}</article>`).join('')||'<div class="card muted">Sin reservas.</div>'}`;

    // El detalle administrativo existente vuelve a esta ficha, no al calendario.
    content.querySelectorAll('[data-client-booking-detail]').forEach(button=>{
      button.onclick=()=>{
        if(!isStaff())return;
        if(typeof window.openBookingDetailFromClientHistory!=='function')return toast('No se ha cargado el detalle de reservas.');
        window.openBookingDetailFromClientHistory(button.dataset.clientBookingDetail,id);
      };
    });
    $('#clientBack').onclick=()=>renderList();
    $('#editClient').onclick=()=>window.openAdminCustomerEditor?window.openAdminCustomerEditor(id):toast('No se ha cargado el módulo de edición de clientes.');
    $('#contactPrefs').onclick=()=>window.openCustomerContactPreferences?window.openCustomerContactPreferences(id):toast('No se ha cargado Preferencias de contacto.');
    $('#clientFiles').onclick=()=>window.openCustomerFiles?window.openCustomerFiles(id):toast('No se ha cargado el módulo de archivos. Revisa index.html.');
    $('#clientHorses').onclick=()=>window.openCustomerHorses?window.openCustomerHorses(id):toast('No se ha cargado el módulo de Caballos. Revisa index.html.');
    if(isStaff()) $('#linkHorseOwner').onclick=()=>openOwnerLink(id);
    $('#clientConsents').onclick = () =>
  window.openCustomerConsents
    ? window.openCustomerConsents(id)
    : toast(
        'No se ha cargado el módulo de Consentimientos. Revisa index.html.'
      );
    if (!selected.auth_user_id) {
    const inviteButton=$('#inviteWebUser');
    if(inviteButton) inviteButton.onclick=()=>inviteWebUser(id,inviteButton);
  }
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


  // Invitación controlada: el correo procede de la ficha existente.
  // No se envían invitaciones al abrir la ficha ni durante las pruebas visuales.
  async function inviteWebUser(clientId,button){
    if(!isStaff())return toast('No tienes permisos para enviar invitaciones.');
    const customer=clients.find(c=>c.client_id===clientId);
    if(!customer)return toast('No se encontró la ficha del cliente.');
    if(customer.auth_user_id)return toast('Este cliente ya tiene usuario web.');
    const email=String(customer.email||'').trim();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return toast('Revisa primero el email de la ficha del cliente.');
    if(!confirm(`¿Enviar una invitación web a ${customer.full_name}\n\nCorreo: ${email}?\n\nLa operación puede crear su usuario en Supabase Auth y enviar un email real. Comprueba que el cliente espera recibirla.`))return;
    button.disabled=true;
    const previous=button.textContent;
    button.textContent='Enviando invitación…';
    try{
      const {data,error}=await db.functions.invoke('invite-customer-web-user',{
        body:{customer_id:clientId}
      });
      if(error||!data?.ok){
        let detail=data?.error||error?.message||'Error desconocido';
        try{const body=await error?.context?.json();detail=body?.error||body?.message||detail;}catch{}
        console.error('Invitación web no completada:',error,data);
        if(['LINK_REQUIRES_REVIEW','INVITATION_FAILED'].includes(detail)){
          alert('La invitación puede haberse enviado o creado una cuenta. No la reenvíes. Revisa Supabase Authentication antes de continuar.');
        }else{
          toast('No se pudo completar la invitación: '+detail);
        }
        return;
      }
      toast('Invitación procesada. Comprueba el correo con el cliente.');
      // Actualizar la ficha desde el origen para reflejar auth_user_id.
      await openClients();
      await openClient(clientId);
    }catch(err){
      console.error('Error inesperado al invitar:',err);
      alert('No se ha podido confirmar el resultado del envío. Revisa Authentication antes de reintentar.');
    }finally{
      if(button.isConnected){button.disabled=false;button.textContent=previous;}
    }
  }

  // Vinculación supervisada: nunca se asocia un propietario por nombre automáticamente.
  async function openOwnerLink(clientId){
    if(!isStaff())return toast('Solo Staff y Administración activos pueden vincular propietarios.');
    const customer=clients.find(c=>c.client_id===clientId);
    if(!customer)return toast('No se ha encontrado el cliente.');

    content.innerHTML='<div class="card muted">Cargando propietarios pendientes…</div>';
    const [ownersRes,ownershipRes,horsesRes]=await Promise.all([
      db.rpc('staff_get_horse_owner_names'),
      db.from('horse_ownership').select('horse_id,owner_code,ownership_type'),
      db.from('horse_admin_summary').select('horse_id,name,client_id')
    ]);
    const failed=[ownersRes,ownershipRes,horsesRes].find(r=>r.error);
    if(failed){console.error('Error consultando vinculaciones:',failed.error);return toast('No se pudieron consultar los propietarios pendientes.');}
    const owners=(ownersRes.data||[]).filter(o=>o.owner_code!=='HIPICA'&&!o.customer_id);
    const ownership=ownershipRes.data||[];
    const horses=new Map((horsesRes.data||[]).map(h=>[h.horse_id,h]));
    const available=owners.map(o=>({
      ...o,
      horses:ownership.filter(x=>x.owner_code===o.owner_code&&x.ownership_type==='private')
        .map(x=>horses.get(x.horse_id)).filter(Boolean)
    })).filter(o=>o.horses.length);
    content.innerHTML=`<button id="ownerLinkBack" class="ghost" type="button">← Volver al cliente</button>
      <h2>🔗 Vincular propietario de pupilaje</h2>
      <section class="card"><strong>Cliente:</strong> ${esc(customer.full_name)}
      <p class="muted">Comprueba la identidad antes de vincular. Esta operación asociará todos los caballos particulares del propietario seleccionado.</p>
      <label>Propietario importado<select id="ownerLinkSelect"><option value="">Selecciona un propietario</option>${available.map(o=>`<option value="${esc(o.owner_code)}">${esc(o.owner_code)} · ${esc(o.full_name)}</option>`).join('')}</select></label>
      ${!customer.auth_user_id?'<p class="notice">Este cliente no tiene acceso web. Puedes consultar propietarios, pero no confirmar la vinculación.</p>':''}
      <div id="ownerLinkPreview" class="notice" aria-live="polite">Selecciona un propietario para revisar sus caballos.</div>
      <button id="ownerLinkConfirm" class="primary" type="button" disabled>Confirmar vinculación</button></section>`;
    $('#ownerLinkBack').onclick=()=>openClient(clientId);
    const selector=$('#ownerLinkSelect'),preview=$('#ownerLinkPreview'),confirmButton=$('#ownerLinkConfirm');
    selector.onchange=()=>{
      const owner=available.find(o=>o.owner_code===selector.value);
      confirmButton.disabled=!owner||!customer.auth_user_id;
      if(!owner){preview.textContent='Selecciona un propietario para revisar sus caballos.';return;}
      preview.innerHTML=`<strong>${esc(owner.full_name)} (${esc(owner.owner_code)})</strong><p>Caballos particulares:</p><ul>${owner.horses.map(h=>`<li>${esc(h.name)}${h.client_id?' · Ya asociado a un cliente':''}</li>`).join('')}</ul>`;
    };
    confirmButton.onclick=async()=>{
      if(!customer.auth_user_id)return toast('No se puede confirmar sin acceso web.');
      const owner=available.find(o=>o.owner_code===selector.value);
      if(!owner)return;
      if(!confirm(`¿Confirmas que ${customer.full_name} corresponde a ${owner.full_name} (${owner.owner_code}) y autorizas vincular sus ${owner.horses.length} caballo(s)?`))return;
      confirmButton.disabled=true;confirmButton.textContent='Vinculando…';
      try{
        const {data,error}=await db.rpc('admin_link_horse_owner',{p_owner_code:owner.owner_code,p_customer_id:clientId});
        if(error)throw error;
        toast(`${Number(data)||owner.horses.length} caballo(s) vinculados correctamente.`);
        await openClient(clientId);
      }catch(error){
        console.error('Error vinculando propietario:',error);
        toast('No se pudo vincular el propietario. Revisa si ya está asociado a otra ficha.');
        confirmButton.disabled=false;confirmButton.textContent='Confirmar vinculación';
      }
    };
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
