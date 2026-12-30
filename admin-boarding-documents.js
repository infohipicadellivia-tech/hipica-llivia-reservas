/* Hipica de Llivia | Documentos de pupilaje.
   Versiones, anexo, PDF, autorizacion y enlaces de firma.
   Incluye consulta segura de PDF firmado para Administracion.
   No modifica contratos economicos ni consentimientos.
   Enlaces de firma: SOLO PRUEBAS hasta validar los controles de seguridad pendientes. */
(() => {
  'use strict';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const admin = () => typeof state !== 'undefined' && state?.profile?.active === true && state.profile.role === 'admin';
  const $ = id => document.getElementById(id);
  const labels = {draft:'Borrador',pending_signature:'Pendiente de firma',signed:'Firmado',cancelled:'Anulado'};
  const modalities = {paddock:'Paddock',box:'Box',paddock_box:'Paddock + box'};
  let lastHorseId = null, viewSerial = 0;
  const editable = d => d.status === 'draft' && !d.draft_pdf_path && !d.signed_pdf_path && !d.company_authorized_at && !d.owner_signed_at;
  const handlersConfirmed = s => {
    const v = String(s?.authorized_handlers ?? '').trim().toLowerCase();
    return !!v && !['pdt confirmar','pendiente','pendiente de confirmar'].includes(v);
  };

  function injectButton() {
    if (!admin() || !lastHorseId) return;
    const card = $('horseBoardingCard');
    if (!card || card.querySelector('#openBoardingDocuments')) return;
    const actions = card.querySelector('.admin-actions');
    if (!actions) return;
    const b = document.createElement('button');
    b.id = 'openBoardingDocuments'; b.type = 'button'; b.className = 'secondary';
    b.textContent = '📄 Contrato de pupilaje';
    b.addEventListener('click', () => showDocuments(lastHorseId));
    actions.appendChild(b);
  }

  async function showDocuments(horseId) {
    if (!admin() || !horseId) return;
    const serial = ++viewSerial;
    const target = $('content') || (typeof content !== 'undefined' ? content : null);
    if (!target) return;
    target.innerHTML = '<section class="card muted">Cargando documentos de pupilaje…</section>';
    const [contracts, horse] = await Promise.all([
      db.from('boarding_contracts').select('id,boarding_type,starts_on,status').eq('horse_id',horseId).order('created_at',{ascending:false}),
      db.from('horses').select('name').eq('id',horseId).single()
    ]);
    if (serial !== viewSerial) return;
    if (contracts.error || horse.error) {
      console.error('Error leyendo contratos:',contracts.error,horse.error);
      target.innerHTML = '<section class="card error">No se pudieron consultar los contratos.</section>'; return;
    }
    const ids = (contracts.data || []).map(c => c.id);
    let docs = [];
    if (ids.length) {
      const r = await db.from('boarding_contract_documents')
        .select('id,boarding_contract_id,version,status,contract_snapshot,draft_pdf_path,signed_pdf_path,created_at,company_authorized_at,owner_signed_at')
        .in('boarding_contract_id',ids).order('created_at',{ascending:false});
      if (serial !== viewSerial) return;
      if (r.error) { console.error('Error leyendo documentos:',r.error); target.innerHTML = '<section class="card error">No se pudieron leer los documentos. Comprueba los permisos.</section>'; return; }
      docs = r.data || [];
    }
    const latest = new Map();
    for (const d of docs) if (!latest.has(d.boarding_contract_id) || latest.get(d.boarding_contract_id).version < d.version) latest.set(d.boarding_contract_id,d);
    const locked = new Set(docs.filter(d => ['pending_signature','signed'].includes(d.status) || d.company_authorized_at || d.owner_signed_at).map(d => d.boarding_contract_id));
    target.innerHTML = `<button id="boardingDocsBack" class="ghost" type="button">← Volver al caballo</button>
      <section class="hero"><h2>📄 Contratos de pupilaje</h2><div>${esc(horse.data?.name || 'Caballo')}</div></section>
      <p class="muted">El anexo solo se edita antes de generar PDF. La firma está implementada, pero los enlaces siguen reservados a pruebas hasta completar las validaciones de seguridad pendientes. No compartir con clientes reales.</p>
      ${docs.map(d => {
        const s = d.contract_snapshot || {};
        const isLatest = latest.get(d.boarding_contract_id)?.id === d.id;
        const canVersion = isLatest && d.status === 'draft' && !!d.draft_pdf_path && !d.signed_pdf_path && !d.company_authorized_at && !d.owner_signed_at && !locked.has(d.boarding_contract_id);
        const canAuthorize = isLatest && d.status === 'draft' && !!d.draft_pdf_path && !d.signed_pdf_path && !d.company_authorized_at && !d.owner_signed_at && !locked.has(d.boarding_contract_id) && handlersConfirmed(s);
        const canToken = isLatest && d.status === 'pending_signature' && !!d.company_authorized_at && !d.owner_signed_at && !d.signed_pdf_path;
        const canViewSigned = d.status === 'signed' && !!d.signed_pdf_path && !!d.owner_signed_at;
        return `<article class="card" data-document-card="${esc(d.id)}">
          <div class="row"><strong>Versión ${esc(d.version)}</strong><span class="status">${esc(labels[d.status] || d.status)}</span></div>
          <p><strong>Propietario:</strong> ${esc(s.owner?.name || 'Pendiente')}</p>
          <p><strong>Modalidad:</strong> ${esc(modalities[s.boarding?.modality] || s.boarding?.modality || 'Pendiente')}</p>
          <p><strong>Inicio:</strong> ${esc(s.boarding?.start_description || 'Pendiente')}</p>
          <p><strong>Servicios adicionales:</strong> ${esc(s.additional_services || 'Pendiente de completar')}</p>
          <p><strong>Personas autorizadas:</strong> ${esc(s.authorized_handlers || 'Pendiente de completar')}</p>
          <p><strong>Observaciones:</strong> ${esc(s.special_needs || 'Pendiente de completar')}</p>
          <p class="muted">PDF borrador: ${d.draft_pdf_path ? 'Registrado' : 'No generado'} · PDF firmado: ${d.signed_pdf_path ? 'Registrado' : 'No firmado'}</p>
          ${d.draft_pdf_path ? `<button class="secondary" type="button" data-view-pdf="${esc(d.id)}">📄 Ver borrador (sin firma)</button>` : ''}
          ${canViewSigned ? `<button class="secondary" type="button" data-view-signed-pdf="${esc(d.id)}">✅ Ver PDF firmado</button>` : ''}
          ${editable(d) ? `<button class="secondary" type="button" data-edit-document="${esc(d.id)}">✏️ Editar anexo</button>` : ''}
          ${editable(d) && isLatest ? `<button class="secondary" type="button" data-generate-pdf="${esc(d.id)}">📄 Generar PDF borrador</button>` : ''}
          ${canVersion ? `<button class="secondary" type="button" data-new-version="${esc(d.id)}">＋ Crear nueva versión</button>` : ''}
          ${canAuthorize ? `<button class="secondary" type="button" data-authorize="${esc(d.id)}">✅ Autorizar contrato</button>` : ''}
          ${isLatest && d.status === 'draft' && d.draft_pdf_path && !handlersConfirmed(s) ? '<p class="muted">Para autorizar, confirma las personas autorizadas en una nueva versión (puede ser «Ninguna»).</p>' : ''}
          ${canToken ? `<button class="secondary" type="button" data-signing-token="${esc(d.id)}">🔗 Generar enlace de prueba</button>` : ''}
          <div data-token-host="${esc(d.id)}"></div>
          <div data-editor-host="${esc(d.id)}"></div>
        </article>`;
      }).join('') || '<div class="card muted">Todavía no hay documentos de pupilaje.</div>'}`;
    $('boardingDocsBack').addEventListener('click', () => window.reopenHorseDetail?.(horseId));
    if ($('pageTitle')) $('pageTitle').textContent = 'Contratos de pupilaje';

    async function openPdf(record, button, generating) {
      if (!admin() || serial !== viewSerial) return;
      const original = button.textContent; button.disabled = true;
      button.textContent = generating ? 'Generando PDF…' : 'Abriendo PDF…';
      const preview = window.open('about:blank','_blank');
      if (preview) { preview.opener = null; preview.document.title = 'Preparando contrato…'; preview.document.body.textContent = 'Preparando enlace privado…'; }
      try {
        const {data,error} = await db.functions.invoke('generate-boarding-contract-pdf-draft',{body:{document_id:record.id}});
        if (error || !data?.success || !data?.signed_url || (!generating && data.pdf_path !== record.draft_pdf_path)) throw error || new Error(data?.error || 'PDF_NOT_AVAILABLE');
        if (serial !== viewSerial || !admin()) {if (preview && !preview.closed) preview.close(); return;}
        if (preview && !preview.closed) preview.location.replace(data.signed_url);
        else {
          const link = document.createElement('a'); link.href = data.signed_url; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = 'Abrir PDF del contrato';
          button.closest('article')?.appendChild(link); alert('El navegador ha bloqueado la pestaña. Pulsa «Abrir PDF del contrato».');
        }
        if (generating) await showDocuments(horseId);
      } catch (err) { if (preview && !preview.closed) preview.close(); console.error('Error con PDF:',err); alert('No se pudo ' + (generating?'generar':'abrir') + ' el PDF.'); }
      finally { if (button.isConnected) {button.disabled = false;button.textContent = original;} }
    }

    // El enlace se crea solo en servidor, tras validar el rol admin.
    async function openSignedPdf(record, button) {
      if (!admin() || serial !== viewSerial || record.status !== 'signed' || !record.signed_pdf_path) return;
      const original = button.textContent;
      button.disabled = true;
      button.textContent = 'Abriendo PDF firmado…';
      const preview = window.open('about:blank', '_blank');
      if (preview) {
        preview.opener = null;
        preview.document.title = 'Preparando PDF firmado';
        preview.document.body.textContent = 'Comprobando permisos y preparando el documento privado…';
      }
      try {
        const {data, error} = await db.functions.invoke('get-boarding-signed-pdf', {body:{document_id:record.id}});
        if (error || data?.success !== true || !data?.signed_pdf_url || data.document_id !== record.id)
          throw error || new Error(data?.error || 'SIGNED_PDF_NOT_AVAILABLE');
        if (serial !== viewSerial || !admin()) { if (preview && !preview.closed) preview.close(); return; }
        if (preview && !preview.closed) preview.location.replace(data.signed_pdf_url);
        else {
          const link = document.createElement('a');
          link.href = data.signed_pdf_url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = 'Abrir PDF firmado (enlace temporal)';
          button.closest('article')?.appendChild(link);
          alert('El navegador bloqueó la pestaña. Pulsa «Abrir PDF firmado (enlace temporal)».');
        }
      } catch (err) {
        if (preview && !preview.closed) preview.close();
        console.error('Error abriendo PDF firmado:',err);
        alert('No se pudo abrir el PDF firmado. Comprueba tu sesión de Administración.');
      } finally {
        if (button.isConnected) { button.disabled = false; button.textContent = original; }
      }
    }
    target.querySelectorAll('[data-view-signed-pdf]').forEach(b => b.addEventListener('click', () => {
      const d = docs.find(x => x.id === b.dataset.viewSignedPdf);
      if (d?.status === 'signed') openSignedPdf(d,b);
    }));
    target.querySelectorAll('[data-view-pdf]').forEach(b => b.addEventListener('click', () => {const d = docs.find(x => x.id === b.dataset.viewPdf); if (d?.draft_pdf_path) openPdf(d,b,false);}));
    target.querySelectorAll('[data-generate-pdf]').forEach(b => b.addEventListener('click', () => {
      const d = docs.find(x => x.id === b.dataset.generatePdf);
      if (!d || !editable(d) || latest.get(d.boarding_contract_id)?.id !== d.id) return;
      if (confirm(`¿Generar el PDF de la versión ${d.version}? Después el anexo quedará bloqueado.`)) openPdf(d,b,true);
    }));
    target.querySelectorAll('[data-new-version]').forEach(b => b.addEventListener('click', async () => {
      if (!admin() || serial !== viewSerial) return;
      const d = docs.find(x => x.id === b.dataset.newVersion);
      if (!d || latest.get(d.boarding_contract_id)?.id !== d.id || locked.has(d.boarding_contract_id)) return;
      if (!confirm(`¿Crear una nueva versión editable desde la versión ${d.version}? Se conservará el PDF anterior.`)) return;
      const old = b.textContent; b.disabled = true; b.textContent = 'Creando versión…';
      try {const {data,error} = await db.rpc('admin_create_boarding_document_version',{p_document_id:d.id}); if (error || !data) throw error || new Error('VERSION_NOT_CREATED'); if (serial === viewSerial) await showDocuments(horseId);}
      catch (err) {console.error('Error creando versión:',err); alert('No se pudo crear la nueva versión.');}
      finally {if (b.isConnected) {b.disabled = false;b.textContent = old;}}
    }));
    target.querySelectorAll('[data-edit-document]').forEach(b => b.addEventListener('click', () => {const d = docs.find(x => x.id === b.dataset.editDocument);if (d) editAnnex(d,horseId,serial,b);}));

    target.querySelectorAll('[data-authorize]').forEach(b => b.addEventListener('click', async () => {
      if (!admin() || serial !== viewSerial) return;
      const d = docs.find(x => x.id === b.dataset.authorize);
      if (!d || latest.get(d.boarding_contract_id)?.id !== d.id || locked.has(d.boarding_contract_id) || !handlersConfirmed(d.contract_snapshot)) return;
      if (!confirm(`¿Has revisado el PDF de la versión ${d.version} y confirmado las condiciones particulares? Esta acción registrará la autorización administrativa y bloqueará nuevas versiones.`)) return;
      const old = b.textContent; b.disabled = true; b.textContent = 'Autorizando…';
      try {
        const {data,error} = await db.functions.invoke('authorize-boarding-contract-pdf',{body:{document_id:d.id}});
        if (error || data?.success !== true) throw error || new Error(data?.error || 'AUTHORIZATION_FAILED');
        if (serial === viewSerial) await showDocuments(horseId);
      } catch (err) {console.error('Error autorizando contrato:',err);alert('No se pudo autorizar el contrato. Revisa las condiciones y tu sesión.');}
      finally {if (b.isConnected) {b.disabled = false;b.textContent = old;}}
    }));

    target.querySelectorAll('[data-signing-token]').forEach(b => b.addEventListener('click', async () => {
      if (!admin() || serial !== viewSerial) return;
      const d = docs.find(x => x.id === b.dataset.signingToken);
      if (!d || d.status !== 'pending_signature' || !d.company_authorized_at) return;
      if (!confirm('Generar un enlace de PRUEBA revocará cualquier enlace anterior. No compartir con clientes reales hasta completar las validaciones de seguridad pendientes. ¿Continuar?')) return;
      const old = b.textContent; b.disabled = true; b.textContent = 'Generando enlace…';
      try {
        const {data,error} = await db.rpc('admin_create_boarding_signing_token',{p_document_id:d.id,p_valid_hours:72});
        if (error || !data?.[0]?.token) throw error || new Error('TOKEN_NOT_CREATED');
        if (serial !== viewSerial || !admin()) return;
        const host = target.querySelector(`[data-token-host="${d.id}"]`);
        if (!host) return;
        host.replaceChildren();
        const notice = document.createElement('p');
        notice.className = 'muted';
        notice.textContent = 'ENLACE DE FIRMA EN PRUEBAS. No compartir con clientes reales hasta completar las validaciones de seguridad pendientes. Caduca: ' + new Date(data[0].expires_at).toLocaleString('es-ES');
        const field = document.createElement('textarea');
        field.readOnly = true; field.rows = 3;
        field.setAttribute('aria-label','Enlace de firma de prueba');
        field.value = 'https://infohipicadellivia-tech.github.io/hipica-llivia-reservas/?boarding_sign_token=' + encodeURIComponent(data[0].token);
        const copy = document.createElement('button');
        copy.type = 'button';copy.className = 'secondary';copy.textContent = 'Copiar enlace de prueba';
        copy.addEventListener('click', async () => {try {await navigator.clipboard.writeText(field.value);copy.textContent = 'Copiado';} catch (_) {field.focus();field.select();alert('Copia el enlace seleccionado manualmente.');}});
        host.append(notice,field,copy);
      } catch (err) {console.error('Error generando enlace:',err);alert('No se pudo generar el enlace de prueba.');}
      finally {if (b.isConnected) {b.disabled = false;b.textContent = old;}}
    }));
  }

  function editAnnex(record,horseId,serial,button) {
    if (!admin() || !editable(record)) return;
    const host = document.querySelector(`[data-editor-host="${record.id}"]`);
    if (!host || host.querySelector('form')) return;
    const s = record.contract_snapshot || {};button.disabled = true;
    const form = document.createElement('form');
    form.innerHTML = `<label>Servicios adicionales<textarea name="services" rows="3" maxlength="2000">${esc(s.additional_services || '')}</textarea></label>
      <label>Personas autorizadas para manejo<textarea name="handlers" rows="3" maxlength="2000">${esc(s.authorized_handlers || '')}</textarea></label>
      <label>Observaciones / necesidades especiales<textarea name="needs" rows="3" maxlength="2000">${esc(s.special_needs || '')}</textarea></label>
      <button type="submit" class="primary">Guardar anexo</button><button type="button" class="ghost" data-cancel-annex>Cancelar</button><p role="status" aria-live="polite"></p>`;
    host.appendChild(form);
    form.querySelector('[data-cancel-annex]').addEventListener('click', () => {form.remove();button.disabled = false;});
    form.addEventListener('submit', async event => {
      event.preventDefault();if (!admin() || serial !== viewSerial) return;
      const submit = form.querySelector('[type="submit"]'),message = form.querySelector('[role="status"]'),values = new FormData(form);
      submit.disabled = true;message.textContent = 'Guardando…';
      const {error} = await db.rpc('admin_update_boarding_document_draft',{
        p_document_id:record.id,
        p_additional_services:String(values.get('services') || '').trim(),
        p_authorized_handlers:String(values.get('handlers') || '').trim(),
        p_special_needs:String(values.get('needs') || '').trim()
      });
      if (serial !== viewSerial || !form.isConnected) return;
      if (error) {console.error('Error guardando anexo:',error);message.textContent = 'No se pudo guardar. El borrador puede estar bloqueado o la sesión no tener permisos.';submit.disabled = false;return;}
      await showDocuments(horseId);
    });
  }

  function install() {
    if (typeof window.reopenHorseDetail !== 'function' || window.reopenHorseDetail.__boardingDocsWrapped) return;
    const original = window.reopenHorseDetail;
    const wrapped = async function(horseId,...rest) {
      lastHorseId = horseId;++viewSerial;
      const result = await original.call(this,horseId,...rest);injectButton();return result;
    };
    wrapped.__boardingDocsWrapped = true;window.reopenHorseDetail = wrapped;
  }
  const observer = new MutationObserver(() => {install();if (admin()) injectButton();});
  observer.observe(typeof content !== 'undefined' ? content : document.body,{childList:true,subtree:true});
  install();
  window.setBoardingDocumentHorse = horseId => {lastHorseId = horseId;injectButton();};
})();
