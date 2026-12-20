(() => {
  'use strict';
  const token = new URLSearchParams(location.search).get('consent');
  if (!token) return;
  let initialized = false;
  let mode = null;
  const escapeHtml = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const backUrl = () => { const u = new URL(location.href); u.searchParams.delete('consent'); u.searchParams.set('view','bookings'); return u.toString(); };
  const backButton = () => '<button id="consentBackToBookings" class="secondary" type="button">← Volver a mis reservas</button>';
  const wireBack = () => document.getElementById('consentBackToBookings')?.addEventListener('click', () => location.assign(backUrl()));
  function hideNav() { const n=document.querySelector('.bottom-nav'); if(n)n.style.display='none'; const t=document.getElementById('pageTitle'); if(t)t.textContent='Consentimiento'; }
  function styles() {
    if(document.getElementById('consentSigningStyles'))return;
    const s=document.createElement('style');s.id='consentSigningStyles';s.textContent=`
      .consent-document-text{margin-top:16px;line-height:1.55;overflow-wrap:anywhere}
      .consent-choice-block{box-sizing:border-box;min-width:0;margin-top:18px;padding:14px;border:1px solid var(--line);border-radius:12px;background:#f7f9f8}
      .consent-choice-title{display:block;font-weight:800;font-size:15px;line-height:1.4;margin-bottom:8px;overflow-wrap:anywhere}
      .consent-choice-options{display:flex;flex-wrap:wrap;gap:14px;margin-top:10px}.consent-choice-options label{display:flex;align-items:center;gap:7px;margin:0}.consent-choice-options input{width:auto;margin:0}
      .consent-privacy-note,.consent-prefill-note{margin-top:7px;color:var(--muted);font-size:13px}
      .consent-signature-wrap{margin-top:18px}.consent-signature-frame{width:100%;border:2px solid var(--line);border-radius:12px;overflow:hidden;background:#fff;touch-action:none}
      .consent-signature-canvas{display:block;width:100%;height:190px;background:#fff;touch-action:none;cursor:crosshair}
      .consent-signature-actions{display:flex;gap:8px;margin-top:10px}.consent-signature-actions button{width:auto;margin:0}
      .consent-person-block{padding:14px;border:1px solid var(--line);border-radius:12px;margin:12px 0;background:#f7f9f8}.consent-person-block h3{margin:0 0 12px}
      #consentBackToBookings{width:auto;margin-top:14px}@media(max-width:600px){.consent-signature-canvas{height:170px}.consent-choice-block{padding:12px}}
    `;document.head.appendChild(s);
  }
  function unavailable(){hideNav();content.innerHTML=`<section class="hero"><h2>Enlace no disponible</h2></section><div class="card error"><strong>No se puede abrir este consentimiento.</strong><p>El enlace puede haber caducado, haber sido revocado o haberse utilizado anteriormente. Solicita uno nuevo a Hípica de Llívia.</p>${backButton()}</div>`;wireBack();}
  function completed(name,version,date){hideNav();const when=date&&!Number.isNaN(new Date(date).getTime())?new Date(date).toLocaleString('es-ES'):'Registrada';content.innerHTML=`<section class="hero"><h2>✅ Consentimiento registrado</h2><div>${escapeHtml(name)}</div></section><div class="card"><strong>La aceptación y la firma se han registrado correctamente.</strong><p>Documento · versión ${escapeHtml(version)}</p><p>Fecha y hora: ${escapeHtml(when)}</p>${backButton()}</div>`;wireBack();}
  function signaturePad(){
    const canvas=document.getElementById('consentSignatureCanvas'),clear=document.getElementById('consentSignatureClear');if(!canvas||!clear)return null;
    const ctx=canvas.getContext('2d');if(!ctx)return null;let drawing=false,signed=false,x=0,y=0;
    function reset(){const r=canvas.getBoundingClientRect(),d=Math.max(1,devicePixelRatio||1);canvas.width=Math.max(1,Math.round(r.width*d));canvas.height=Math.max(1,Math.round(r.height*d));ctx.setTransform(d,0,0,d,0,0);ctx.fillStyle='#fff';ctx.fillRect(0,0,r.width,r.height);ctx.strokeStyle='#18241f';ctx.lineWidth=2.2;ctx.lineCap='round';ctx.lineJoin='round';signed=false;}
    const pos=e=>{const r=canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};};
    canvas.addEventListener('pointerdown',e=>{e.preventDefault();drawing=true;const p=pos(e);x=p.x;y=p.y;try{canvas.setPointerCapture(e.pointerId);}catch(_){}});
    canvas.addEventListener('pointermove',e=>{if(!drawing)return;e.preventDefault();const p=pos(e);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(p.x,p.y);ctx.stroke();x=p.x;y=p.y;signed=true;});
    const stop=e=>{if(!drawing)return;e.preventDefault();drawing=false;try{canvas.releasePointerCapture(e.pointerId);}catch(_){}};
    canvas.addEventListener('pointerup',stop);canvas.addEventListener('pointercancel',stop);clear.addEventListener('click',reset);reset();return{hasSignature:()=>signed,toDataUrl:()=>canvas.toDataURL('image/png')};
  }
  const letters='TRWAGMYFPDXBNJZSQVHLCKE';
  const normalizeDocument=v=>String(v||'').toUpperCase().replace(/[\s.-]/g,'');
  function documentError(type,value){const n=normalizeDocument(value);if(!n)return'Indica el número del documento de identidad.';
    if(type==='dni'){if(!/^\d{8}[A-Z]$/.test(n))return'El DNI debe tener 8 números y una letra.';return letters[Number(n.slice(0,8))%23]===n[8]?'':'La letra de control del DNI no es correcta.';}
    if(type==='nie'){if(!/^[XYZ]\d{7}[A-Z]$/.test(n))return'El NIE debe empezar por X, Y o Z, seguido de 7 números y una letra.';const p={X:'0',Y:'1',Z:'2'}[n[0]];return letters[Number(p+n.slice(1,8))%23]===n[8]?'':'La letra de control del NIE no es correcta.';}
    if(type==='passport'||type==='other')return/^[A-Z0-9]{4,20}$/.test(n)?'':'Introduce entre 4 y 20 caracteres alfanuméricos. Si tu documento utiliza otro formato, consulta con la Hípica.';
    return'Selecciona un tipo de documento válido.';
  }
  // Alineado con validate_consent_full_name de Supabase: dos componentes y estructura válida.
  function fullNameError(value,who){
    const name=String(value??'').trim().replace(/\s+/g,' ');
    if(name.length<2||name.length>120)return`Indica el nombre y al menos un apellido ${who}.`;
    if(!/\p{L}/u.test(name)||/\p{N}/u.test(name)||/[<>{}\[\]@#$%*=+]/u.test(name))return`El nombre ${who} contiene caracteres no permitidos.`;
    const parts=name.split(' ');
    if(parts.length<2||parts.some(p=>!/\p{L}/u.test(p)))return`Indica el nombre y al menos un apellido ${who}.`;
    return'';
  }
  const suspiciousName=v=>/^(?:x{3,}|a{4,}|h{4,}|test|testing|prueba)$/iu.test(String(v).trim())||/^(.)\1{4,}$/iu.test(String(v).trim());
  function birthDate(value){const s=String(value||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const[y,m,d]=s.split('-').map(Number),dt=new Date(Date.UTC(y,m-1,d));return dt.getUTCFullYear()===y&&dt.getUTCMonth()===m-1&&dt.getUTCDate()===d?`${String(d).padStart(2,'0')}/${String(m).padStart(2,'0')}/${y}`:null;}
  function render(data){
    const minor=data.participant_scope==='minor',privacy=Number.parseFloat(data.document_version)>=1.1;
    hideNav();styles();
    content.innerHTML=`
      <section class="hero"><h2>${minor?'Autorización para participante menor':'Aceptación de riesgos'}</h2><div>Participante: <strong>${escapeHtml(data.participant_name)}</strong></div></section>
      ${minor?`<section class="card consent-person-block"><h3>Datos del menor</h3><p><strong>Nombre y apellidos:</strong> ${escapeHtml(data.participant_name)}</p><p><strong>Fecha de nacimiento:</strong> ${escapeHtml(birthDate(data.birth_date)||'No disponible. Consulta con la Hípica.')}</p><p class="consent-prefill-note">Comprueba que estos datos corresponden al menor.</p></section>`:''}
      <article class="card"><h2>${escapeHtml(data.document_title)}</h2><div class="muted">Versión ${escapeHtml(data.document_version)}</div><div class="consent-document-text">${escapeHtml(data.document_text).replace(/\r\n|\r|\n/g,'<br>')}</div><p><a href="https://es.hipicadellivia.com/aviso-legal" target="_blank" rel="noopener noreferrer">📜 Consultar el aviso legal</a></p></article>
      <section class="card"><h3>${minor?'Datos del adulto que autoriza':'Datos de la persona que firma'}</h3>
      <label>Nombre y apellidos *<input id="consentSignerName" type="text" autocomplete="name" maxlength="120" placeholder="Nombre y al menos un apellido"></label>
      <p class="consent-prefill-note">${minor?'El nombre sugerido corresponde al cliente. Si firma otra persona adulta, cámbialo.':'Hemos precargado el nombre del participante. Revísalo y corrígelo si es necesario.'}</p>
      <label>Tipo de documento *<select id="consentDocumentType"><option value="">Selecciona una opción</option><option value="dni">DNI</option><option value="nie">NIE</option><option value="passport">Pasaporte</option><option value="other">Otro documento oficial</option></select></label>
      <label>Número de documento *<input id="consentDocumentNumber" type="text" maxlength="50" autocomplete="off" placeholder="Número de identificación"></label>
      ${minor?'<label>Relación con el menor *<select id="consentSignerRole"><option value="">Selecciona una opción</option><option value="parent">Padre o madre</option><option value="guardian">Tutor/a legal</option><option value="authorized_adult">Persona adulta autorizada</option></select></label>':'<input id="consentSignerRole" type="hidden" value="self">'}
      <div class="consent-signature-wrap"><strong>Firma *</strong><div class="consent-signature-frame"><canvas id="consentSignatureCanvas" class="consent-signature-canvas" aria-label="Zona para dibujar la firma"></canvas></div><p class="consent-signature-help">Dibuja la firma con el dedo, el ratón o un lápiz digital.</p><div class="consent-signature-actions"><button id="consentSignatureClear" class="ghost" type="button">Limpiar firma</button></div></div>
      <label style="display:flex;align-items:flex-start;gap:10px;margin-top:18px"><input id="consentExplicitAcceptance" type="checkbox" style="width:auto;margin-top:3px"><span>${minor?'He leído y acepto expresamente esta declaración y autorizo la participación del menor en la actividad ecuestre.':'He leído, comprendo y acepto expresamente la declaración de riesgos y las normas de la actividad ecuestre.'}</span></label>
      ${privacy?`<div class="consent-choice-block"><label style="display:flex;align-items:flex-start;gap:10px;margin:0"><input id="consentPrivacyAcknowledged" type="checkbox" style="width:auto;margin-top:3px"><span>He recibido y leído la información sobre protección de datos incluida en este documento. *</span></label></div>
      <div class="consent-choice-block" role="group" aria-labelledby="consentMarketingTitle"><div id="consentMarketingTitle" class="consent-choice-title">Comunicaciones comerciales *</div><div class="consent-privacy-note">Esta decisión es opcional para participar, pero debes indicar expresamente Sí o No.</div><div class="consent-choice-options"><label><input type="radio" name="consentMarketing" value="true"> Sí autorizo</label><label><input type="radio" name="consentMarketing" value="false"> No autorizo</label></div></div>
      <div class="consent-choice-block" role="group" aria-labelledby="consentImageTitle"><div id="consentImageTitle" class="consent-choice-title">Uso de imagen, fotografía y vídeo *</div><div class="consent-privacy-note">Esta decisión es opcional para participar, pero debes indicar expresamente Sí o No.</div><div class="consent-choice-options"><label><input id="consentImageYes" type="radio" name="consentImage" value="true"> Sí autorizo</label><label><input id="consentImageNo" type="radio" name="consentImage" value="false"> No autorizo</label></div><div id="consentImageRoleNote" class="consent-privacy-note" style="display:none;color:#755817">Una persona adulta autorizada puede autorizar la actividad, pero no el uso de imagen del menor. Selecciona “No autorizo” o solicita la firma de padre, madre o tutor/a legal.</div></div>`:''}
      <div id="consentValidation" class="error" style="display:none;margin-top:12px" role="alert"></div><button id="consentSubmit" class="primary" type="button" style="margin-top:16px">${minor?'Firmar y autorizar':'Firmar y aceptar'}</button><div>${backButton()}</div></section>`;
    wireBack();
    const signer=document.getElementById('consentSignerName'),role=document.getElementById('consentSignerRole'),docType=document.getElementById('consentDocumentType'),docNumber=document.getElementById('consentDocumentNumber'),submit=document.getElementById('consentSubmit'),validation=document.getElementById('consentValidation'),signature=signaturePad();
    signer.value=String(minor?(data.suggested_signer_name||''):(data.participant_name||'')).trim();
    const show=message=>{validation.textContent=message;validation.style.display='block';};
    signer.addEventListener('input',()=>{signer.setCustomValidity('');signer.removeAttribute('aria-invalid');});
    signer.addEventListener('blur',()=>{const issue=fullNameError(signer.value,'del firmante');signer.setCustomValidity(issue);signer.setAttribute('aria-invalid',issue?'true':'false');});
    docNumber.addEventListener('input',()=>{docNumber.setCustomValidity('');docNumber.removeAttribute('aria-invalid');});
    docNumber.addEventListener('blur',()=>{docNumber.value=normalizeDocument(docNumber.value);const issue=docType.value&&docNumber.value?documentError(docType.value,docNumber.value):'';docNumber.setCustomValidity(issue);docNumber.setAttribute('aria-invalid',issue?'true':'false');});
    docType.addEventListener('change',()=>docNumber.dispatchEvent(new Event('blur')));
    function imageRole(){if(!privacy||!minor)return;const yes=document.getElementById('consentImageYes'),note=document.getElementById('consentImageRoleNote'),authorized=role.value==='authorized_adult';yes.disabled=authorized;if(authorized)yes.checked=false;note.style.display=authorized?'block':'none';}
    if(privacy&&minor){role.addEventListener('change',imageRole);imageRole();}
    const label=minor?'Firmar y autorizar':'Firmar y aceptar';
    submit.addEventListener('click',async()=>{
      validation.style.display='none';validation.textContent='';
      // Validar ambas identidades ANTES de subir la firma.
      const participantIssue=fullNameError(data.participant_name,'del participante');
      if(participantIssue)return show('Los datos del participante están incompletos. Debes corregir su nombre y apellido en la ficha antes de firmar.');
      const signerName=signer.value.trim(),nameIssue=fullNameError(signerName,'del firmante');
      if(nameIssue){signer.focus();return show(nameIssue);}
      const signerRole=role.value,type=docType.value,number=normalizeDocument(docNumber.value);
      if(minor&&!signerRole)return show('Indica la relación de la persona adulta con el menor.');
      if(!type)return show('Selecciona el tipo de documento de identidad.');
      const issue=documentError(type,number);if(issue)return show(issue);docNumber.value=number;
      if(!signature||!signature.hasSignature())return show('Dibuja la firma antes de continuar.');
      if(!document.getElementById('consentExplicitAcceptance').checked)return show('Debes marcar la aceptación expresa del documento.');
      const privacyRead=privacy?document.getElementById('consentPrivacyAcknowledged').checked:null;
      const marketing=privacy?document.querySelector('input[name="consentMarketing"]:checked')?.value:null;
      const image=privacy?document.querySelector('input[name="consentImage"]:checked')?.value:null;
      if(privacy&&!privacyRead)return show('Debes confirmar la lectura de la información sobre protección de datos.');
      if(privacy&&marketing==null)return show('Indica si autorizas o no las comunicaciones comerciales.');
      if(privacy&&image==null)return show('Indica si autorizas o no el uso de imagen.');
      if(privacy&&minor&&signerRole==='authorized_adult'&&image==='true')return show('La autorización de imagen del menor debe prestarla el padre, la madre o el tutor/a legal.');
      if(suspiciousName(signerName)&&!confirm('El nombre del firmante parece inusual. Comprueba que sea el nombre real. ¿Quieres continuar?'))return;
      if(!confirm(minor?'¿Confirmas la firma, la autorización y la aceptación del documento para el menor?':'¿Confirmas la firma y la aceptación del documento?'))return;
      submit.disabled=true;submit.textContent='Subiendo firma…';
      try{
        const {data:uploaded,error:uploadError}=await db.functions.invoke('upload-consent-signature',{body:{token,signature_data_url:signature.toDataUrl()}});
        if(uploadError||uploaded?.success!==true){const message=uploaded?.error||uploadError?.message||'';if(message.includes('CONSENT_TOKEN_EXPIRED'))return show('El enlace ha caducado. Solicita uno nuevo.');if(message.includes('CONSENT_TOKEN_ALREADY_USED'))return show('Este enlace ya se utilizó.');if(message.includes('CONSENT_TOKEN_REVOKED'))return show('El enlace fue revocado. Solicita otro.');console.error('Error subiendo firma:',uploadError,uploaded);return show('No se pudo guardar la firma. Revisa la conexión y vuelve a intentarlo.');}
        submit.textContent='Registrando consentimiento…';
        const rpc=mode==='correction'?'accept_activity_liability_correction_by_token':'accept_activity_liability_by_token';
        const {data:rows,error}=await db.rpc(rpc,{p_token:token,p_signer_name:signerName,p_signer_role:signerRole,p_signer_document_type:type,p_signer_document_number:number,p_explicit_acceptance:true,p_privacy_acknowledged:privacyRead,p_marketing_consent:marketing==null?null:marketing==='true',p_image_consent:image==null?null:image==='true'});
        if(error){console.error('Error registrando consentimiento:',error);const msg=error.message||'';const known=[['INVALID_CONSENT_SIGNER_FULL_NAME','El firmante debe indicar nombre y al menos un apellido.'],['INVALID_CONSENT_PARTICIPANT_FULL_NAME','El participante necesita nombre y al menos un apellido en su ficha. Solicita su corrección.'],['INVALID_CONSENT_SIGNER_NAME','El nombre del firmante no es válido.'],['SIGNATURE_REQUIRED','La firma no quedó vinculada correctamente.'],['CONSENT_ALREADY_ACCEPTED','Este consentimiento ya está registrado.'],['CONSENT_TOKEN_EXPIRED','El enlace ha caducado.'],['CONSENT_TOKEN_ALREADY_USED','Este enlace ya se utilizó.'],['CONSENT_TOKEN_REVOKED','El enlace fue revocado.'],['PRIVACY_ACKNOWLEDGEMENT_REQUIRED','Debes confirmar la lectura de privacidad.'],['MARKETING_CHOICE_REQUIRED','Debes decidir Sí o No para comunicaciones comerciales.'],['IMAGE_CHOICE_REQUIRED','Debes decidir Sí o No para imagen.'],['IMAGE_CONSENT_REQUIRES_PARENT_OR_GUARDIAN','Solo padre, madre o tutor/a legal puede autorizar la imagen del menor.'],['INVALID_DNI_CONTROL_LETTER','La letra del DNI no es correcta.'],['INVALID_NIE_CONTROL_LETTER','La letra del NIE no es correcta.']];const found=known.find(([code])=>msg.includes(code));return show(found?.[1]||'No se pudo registrar el consentimiento. Revisa los datos o solicita un nuevo enlace.');}
        const result=Array.isArray(rows)?rows[0]:rows;completed(result?.participant_name||data.participant_name,result?.document_version||data.document_version,result?.accepted_at||new Date().toISOString());
      }catch(error){console.error('Error inesperado al firmar:',error);show('No se pudo completar la firma. Comprueba la conexión y vuelve a intentarlo.');}
      finally{if(submit.isConnected){submit.disabled=false;submit.textContent=label;}}
    });
  }
  async function load(){hideNav();content.innerHTML='<section class="hero"><h2>Consentimiento de actividad ecuestre</h2><div>Comprobando el enlace…</div></section>';
    const m=await db.rpc('get_consent_token_mode',{p_token:token});if(m.error||!['normal','correction'].includes(m.data))return unavailable();mode=m.data;
    const {data,error}=await db.rpc('get_consent_signing_token',{p_token:token});if(error)return unavailable();const consent=Array.isArray(data)?data[0]:data;if(!consent)return unavailable();
    if(consent.participant_scope==='minor'){
      const [birth,name]=await Promise.all([db.rpc('get_consent_participant_birth_date',{p_token:token}),db.rpc('get_consent_signer_suggested_name',{p_token:token})]);
      if(birth.error)console.warn('No se pudo recuperar la fecha:',birth.error);if(name.error)console.warn('No se pudo recuperar el nombre sugerido:',name.error);
      consent.birth_date=birth.error?null:birth.data;consent.suggested_signer_name=name.error?null:name.data;
    }
    render(consent);
  }
  function init(){if(initialized)return;if(typeof db==='undefined'||typeof content==='undefined'){setTimeout(init,100);return;}initialized=true;load().catch(e=>{console.error('Error inicializando consentimiento:',e);unavailable();});}
  init();
})();
