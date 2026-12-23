(() => {
  'use strict';
  const isCustomer = () => state.profile?.role === 'customer';
  const sexLabel = {mare:'Yegua',stallion:'Caballo',gelding:'Castrado',unknown:'Sin especificar'};
  const healthLabel = {vaccine:'Vacuna',deworming:'Desparasitación',farrier:'Herrador',dentist:'Dentista',veterinary:'Veterinario',medication:'Medicación',other:'Otro'};
  const docLabel = {photo:'Foto',passport:'Pasaporte',vaccine:'Vacunación',veterinary_report:'Informe veterinario',insurance:'Seguro',authorization:'Autorización',other:'Otro'};
  const safe = value => esc(String(value ?? ''));
  const present = value => value !== null && value !== undefined && String(value).trim() !== '';
  const dateLabel = value => {
    if (!value) return 'No indicada';
    const date = new Date(`${value}T12:00:00`);
    return Number.isNaN(date.getTime()) ? 'No indicada' : date.toLocaleDateString('es-ES');
  };
  const money = value => Number(value).toLocaleString('es-ES',{style:'currency',currency:'EUR'});
  const line = (label, value) => `<p><strong>${safe(label)}:</strong> ${safe(value)}</p>`;
  let horses = [];
  let renderId = 0;

  async function install() {
    if (!isCustomer() || document.querySelector('[data-view="my-horse"]')) return;
    const {data,error} = await db.from('my_horses').select('*').order('name');
    if (error) { console.error(error); return; }
    horses = data || [];
    if (!horses.length) return;
    const nav = document.querySelector('.bottom-nav');
    if (!nav) return;
    const button = document.createElement('button');
    button.type='button'; button.dataset.view='my-horse';
    button.innerHTML='<span class="nav-icon">🐴</span><span>Mi caballo</span>';
    button.onclick=()=>setView('my-horse');
    const profile=nav.querySelector('[data-view="profile"]');
    profile ? nav.insertBefore(button,profile) : nav.appendChild(button);
    nav.style.gridTemplateColumns=`repeat(${nav.querySelectorAll('button').length},1fr)`;
  }

  async function renderMyHorse() {
    const id = ++renderId;
    content.innerHTML='<div class="card muted">Cargando…</div>';
    const {data,error}=await db.from('my_horses').select('*').order('name');
    if (id!==renderId || state.view!=='my-horse') return;
    if (error) {console.error(error); content.innerHTML='<div class="card error">No se pudo cargar Mi caballo.</div>';return;}
    horses=data||[];
    if (!horses.length) {content.innerHTML='<div class="card muted">No tienes ningún caballo asociado.</div>';return;}
    if (horses.length===1) return renderHorse(horses[0]);
    content.innerHTML=`<h2>🐴 Mis caballos</h2>${horses.map(h=>`<button class="service-card" data-my-horse="${safe(h.horse_id)}" type="button"><h3>${safe(h.name)}</h3><div class="muted">${safe(sexLabel[h.sex]||h.sex||'Sin especificar')}${h.breed?' · '+safe(h.breed):''}${h.coat?' · '+safe(h.coat):''}</div></button>`).join('')}`;
    content.querySelectorAll('[data-my-horse]').forEach(button=>button.onclick=()=>renderHorse(horses.find(h=>h.horse_id===button.dataset.myHorse)));
  }

  async function renderHorse(h) {
    if (!h) return;
    const id=++renderId;
    content.innerHTML='<div class="card muted">Cargando ficha…</div>';
    const [health,docs,ownership,regular]=await Promise.all([
      db.from('my_horse_health').select('*').eq('horse_id',h.horse_id).order('event_date',{ascending:false}),
      db.from('my_horse_documents').select('*').eq('horse_id',h.horse_id).order('created_at',{ascending:false}),
      db.rpc('customer_get_my_horse_ownership',{p_horse_id:h.horse_id}),
      db.from('horse_regular_users').select('horse_id').eq('horse_id',h.horse_id).limit(1)
    ]);
    if (id!==renderId || state.view!=='my-horse') return;
    if (health.error) {console.error(health.error);content.innerHTML='<div class="card error">No se pudo cargar la ficha del caballo.</div>';return;}
    if (docs.error) console.warn('No se pudieron consultar los documentos compartidos:',docs.error);
    // La propiedad se consulta únicamente para el caballo autorizado.
    // Un error en esta consulta no bloquea pupilaje, salud ni documentos.
    if (ownership.error) console.warn('No se pudo consultar la propiedad del caballo:',ownership.error);
    if (regular.error) console.warn('No se pudo consultar el uso habitual:',regular.error);
    const property=ownership.error?null:(ownership.data||[])[0]||null;
    const propertyType={private:'Particular',hipica:'Propio de la Hípica',hipica_loan:'Cedido a cliente'};
    const propertyHtml=property?[
      line('Propietario legal',property.owner_name||'No informado'),
      line('Tipo de propiedad',propertyType[property.ownership_type]||'Pendiente de confirmar'),
      property.ownership_type==='hipica_loan'?line('Responsable de la cesión',property.responsible_name||'No informado'):'',
      property.ownership_type==='hipica' && (regular.data||[]).length ? line('Relación contigo','Usuario habitual · propiedad de la Hípica'):''
    ].join(''):'<p class="muted">Información de propiedad no disponible.</p>';
    // La RPC verifica además la titularidad mediante auth.uid() y horses.client_id.
    const canAddHealth = property?.ownership_type === 'private';
    const canUploadDocuments = property?.ownership_type === 'private';
    const canUploadPhoto = property?.ownership_type === 'private' ||
      property?.ownership_type === 'hipica_loan';
    const allDocs=docs.data||[];
    const photo=allDocs.find(x=>x.id===h.primary_photo_document_id)||allDocs.find(x=>x.document_type==='photo');
    const files=allDocs.filter(x=>x.document_type!=='photo');
    const year=h.birth_date?new Date(`${h.birth_date}T12:00:00`).getFullYear():h.approximate_birth_year;
    const age=year?Math.max(0,new Date().getFullYear()-Number(year)):null;
    const boardingStatus={active:'Activo',pending:'Pendiente',ended:'Finalizado',cancelled:'Cancelado',terminated:'Finalizado'};
    const billingStart=h.boarding_starts_on ? String(h.boarding_starts_on).slice(0,10) : null;
    const madridToday=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid'}).format(new Date());
    const billingFuture=h.boarding_status==='active' && billingStart && billingStart>madridToday;
    content.innerHTML=`
      ${horses.length>1?'<button id="myHorseBack" class="ghost" type="button">← Mis caballos</button>':''}
      <h2>🐴 ${safe(h.name)}</h2>
      <section class="card">
        <div id="myHorsePhoto">${photo?'<div class="muted">Cargando foto…</div>':'<div class="muted">Sin foto disponible</div>'}</div>
        ${canUploadPhoto ? `<label style="display:block;margin:12px 0;font-size:13px;font-weight:700">📷 Añadir o cambiar fotografía
          <input id="myHorsePhotoUpload" type="file" accept="image/jpeg,image/png,image/webp" style="display:block;margin-top:6px" />
        </label><p id="myHorsePhotoUploadStatus" class="muted" aria-live="polite" style="font-size:12px">Máximo 3 MB. Solo fotos JPG, PNG o WebP.</p>` : ''}
        <h3>Datos básicos</h3>
        ${line('Nombre',h.name)}
        ${propertyHtml}
        ${line('Raza',h.breed||'No indicada')}
        ${line('Sexo',sexLabel[h.sex]||h.sex||'No indicado')}
        ${line('Capa',h.coat||'No indicada')}
        ${line('Nacimiento',h.birth_date?dateLabel(h.birth_date):(h.approximate_birth_year?`Año aproximado ${h.approximate_birth_year}`:'No indicado'))}
        ${line('Edad aproximada',age!==null?`${age} años`:'No indicada')}
        ${line('Microchip',h.microchip_number||'No registrado')}
        ${line('Pasaporte',h.passport_number||'No registrado')}
      </section>
      <h2>🏠 Pupilaje</h2>
      <section class="card">
        ${h.boarding_status?`
          ${line('Estado',boardingStatus[h.boarding_status]||h.boarding_status)}
          ${line('Tipo de pupilaje',h.boarding_type||'No indicado')}
          ${line('Inicio de generación automática de cuotas',dateLabel(h.boarding_starts_on))}
            <p class="muted" style="font-size:12px">Esta fecha corresponde a la generación automática de cuotas, no a la entrada real del caballo en la Hípica.</p>
          ${line('Finalización',dateLabel(h.boarding_ends_on))}
          ${present(h.boarding_monthly_price)?line('Cuota mensual',money(h.boarding_monthly_price)):''}
        `:'<p class="muted">No consta un contrato de pupilaje visible en esta ficha. Si el caballo está alojado, consulta con la Hípica.</p>'}
      </section>
      <section class="card" id="myHorseBoardingContracts" aria-label="Contratos de pupilaje">
        <h3>📄 Contratos de pupilaje</h3><p class="muted" id="myHorseBoardingStatus">Consultando contratos…</p>
      </section>
      <h2>🩺 Salud y cuidados</h2>
      ${canAddHealth ? `<section class="card">
        <button type="button" class="secondary" id="myHorseAddHealth" aria-expanded="false" aria-controls="myHorseHealthForm">＋ Añadir registro de salud</button>
        <form id="myHorseHealthForm" class="hidden" style="margin-top:14px">
          <label>Tipo de actuación *
            <select name="event_type" required>
              ${Object.entries(healthLabel).map(([key,label])=>`<option value="${key}">${safe(label)}</option>`).join('')}
            </select>
          </label>
          <label>Fecha de realización *<input name="event_date" type="date" required></label>
          <label>Próxima fecha prevista (opcional)<input name="next_due_date" type="date"></label>
          <label>Profesional (opcional)<input name="professional" type="text" maxlength="200" autocomplete="off"></label>
          <label>Descripción (opcional)<textarea name="description" rows="2" maxlength="2000"></textarea></label>
          <label>Observaciones (opcional)<textarea name="notes" rows="2" maxlength="2000"></textarea></label>
          <p class="muted" style="font-size:12px">El registro quedará visible para ti y para Administración. No genera ningún cargo.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="submit" class="primary" id="myHorseSaveHealth">Guardar registro</button>
            <button type="button" class="ghost" id="myHorseCancelHealth">Cancelar</button>
          </div>
          <p id="myHorseHealthStatus" class="muted" aria-live="polite" style="font-size:12px"></p>
        </form>
      </section>` : ''}
      ${(health.data||[]).map(e=>`<article class="card"><strong>${safe(healthLabel[e.event_type]||e.event_type)}</strong><div class="muted">${safe(dateLabel(e.event_date))}${e.next_due_date?' · Próxima: '+safe(dateLabel(e.next_due_date)):''}</div>${e.professional?`<p><strong>Profesional:</strong> ${safe(e.professional)}</p>`:''}${e.description?`<p>${safe(e.description)}</p>`:''}${e.notes?`<p class="muted">${safe(e.notes)}</p>`:''}</article>`).join('')||'<div class="card muted">No hay información de salud compartida.</div>'}
      <h2>📎 Documentos</h2>
      ${canUploadDocuments ? `<section class="card">
        <button type="button" id="myHorseAddDocument" class="secondary" aria-expanded="false" aria-controls="myHorseDocumentForm">＋ Subir documento</button>
        <form id="myHorseDocumentForm" class="hidden" style="margin-top:14px">
          <label>Tipo de documento *
            <select name="document_type" required>
              ${Object.entries(docLabel).filter(([type])=>type!=='photo').map(([type,label])=>`<option value="${type}">${safe(label)}</option>`).join('')}
            </select>
          </label>
          <label>Archivo *<input type="file" name="document" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" required></label>
          <label>Observaciones (opcional)<textarea name="notes" rows="2" maxlength="2000"></textarea></label>
          <p class="muted" style="font-size:12px">PDF, JPG, PNG o WebP. Máximo 10 MB. El documento quedará visible para ti y para Administración.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="submit" id="myHorseSaveDocument" class="primary">Subir documento</button>
            <button type="button" id="myHorseCancelDocument" class="ghost">Cancelar</button>
          </div>
          <p id="myHorseDocumentStatus" class="muted" aria-live="polite" style="font-size:12px"></p>
        </form>
      </section>` : ''}
      ${files.map(x=>`<article class="card row"><div><strong>${safe(x.original_name)}</strong><div class="muted">${safe(docLabel[x.document_type]||x.document_type)}</div></div><button class="secondary" type="button" data-my-doc="${safe(x.id)}">Ver</button></article>`).join('')||'<div class="card muted">No hay documentos compartidos.</div>'}`;

    const back=document.getElementById('myHorseBack');
    if(back) back.onclick=renderMyHorse;
    content.querySelectorAll('[data-my-doc]').forEach(button=>button.onclick=()=>openDocument(files.find(x=>x.id===button.dataset.myDoc)));

    // Los contratos se consultan sin bloquear los formularios de salud y documentos.
    // La RPC y las Edge Functions aplican los controles de titularidad en servidor.
    loadBoardingContracts(h.horse_id,id);

    const healthToggle=content.querySelector('#myHorseAddHealth');
    const healthForm=content.querySelector('#myHorseHealthForm');
    if(healthToggle && healthForm){
      const closeForm=()=>{
        healthForm.classList.add('hidden');
        healthToggle.setAttribute('aria-expanded','false');
      };
      healthToggle.onclick=()=>{
        const opening=healthForm.classList.contains('hidden');
        healthForm.classList.toggle('hidden',!opening);
        healthToggle.setAttribute('aria-expanded',String(opening));
        if(opening){
          const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid'}).format(new Date());
          healthForm.elements.namedItem('event_date').value=today;
          healthForm.elements.namedItem('event_type').focus();
        }
      };
      content.querySelector('#myHorseCancelHealth').onclick=closeForm;
      healthForm.onsubmit=async event=>{
        event.preventDefault();
        if(!healthForm.reportValidity())return;
        const fields=healthForm.elements;
        const get=name=>fields.namedItem(name).value.trim();
        const eventDate=get('event_date'),nextDueDate=get('next_due_date');
        const status=healthForm.querySelector('#myHorseHealthStatus');
        if(!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)){
          status.textContent='Indica una fecha de realización válida.';return;
        }
        if(nextDueDate && nextDueDate<eventDate){
          status.textContent='La próxima fecha no puede ser anterior a la actuación.';return;
        }
        const button=healthForm.querySelector('#myHorseSaveHealth');
        button.disabled=true;
        status.textContent='Guardando registro…';
        try{
          const {data,error}=await db.rpc('customer_add_horse_health_event',{
            p_horse_id:h.horse_id,
            p_event_type:get('event_type'),
            p_event_date:eventDate,
            p_next_due_date:nextDueDate||null,
            p_professional:get('professional')||null,
            p_description:get('description')||null,
            p_notes:get('notes')||null
          });
          if(error)throw error;
          if(!data)throw new Error('EVENT_ID_MISSING');
          status.textContent='Registro guardado correctamente.';
          await renderHorse(h);
        }catch(error){
          console.error('Error registrando salud del caballo:',error);
          status.textContent=error.message?.includes('HORSE_NOT_OWNED')||error.message?.includes('ACCESS_DENIED')
            ? 'No tienes permiso para registrar la salud de este caballo.'
            : 'No se pudo guardar el registro. No se ha añadido al historial.';
        }finally{
          if(button.isConnected)button.disabled=false;
        }
      };
    }
    const documentToggle=content.querySelector('#myHorseAddDocument');
    const documentForm=content.querySelector('#myHorseDocumentForm');
    if(documentToggle && documentForm){
      const closeDocumentForm=()=>{
        documentForm.classList.add('hidden');
        documentToggle.setAttribute('aria-expanded','false');
      };
      documentToggle.onclick=()=>{
        const opening=documentForm.classList.contains('hidden');
        documentForm.classList.toggle('hidden',!opening);
        documentToggle.setAttribute('aria-expanded',String(opening));
        if(opening)documentForm.elements.namedItem('document_type').focus();
      };
      content.querySelector('#myHorseCancelDocument').onclick=closeDocumentForm;
      documentForm.onsubmit=async event=>{
        event.preventDefault();
        if(!documentForm.reportValidity())return;
        const fields=documentForm.elements;
        const file=fields.namedItem('document').files?.[0];
        const kind=fields.namedItem('document_type').value;
        const notes=fields.namedItem('notes').value.trim();
        const status=documentForm.querySelector('#myHorseDocumentStatus');
        const button=documentForm.querySelector('#myHorseSaveDocument');
        const formats=['application/pdf','image/jpeg','image/png','image/webp'];
        const kinds=['passport','vaccine','veterinary_report','insurance','authorization','other'];
        if(!file||file.size<16||file.size>10_000_000||!formats.includes(file.type)||!kinds.includes(kind)){
          status.textContent='Selecciona un PDF o imagen válida de hasta 10 MB.';
          return;
        }
        button.disabled=true;
        status.textContent='Subiendo documento…';
        try{
          const form=new FormData();
          form.append('horse_id',h.horse_id);
          form.append('document_type',kind);
          form.append('document',file,file.name);
          if(notes)form.append('notes',notes);
          const {data,error}=await db.functions.invoke('upload-my-horse-document',{body:form});
          if(error||data?.success!==true)throw error||new Error(data?.error||'DOCUMENT_UPLOAD_FAILED');
          status.textContent='Documento subido correctamente.';
          await renderHorse(h);
        }catch(error){
          console.error('Error subiendo documento del caballo:',error);
          status.textContent='No se pudo subir el documento. Comprueba el archivo y vuelve a intentarlo.';
        }finally{
          if(button.isConnected)button.disabled=false;
        }
      };
    }
    const uploadInput = document.getElementById('myHorsePhotoUpload');
    if (uploadInput) uploadInput.onchange = async () => {
      const file = uploadInput.files?.[0];
      if (!file) return;
      const status = document.getElementById('myHorsePhotoUploadStatus');
      if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 3_000_000 || !file.size) {
        if (status) status.textContent = 'Selecciona una foto JPG, PNG o WebP de hasta 3 MB.';
        uploadInput.value = '';
        return;
      }
      if (!confirm('¿Sustituir la fotografía actual? La anterior se eliminará después de guardar correctamente la nueva.')) {
        uploadInput.value = '';
        return;
      }
      uploadInput.disabled = true;
      if (status) status.textContent = 'Subiendo fotografía…';
      try {
        const form = new FormData();
        form.append('horse_id',h.horse_id);
        form.append('photo',file,file.name);
        const {data,error} = await db.functions.invoke('upload-my-horse-photo',{body:form});
        if (error || data?.success !== true) throw error || new Error(data?.error || 'UPLOAD_FAILED');
        const {data:updated,error:reloadError} = await db.from('my_horses')
          .select('*').eq('horse_id',h.horse_id).single();
        if (reloadError) throw reloadError;
        horses = horses.map(x => x.horse_id===h.horse_id ? updated : x);
        if (status) status.textContent = data.cleanup_pending ? 'Foto principal actualizada. Falta completar la limpieza de la anterior.' : 'Fotografía sustituida correctamente.';
        await renderHorse(updated);
      } catch(error) {
        console.error('Error subiendo fotografía:',error);
        if (status) status.textContent = 'No se pudo subir la fotografía. No se ha cambiado la anterior.';
      } finally {
        if (uploadInput.isConnected) { uploadInput.disabled = false; uploadInput.value = ''; }
      }
    };
    if(photo) renderPhoto(photo,id);
  }

  async function loadBoardingContracts(horseId,id) {
    const section=document.getElementById('myHorseBoardingContracts');
    if(!section)return;
    const current=()=>id===renderId && state.view==='my-horse' && section.isConnected;
    const notice=section.querySelector('#myHorseBoardingStatus');
    try {
      const {data:boardingDocs,error}=await db.rpc('customer_get_my_boarding_documents',{p_horse_id:horseId});
      if(!current())return;
      if(error){
        console.warn('Contratos de pupilaje no disponibles:',error);
        notice.textContent='No se pudieron consultar los contratos.';
        return;
      }
      notice.remove();
      if(!boardingDocs?.length){
        const msg=document.createElement('p');
        msg.className='muted';msg.textContent='No hay contratos disponibles.';
        section.appendChild(msg);return;
      }
      for(const doc of boardingDocs){
        const row=document.createElement('div');
        row.style.cssText='margin:12px 0;padding:12px;border:1px solid #e2ebe5;border-radius:10px';
        const label=document.createElement('p');
        label.textContent=`Versión ${doc.contract_version}: `+(doc.document_status==='signed'?'Firmado':'Pendiente de firma');
        row.appendChild(label);
        const feedback=document.createElement('p');
        feedback.className='muted';feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
        const action=document.createElement('button');
        action.type='button';action.className=doc.document_status==='signed'?'secondary':'primary';
        if(doc.document_status==='signed' && doc.has_signed_pdf){
          action.textContent='📄 Ver contrato firmado';
          action.addEventListener('click',async()=>{
            const popup=window.open('about:blank','_blank');
            if(popup)popup.opener=null;
            action.disabled=true;feedback.textContent='Preparando PDF privado…';
            try{
              const {data,error}=await db.functions.invoke('get-my-boarding-signed-pdf',{body:{document_id:doc.document_id}});
              if(error||data?.success!==true||data.document_id!==doc.document_id||!data.signed_pdf_url)
                throw error||new Error(data?.error||'PDF_NOT_AVAILABLE');
              const url=new URL(data.signed_pdf_url);
              if(url.protocol!=='https:')throw new Error('INVALID_PDF_URL');
              if(popup&&!popup.closed)popup.location.replace(url.href);
              else{
                const link=document.createElement('a');
                link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';
                link.textContent='Abrir PDF firmado (enlace temporal)';
                row.appendChild(link);
                feedback.textContent='Permite las ventanas emergentes o pulsa el enlace temporal.';
              }
              if(popup&&!popup.closed)feedback.textContent='PDF abierto.';
            }catch(error){
              console.warn('No se pudo abrir el PDF firmado:',error);
              if(popup&&!popup.closed)popup.close();
              feedback.textContent='No se pudo abrir el contrato firmado.';
            }finally{if(action.isConnected)action.disabled=false;}
          });
          row.append(action,feedback);
        }else if(doc.document_status==='pending_signature'){
          action.textContent='✍️ Firmar contrato';
          action.addEventListener('click',async()=>{
            const popup=window.open('about:blank','_blank');
            if(popup)popup.opener=null;
            action.disabled=true;feedback.textContent='Preparando acceso de firma…';
            try{
              const {data,error}=await db.functions.invoke('get-my-boarding-signing-link',{body:{document_id:doc.document_id}});
              if(error||data?.success!==true||data.document_id!==doc.document_id||!data.signing_url)
                throw error||new Error(data?.error||'SIGNING_LINK_FAILED');
              const url=new URL(data.signing_url);
              if(url.protocol!=='https:'||url.origin!=='https://infohipicadellivia-tech.github.io'||
                 url.pathname!=='/hipica-llivia-reservas/'||!/^[0-9a-f]{64}$/.test(url.searchParams.get('boarding_sign_token')||''))
                throw new Error('INVALID_SIGNING_URL');
              if(popup&&!popup.closed)popup.location.replace(url.href);
              else{
                const link=document.createElement('a');
                link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';
                link.textContent='Abrir firma (enlace temporal)';
                row.appendChild(link);
                feedback.textContent='El navegador bloqueó la pestaña. Pulsa el enlace temporal.';
              }
              if(popup&&!popup.closed)feedback.textContent='Acceso de firma abierto.';
            }catch(error){
              console.warn('No se pudo preparar la firma:',error);
              if(popup&&!popup.closed)popup.close();
              feedback.textContent='No se pudo preparar la firma. Si ya existe un enlace activo, contacta con Administración.';
            }finally{if(action.isConnected)action.disabled=false;}
          });
          row.append(action,feedback);
        }
        section.appendChild(row);
      }
    }catch(error){
      console.warn('Error consultando contratos:',error);
      if(current())notice.textContent='No se pudieron consultar los contratos.';
    }
  }

  async function renderPhoto(doc,id) {
    const {data,error}=await db.storage.from('horse-files').createSignedUrl(doc.storage_path,300);
    const container=document.getElementById('myHorsePhoto');
    if (id!==renderId || !container) return;
    if (error||!data?.signedUrl) {console.warn('No se pudo obtener la foto autorizada:',error);container.textContent='Foto no disponible';return;}
    const img=document.createElement('img');
    img.onerror=()=>{if(id===renderId && container.isConnected){container.textContent='No se pudo cargar la foto.';}};
    img.src=data.signedUrl; img.alt='Foto del caballo';
    img.style.cssText='width:100%;max-height:360px;object-fit:cover;border-radius:12px';
    container.replaceChildren(img);
  }
  async function openDocument(doc) {
    if(!doc)return;
    const {data,error}=await db.storage.from('horse-files').createSignedUrl(doc.storage_path,300);
    if(error||!data?.signedUrl)return toast('No se pudo abrir el documento.');
    window.open(data.signedUrl,'_blank','noopener');
  }

  const oldSetView=setView;
  setView=function(view) {
    if(view==='my-horse'&&isCustomer()) {
      state.view='my-horse';
      document.querySelectorAll('.bottom-nav button').forEach(b=>b.classList.toggle('active',b.dataset.view==='my-horse'));
      document.getElementById('pageTitle').textContent='Mi caballo';
      renderMyHorse();return;
    }
    ++renderId;
    return oldSetView(view);
  };
  const timer=setInterval(()=>{if(state?.profile){install();clearInterval(timer)}},180);
})();
