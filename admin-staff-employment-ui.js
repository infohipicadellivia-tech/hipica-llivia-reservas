(() => {
  'use strict';
  // Complemento de Datos laborales para admin-staff-management.js.
  // No modifica la gestión existente de empleados, vacaciones o invitaciones.
  const isAdmin = () => state?.profile?.role === 'admin' && state?.profile?.active === true;
  const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const d = x => x ? new Date(String(x).slice(0,10)+'T12:00:00').toLocaleDateString('es-ES') : 'Abierto';
  const $ = (root, sel) => root.querySelector(sel);
  const text = x => String(x ?? '').trim();
  const style = document.createElement('style');
  style.textContent = '.employment-box{border:1px solid #d7e5dc;background:#f8fbf9;border-radius:12px;padding:14px;margin-top:12px}.employment-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.employment-grid label{display:block;font-size:13px}.employment-grid input,.employment-grid select{width:100%;box-sizing:border-box}.employment-box button{width:auto;margin:8px 8px 0 0}.employment-contract{background:white;border:1px solid #e2ebe5;border-radius:10px;padding:12px;margin:10px 0}.employment-note{font-size:12px;color:#62776b}@media(max-width:600px){.employment-grid{grid-template-columns:1fr}}';
  document.head.appendChild(style);

  const fields = (record, editing) => `
    <div class="employment-grid">
      ${editing ? '' : `<label>Inicio del contrato *<input name="start" type="date" required></label>`}
      ${editing ? `<label>Finalización (vacío si continúa)<input name="end" type="date" value="${esc(record.employment_end_date || '')}"></label>` : ''}
      <label>Tipo de contrato<input name="type" maxlength="100" value="${esc(record.contract_type || '')}" placeholder="Ej. Indefinido"></label>
      <label>Horas semanales<input name="hours" type="number" min="0" max="168" step="0.01" value="${esc(record.weekly_hours ?? '')}"></label>
      <label>Categoría profesional<input name="category" maxlength="150" value="${esc(record.professional_category || '')}"></label>
      <label>Convenio aplicable<input name="agreement" maxlength="200" value="${esc(record.collective_agreement || '')}"></label>
      <label>Centro de trabajo<input name="workplace" maxlength="200" value="${esc(record.workplace_name || 'Hípica de Llívia')}"></label>
      ${editing ? '' : `<label>Tipo de documento<select name="docType"><option value="">Sin informar</option><option>DNI</option><option>NIE</option><option value="PASSPORT">Pasaporte</option></select></label><label>Número de documento<input name="docNumber" maxlength="30" autocomplete="off"></label>`}
    </div>
    <label>Motivo administrativo *<textarea name="reason" minlength="5" maxlength="1000" required rows="2" style="width:100%;box-sizing:border-box"></textarea></label>
    <button class="primary" type="submit">${editing ? 'Guardar modificación / finalización' : 'Crear contrato'}</button>
    <button class="ghost" type="button" data-close-form>Cancelar</button>
    <p class="employment-note">Los cambios se auditan. Finalizar un contrato no desactiva automáticamente el acceso del trabajador.</p>
    <p role="status" aria-live="polite" data-form-status></p>`;

  function parseForm(form, editing) {
    const fd = new FormData(form);
    const reason = text(fd.get('reason'));
    const hoursRaw = text(fd.get('hours'));
    const hours = hoursRaw === '' ? null : Number(hoursRaw);
    if (reason.length < 5 || reason.length > 1000) throw new Error('Indica un motivo de 5 a 1000 caracteres.');
    if (hours !== null && (!Number.isFinite(hours) || hours < 0 || hours > 168 || Math.round(hours * 100) !== hours * 100)) throw new Error('Horas semanales no válidas.');
    return {reason, hours, type:text(fd.get('type')) || null, category:text(fd.get('category')) || null,
      agreement:text(fd.get('agreement')) || null, workplace:text(fd.get('workplace')) || 'Hípica de Llívia',
      start:editing ? null : text(fd.get('start')), end:editing ? text(fd.get('end')) || null : null,
      docType:editing ? null : text(fd.get('docType')) || null,
      docNumber:editing ? null : text(fd.get('docNumber')) || null};
  }
  async function loadContracts(box, staffId) {
    const area = $(box, '[data-employment-list]');
    area.textContent = 'Consultando contratos…';
    const {data,error} = await db.rpc('admin_get_staff_employment', {p_staff_user_id:staffId});
    if (!box.isConnected || box.dataset.staffId !== staffId) return;
    if (error) {console.error(error);area.textContent = 'No se pudieron consultar los contratos.';return;}
    const rows = data || [];
    area.innerHTML = rows.length ? rows.map((r,i) => `<article class="employment-contract">
      <strong>Contrato ${i+1}</strong> · ${esc(d(r.employment_start_date))} a ${esc(d(r.employment_end_date))}
      <p>Tipo: ${esc(r.contract_type || 'No informado')} · Jornada: ${esc(r.weekly_hours ?? 'No informada')} h/semana</p>
      <p>Categoría: ${esc(r.professional_category || 'No informada')}<br>Convenio: ${esc(r.collective_agreement || 'No informado')}<br>Centro: ${esc(r.workplace_name || 'No informado')}</p>
      <button type="button" class="secondary" data-edit-contract="${esc(r.id)}">✏️ Modificar / finalizar</button>
      <div data-contract-editor></div>
    </article>`).join('') : '<p class="muted">No hay contratos laborales registrados.</p>';
    area.querySelectorAll('[data-edit-contract]').forEach(button => button.onclick = () => {
      const r = rows.find(item => item.id === button.dataset.editContract);
      const editor = $(button.closest('.employment-contract'), '[data-contract-editor]');
      if (!editor || !r) return;
      if (editor.childElementCount) {editor.replaceChildren();return;}
      editor.innerHTML = `<form class="employment-box">${fields(r,true)}</form>`;
      const form = $(editor,'form');
      $(form,'[data-close-form]').onclick = () => editor.replaceChildren();
      form.onsubmit = async ev => {
        ev.preventDefault();
        const status = $(form,'[data-form-status]');
        try {
          const x = parseForm(form,true);
          if (x.end && x.end < r.employment_start_date) throw new Error('La fecha de finalización es anterior al inicio.');
          if (!confirm('¿Guardar la modificación contractual con auditoría?')) return;
          const save = $(form,'[type=submit]');save.disabled=true;
          const {error} = await db.rpc('admin_update_staff_employment', {
            p_employment_id:r.id,p_end_date:x.end,p_contract_type:x.type,p_weekly_hours:x.hours,
            p_professional_category:x.category,p_collective_agreement:x.agreement,
            p_workplace_name:x.workplace,p_reason:x.reason
          });
          if (error) throw error;
          await loadContracts(box,staffId);
        } catch (err) {console.error(err);status.textContent=err.message || 'No se pudo guardar.';const save=$(form,'[type=submit]');if(save)save.disabled=false;}
      };
    });
  }
  async function openEmployment(button) {
    if (!isAdmin()) return;
    const card = button.closest('.staff-management-card');
    if (!card) return;
    let box = $(card,'[data-employment-box]');
    if (box) {box.remove();return;}
    const staffId = button.dataset.employmentStaff;
    box = document.createElement('section');box.className='employment-box';box.dataset.employmentBox='';box.dataset.staffId=staffId;
    box.innerHTML='<h4>📋 Datos laborales y contratos</h4><p class="employment-note">Solo administración. No introducir documentos reales hasta validar privacidad y controles de acceso.</p><button type="button" class="secondary" data-new-contract>➕ Nuevo contrato</button><div data-new-editor></div><div data-employment-list></div>';
    card.appendChild(box);
    $(box,'[data-new-contract]').onclick = () => {
      const editor = $(box,'[data-new-editor]');
      if (editor.childElementCount) {editor.replaceChildren();return;}
      editor.innerHTML=`<form class="employment-box">${fields({},false)}</form>`;
      const form=$(editor,'form');
      $(form,'[data-close-form]').onclick=()=>editor.replaceChildren();
      form.onsubmit=async ev=>{
        ev.preventDefault();
        const status=$(form,'[data-form-status]');
        try {
          const x=parseForm(form,false);
          if (!x.start) throw new Error('Indica la fecha de inicio.');
          if (!confirm('¿Crear el contrato laboral y registrar la auditoría?')) return;
          const save=$(form,'[type=submit]');save.disabled=true;
          const {error}=await db.rpc('admin_create_staff_employment',{
            p_staff_user_id:staffId,p_start_date:x.start,p_contract_type:x.type,
            p_weekly_hours:x.hours,p_professional_category:x.category,
            p_collective_agreement:x.agreement,p_workplace_name:x.workplace,
            p_document_type:x.docType,p_document_number:x.docNumber,p_reason:x.reason
          });
          if (error) throw error;
          editor.replaceChildren();await loadContracts(box,staffId);
        } catch(err) {console.error(err);status.textContent=err.message||'No se pudo crear.';const save=$(form,'[type=submit]');if(save)save.disabled=false;}
      };
    };
    await loadContracts(box,staffId);
  }
  function attach() {
    if (!isAdmin()) return;
    const list = document.getElementById('staffManagementList');
    if (!list) return;
    list.querySelectorAll('.staff-management-card').forEach(card => {
      const existing = $(card,'[data-edit-staff]');
      if (!existing || $(card,'[data-employment-staff]')) return;
      const button=document.createElement('button');button.type='button';button.className='secondary';
      button.textContent='📋 Datos laborales';button.dataset.employmentStaff=existing.dataset.editStaff;
      button.style.marginTop='10px';
      button.onclick=()=>openEmployment(button);
      card.appendChild(button);
    });
  }
  let scheduled=false;
  const observer=new MutationObserver(()=>{
    if(scheduled)return;
    scheduled=true;
    requestAnimationFrame(()=>{scheduled=false;attach();});
  });
  observer.observe(content,{childList:true,subtree:true});
  attach();
})();
