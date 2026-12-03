(() => {
  'use strict';
  const MENU_ID='openStaffManagementMenu';
  const MODULES=[
    {id:'openStaffTimeControl',label:'🕒 Mi control horario',adminOnly:false,action:'openStaffTimeControl'},
    {id:'openAdminStaffAbsences',label:'🏖️ Solicitudes del personal',adminOnly:true,action:'openAdminStaffAbsences'},
    {id:'openStaffManagement',label:'👥 Trabajadores',adminOnly:true,action:'openStaffEmployees'},
    {id:'openAdminStaffTimeCorrections',label:'✏️ Corrección administrativa de jornadas',adminOnly:true,action:'openAdminStaffTimeCorrections'},
    {id:'openAdminStaffInspectionReport',label:'📄 Informe para Inspección de Trabajo',adminOnly:true,action:'openAdminStaffInspectionReport'},
    {id:'openAdminCompanyLegalDetails',label:'🏢 Datos fiscales de la empresa',adminOnly:true,action:'openAdminCompanyLegalDetails'}
  ];
  let menuOpen=false,scheduled=false;
  const allowed=()=>state?.profile?.active===true&&['staff','admin'].includes(state.profile.role);
  const isAdmin=()=>allowed()&&state.profile.role==='admin';
  function openMenu(){
    if(!allowed())return;
    menuOpen=true;window.staffManagementMenuActive=true;
    const grid=document.getElementById('adminDashboardGrid');if(grid)grid.style.display='none';
    const options=MODULES.filter(x=>!x.adminOnly||isAdmin());
    content.innerHTML=`<button id="staffMenuBack" class="ghost" type="button">← Volver a Gestión</button>
      <section class="staff-menu-heading"><h2>👥 Gestión de personal</h2><p>Control horario, solicitudes y gestión de trabajadores.</p></section>
      <div class="staff-management-options">${options.map(x=>`<button type="button" class="secondary" data-staff-module="${x.id}">${x.label}</button>`).join('')}</div>`;
    if(!document.getElementById('staffManagementMenuStyles')){
      const s=document.createElement('style');s.id='staffManagementMenuStyles';
      s.textContent=`.staff-menu-heading{padding:16px 4px;margin-bottom:12px}.staff-menu-heading h2{margin:0 0 8px;color:#24513f}.staff-menu-heading p{margin:0;color:#667b70;font-size:14px}.staff-management-options{display:grid;gap:10px;margin-top:18px}.staff-management-options button{width:100%;padding:13px 16px;border-radius:10px;border:1px solid #d7e5dc;background:#fff;color:#24513f;font-size:15px;font-weight:600;text-align:left;box-shadow:none;display:flex;align-items:center;justify-content:space-between}.staff-management-options button::after{content:'›';font-size:22px;font-weight:400;color:#789989}.staff-management-options button:hover{background:#f1f7f3;border-color:#a7c8b4}`;
      document.head.appendChild(s);
    }
    document.getElementById('staffMenuBack').onclick=()=>{menuOpen=false;window.staffManagementMenuActive=false;setView('admin');};
    content.querySelectorAll('[data-staff-module]').forEach(b=>b.onclick=()=>{
      const item=MODULES.find(x=>x.id===b.dataset.staffModule);
      if(!item||(item.adminOnly&&!isAdmin()))return;
      const action=window[item.action];
      if(typeof action!=='function'){alert('El módulo no está disponible. Comprueba que se haya cargado su archivo JavaScript.');return;}
      menuOpen=false;window.staffManagementMenuActive=true;
      try{const result=action();if(result?.catch)result.catch(err=>{console.error(err);alert('No se pudo abrir el módulo.');});}
      catch(err){console.error(err);alert('No se pudo abrir el módulo.');}
    });
  }
  function installMenu(){
    if(!allowed()||state.view!=='admin'||menuOpen)return;
    const management=document.getElementById('adminManagement');if(!management)return;
    const old=document.getElementById(MENU_ID);
    if(!isAdmin()){
      if(old)old.remove();const time=document.getElementById('openStaffTimeControl');if(time)time.style.display='';
      MODULES.filter(x=>x.adminOnly).forEach(x=>{const b=document.getElementById(x.id);if(b)b.style.display='none';});return;
    }
    if(!old){const b=document.createElement('button');b.id=MENU_ID;b.type='button';b.className='secondary';b.textContent='👥 Gestión de personal';b.onclick=openMenu;management.appendChild(b);}
    MODULES.forEach(x=>{const b=document.getElementById(x.id);if(b)b.style.display='none';});
  }
  window.openStaffManagementMenu=openMenu;
  const observer=new MutationObserver(()=>{if(scheduled||menuOpen)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;installMenu();});});
  observer.observe(content,{childList:true,subtree:true});
  const timer=setInterval(()=>{if(!state?.profile)return;clearInterval(timer);installMenu();},250);
})();
