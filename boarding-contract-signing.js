/* Hípica de Llívia | Acceso externo a contratos de pupilaje.
   Ruta: index.html?boarding_sign_token=<token>
   Fase de prueba: consulta de PDF habilitada; envío de firma bloqueado
   hasta validar cierre transaccional, recuperación y entrega del PDF firmado.
   No altera consentimientos, reservas ni facturación. */
(() => {
  'use strict';
  const PARAM = 'boarding_sign_token';
  const TOKEN = /^[0-9a-f]{64}$/;
  const params = new URLSearchParams(location.search);
  const rawToken = params.get(PARAM);
  if (rawToken === null) return;

  // Eliminar la credencial de la barra de direcciones y del historial visible.
  params.delete(PARAM);
  const cleanUrl = location.pathname + (params.toString() ? '?' + params.toString() : '') + location.hash;
  history.replaceState(history.state, '', cleanUrl);

  function init() {
    const app = document.getElementById('app');
    if (app) app.hidden = true;
    const root = document.createElement('main');
    root.id = 'boardingSigningView';
    root.setAttribute('aria-label', 'Consulta de contrato de pupilaje');
    root.innerHTML = `
      <section class="bs-card">
        <p class="bs-eyebrow">HÍPICA DE LLÍVIA</p>
        <h1>Contrato de pupilaje</h1>
        <p id="bsStatus" role="status" aria-live="polite">Comprobando el enlace seguro…</p>
        <div id="bsDetails" hidden>
          <p><strong>Caballo:</strong> <span id="bsHorse"></span></p>
          <p><strong>Propietario:</strong> <span id="bsOwner"></span></p>
          <p><strong>Versión:</strong> <span id="bsVersion"></span></p>
          <p><strong>Caducidad del enlace:</strong> <span id="bsExpiry"></span></p>
          <div class="bs-actions">
            <button type="button" id="bsOpenPdf">Consultar PDF</button>
            <button type="button" id="bsRefreshPdf">Renovar acceso al PDF</button>
          </div>
          <p class="bs-note">Lee el documento completo antes de firmar. Este acceso de prueba no registra firmas.</p>
          <div class="bs-pending" aria-label="Firma pendiente de habilitación">
            <h2>Firma electrónica</h2>
            <p>La firma está temporalmente deshabilitada mientras se valida el archivo definitivo y la recuperación de operaciones interrumpidas.</p>
            <button type="button" disabled>Firmar contrato (pendiente)</button>
          </div>
        </div>
      </section>`;
    const style = document.createElement('style');
    style.textContent = `
      #boardingSigningView{min-height:100vh;background:#f3f7f4;padding:clamp(16px,4vw,42px);font-family:system-ui,-apple-system,sans-serif;color:#203b2e;box-sizing:border-box}
      #boardingSigningView *{box-sizing:border-box}
      #boardingSigningView .bs-card{max-width:760px;margin:24px auto;padding:clamp(20px,4vw,36px);background:#fff;border:1px solid #dce8df;border-radius:18px;box-shadow:0 8px 28px #173c2612}
      #boardingSigningView h1{font-size:clamp(25px,5vw,34px);line-height:1.2;margin:6px 0 20px}
      #boardingSigningView h2{font-size:19px}
      #boardingSigningView .bs-eyebrow{color:#326b50;font-weight:750;letter-spacing:.1em;font-size:12px}
      #boardingSigningView p{line-height:1.55;overflow-wrap:anywhere}
      #boardingSigningView .bs-actions{display:flex;flex-wrap:wrap;gap:12px;margin:24px 0}
      #boardingSigningView button{background:#214d3d;color:#fff;border:0;border-radius:9px;padding:12px 16px;cursor:pointer;font:inherit;min-height:44px}
      #boardingSigningView button:focus-visible{outline:3px solid #b4d7c2;outline-offset:3px}
      #boardingSigningView button:disabled{background:#81988a;cursor:not-allowed}
      #boardingSigningView .bs-note{font-size:14px;color:#52665b}
      #boardingSigningView .bs-pending{margin-top:24px;padding:16px;background:#f6f8f5;border:1px solid #dae5db;border-radius:12px}
      @media(prefers-color-scheme:dark){#boardingSigningView{background:#15241b;color:#e7f3ea}#boardingSigningView .bs-card{background:#23352a;border-color:#405849}#boardingSigningView .bs-eyebrow,#boardingSigningView .bs-note{color:#b9d8c3}#boardingSigningView .bs-pending{background:#293d30;border-color:#4a6050}}
    `;
    document.head.appendChild(style);
    document.body.appendChild(root);
    const status = document.getElementById('bsStatus');
    const details = document.getElementById('bsDetails');
    const open = document.getElementById('bsOpenPdf');
    const refresh = document.getElementById('bsRefreshPdf');
    const setStatus = message => { status.textContent = message; };
    let busy = false;
    let pdfUrl = null;
    let pdfUntil = 0;
    if (!TOKEN.test(rawToken)) {setStatus('Enlace no válido. Solicita uno nuevo a la Hípica.');return;}

    async function invoke() {
      // `db` es el cliente Supabase ya inicializado por app.js/config.js.
      if (typeof db === 'undefined' || !db?.functions?.invoke) throw new Error('CLIENT_NOT_READY');
      const {data,error} = await db.functions.invoke('view-boarding-contract-for-signing', {
        body: {token:rawToken}
      });
      if (error || !data?.success || !data?.pdf_url) throw new Error(data?.error || 'DOCUMENT_UNAVAILABLE');
      return data;
    }
    function fill(data) {
      document.getElementById('bsHorse').textContent = String(data.horse_name || 'No informado');
      document.getElementById('bsOwner').textContent = String(data.owner_name || 'No informado');
      document.getElementById('bsVersion').textContent = String(data.contract_version ?? 'No informada');
      const date = new Date(data.expires_at);
      document.getElementById('bsExpiry').textContent = Number.isNaN(date.getTime()) ? 'No disponible' : date.toLocaleString('es-ES');
      pdfUrl = data.pdf_url;
      const seconds = Number(data.pdf_url_expires_in);
      pdfUntil = Date.now() + (Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds,60) : 60) * 1000;
      details.hidden = false;
    }
    async function load() {
      if (busy) return false;
      busy = true; open.disabled = true; refresh.disabled = true;
      setStatus('Comprobando el documento…');
      try {fill(await invoke());setStatus('Enlace válido. Puedes consultar el PDF.');return true;}
      catch (error) {console.warn('No se pudo consultar el contrato:',error?.message);pdfUrl = null;details.hidden = true;setStatus('No se puede abrir el contrato. El enlace puede haber caducado, sido revocado o el servicio no estar disponible.');return false;}
      finally {busy = false;open.disabled = false;refresh.disabled = false;}
    }
    async function openDocument() {
      // Abrir la ventana durante el gesto del usuario para evitar bloqueos.
      const preview = window.open('about:blank','_blank');
      if (preview) {preview.opener = null;preview.document.title = 'Contrato de pupilaje';preview.document.body.textContent = 'Preparando PDF privado…';}
      if (!pdfUrl || Date.now() >= pdfUntil - 5000) {
        if (!(await load())) {if (preview && !preview.closed) preview.close();return;}
      }
      if (preview && !preview.closed) preview.location.replace(pdfUrl);
      else {
        const a = document.createElement('a');a.href = pdfUrl;a.target = '_blank';a.rel = 'noopener noreferrer';a.textContent = 'Abrir PDF privado';
        details.appendChild(a);setStatus('El navegador bloqueó la pestaña. Pulsa el enlace «Abrir PDF privado».');
      }
    }
    open.addEventListener('click',openDocument);
    refresh.addEventListener('click',load);
    load();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();
