(() => {
  'use strict';
  const isAdmin=()=>state?.profile?.role==='admin'&&state?.profile?.active===true;
  const $=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const companyFields=[['legal_name','Razón social'],['tax_id','CIF/NIF'],['registered_address','Domicilio fiscal'],['postal_code','Código postal'],['municipality','Municipio'],['province','Provincia'],['social_security_account','CCC Seguridad Social'],['workplace_name','Centro de trabajo'],['workplace_address','Dirección centro de trabajo']];
  const renderFields=data=>companyFields.map(([key,label])=>`<label style="display:block;margin:10px 0">${label}<input name="${key}" style="width:100%;box-sizing:border-box" value="${esc(data?.[key]||'')}" ${key==='legal_name'?'required':''}></label>`).join('');
  async function openCompany(){
    if(!isAdmin())return;
    content.innerHTML=`<main style="max-width:760px;margin:auto;padding:14px"><button id="legalBack" type="button" class="ghost">← Gestión de personal</button><h2>🏢 Datos fiscales de la Hípica</h2><p class="muted">Acceso administrativo. Los cambios quedan auditados.</p><form id="companyLegalForm">Cargando…</form></main>`;
    $('legalBack').onclick=()=>window.openStaffManagementMenu?.();
    const {data,error}=await db.rpc('admin_get_company_legal_details');
    if(error){console.error(error);$('companyLegalForm').textContent='No se pudo consultar la ficha de empresa.';return;}
    const form=$('companyLegalForm');if(!form)return;
    form.innerHTML=renderFields(data?.[0])+`<label style="display:block;margin:10px 0">Motivo del cambio *<textarea name="reason" required minlength="5" maxlength="1000" rows="2" style="width:100%;box-sizing:border-box"></textarea></label><button type="submit" class="primary">Guardar datos fiscales</button><p role="status" aria-live="polite"></p>`;
    form.onsubmit=async ev=>{
      ev.preventDefault();if(!isAdmin())return;
      const values=new FormData(form),params={};
      companyFields.forEach(([key])=>params['p_'+key]=String(values.get(key)||'').trim()||null);
      params.p_reason=String(values.get('reason')||'').trim();
      if(params.p_reason.length<5){form.querySelector('[role=status]').textContent='Indica el motivo del cambio.';return;}
      if(!confirm('¿Guardar los datos fiscales de la empresa?'))return;
      const button=form.querySelector('[type=submit]');button.disabled=true;
      const {error}=await db.rpc('admin_update_company_legal_details',params);
      if(error){console.error(error);form.querySelector('[role=status]').textContent='Error: '+error.message;button.disabled=false;return;}
      form.querySelector('[role=status]').textContent='Datos fiscales guardados y auditados.';button.disabled=false;
    };
  }
  async function openNAF(button){
    if(!isAdmin())return;
    const card=button.closest('.staff-management-card');if(!card)return;
    let box=card.querySelector('[data-legal-naf]');if(box){box.remove();return;}
    const staffId=button.dataset.legalStaff;
    box=document.createElement('section');box.dataset.legalNaf='';box.className='card';box.style.marginTop='12px';
    box.innerHTML='<h4>Identificación laboral protegida</h4><p>Cargando…</p>';card.appendChild(box);
    const {data,error}=await db.rpc('admin_get_staff_legal_identifier',{p_staff_user_id:staffId});
    if(!box.isConnected)return;
    if(error){console.error(error);box.textContent='No se pudo consultar el identificador.';return;}
    const current=data?.[0]?.social_security_number||'';
    box.innerHTML=`<form><label>NAF (Seguridad Social)<input name="naf" autocomplete="off" maxlength="30" value="${esc(current)}"></label><label>Motivo del cambio *<textarea name="reason" required minlength="5" maxlength="1000" rows="2"></textarea></label><button type="submit" class="primary">Guardar identificador</button><p role="status" aria-live="polite"></p></form><p class="muted">Dato personal restringido. No se incluirá en exportaciones ordinarias.</p>`;
    const form=box.querySelector('form');
    form.onsubmit=async ev=>{
      ev.preventDefault();const values=new FormData(form),reason=String(values.get('reason')||'').trim();
      if(reason.length<5){form.querySelector('[role=status]').textContent='Motivo insuficiente.';return;}
      if(!confirm('¿Guardar el identificador laboral de este trabajador?'))return;
      const save=form.querySelector('[type=submit]');save.disabled=true;
      const {error}=await db.rpc('admin_update_staff_legal_identifier',{p_staff_user_id:staffId,p_social_security_number:String(values.get('naf')||'').trim()||null,p_reason:reason});
      if(error){console.error(error);form.querySelector('[role=status]').textContent='Error: '+error.message;}else{form.querySelector('[role=status]').textContent='Identificador guardado con auditoría.';}
      save.disabled=false;
    };
  }
  function attach(){
    if(!isAdmin())return;
    document.querySelectorAll('#staffManagementList .staff-management-card').forEach(card=>{
      const edit=card.querySelector('[data-edit-staff]');if(!edit||card.querySelector('[data-legal-staff]'))return;
      const button=document.createElement('button');button.type='button';button.className='secondary';button.textContent='🔒 Identificación laboral';button.dataset.legalStaff=edit.dataset.editStaff;button.onclick=()=>openNAF(button);card.appendChild(button);
    });
  }
  let scheduled=false;
  const observer=new MutationObserver(()=>{if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;attach();});});
  observer.observe(content,{childList:true,subtree:true});attach();
  window.openAdminCompanyLegalDetails=openCompany;
})();
