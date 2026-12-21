/* Hípica de Llívia | Vista de borradores de contratos de pupilaje.
   Solo lectura. No genera ni firma PDFs, no modifica datos económicos. */
(() => {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const admin = () => typeof state !== 'undefined' && state?.profile?.active === true && state.profile.role === 'admin';
  let lastHorseId = null;
  let viewSerial = 0;
  const status = {draft:'Borrador',pending_signature:'Pendiente de firma',signed:'Firmado',cancelled:'Anulado'};
  function injectButton() {
    if (!admin() || !lastHorseId) return;
    const card = document.getElementById('horseBoardingCard');
    if (!card || card.querySelector('#openBoardingDocuments')) return;
    const actions = card.querySelector('.admin-actions');
    if (!actions) return;
    const button = document.createElement('button');
    button.id = 'openBoardingDocuments';
    button.type = 'button';
    button.className = 'secondary';
    button.textContent = '📄 Contrato de pupilaje';
    button.addEventListener('click', () => showDocuments(lastHorseId));
    actions.appendChild(button);
  }
  async function showDocuments(horseId) {
    if (!admin()) return;
    const serial = ++viewSerial;
    const target = document.getElementById('content') || (typeof content !== 'undefined' ? content : null);
    if (!target) return;
    target.innerHTML = '<section class="card muted">Cargando documentos de pupilaje…</section>';
    const [contracts, horse] = await Promise.all([
      db.from('boarding_contracts').select('id,boarding_type,starts_on,status').eq('horse_id',horseId).order('created_at',{ascending:false}),
      db.from('horses').select('name').eq('id',horseId).single()
    ]);
    if (serial !== viewSerial) return;
    if (contracts.error || horse.error) {
      console.error('Error leyendo contratos:',contracts.error,horse.error);
      target.innerHTML='<section class="card error">No se pudieron consultar los contratos.</section>';
      return;
    }
    const ids=(contracts.data||[]).map(c=>c.id);
    let docs=[];
    if(ids.length){
      const result=await db.from('boarding_contract_documents')
        .select('id,boarding_contract_id,version,status,contract_snapshot,draft_pdf_path,signed_pdf_path,created_at,company_authorized_at,owner_signed_at')
        .in('boarding_contract_id',ids).order('created_at',{ascending:false});
      if(serial !== viewSerial) return;
      if(result.error){console.error(result.error);target.innerHTML='<section class="card error">No se pudieron leer los borradores. Comprueba los permisos.</section>';return;}
      docs=result.data||[];
    }
    target.innerHTML=`<button id="boardingDocsBack" class="ghost" type="button">← Volver al caballo</button>
      <section class="hero"><h2>📄 Contratos de pupilaje</h2><div>${esc(horse.data?.name||'Caballo')}</div></section>
      <p class="muted">Vista administrativa de solo lectura. No se puede firmar ni enviar desde aquí.</p>
      ${docs.map(d=>{
        const s=d.contract_snapshot||{};
        return `<article class="card"><div class="row"><strong>Versión ${esc(d.version)}</strong><span class="status">${esc(status[d.status]||d.status)}</span></div>
          <p><strong>Propietario:</strong> ${esc(s.owner?.name||'Pendiente')}</p>
          <p><strong>Modalidad:</strong> ${esc(({paddock:'Paddock',box:'Box',paddock_box:'Paddock + box'})[s.boarding?.modality]||s.boarding?.modality||'Pendiente')}</p>
          <p><strong>Inicio:</strong> ${esc(s.boarding?.start_description||'Pendiente')}</p>
          <p><strong>Servicios adicionales:</strong> ${esc(s.additional_services||'Pendiente de completar')}</p>
          <p><strong>Personas autorizadas:</strong> ${esc(s.authorized_handlers||'Pendiente de completar')}</p>
          <p><strong>Observaciones:</strong> ${esc(s.special_needs||'Pendiente de completar')}</p>
          <p class="muted">PDF borrador: ${d.draft_pdf_path?'Registrado':'No generado'} · PDF firmado: ${d.signed_pdf_path?'Registrado':'No firmado'}</p>
        </article>`;
      }).join('')||'<div class="card muted">Todavía no hay documentos de pupilaje.</div>'}`;
    document.getElementById('boardingDocsBack').onclick=()=>window.reopenHorseDetail?.(horseId);
    const title=document.getElementById('pageTitle');if(title)title.textContent='Contratos de pupilaje';
  }
  // Integración no invasiva con la función ya exportada por admin-horses-v2.js.
  function install() {
    if(typeof window.reopenHorseDetail!=='function' || window.reopenHorseDetail.__boardingDocsWrapped)return;
    const original=window.reopenHorseDetail;
    const wrapped=async function(horseId,...rest){
      lastHorseId=horseId;
      ++viewSerial;
      const result=await original.call(this,horseId,...rest);
      injectButton();
      return result;
    };
    wrapped.__boardingDocsWrapped=true;
    window.reopenHorseDetail=wrapped;
    // Existing inventory opens via lexical openHorse; observe its rendered detail.
  }
  const observer=new MutationObserver(()=>{install();if(admin())injectButton();});
  const root=typeof content!=='undefined'?content:document.body;
  observer.observe(root,{childList:true,subtree:true});
  install();
  // For inventory navigation, the current horse ID is not globally exposed.
  // Set via explicit integration in admin-horses-v2.js: window.setBoardingDocumentHorse(horseId).
  window.setBoardingDocumentHorse=horseId=>{lastHorseId=horseId;injectButton();};
})();
