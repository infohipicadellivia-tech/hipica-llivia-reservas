/* Hípica de Llívia | Firma manuscrita de pupilaje | SOLO PRUEBAS.
   Sustituir en rama firma-pupilaje-pruebas. NO publicar para clientes.
   La restricción del documento en JS NO es un control de seguridad del servidor. */
(() => {
  'use strict';
  const PARAM = 'boarding_sign_token';
  const TEST_DOCUMENT_ID = '7fe27418-cf43-4159-ab6c-0fb9a1d43766';
  const TEST_NAME = 'BLANCA SERRANO ALGUERO';
  const TEST_ID = 'TEST-BLANCA';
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
          <form id="bs-form" novalidate hidden>
            <h2>Firma manuscrita de prueba</h2>
            <p class="bs-muted">Solo para el documento ficticio de Blanca, sin validez contractual.</p>
            <label for="bs-name">Nombre y apellidos</label>
            <input id="bs-name" name="signer_name" autocomplete="name" maxlength="200" required />
            <label for="bs-document">Identificador de prueba</label>
            <input id="bs-document" name="signer_document" maxlength="50" autocomplete="off" required />
            <label for="bs-canvas">Dibuja tu firma con el dedo, ratón o lápiz digital</label>
            <div class="bs-canvas-wrap"><canvas id="bs-canvas" aria-label="Zona para dibujar la firma"></canvas></div>
            <button id="bs-clear" type="button" class="bs-secondary">Limpiar firma</button>
            <label class="bs-check"><input id="bs-reviewed" type="checkbox" required /> He abierto y revisado el PDF de esta versión.</label>
            <label class="bs-check"><input id="bs-accepted" type="checkbox" required /> Acepto expresamente el documento ficticio de prueba mostrado.</label>
            <button id="bs-sign" type="submit" disabled>Firmar documento de prueba</button>
            <p id="bs-sign-status" role="status" aria-live="polite" class="bs-muted"></p>
          </form>
          <p class="bs-warning">SOLO PRUEBAS. No compartir enlaces con propietarios ni utilizar como firma contractual real.</p>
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
      #boardingSigning dt{font-weight:700}#boardingSigning dd{margin:0;overflow-wrap:anywhere}
      #boardingSigning .bs-actions{display:flex;flex-wrap:wrap;gap:10px;margin:22px 0}
      #boardingSigning button{background:#214d3d;color:white;border:0;border-radius:9px;padding:12px 16px;min-height:44px;font:inherit;cursor:pointer}
      #boardingSigning button.bs-secondary{background:#e2eee6;color:#214d3d}
      #boardingSigning button:disabled{background:#89998e;color:#fff;cursor:not-allowed}
      #boardingSigning button:focus-visible,#boardingSigning input:focus-visible,#boardingSigning canvas:focus-visible{outline:3px solid #72ae88;outline-offset:2px}
      #boardingSigning form>label:not(.bs-check){display:block;font-weight:650;margin:14px 0 5px}
      #boardingSigning input:not([type=checkbox]){display:block;width:100%;padding:12px;border:1px solid #91a99a;border-radius:8px;font:inherit}
      #boardingSigning .bs-check{display:flex;gap:10px;align-items:flex-start;margin:16px 0}
      #boardingSigning .bs-check input{margin-top:5px;flex-shrink:0}
      #boardingSigning .bs-canvas-wrap{border:2px solid #91a99a;border-radius:12px;background:white;overflow:hidden;touch-action:none}
      #boardingSigning canvas{display:block;width:100%;height:180px;touch-action:none;cursor:crosshair;background:white}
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
    const canvas = el('bs-canvas'), clear = el('bs-clear');
    let pdfUrl = '', pdfUntil = 0, loadedDocumentId = '', busy = false, openedPdf = false, submitted = false;
    let drawing = false, hasInk = false, lastX = 0, lastY = 0;
    const ctx = canvas.getContext('2d');
    const allowed = () => loadedDocumentId === TEST_DOCUMENT_ID && !submitted;
    const updateSign = () => { sign.disabled = !allowed() || busy; };
    if (!/^[0-9a-f]{64}$/.test(token)) { status.textContent = 'Enlace no válido.'; return; }

    function prepareCanvas() {
      if (!ctx) return;
      const r = canvas.getBoundingClientRect();
      const ratio = Math.max(1, Math.min(window.devicePixelRatio || 1, 2));
      canvas.width = Math.max(1, Math.round(r.width * ratio));
      canvas.height = Math.max(1, Math.round(r.height * ratio));
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, r.width, r.height);
      ctx.strokeStyle = '#18241f'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      hasInk = false;
    }
    const point = event => { const r = canvas.getBoundingClientRect(); return { x: event.clientX - r.left, y: event.clientY - r.top }; };
    canvas.addEventListener('pointerdown', event => {
      if (!allowed()) return;
      event.preventDefault(); drawing = true;
      const p = point(event); lastX = p.x; lastY = p.y;
      try { canvas.setPointerCapture(event.pointerId); } catch (_) {}
    });
    canvas.addEventListener('pointermove', event => {
      if (!drawing) return;
      event.preventDefault(); const p = point(event);
      ctx.beginPath(); ctx.moveTo(lastX, lastY); ctx.lineTo(p.x, p.y); ctx.stroke();
      lastX = p.x; lastY = p.y; hasInk = true;
    });
    const stop = event => {
      if (!drawing) return;
      event.preventDefault(); drawing = false;
      try { canvas.releasePointerCapture(event.pointerId); } catch (_) {}
    };
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
    clear.addEventListener('click', prepareCanvas);

    async function invoke(name, body) {
      if (typeof db === 'undefined' || !db?.functions?.invoke) throw new Error('CLIENT_NOT_READY');
      const { data, error } = await db.functions.invoke(name, { body });
      if (error) {
        let code = 'SERVICE_UNAVAILABLE';
        try { const payload = await error.context?.clone()?.json(); code = payload?.error || code; } catch (_) {}
        throw new Error(code);
      }
      if (!data?.success) throw new Error(data?.error || 'DOCUMENT_UNAVAILABLE');
      return data;
    }
    async function load() {
      if (busy) return false;
      busy = true; open.disabled = true; refresh.disabled = true; updateSign();
      status.textContent = 'Comprobando el enlace…';
      try {
        const r = await invoke('view-boarding-contract-for-signing', { token });
        if (!r.pdf_url || !r.document_id || (loadedDocumentId && loadedDocumentId !== r.document_id)) throw new Error('DOCUMENT_UNAVAILABLE');
        loadedDocumentId = r.document_id; pdfUrl = r.pdf_url;
        const secs = Number(r.pdf_url_expires_in);
        pdfUntil = Date.now() + (Number.isFinite(secs) && secs > 0 ? Math.min(secs, 60) : 60) * 1000;
        el('bs-horse').textContent = String(r.horse_name || 'No informado');
        el('bs-owner').textContent = String(r.owner_name || 'No informado');
        el('bs-version').textContent = String(r.contract_version ?? 'No informada');
        const expiry = new Date(r.expires_at);
        el('bs-expires').textContent = Number.isNaN(expiry.getTime()) ? 'No disponible' : expiry.toLocaleString('es-ES');
        content.hidden = false;
        form.hidden = !allowed();
        if (allowed()) {
          el('bs-name').value = 'BLANCA SERRANO ALGUERO';
          el('bs-document').value = 'TEST-BLANCA';
          if (!canvas.width || !hasInk) prepareCanvas();
        }
        status.textContent = 'Enlace válido. Consulta el PDF antes de continuar.';
        return true;
      } catch (error) {
        pdfUrl = ''; content.hidden = true;
        status.textContent = error.message === 'TOKEN_INVALID_OR_EXPIRED' ? 'Enlace inválido, caducado o revocado.' : 'No se pudo consultar el documento.';
        return false;
      } finally { busy = false; open.disabled = false; refresh.disabled = false; updateSign(); }
    }
    open.addEventListener('click', async () => {
      const preview = window.open('about:blank', '_blank');
      if (preview) { preview.opener = null; preview.document.title = 'Contrato de pupilaje'; preview.document.body.textContent = 'Preparando PDF…'; }
      if (!pdfUrl || Date.now() >= pdfUntil - 5000) {
        if (!(await load())) { if (preview && !preview.closed) preview.close(); return; }
      }
      if (preview && !preview.closed) preview.location.replace(pdfUrl);
      else {
        const a = document.createElement('a'); a.href = pdfUrl; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = 'Abrir PDF privado'; content.appendChild(a);
      }
      openedPdf = true;
    });
    refresh.addEventListener('click', load);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!allowed() || !openedPdf || !hasInk || !form.reportValidity()) {
        el('bs-sign-status').textContent = 'Abre el PDF, dibuja la firma y marca las dos casillas.'; return;
      }
      const name = el('bs-name').value.trim(), documentNumber = el('bs-document').value.trim();
      if (name !== 'BLANCA SERRANO ALGUERO' || documentNumber !== 'TEST-BLANCA') {
        el('bs-sign-status').textContent = 'Solo se admite la identidad ficticia de prueba.'; return;
      }
      const signatureDataUrl = canvas.toDataURL('image/png');
      if (signatureDataUrl.length > 350000) { el('bs-sign-status').textContent = 'La firma supera el tamaño permitido. Límpiala y dibuja otra más sencilla.'; return; }
      if (!confirm('PRUEBA SIN VALIDEZ CONTRACTUAL: ¿Registrar esta firma dibujada en un nuevo documento ficticio?')) return;
      submitted = true; updateSign();
      el('bs-sign-status').textContent = 'Registrando firma de prueba…';
      try {
        const response = await invoke('complete-boarding-contract-signature', {
          token, signer_name: name, signer_document: documentNumber,
          accepted: true, signature_data_url: signatureDataUrl,
        });
        if (response.status !== 'signed' || response.document_id !== TEST_DOCUMENT_ID) throw new Error('SIGNATURE_NOT_FINALIZED');
        el('bs-sign-status').textContent = 'Firma manuscrita de prueba registrada. Verifica el PDF definitivo en Supabase.';
        sign.textContent = 'Prueba completada';
      } catch (error) {
        console.warn('Firma no confirmada:', error?.message);
        el('bs-sign-status').textContent = 'No se ha confirmado el cierre. No repitas la firma; revisa Supabase antes de recuperar.';
      }
    });
    load();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
