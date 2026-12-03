(() => {
  'use strict';
  // Hípica de Llívia | Ficha de cliente V2, solo presentación.
  // Reorganiza nodos existentes; no sustituye botones ni sus eventos.
  const STYLE_ID = 'clientProfileVisualV2Styles';
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .client-v2-profile {--cv-border:#e2eae5;--cv-green:#214d3d;--cv-muted:#65776b}
    .client-v2-profile .client-v2-header{background:linear-gradient(110deg,#245442,#36735d);border-radius:16px;padding:17px 19px;margin:8px 0 12px;color:#fff}
    .client-v2-profile .client-v2-header h2{font-size:21px;line-height:1.25;margin:0 0 5px;color:#fff}
    .client-v2-profile .client-v2-header>div{font-size:12px;line-height:1.5;overflow-wrap:anywhere}
    .client-v2-profile .client-v2-web{margin-top:9px!important;padding:5px 9px!important;display:inline-block!important;width:auto!important;border-radius:20px!important;border:1px solid #dbe8df!important;background:#f2f7f4!important;color:#315f49!important;font-size:11px!important;text-align:left!important}
    .client-v2-profile .client-v2-web .muted{display:none}
    .client-v2-profile .client-v2-web strong{font-size:11px}
    .client-v2-profile .client-v2-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin:10px 0 16px}
    .client-v2-profile .client-v2-metrics>.card{padding:11px 13px;margin:0;border:1px solid var(--cv-border);border-radius:12px;background:#fff;min-width:0}
    .client-v2-profile .client-v2-metrics .metric{font-size:22px;margin:0 0 2px;color:var(--cv-green);font-weight:800}
    .client-v2-profile .client-v2-metrics strong{font-size:12px}
    .client-v2-profile .client-v2-links{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin:11px 0 17px}
    .client-v2-profile .client-v2-links button{width:100%!important;min-width:0;margin:0!important;padding:12px 11px!important;min-height:54px;border:1px solid var(--cv-border)!important;border-radius:12px!important;background:#fff!important;color:var(--cv-green)!important;text-align:left;font-size:13px;line-height:1.3}
    .client-v2-profile .client-v2-links button strong{font-size:13px}
    .client-v2-profile .client-v2-links button .muted{display:none}
    .client-v2-profile .client-v2-links button:focus-visible{outline:3px solid #a9c5b2;outline-offset:2px}
    .client-v2-profile .client-v2-section{margin:18px 0 9px;font-size:17px;color:var(--cv-green)}
    .client-v2-profile .client-v2-pass-form{padding:13px;border:1px solid var(--cv-border);border-radius:13px;background:#fff;margin:8px 0 12px}
    .client-v2-profile .client-v2-pass-form label{font-size:12px}
    .client-v2-profile .client-v2-pass-form button{width:auto!important;margin:6px 0 0;padding:9px 15px}
    .client-v2-profile .client-v2-pass-card{border:1px solid var(--cv-border);border-radius:12px;padding:12px;margin:8px 0;background:#fff}
    .client-v2-profile .client-v2-pass-card h3{margin:0 0 3px;font-size:14px}
    .client-v2-profile .client-v2-pass-card .admin-actions{gap:7px;margin-top:9px}
    .client-v2-profile .client-v2-pass-card .admin-actions button{width:auto!important;margin:0!important;padding:7px 10px;font-size:12px}
    .client-v2-profile .client-v2-reservation{border:1px solid var(--cv-border);border-radius:11px;padding:10px 12px;margin:7px 0;background:#fff;gap:8px}
    .client-v2-profile .client-v2-reservation strong{font-size:13px}
    .client-v2-profile .client-v2-reservation .muted{font-size:12px}
    .client-v2-profile .client-v2-reservation .status{font-size:10px;padding:4px 7px}
    @media(max-width:380px){.client-v2-profile .client-v2-links{gap:7px}.client-v2-profile .client-v2-links button{padding:10px 8px!important;font-size:12px}}
  `;
  document.getElementById(STYLE_ID)?.remove();document.head.appendChild(style);
  const ROOT = typeof content !== 'undefined' ? content : document.getElementById('content');
  if (!ROOT) return;
  let scheduled = false;
  function enhance() {
    scheduled = false;
    // Only the full customer detail page, never the customer list or other views.
    const back = ROOT.querySelector('#clientBack');
    const edit = ROOT.querySelector('#editClient');
    const issue = ROOT.querySelector('#issuePass');
    if (!back || !edit || !issue || ROOT.dataset.clientVisualV2 === '1') return;
    ROOT.dataset.clientVisualV2 = '1';
    ROOT.classList.add('client-v2-profile');
    const header = [...ROOT.children].find(x => x.classList?.contains('hero'));
    if (!header) return;
    header.classList.add('client-v2-header');
    const web = ROOT.querySelector('#deleteWebAccess') || [...ROOT.children].find(x => x.classList?.contains('service-card') && (x.textContent || '').includes('Usuario web: No'));
    if (web) {
      web.classList.add('client-v2-web');
      header.insertAdjacentElement('afterend',web);
    }
    const metrics = [...ROOT.children].find(x => x.classList?.contains('grid') && x.querySelector('.metric'));
    if (metrics) {
      metrics.classList.add('client-v2-metrics');
      (web || header).insertAdjacentElement('afterend',metrics);
    }
    const ids = ['editClient','contactPrefs','clientFiles','clientHorses','clientConsents'];
    const links = ids.map(id=>ROOT.querySelector('#'+id)).filter(Boolean);
    const linksWrapper = document.createElement('div');
    linksWrapper.className = 'client-v2-links';
    linksWrapper.setAttribute('aria-label','Accesos rápidos del cliente');
    links.forEach(x=>linksWrapper.appendChild(x));
    (metrics || web || header).insertAdjacentElement('afterend',linksWrapper);
    // Remove the now-empty original grid; leave all other content untouched.
    [...ROOT.children].filter(x=>x.classList?.contains('grid') && x!==metrics && x.children.length===0).forEach(x=>x.remove());
    const titles = [...ROOT.children].filter(x=>x.tagName==='H2');
    titles.forEach(x=>x.classList.add('client-v2-section'));
    const passForm = issue.closest('.card');
    if (passForm) passForm.classList.add('client-v2-pass-form');
    const passTitle = titles.find(x=>x.textContent?.trim()==='Bonos');
    const reservationTitle = titles.find(x=>x.textContent?.trim()==='Últimas reservas');
    if (passTitle && reservationTitle) {
      let node=passForm?.nextElementSibling;
      while(node && node!==reservationTitle) {
        if (node.classList.contains('card') && node.querySelector('[data-adjust], [data-moves]')) node.classList.add('client-v2-pass-card');
        node=node.nextElementSibling;
      }
      node=reservationTitle.nextElementSibling;
      while(node) {
        if(node.classList.contains('card') && node.classList.contains('row'))node.classList.add('client-v2-reservation');
        node=node.nextElementSibling;
      }
    }
  }
  const observer = new MutationObserver(()=>{
    if (scheduled) return;
    scheduled=true;
    setTimeout(()=>{
      if (!ROOT.querySelector('#clientBack')) {ROOT.dataset.clientVisualV2='';ROOT.classList.remove('client-v2-profile');}
      enhance();
    },0);
  });
  observer.observe(ROOT,{childList:true,subtree:true});
  enhance();
})();
