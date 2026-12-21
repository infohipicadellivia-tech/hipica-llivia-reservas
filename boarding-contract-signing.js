/* Hípica de Llívia | Firma de contratos de pupilaje por enlace.
   Sustituye íntegramente boarding-contract-signing.js en firma-pupilaje-pruebas.
   Seguridad: la firma permanece bloqueada hasta validar un flujo de prueba
   con token válido, PDF final, evidencias y recuperación. */
(() => {
  'use strict';
  const PARAM = 'boarding_sign_token';
  const TOKEN_PATTERN = /^[0-9a-f]{64}$/;
  const ENABLE_SIGNATURE_SUBMISSION = false; // NO activar sin validación end-to-end.
  const query = new URLSearchParams(window.location.search);
  const token = query.get(PARAM);
  if (token === null) return;

  // Quitar el secreto de la barra de direcciones antes de cargar la vista.
  query.delete(PARAM);
  const cleanUrl = location.pathname + (query.toString() ? '?' + query.toString() : '') + location.hash;
  history.replaceState(history.state, '', cleanUrl);

  const init = () => {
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
            <h2>Identificación y aceptación</h2>
            <p class="bs-muted">Comprueba los datos y lee el contrato completo antes de aceptar.</p>
            <label for="bs-name">Nombre y apellidos del firmante</label>
            <input id="bs-name" name="signer_name" autocomplete="name" maxlength="200" required />
            <label for="bs-document">Documento de identidad</label>
            <input id="bs-document" name="signer_document" maxlength="50" autocomplete="off" required />
            <label class="bs-check"><input id="bs-reviewed" type="checkbox" required /> He abierto y revisado el PDF de esta versión.</label>
            <label class="bs-check"><input id="bs-accepted" type="checkbox" required /> Acepto expresamente el contrato de pupilaje mostrado.</label>
            <button id="bs-sign" type="submit" disabled>Firmar contrato</button>
            <p id="bs-sign-status" role="status" aria-live="polite" class="bs-muted"></p>
          </form>
          <p class="bs-warning">La firma todavía está deshabilitada en esta versión de pruebas. No compartas enlaces con propietarios.</p>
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
    const status = el('bs-status');
    const content = el('bs-content');
    const open = el('bs-open');
    const refresh = el('bs-refresh');
    const form = el('bs-form');
    const sign = el('bs-sign');
    let pdfUrl = '';
    let pdfUntil = 0;
    let loadedDocumentId = '';
    let busy = false;
    let hasOpenedPdf = false;

    if (!TOKEN_PATTERN.test(token)) {
      status.textContent = 'Enlace no válido. Solicita uno nuevo a Administración.';
      return;
    }

    async function invoke(functionName, body) {
      if (typeof db === 'undefined' || !db?.functions?.invoke) throw new Error('CLIENT_NOT_READY');
      const { data, error } = await db.functions.invoke(functionName, { body });
      if (error) {
        let code = 'SERVICE_UNAVAILABLE';
        try {
          if (error.context?.clone) {
            const payload = await error.context.clone().json();
            code = payload?.error || code;
          }
        } catch (_) { /* Respuesta no JSON */ }
        throw new Error(code);
      }
      if (!data?.success) throw new Error(data?.error || 'DOCUMENT_UNAVAILABLE');
      return data;
    }

    function showError(error) {
      const code = error?.message || '';
      status.textContent = code === 'TOKEN_INVALID_OR_EXPIRED'
        ? 'Enlace inválido, caducado o revocado.'
        : 'No se pudo consultar el contrato. Contacta con Administración.';
    }

    async function load() {
      if (busy) return false;
      busy = true;
      open.disabled = true;
      refresh.disabled = true;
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
        status.textContent = 'Enlace válido. Consulta el PDF antes de continuar.';
        return true;
      } catch (error) {
        pdfUrl = '';
        content.hidden = true;
        showError(error);
        return false;
      } finally {
        busy = false;
        open.disabled = false;
        refresh.disabled = false;
      }
    }

    open.addEventListener('click', async () => {
      const preview = window.open('about:blank', '_blank');
      if (preview) {
        preview.opener = null;
        preview.document.title = 'Contrato de pupilaje';
        preview.document.body.textContent = 'Preparando PDF privado…';
      }
      if (!pdfUrl || Date.now() >= pdfUntil - 5000) {
        if (!(await load())) { if (preview && !preview.closed) preview.close(); return; }
      }
      hasOpenedPdf = true;
      if (preview && !preview.closed) preview.location.replace(pdfUrl);
      else {
        const link = document.createElement('a');
        link.href = pdfUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Abrir PDF privado';
        content.appendChild(link);
        status.textContent = 'El navegador ha bloqueado la pestaña. Pulsa «Abrir PDF privado».';
      }
    });
    refresh.addEventListener('click', load);

    // La UI y los datos se preparan, pero el envío queda deliberadamente bloqueado.
    // Un checkbox o un click en "Consultar PDF" NO demuestran lectura ni identidad.
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!ENABLE_SIGNATURE_SUBMISSION) {
        el('bs-sign-status').textContent = 'Firma deshabilitada hasta validar el circuito completo.';
        return;
      }
      if (!hasOpenedPdf || !form.reportValidity()) return;
      sign.disabled = true;
      el('bs-sign-status').textContent = 'Procesando firma…';
      try {
        const response = await invoke('complete-boarding-contract-signature', {
          token,
          signer_name: el('bs-name').value.trim(),
          signer_document: el('bs-document').value.trim(),
          accepted: el('bs-accepted').checked === true
        });
        if (response.status !== 'signed') throw new Error('SIGNATURE_NOT_FINALIZED');
        el('bs-sign-status').textContent = 'Firma registrada. Solicita a Administración la copia definitiva firmada.';
      } catch (error) {
        el('bs-sign-status').textContent = 'No se ha podido confirmar la firma. No repitas la operación; contacta con Administración.';
      } finally { sign.disabled = !ENABLE_SIGNATURE_SUBMISSION; }
    });
    load();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
