/* Hípica de Llívia | Documentos de pupilaje.
   Consulta, versiones, edición del anexo y PDF de borrador.
   Solo Administración. No firma ni modifica contratos económicos. */
(() => {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const admin = () => typeof state !== 'undefined' && state?.profile?.active === true && state.profile.role === 'admin';
  const $ = id => document.getElementById(id);
  const statusLabels = {draft:'Borrador',pending_signature:'Pendiente de firma',signed:'Firmado',cancelled:'Anulado'};
  const modalityLabels = {paddock:'Paddock',box:'Box',paddock_box:'Paddock + box'};
  let lastHorseId = null;
  let viewSerial = 0;

  function injectButton() {
    if (!admin() || !lastHorseId) return;
    const card = $('horseBoardingCard');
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

  const editable = d => d.status === 'draft' && !d.draft_pdf_path && !d.signed_pdf_path && !d.company_authorized_at && !d.owner_signed_at;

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
      console.error('Error leyendo contratos:', contracts.error, horse.error);
      target.innerHTML = '<section class="card error">No se pudieron consultar los contratos.</section>';
      return;
    }
    const ids = (contracts.data || []).map(c => c.id);
    let docs = [];
    if (ids.length) {
      const result = await db.from('boarding_contract_documents')
        .select('id,boarding_contract_id,version,status,contract_snapshot,draft_pdf_path,signed_pdf_path,created_at,company_authorized_at,owner_signed_at')
        .in('boarding_contract_id', ids).order('created_at', {ascending:false});
      if (serial !== viewSerial) return;
      if (result.error) {
        console.error('Error leyendo documentos:', result.error);
        target.innerHTML = '<section class="card error">No se pudieron leer los borradores. Comprueba los permisos.</section>';
        return;
      }
      docs = result.data || [];
    }
    const latestByContract = new Map();
    for (const d of docs) {
      const old = latestByContract.get(d.boarding_contract_id);
      if (!old || d.version > old.version) latestByContract.set(d.boarding_contract_id, d);
    }
    const lockedContracts = new Set(docs.filter(d => ['pending_signature','signed'].includes(d.status) || d.company_authorized_at || d.owner_signed_at).map(d => d.boarding_contract_id));
    target.innerHTML = `<button id="boardingDocsBack" class="ghost" type="button">← Volver al caballo</button>
      <section class="hero"><h2>📄 Contratos de pupilaje</h2><div>${esc(horse.data?.name || 'Caballo')}</div></section>
      <p class="muted">Edita el anexo mientras el borrador no tenga PDF. Para modificar un borrador con PDF, crea una nueva versión. Los documentos no se pueden firmar ni enviar desde aquí.</p>
      ${docs.map(d => {
        const s = d.contract_snapshot || {};
        const isLatest = latestByContract.get(d.boarding_contract_id)?.id === d.id;
        const canVersion = isLatest && d.status === 'draft' && !!d.draft_pdf_path && !d.signed_pdf_path && !d.company_authorized_at && !d.owner_signed_at && !lockedContracts.has(d.boarding_contract_id);
        return `<article class="card" data-document-card="${esc(d.id)}">
          <div class="row"><strong>Versión ${esc(d.version)}</strong><span class="status">${esc(statusLabels[d.status] || d.status)}</span></div>
          <p><strong>Propietario:</strong> ${esc(s.owner?.name || 'Pendiente')}</p>
          <p><strong>Modalidad:</strong> ${esc(modalityLabels[s.boarding?.modality] || s.boarding?.modality || 'Pendiente')}</p>
          <p><strong>Inicio:</strong> ${esc(s.boarding?.start_description || 'Pendiente')}</p>
          <p><strong>Servicios adicionales:</strong> ${esc(s.additional_services || 'Pendiente de completar')}</p>
          <p><strong>Personas autorizadas:</strong> ${esc(s.authorized_handlers || 'Pendiente de completar')}</p>
          <p><strong>Observaciones:</strong> ${esc(s.special_needs || 'Pendiente de completar')}</p>
          <p class="muted">PDF borrador: ${d.draft_pdf_path ? 'Registrado' : 'No generado'} · PDF firmado: ${d.signed_pdf_path ? 'Registrado' : 'No firmado'}</p>
          ${d.draft_pdf_path ? `<button class="secondary" type="button" data-view-boarding-pdf="${esc(d.id)}">📄 Ver PDF</button>` : ''}
          ${editable(d) ? `<button type="button" class="secondary" data-edit-document="${esc(d.id)}">✏️ Editar anexo</button>` : ''}
          ${editable(d) && isLatest ? `<button type="button" class="secondary" data-generate-boarding-pdf="${esc(d.id)}">📄 Generar PDF borrador</button>` : ''}
          ${canVersion ? `<button type="button" class="secondary" data-new-boarding-version="${esc(d.id)}">＋ Crear nueva versión</button>` : ''}
          <div data-editor-host="${esc(d.id)}"></div>
        </article>`;
      }).join('') || '<div class="card muted">Todavía no hay documentos de pupilaje.</div>'}`;

    $('boardingDocsBack').addEventListener('click', () => window.reopenHorseDetail?.(horseId));
    const title = $('pageTitle');
    if (title) title.textContent = 'Contratos de pupilaje';

    async function openPdf(record, button, generating) {
      if (!admin() || serial !== viewSerial) return;
      const originalText = button.textContent;
      button.disabled = true;
      button.textContent = generating ? 'Generando PDF…' : 'Abriendo PDF…';
      const preview = window.open('about:blank', '_blank');
      if (preview) {
        preview.opener = null;
        preview.document.title = 'Preparando contrato…';
        preview.document.body.textContent = 'Preparando enlace privado del contrato…';
      }
      try {
        const {data, error} = await db.functions.invoke('generate-boarding-contract-pdf-draft', {body:{document_id:record.id}});
        if (error || !data?.success || !data?.signed_url || (!generating && data.pdf_path !== record.draft_pdf_path)) {
          throw error || new Error(data?.error || 'PDF_NOT_AVAILABLE');
        }
        if (serial !== viewSerial || !admin()) { if (preview && !preview.closed) preview.close(); return; }
        if (preview && !preview.closed) {
          preview.location.replace(data.signed_url);
        } else {
          const link = document.createElement('a');
          link.href = data.signed_url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = 'Abrir PDF del contrato';
          const card = button.closest('article');
          if (card) card.appendChild(link);
          alert('El navegador ha bloqueado la pestaña. Pulsa «Abrir PDF del contrato».');
        }
        if (generating) await showDocuments(horseId);
      } catch (error) {
        if (preview && !preview.closed) preview.close();
        console.error('Error con PDF de pupilaje:', error);
        alert('No se pudo ' + (generating ? 'generar' : 'abrir') + ' el PDF. Revisa la sesión y los registros de la Edge Function.');
      } finally {
        if (button.isConnected) {
          button.disabled = false;
          button.textContent = originalText;
        }
      }
    }

    target.querySelectorAll('[data-view-boarding-pdf]').forEach(button => {
      button.addEventListener('click', () => {
        const record = docs.find(d => d.id === button.dataset.viewBoardingPdf);
        if (record?.draft_pdf_path) openPdf(record, button, false);
      });
    });
    target.querySelectorAll('[data-generate-boarding-pdf]').forEach(button => {
      button.addEventListener('click', () => {
        const record = docs.find(d => d.id === button.dataset.generateBoardingPdf);
        if (!record || !editable(record) || latestByContract.get(record.boarding_contract_id)?.id !== record.id) return;
        if (!confirm(`¿Generar el PDF de la versión ${record.version}? Después no podrás editar su anexo; para cambiarlo tendrás que crear otra versión.`)) return;
        openPdf(record, button, true);
      });
    });
    target.querySelectorAll('[data-new-boarding-version]').forEach(button => {
      button.addEventListener('click', async () => {
        if (!admin() || serial !== viewSerial) return;
        const record = docs.find(d => d.id === button.dataset.newBoardingVersion);
        if (!record || latestByContract.get(record.boarding_contract_id)?.id !== record.id || lockedContracts.has(record.boarding_contract_id)) return;
        if (!confirm(`¿Crear una nueva versión editable a partir de la versión ${record.version}? El PDF anterior se conservará.`)) return;
        const originalText = button.textContent;
        button.disabled = true;
        button.textContent = 'Creando versión…';
        try {
          const {data, error} = await db.rpc('admin_create_boarding_document_version', {p_document_id:record.id});
          if (error || !data) throw error || new Error('VERSION_NOT_CREATED');
          if (serial !== viewSerial) return;
          await showDocuments(horseId);
        } catch (error) {
          console.error('Error creando versión de pupilaje:', error);
          alert('No se pudo crear la nueva versión. Comprueba que sea la última y que no haya una versión autorizada.');
        } finally {
          if (button.isConnected) {button.disabled = false; button.textContent = originalText;}
        }
      });
    });
    target.querySelectorAll('[data-edit-document]').forEach(button => {
      button.addEventListener('click', () => {
        const record = docs.find(d => d.id === button.dataset.editDocument);
        if (record) editAnnex(record, horseId, serial, button);
      });
    });
  }

  function editAnnex(record, horseId, serial, button) {
    if (!admin() || !editable(record)) return;
    const host = document.querySelector(`[data-editor-host="${record.id}"]`);
    if (!host || host.querySelector('form')) return;
    const s = record.contract_snapshot || {};
    button.disabled = true;
    const form = document.createElement('form');
    form.innerHTML = `<label>Servicios adicionales<textarea name="services" rows="3" maxlength="2000">${esc(s.additional_services || '')}</textarea></label>
      <label>Personas autorizadas para manejo<textarea name="handlers" rows="3" maxlength="2000">${esc(s.authorized_handlers || '')}</textarea></label>
      <label>Observaciones / necesidades especiales<textarea name="needs" rows="3" maxlength="2000">${esc(s.special_needs || '')}</textarea></label>
      <button type="submit" class="primary">Guardar anexo</button>
      <button type="button" class="ghost" data-cancel-annex>Cancelar</button>
      <p role="status" aria-live="polite"></p>`;
    host.appendChild(form);
    form.querySelector('[data-cancel-annex]').addEventListener('click', () => {form.remove(); button.disabled = false;});
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!admin() || serial !== viewSerial) return;
      const submit = form.querySelector('[type="submit"]');
      const message = form.querySelector('[role="status"]');
      const values = new FormData(form);
      submit.disabled = true;
      message.textContent = 'Guardando…';
      const {error} = await db.rpc('admin_update_boarding_document_draft', {
        p_document_id: record.id,
        p_additional_services: String(values.get('services') || '').trim(),
        p_authorized_handlers: String(values.get('handlers') || '').trim(),
        p_special_needs: String(values.get('needs') || '').trim()
      });
      if (serial !== viewSerial || !form.isConnected) return;
      if (error) {
        console.error('Error guardando anexo:', error);
        message.textContent = 'No se pudo guardar. El borrador puede estar bloqueado o la sesión no tener permisos.';
        submit.disabled = false;
        return;
      }
      await showDocuments(horseId);
    });
  }

  function install() {
    if (typeof window.reopenHorseDetail !== 'function' || window.reopenHorseDetail.__boardingDocsWrapped) return;
    const original = window.reopenHorseDetail;
    const wrapped = async function(horseId, ...rest) {
      lastHorseId = horseId;
      ++viewSerial;
      const result = await original.call(this, horseId, ...rest);
      injectButton();
      return result;
    };
    wrapped.__boardingDocsWrapped = true;
    window.reopenHorseDetail = wrapped;
  }
  const observer = new MutationObserver(() => {install(); if (admin()) injectButton();});
  observer.observe(typeof content !== 'undefined' ? content : document.body, {childList:true,subtree:true});
  install();
  window.setBoardingDocumentHorse = horseId => {lastHorseId = horseId; injectButton();};
})();
