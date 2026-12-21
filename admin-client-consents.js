(() => {
  'use strict';
  // Hípica de Llívia: consentimientos de la ficha administrativa.
  // Se reutilizan las RPC existentes. Ninguna acción se ejecuta sin pulsación y confirmación.
  const isStaff = () => !!state?.profile && ['staff', 'admin'].includes(state.profile.role);
  const roleLabels = {
    self: 'Firma propia', parent: 'Padre o madre', guardian: 'Tutor/a legal',
    authorized_adult: 'Persona adulta autorizada'
  };
  const statusLabels = { valid: '✅ Vigente', historical: '📚 Histórico', not_signed: '⚠️ Pendiente' };
  const safe = value => esc(String(value ?? ''));
  const notify = message => toast(message);
  const asRow = value => Array.isArray(value) ? value[0] : value;
  const dateLabel = value => {
    if (!value) return '-';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '-' : date.toLocaleString('es-ES', {
      dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Madrid'
    });
  };
  const versionHasChoices = version => Number.parseFloat(version || '0') >= 1.1;
  function choice(value, version) {
    if (!versionHasChoices(version)) return 'No incluido en esta versión';
    if (value === true) return '✅ Sí';
    if (value === false) return '⛔ No';
    return '⚪ No consta';
  }

  async function openCustomerConsents(clientId) {
    if (!isStaff()) return notify('No tienes permisos de administración.');
    content.innerHTML = '<div class="card muted">Cargando consentimientos…</div>';
    const { data, error } = await db.rpc('admin_get_client_consents', { p_client_id: clientId });
    if (error) {
      console.error('Error cargando consentimientos:', error);
      content.innerHTML = `<button id="clientConsentsBackError" class="ghost" type="button">← Volver al cliente</button>
        <div class="card error">No se pudieron cargar los consentimientos.</div>`;
      document.getElementById('clientConsentsBackError').onclick = () => window.openAdminClient?.(clientId);
      return;
    }
    const rows = data || [];
    let correctionReadOk = true;
    const pendingByAcceptance = new Map();
    if (rows.some(row => row.acceptance_id)) {
      const pending = await db.rpc('admin_get_pending_consent_corrections', { p_client_id: clientId });
      if (pending.error) {
        correctionReadOk = false;
        console.error('No se pudieron consultar las correcciones:', pending.error);
      } else (pending.data || []).forEach(request => pendingByAcceptance.set(request.acceptance_id, request));
    }
    const validCount = rows.filter(row => row.consent_status === 'valid').length;
    content.innerHTML = `
      <button id="clientConsentsBack" class="ghost" type="button">← Volver al cliente</button>
      <section class="hero"><h2>📄 Consentimientos</h2><div>${validCount}/${rows.length} vigente(s)</div></section>
      <div style="display:grid;gap:12px">
      ${rows.map(item => `
        <article class="card" style="border-left:5px solid ${item.consent_status === 'valid' ? '#176b3a' : item.consent_status === 'historical' ? '#755817' : '#b42318'}">
          <div class="row"><div><h3 style="margin-bottom:4px">${safe(item.participant_name || 'Participante')}</h3>
            <div class="muted">${item.is_minor ? 'Menor' : 'Adulto'}</div></div>
            <strong>${statusLabels[item.consent_status] || safe(item.consent_status)}</strong></div>
          ${item.acceptance_id ? `
            <div style="margin-top:12px"><span class="status confirmed">v${safe(item.document_version || '-')}</span>
              <span class="muted">${dateLabel(item.accepted_at)}</span></div>
            <p class="muted">${item.is_minor ? 'Autorizado por' : 'Firmado por'}
              ${safe(item.signer_name || item.participant_name || '-')}
              · ${safe(roleLabels[item.signer_role] || item.signer_role || '-')}</p>
            <div style="display:grid;gap:7px;margin-top:12px">
              <div>🐴 <strong>Actividad y riesgos:</strong> ${item.explicit_acceptance === true ? '✅ Aceptados' : '⚠️ No consta aceptación'}</div>
              <div>🔐 <strong>Privacidad:</strong> ${choice(item.privacy_acknowledged, item.document_version)}</div>
              <div>📣 <strong>Comunicaciones comerciales:</strong> ${choice(item.marketing_consent, item.document_version)}</div>
              <div>📷 <strong>Imagen, fotografía y vídeo:</strong> ${choice(item.image_consent, item.document_version)}</div>
            </div>
            <button class="secondary" type="button" data-consent-pdf="${safe(item.acceptance_id)}" style="width:100%;margin-top:14px">📄 Ver PDF firmado</button>
            ${correctionMarkup(item, correctionReadOk, pendingByAcceptance)}
          ` : `
            <p class="muted">Esta persona todavía no tiene un consentimiento firmado.</p>
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px">
              <button class="secondary" type="button" data-client-consent-link="${safe(item.customer_participant_id)}" style="flex:1">🔗 Generar enlace de firma</button>
              <button class="ghost" type="button" data-client-consent-paper="${safe(item.customer_participant_id)}" style="flex:1">📄 Está firmado en papel</button>
            </div>`}
          <button class="secondary" type="button" data-consent-history="${safe(item.customer_participant_id)}"
            data-consent-history-name="${safe(item.participant_name || 'Participante')}"
            style="width:100%;margin-top:10px">📚 Ver histórico de consentimientos</button>
        </article>`).join('') || '<div class="card muted">Este cliente todavía no tiene participantes habituales.</div>'}
      </div>`;
    document.getElementById('pageTitle').textContent = 'Consentimientos';
    document.getElementById('clientConsentsBack').onclick = () => window.openAdminClient?.(clientId);
    content.querySelectorAll('[data-consent-pdf]').forEach(button => {
      button.onclick = () => openConsentPdf(button, button.dataset.consentPdf);
    });
    content.querySelectorAll('[data-consent-history]').forEach(button => {
      button.onclick = () => openParticipantHistory(clientId, button.dataset.consentHistory, button.dataset.consentHistoryName);
    });
    content.querySelectorAll('[data-consent-correction-request]').forEach(button => {
      button.onclick = () => requestCorrection(clientId, button);
    });
    content.querySelectorAll('[data-consent-correction-link]').forEach(button => {
      button.onclick = async () => {
        if (!isStaff() || !correctionReadOk) return;
        if (!confirm('Se revocará cualquier enlace de corrección anterior sin utilizar. ¿Generar uno nuevo?')) return;
        button.disabled = true;
        const old = button.textContent;
        button.textContent = 'Generando enlace…';
        try { await createCorrectionLink(button.dataset.consentCorrectionLink); }
        finally { if (button.isConnected) { button.disabled = false; button.textContent = old; } }
      };
    });
    content.querySelectorAll('[data-client-consent-link]').forEach(button => {
      button.onclick = () => createSigningLink(button);
    });
    content.querySelectorAll('[data-client-consent-paper]').forEach(button => {
      button.onclick = () => registerPaper(clientId, button);
    });
  }

  function correctionMarkup(item, readOk, pendingMap) {
    if (!item.acceptance_id || item.consent_status !== 'valid') return '';
    if (!readOk) return '<p class="muted">No se pudo consultar el estado de corrección. Recarga antes de gestionarla.</p>';
    const pending = pendingMap.get(item.acceptance_id);
    if (pending) return `<div class="notice" style="margin-top:12px;background:#fff4d6;color:#6e5019">
      ⏳ Corrección pendiente de nueva firma. La aceptación original todavía no está sustituida.
      <div class="muted" style="margin-top:4px">Motivo: ${safe(pending.reason || '')}</div></div>
      <button class="secondary" type="button" data-consent-correction-link="${safe(pending.request_id)}" style="width:100%;margin-top:8px">🔗 Generar nuevo enlace de corrección</button>`;
    return `<button class="ghost" type="button" data-consent-correction-request="${safe(item.acceptance_id)}" style="width:100%;margin-top:8px">✏️ Solicitar corrección</button>`;
  }

  async function requestCorrection(clientId, button) {
    if (!isStaff()) return;
    const acceptanceId = button.dataset.consentCorrectionRequest;
    const input = prompt('Motivo de la corrección (10 a 1000 caracteres):\n\nEjemplo: El firmante registró únicamente su nombre, sin apellido.');
    if (input === null) return;
    const reason = input.trim();
    if (reason.length < 10 || reason.length > 1000) return notify('El motivo debe tener entre 10 y 1000 caracteres.');
    if (!confirm('¿Registrar esta solicitud de corrección?\n\nLa firma anterior se conservará y no quedará sustituida hasta recibir una nueva firma.')) return;
    button.disabled = true;
    button.textContent = 'Solicitando corrección…';
    try {
      const existing = await db.rpc('admin_get_pending_consent_corrections', { p_client_id: clientId });
      if (existing.error) throw existing.error;
      if ((existing.data || []).some(r => r.acceptance_id === acceptanceId)) {
        notify('Ya existe una solicitud pendiente.');
        return await openCustomerConsents(clientId);
      }
      const { data: requestId, error } = await db.rpc('admin_request_consent_correction', {
        p_acceptance_id: acceptanceId, p_reason: reason
      });
      if (error) {
        if (error.code === '23505') { notify('Ya existe una solicitud pendiente.'); return await openCustomerConsents(clientId); }
        throw error;
      }
      if (!requestId) throw new Error('REQUEST_ID_MISSING');
      notify('Solicitud registrada. Vamos a generar el enlace de corrección.');
      await createCorrectionLink(requestId);
      await openCustomerConsents(clientId);
    } catch (error) {
      console.error('Error solicitando corrección:', error);
      notify('No se pudo completar la solicitud. Revisa el estado antes de repetirla.');
      await openCustomerConsents(clientId);
    } finally {
      if (button.isConnected) { button.disabled = false; button.textContent = '✏️ Solicitar corrección'; }
    }
  }

  async function createCorrectionLink(requestId) {
    try {
      const { data, error } = await db.rpc('admin_create_consent_correction_token', {
        p_request_id: requestId, p_valid_hours: 72
      });
      if (error) throw error;
      const result = asRow(data);
      if (!result?.token) throw new Error('CORRECTION_TOKEN_MISSING');
      const url = new URL(window.location.pathname, window.location.origin);
      url.searchParams.set('consent', result.token);
      let copied = false;
      try { await navigator.clipboard.writeText(url.href); copied = true; }
      catch (clipboardError) { console.warn('No se pudo copiar:', clipboardError); }
      alert('Enlace de corrección generado para ' + (result.participant_name || 'participante') +
        '.\nVersión: ' + (result.document_version || '-') +
        '.\nCaduca: ' + dateLabel(result.expires_at) +
        '.\n' + (copied ? 'Enlace copiado al portapapeles.' : 'Copia el enlace en la siguiente ventana.') +
        '\nNo se envía automáticamente al cliente.');
      prompt('Copia y conserva el enlace de corrección:', url.href);
      return true;
    } catch (error) {
      console.error('Error generando enlace de corrección:', error);
      notify('La solicitud puede estar pendiente, pero no se generó el enlace. Recarga la ficha y utiliza «Generar nuevo enlace de corrección».');
      return false;
    }
  }

  async function createSigningLink(button) {
    if (!isStaff()) return;
    const original = button.textContent;
    button.disabled = true;
    button.textContent = 'Generando enlace…';
    try {
      const { data, error } = await db.rpc('admin_create_customer_participant_consent_token', {
        p_customer_participant_id: button.dataset.clientConsentLink, p_valid_hours: 72
      });
      if (error) {
        if ((error.message || '').includes('CONSENT_ALREADY_ACCEPTED')) return notify('Esta persona ya tiene el consentimiento digital firmado.');
        if ((error.message || '').includes('ACTIVE_LIABILITY_DOCUMENT_NOT_FOUND')) return notify('No existe un documento de consentimiento activo.');
        throw error;
      }
      const result = asRow(data);
      if (!result?.token) throw new Error('CONSENT_TOKEN_MISSING');
      const url = 'https://infohipicadellivia-tech.github.io/hipica-llivia-reservas/?consent=' + encodeURIComponent(result.token);
      let copied = false;
      try { await navigator.clipboard.writeText(url); copied = true; }
      catch (e) { console.warn('No se pudo copiar automáticamente:', e); }
      alert('Enlace de consentimiento generado.\n\nParticipante: ' + result.participant_name +
        '\nVersión: ' + result.document_version + '\nCaducidad: 72 horas.\n\n' +
        (copied ? 'El enlace se ha copiado al portapapeles.' : 'Copia el enlace en la siguiente ventana.'));
      prompt('Copia este enlace de consentimiento:', url);
    } catch (error) {
      console.error('Error generando enlace:', error);
      notify('No se pudo generar el enlace de firma.');
    } finally { if (button.isConnected) { button.disabled = false; button.textContent = original; } }
  }

  async function registerPaper(clientId, button) {
    if (!isStaff()) return;
    if (!confirm('¿Confirmas que has comprobado el consentimiento firmado en papel?\n\nSe registrarán automáticamente la fecha, la hora y tu usuario.')) return;
    const old = button.textContent;
    button.disabled = true;
    button.textContent = 'Registrando…';
    try {
      const { error } = await db.rpc('admin_register_customer_participant_paper_consent', {
        p_customer_participant_id: button.dataset.clientConsentPaper
      });
      if (error) {
        if ((error.message || '').includes('DIGITAL_CONSENT_ALREADY_ACCEPTED')) return notify('Esta persona ya tiene el consentimiento digital firmado.');
        throw error;
      }
      notify('Consentimiento en papel registrado.');
      await openCustomerConsents(clientId);
    } catch (error) {
      console.error('Error registrando papel:', error);
      notify('No se pudo registrar el consentimiento en papel.');
    } finally { if (button.isConnected) { button.disabled = false; button.textContent = old; } }
  }

  function historyStatusLabel(row) {
    return ({
      revoked: '⛔ Revocado', replaced: '📚 Sustituido',
      correction_pending: '⏳ Corrección pendiente',
      accepted: '📄 Registrada (vigencia no verificada)',
      unknown: '⚪ Sin clasificar'
    })[row.consent_status] || '⚪ Sin clasificar';
  }

  async function openParticipantHistory(clientId, participantId, participantName) {
    if (!isStaff()) return notify('No tienes permisos de administración.');
    if (!participantId) return notify('No se ha identificado al participante.');
    content.innerHTML = '<div class="card muted">Cargando histórico de consentimientos…</div>';
    const [historyResult, currentResult] = await Promise.all([
      db.rpc('admin_get_participant_consent_history', { p_customer_participant_id: participantId }),
      db.rpc('admin_get_client_consents', { p_client_id: clientId })
    ]);
    if (historyResult.error || currentResult.error) {
      console.error('Error consultando histórico/vigencia:', historyResult.error, currentResult.error);
      content.innerHTML = `<button id="consentHistoryBack" class="ghost" type="button">← Volver a consentimientos</button>
        <div class="card error">No se pudo consultar el histórico o comprobar la vigencia. No se ofrecen acciones de revocación.</div>`;
    } else {
      const rows = Array.isArray(historyResult.data) ? historyResult.data : [];
      // La consulta histórica por sí sola no demuestra vigencia.
      // Solo ofrecer revocación para la aceptación marcada 'valid' por la consulta administrativa actual.
      const validIds = new Set((currentResult.data || [])
        .filter(r => r.customer_participant_id === participantId && r.consent_status === 'valid')
        .map(r => r.acceptance_id).filter(Boolean));
      content.innerHTML = `
        <button id="consentHistoryBack" class="ghost" type="button">← Volver a consentimientos</button>
        <section class="hero"><h2>📚 Histórico de consentimientos</h2>
          <div>${safe(participantName || 'Participante')} · ${rows.length} aceptación(es)</div></section>
        <p class="muted">Se conservan las firmas y PDF históricos. La vigencia se comprueba por separado.</p>
        ${rows.map(row => `
          <article class="card" style="border-left:5px solid ${validIds.has(row.acceptance_id) ? '#176b3a' : '#a18a61'};margin-bottom:12px">
            <div class="row"><strong>Versión ${safe(row.document_version || '-')}</strong>
              <span>${historyStatusLabel(row)}</span></div>
            <p class="muted">Firmado: ${dateLabel(row.accepted_at)}</p>
            <div><strong>Participante al firmar:</strong> ${row.participant_name_snapshot ? safe(row.participant_name_snapshot) : '⚪ No consta nombre histórico verificado'}</div>
            ${row.participant_birth_date ? `<div><strong>Nacimiento:</strong> ${safe(row.participant_birth_date)}</div>` : ''}
            <div><strong>Firmante:</strong> ${safe(row.signer_name || '-')} · ${safe(roleLabels[row.signer_role] || row.signer_role || '-')}</div>
            <div><strong>Tipo de aceptación:</strong> ${safe(row.acceptance_method || '-')}</div>
            <div><strong>Riesgos:</strong> ${row.explicit_acceptance === true ? '✅ Aceptados' : '⚪ No consta'}</div>
            <div><strong>Privacidad:</strong> ${choice(row.privacy_acknowledged, row.document_version)}</div>
            <div><strong>Comercial:</strong> ${choice(row.marketing_consent, row.document_version)}</div>
            <div><strong>Imagen:</strong> ${choice(row.image_consent, row.document_version)}</div>
            ${row.replaced_at ? `<p class="muted">Sustituida: ${dateLabel(row.replaced_at)}</p>` : ''}
            ${row.revoked_at ? `<p class="muted">Revocada: ${dateLabel(row.revoked_at)}</p>` : ''}
            ${row.replacement_reason ? `<p><strong>Motivo de sustitución:</strong> ${safe(row.replacement_reason)}</p>` : ''}
            ${row.correction_status === 'pending' ? `<p class="notice">⏳ Solicitud de corrección pendiente${row.correction_reason ? ': ' + safe(row.correction_reason) : ''}</p>` : ''}
            <div class="admin-actions" style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">
              ${row.pdf_available ? `<button class="secondary" type="button" data-history-pdf="${safe(row.acceptance_id)}">📄 Ver PDF original</button>` : '<span class="muted">PDF no disponible</span>'}
              ${validIds.has(row.acceptance_id) && !row.revoked_at && !row.replaced_at
                ? `<button class="danger" type="button" data-history-revoke="${safe(row.acceptance_id)}">⛔ Revocar consentimiento</button>` : ''}
            </div>
          </article>
        `).join('') || '<div class="card muted">No hay aceptaciones registradas.</div>'}`;
    }
    document.getElementById('pageTitle').textContent = 'Histórico de consentimientos';
    document.getElementById('consentHistoryBack').onclick = () => openCustomerConsents(clientId);
    content.querySelectorAll('[data-history-pdf]').forEach(button => {
      button.onclick = () => openConsentPdf(button, button.dataset.historyPdf);
    });
    content.querySelectorAll('[data-history-revoke]').forEach(button => {
      button.onclick = () => revokeConsent(button, clientId, participantId, participantName);
    });
    window.scrollTo(0, 0);
    content.scrollTop = 0;
  }

  async function revokeConsent(button, clientId, participantId, participantName) {
    if (!isStaff()) return notify('No tienes permisos de administración.');
    const acceptanceId = button.dataset.historyRevoke;
    const input = prompt('Indica el motivo de revocación (10 a 1000 caracteres):');
    if (input === null) return;
    const reason = input.trim();
    if (reason.length < 10 || reason.length > 1000) return notify('El motivo debe tener entre 10 y 1000 caracteres.');
    if (!confirm('¿Confirmas que quieres REVOCAR este consentimiento?\n\nDejará de considerarse válido. La firma y el PDF histórico se conservarán.')) return;
    button.disabled = true;
    const old = button.textContent;
    button.textContent = 'Revocando…';
    try {
      const { data, error } = await db.rpc('admin_revoke_consent_acceptance', {
        p_acceptance_id: acceptanceId, p_reason: reason
      });
      if (error) throw error;
      if (data !== true) throw new Error('REVOCATION_NOT_CONFIRMED');
      notify('Consentimiento revocado correctamente.');
      await openParticipantHistory(clientId, participantId, participantName);
    } catch (error) {
      console.error('Error revocando consentimiento:', error);
      notify('No se pudo revocar. Comprueba el estado antes de repetirlo.');
    } finally {
      if (button.isConnected) { button.disabled = false; button.textContent = old; }
    }
  }

  async function openConsentPdf(button, acceptanceId) {
    const pdfWindow = window.open('', '_blank');
    if (pdfWindow) pdfWindow.document.write('<div style="font-family:Arial,sans-serif;padding:30px">Preparando documento firmado…</div>');
    const original = button.textContent;
    button.disabled = true;
    button.textContent = 'Preparando PDF…';
    try {
      const { data, error } = await db.functions.invoke('generate-consent-pdf', {
        body: { acceptance_id: acceptanceId }
      });
      if (error || data?.success !== true || !data?.signed_url) {
        console.error('Error generando PDF:', error, data);
        if (pdfWindow) pdfWindow.close();
        let detail = data?.error || error?.message || 'Error desconocido';
        if (error?.context && typeof error.context.clone === 'function') {
          try { detail = (await error.context.clone().json())?.error || detail; } catch (_) { /* respuesta no JSON */ }
        }
        return notify('No se pudo preparar el PDF: ' + detail);
      }
      if (pdfWindow) pdfWindow.location.href = data.signed_url;
      else window.location.href = data.signed_url;
      notify(data.reused ? 'PDF firmado abierto.' : 'PDF firmado generado y guardado.');
    } catch (error) {
      console.error('Error abriendo PDF:', error);
      if (pdfWindow) pdfWindow.close();
      notify('No se pudo abrir el PDF firmado.');
    } finally { if (button.isConnected) { button.disabled = false; button.textContent = original; } }
  }

  window.openCustomerConsents = openCustomerConsents;
})();
