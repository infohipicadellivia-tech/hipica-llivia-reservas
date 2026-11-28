(() => {
  const isCustomer=()=>state.profile?.role==='customer';
  let client=null;

 function installProfileNav(){
  if(!isCustomer() || document.querySelector('[data-view="profile"]')) return;

  const nav=document.querySelector('.bottom-nav');
  if(!nav) return;

  const b=document.createElement('button');
  b.type='button';
  b.dataset.view='profile';
  b.innerHTML='<span class="nav-icon">👤</span><span>Perfil</span>';
  b.onclick=()=>setView('profile');

  nav.appendChild(b);

  nav.style.setProperty(
    '--nav-items',
    nav.querySelectorAll('button').length
  );
}

  async function loadClient(){
    const r=await db.from('customers').select('*').eq('auth_user_id',state.user.id).single();
    if(r.error)throw r.error;client=r.data;
  }

  async function renderProfile(){
    content.**nerHTML=`
  <h2>Mi perfil</h2>

 **section class="card">
    <h3>Dat** de contacto</h3>

    <label>
  **  Nombre y apellidos *
      <inp** id="cpName" value="${esc(client.**ll_name||'')}">
    </label>

   **label>
      Teléfono *
      <in**t
        id="cpContactPhone"
   **   type="tel"
        value="${es**client.phone||'')}"
      >
    <**abel>

    <label>
      Email
  **  <input
        id="cpContactEma**"
        type="email"
        va**e="${esc(client.email||'')}"
    **>
    </label>

    <button id="c**aveData" class="secondary" type="**tton">
      Guardar datos
    </**tton>
  </section>

  <div class=**otice">
    Estas preferencias se**tilizan únicamente para comunicac**nes
    relacionadas con tus rese**as y bonos.
  </div>

  <section **ass="card">
    <h3>Cómo quiero r**ibir avisos</h3>

    <label>
   ** <input
        id="cpWhatsapp"
 **     type="checkbox"
        styl**"width:auto"
        ${client.boo**ng_whatsapp_enabled?'checked':''}**     >
      WhatsApp
    </label**
    <label>
      <input
       **d="cpEmail"
        type="checkbo**
        style="width:auto"
     ** ${client.booking_email_enabled?'**ecked':''}
        ${client.email**':'disabled'}
      >
      Email**{client.email?'':'(no tienes emai**informado)'}
    </label>

    <l**el>
      <input
        id="cpPh**e"
        type="checkbox"
      **style="width:auto"
        ${clie**.booking_phone_enabled?'checked':**}
      >
      Teléfono
    </la**l>

    <label>
      Canal prefe**do
      <select id="cpPreferred"**        <option value="whatsapp">**atsApp</option>
        <option v**ue="email">Email</option>
       **option value="phone">Teléfono</op**on>
      </select>
    </label>
**   <button id="cpSave" class="pri**ry" type="button">
      Guardar **eferencias
    </button>
  </sect**n>

  <section class="card">
    <h3>Mi cuenta</h3>

    <p class="muted">
      Si eliminas tu cuenta, dejarás de poder acceder a la web de cliente.
      La Hípica conservará la información necesaria de tus reservas,
      bonos y actividades.
    </p>

    <button
      id="cpDeleteAccount"
      class="danger"
      type="button"
    >
      Eliminar mi cuenta
    </button>
  </section>
`;
    $('#cpPreferred').value=client.preferred_contact_channel||'whatsapp';
    $('#cpSave').onclick=save;$('#cpSaveData').onclick=saveContactData;
    
  }

  async function saveContactData(){
    const name=$('#cpName').value.trim(),phone=$('#cpContactPhone').value.trim(),email=$('#cpContactEmail').value.trim()||null;
    if(!name)return toast('Indica tu nombre.');
    if(phone.replace(/\D/g,'').length<9)return toast('Indica un teléfono válido.');
    const btn=$('#cpSaveData');btn.disabled=true;btn.textContent='Guardando…';
    const {error}=await db.rpc('customer_update_profile',{p_full_name:name,p_phone:phone,p_email:email});
    btn.disabled=false;btn.textContent='Guardar datos';
    if(error){console.error(error);return toast((error.message||'').includes('INVALID_EMAIL')?'El email no es válido.':'No se pudieron guardar los datos.');}
    if(state.profile){state.profile.full_name=name;state.profile.phone=phone;}
    toast('Datos de contacto actualizados.');await renderProfile();
  }

  async function save(){
    const w=$('#cpWhatsapp').checked,e=$('#cpEmail').checked,p=$('#cpPhone').checked,preferred=$('#cpPreferred').value;
    if(!w&&!e&&!p)return toast('Debes mantener al menos un canal habilitado.');
    if((preferred==='whatsapp'&&!w)||(preferred==='email'&&!e)||(preferred==='phone'&&!p))return toast('El canal preferido debe estar habilitado.');
    const btn=$('#cpSave');btn.disabled=true;btn.textContent='Guardando…';
    const {error}=await db.rpc('customer_update_contact_preferences',{p_whatsapp:w,p_email:e,p_phone:p,p_preferred:preferred});
    btn.disabled=false;btn.textContent='Guardar preferencias';
    if(error){console.error(error);return toast((error.message||'').includes('EMAIL_REQUIRED')?'Necesitas informar un email antes de activar ese canal.':'No se pudieron guardar las preferencias.');}
    toast('Preferencias actualizadas.');await renderProfile();
  }

  const oldSetView=setView;
  setView=function(v){
    if(v==='profile'&&isCustomer()){
      state.view='profile';
      document.querySelectorAll('.bottom-nav button').forEach(x=>x.classList.toggle('active',x.dataset.view==='profile'));
      $('#pageTitle').textContent='Mi perfil';
      renderProfile();return;
    }
    return oldSetView(v);
  };

  const timer=setInterval(()=>{if(state?.profile){installProfileNav();clearInterval(timer)}},150);
})();

