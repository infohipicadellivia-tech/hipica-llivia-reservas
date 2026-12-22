/* Hípica de Llívia | Firma de pupilaje | PRUEBA CONTROLADA.
   Solo se habilita el formulario para el documento ficticio de Blanca.
   IMPORTANTE: la restricción de frontend no sustituye una restricción de servidor.
   No publicar en main ni compartir enlaces reales antes de validar el circuito. */
(() => {
  'use strict';
  const PARAM = 'boarding_sign_token';
  const TOKEN_PATTERN = /^[0-9a-f]{64}$/;
  const ENABLE_SIGNATURE_SUBMISSION = true;
  const TEST_DOCUMENT_ID = 'fd571f60-11c9-4d78-b41a-add07939ac92';
  const TEST_SIGNER_NAME = 'BLANCA SERRANO ALGUERO';
  const TEST_SIGNER_DOCUMENT = 'TEST-BLANCA';
  const query = new URLSearchParams(location.search);
  const token = query.get(PARAM);
  if (token === null) return;
  query.delete(PARAM);
  history.replaceState(history.state, '', location.pathname + (query.toString() ? '?' + query.toString() : '') + location.hash);

  function init() {
    const app = document.getElementById('app');
    if (app) app.hidden = true;
    const root = document.createElement('main');
    root.id = 'boardingSigning';
    root.setAttribute('aria-label', 'Contrato de pupilaje');
    root.innerHTML = `
      <section class="bs-panel">
        <p class="bs-brand">HÍPICA DE LLÍVIA</p>
        <h1>Contrato de pupilaje</h1>
        <p id="bs-status" role="status" aria-live="polite">Validando el enlace…</p>
        <section id="bs-content" hidden>
          <dl class="bs-details">
            <div><dt>Caballo</dt><dd id="bs-horse"></dd></div>
            <div><dt>Propietario</dt><dd id="bs-owner"></dd></div>
            <div><dt>Versión del contrato</dt><dd id="bs-version"></dd></div>
            <div><dt>Caducidad del enlace</dt><dd id="bs-expires"></dd></div>
          </dl>
          <div class="bs-actions">
            <button id="bs-open" type="button">Consultar PDF completo</button>
            <button id="bs-refresh" type="button" class="bs-secondary">Renovar acceso al PDF</button>
          </div>
          <form id="bs-form" novalidate>
            <h2>Identificación y aceptación de prueba</h2>
            <p class="bs-muted">Esta prueba usa un documento ficticio sin validez contractual.</p>
            <label for="bs-name">Nombre y apellidos del firmante</label>
            <input id="bs-name" name="signer_name" autocomplete="name" maxlength="200" required />
            <label for="bs-document">Identificador de prueba</label>
            <input id="bs-document" name="signer_document" maxlength="50" autocomplete="off" required />
            <label class="bs-check"><input id="bs-reviewed" type="checkbox" required /> He abierto y revisado el PDF de esta versión.</label>
            <label class="bs-check"><input id="bs-accepted" type="checkbox" required /> Acepto expresamente el documento ficticio de prueba mostrado.</label>
            <button id="bs-sign" type="submit" disabled>Firmar documento de prueba</button>
            <p id="bs-sign-status" role="status" aria-live="polite" class="bs-muted"></p>
          </form>
          <p class="bs-warning" id="bs-warning">SOLO PRUEBAS. No compartir enlaces con propietarios ni utilizar como firma contractual real.</p>
        </section>
      </section>`;
    const style = document.createElement('style');
    style.textContent = `
      #boardingSigning{min-height:100vh;padding:clamp(16px,4vw,42px);background:#f2f7f3;color:#213b2c;font:16px/1.5 system-ui,-apple-system,sans-serif;box-sizing:border-box}
      #boardingSigning *{box-sizing:border-box}
      #boardingSigning .bs-panel{max-width:760px;margin:24px auto;padding:clamp(20px,4vw,38px);border:1px solid #d7e5da;border-radius:18px;background:white;box-shadow:0 8px 28px #173c2612}
      #boardingSigning .bs-brand{font-size:12px;font-weight:800;letter-spacing:.12em;color:#326a50}
      #boardingSigning h1{font-size:clamp(26px,5vw,34px);margin:4px 0 20px}
      #boardingSigning h2{font-size:21px;margin:24px 0 12px}
      #boardingSigning .bs-details>div{padding:8px 0;border-bottom:1px solid #e4eee6}
      #boardingSigning dt{font-weight:700}
      #boardingSigning dd{margin:0;overflow-wrap:anywhere}
      #boardingSigning .bs-actions{display:flex;flex-wrap:wrap;gap:10px;margin:22px 0}
      #boardingSigning button{background:#214d3d;color:white;border:0;border-radius:9px;padding:12px 16px;min-height:44px;font:inherit;cursor:pointer}
      #boardingSigning button.bs-secondary{background:#e2eee6;color:#214d3d}
      #boardingSigning button:disabled{background:#89998e;color:#fff;cursor:not-allowed}
      #boardingSigning button:focus-visible,#boardingSigning input:focus-visible{outline:3px solid #72ae88;outline-offset:2px}
      #boardingSigning form>label:not(.bs-check){display:block;font-weight:650;margin:14px 0 5px}
      #boardingSigning input:not([type=checkbox]){display:block;width:100%;padding:12px;border:1px solid #91a99a;border-radius:8px;font:inherit}
      #boardingSigning .bs-check{display:flex;gap:10px;align-items:flex-start;margin:16px 0}
      #boardingSigning .bs-check input{margin-top:5px;flex-shrink:0}
      #boardingSigning .bs-muted{color:#53695a}
      #boardingSigning .bs-warning{background:#fff5d9;color:#634500;border-radius:9px;padding:12px}
      @media(prefers-color-scheme:dark){#boardingSigning{background:#17271d;color:#eaf3eb}#boardingSigning .bs-panel{background:#263a2d;border-color:#405b48}#boardingSigning .bs-details>div{border-color:#405b48}#boardingSigning .bs-muted{color:#c5d8c9}#boardingSigning .bs-warning{background:#4c3c18;color:#ffe5a8}}
    `;
    document.head.appendChild(style);
    document.body.appendChild(root);
    const el = id => root.querySelector('#' + id);
    const status = el('bs-status'), content = el('bs-content');
    const open = el('bs-open'), refresh = el('bs-refresh');
    const form = el('bs-form'), sign = el('bs-sign');
    let pdfUrl = '', pdfUntil = 0, loadedDocumentId = '', busy = false, hasOpenedPdf = false, submitted = false;
    const allowed = () => ENABLE_SIGNATURE_SUBMISSION && loadedDocumentId === TEST_DOCUMENT_ID && !submitted;
    const updateSignButton = () => { sign.disabled = !allowed() || busy; };
    if (!TOKEN_PATTERN.test(token)) { status.textContent = 'Enlace no válido. Solicita uno nuevo a Administración.'; return; }

    async function invoke(functionName, body) {
      if (typeof db === 'undefined' || !db?.functions?.invoke) throw new Error('CLIENT_NOT_READY');
      const { data, error } = await db.functions.invoke(functionName, { body });
      if (error) {
        let code = 'SERVICE_UNAVAILABLE';
        try { const payload = await error.context?.clone()?.json(); code = payload?.error || code; } catch (_) {}
        throw new Error(code);
      }
      if (!data?.success) throw new Error(data?.error || 'DOCUMENT_UNAVAILABLE');
      return data;
    }
    function showError(error) {
      status.textContent = error?.message === 'TOKEN_INVALID_OR_EXPIRED'
        ? 'Enlace inválido, caducado o revocado.'
        : 'No se pudo consultar el contrato. Contacta con Administración.';
    }
    async function load() {
      if (busy) return false;
      busy = true; open.disabled = true; refresh.disabled = true; updateSignButton();
      status.textContent = 'Comprobando el enlace y el documento…';
      try {
        const result = await invoke('view-boarding-contract-for-signing', { token });
        if (!result.pdf_url || !result.document_id) throw new Error('DOCUMENT_UNAVAILABLE');
        if (loadedDocumentId && loadedDocumentId !== result.document_id) throw new Error('DOCUMENT_CHANGED');
        loadedDocumentId = result.document_id;
        pdfUrl = result.pdf_url;
        const seconds = Number(result.pdf_url_expires_in);
        pdfUntil = Date.now() + (Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 60) : 60) * 1000;
        el('bs-horse').textContent = String(result.horse_name || 'No informado');
        el('bs-owner').textContent = String(result.owner_name || 'No informado');
        el('bs-version').textContent = String(result.contract_version ?? 'No informada');
        const expires = new Date(result.expires_at);
        el('bs-expires').textContent = Number.isNaN(expires.getTime()) ? 'No disponible' : expires.toLocaleString('es-ES');
        content.hidden = false;
        if (allowed()) {
          el('bs-name').value = TEST_SIGNER_NAME;
          el('bs-document').value = TEST_SIGNER_DOCUMENT;
        }
        el('bs-form').hidden = !allowed();
        status.textContent = 'Enlace válido. Consulta el PDF antes de continuar.';
        return true;
      } catch (error) {
        pdfUrl = ''; content.hidden = true; showError(error); return false;
      } finally { busy = false; open.disabled = false; refresh.disabled = false; updateSignButton(); }
    }
    open.addEventListener('click', async () => {
      const preview = window.open('about:blank', '_blank');
      if (preview) { preview.opener = null; preview.document.title = 'Contrato de pupilaje'; preview.document.body.textContent = 'Preparando PDF privado…'; }
      if (!pdfUrl || Date.now() >= pdfUntil - 5000) {
        if (!(await load())) { if (preview && !preview.closed) preview.close(); return; }
      }
      if (preview && !preview.closed) preview.location.replace(pdfUrl);
      else {
        const link = document.createElement('a');
        link.href = pdfUrl; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = 'Abrir PDF privado';
        content.appendChild(link);
        status.textContent = 'El navegador bloqueó la pestaña. Pulsa «Abrir PDF privado».';
      }
      hasOpenedPdf = true;
    });
    refresh.addEventListener('click', load);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!allowed() || !hasOpenedPdf || !form.reportValidity()) {
        el('bs-sign-status').textContent = 'Revisa el PDF y completa las casillas de aceptación.';
        return;
      }
      const name = el('bs-name').value.trim(), documentValue = el('bs-document').value.trim();
      if (name !== TEST_SIGNER_NAME || documentValue !== TEST_SIGNER_DOCUMENT) {
        el('bs-sign-status').textContent = 'Esta prueba solo admite la identidad ficticia TEST-BLANCA registrada previamente.';
        return;
      }
      if (!confirm('PRUEBA SIN VALIDEZ CONTRACTUAL: ¿Enviar la aceptación del documento ficticio y generar el PDF de prueba?')) return;
      submitted = true; updateSignButton();
      el('bs-sign-status').textContent = 'Procesando firma de prueba…';
      try {
        const response = await invoke('complete-boarding-contract-signature', {
          token, signer_name: name, signer_document: documentValue, accepted: true
        });
        if (response.status !== 'signed' || response.document_id !== TEST_DOCUMENT_ID) throw new Error('SIGNATURE_NOT_FINALIZED');
        el('bs-sign-status').textContent = 'Firma de prueba registrada. Verifica el PDF definitivo y las evidencias en Administración.';
        sign.textContent = 'Prueba completada';
      } catch (error) {
        // No permitir reintentos automáticos: puede existir un PDF subido pero no finalizado.
        el('bs-sign-status').textContent = 'No se ha confirmado el cierre. No repitas la operación: revisa el estado en Supabase antes de recuperar.';
        console.warn('Resultado de firma de prueba no confirmado:', error?.message);
      }
    });
    load();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
