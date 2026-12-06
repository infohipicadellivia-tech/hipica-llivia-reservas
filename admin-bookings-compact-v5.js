(() => {
  'use strict';
  /* Hípica de Llívia | Gestión de reservas V5.
   * Mejora exclusivamente la presentación del panel renderizado por admin.js.
   * Conserva los nodos y sus eventos, sin duplicar ni sustituir RPCs.
   */
  const STYLE_ID = 'adminBookingsCompactV5Styles';
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #content .bookings-v5-hero{background:#f4f8f5;border:1px solid #e2ebe5;border-radius:13px;padding:13px 15px;margin:10px 0}
      #content .bookings-v5-hero h2{font-size:19px;margin:0 0 3px;color:#214d3d}
      #content .bookings-v5-hero>div{font-size:12px;color:#5e7266}
      #content .bookings-v5-tabs{display:flex;gap:7px;overflow:auto;margin:10px 0 13px;padding-bottom:3px}
      #content .bookings-v5-tabs button{width:auto;min-height:34px;margin:0;padding:7px 11px;font-size:12px;border-radius:9px;white-space:nowrap}
      #content .bookings-v5-card{padding:13px!important;margin:9px 0!important;border:1px solid #e2eae5!important;border-left:3px solid #a9c5b2!important;border-radius:13px!important;background:#fff!important;box-shadow:0 2px 8px rgba(27,59,44,.04)}
      #content .bookings-v5-card.v5-pending{border-left-color:#d7b66b!important}
      #content .bookings-v5-card.v5-guarantee{border-left-color:#c98e80!important}
      #content .bookings-v5-card .row{align-items:flex-start;gap:8px}
      #content .bookings-v5-card h3{font-size:15px;margin:0 0 2px}
      #content .bookings-v5-card .status{font-size:10px;padding:4px 8px;white-space:nowrap}
      #content .bookings-v5-summary{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:9px 0 6px;font-size:12px;color:#52665b;line-height:1.5}
      #content .bookings-v5-summary span{display:inline-block}
      #content .bookings-v5-summary span+span:before{content:'·';margin-right:6px;color:#a7b4aa}
      #content .bookings-v5-consent{display:inline-block;margin:5px 0 8px;padding:6px 9px;border-radius:9px;font-size:12px;font-weight:750;background:#edf3ef;color:#245b3d}
      #content .bookings-v5-consent.warning{background:#fbf1d9;color:#805e25}
      #content .bookings-v5-consent.unknown{background:#eef0ef;color:#5d6861}
      #content .bookings-v5-details{margin:7px 0 10px;border-top:1px solid #edf0ee}
      #content .bookings-v5-details>summary{cursor:pointer;list-style:revert;padding:10px 0 6px;font-size:12px;font-weight:750;color:#214d3d}
      #content .bookings-v5-details .admin-meta{margin:6px 0 10px;gap:6px}
      #content .bookings-v5-details .admin-meta>div{background:#f7f9f8;padding:8px;font-size:12px}
      #content .bookings-v5-details .notice{margin:7px 0;padding:10px;font-size:12px;border-radius:10px}
      #content .bookings-v5-card>.admin-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:8px}
      #content .bookings-v5-card>.admin-actions button{width:auto!important;margin:0!important;min-height:34px;padding:7px 11px!important;border-radius:9px;font-size:12px}
      #content .bookings-v5-card>.admin-actions .danger{background:#f7e6e1;color:#955247}
      @media(max-width:420px){#content .bookings-v5-card{padding:11px!important}#content .bookings-v5-card>.admin-actions button{font-size:11px;padding:7px 9px!important}}
    `;
    document.head.appendChild(style);
  }
  const root = typeof content !== 'undefined' ? content : document.getElementById('content');
  if (!root) return;
  let scheduled = false;
  function compactCard(card) {
    if (card.dataset.bookingsV5 === '1') return;
    const actions = [...card.children].find(el => el.classList?.contains('admin-actions') && el.querySelector('[data-action]'));
    const meta = [...card.children].find(el => el.classList?.contains('admin-meta'));
    const header = [...card.children].find(el => el.classList?.contains('row'));
    if (!actions || !meta || !header) return;
    card.dataset.bookingsV5 = '1';
    card.classList.add('bookings-v5-card');
    const status = header.querySelector('.status')?.textContent?.trim().toLowerCase() || '';
    // Consultar garantía Stripe para reservas confirmadas.
const statusElement = header.querySelector('.status');

const bookingId =
  card.querySelector('[data-action][data-id]')?.dataset.id;

if (
  statusElement &&
  bookingId &&
  status.includes('confirmada')
) {
  db.rpc(
    'admin_get_booking_payment_guarantee',
    { p_booking_id: bookingId }
  ).then(({ data, error }) => {
    if (error) {
      console.error('Error consultando garantía:', error);
      return;
    }

    const guarantee = Array.isArray(data)
      ? data[0]
      : data;

    if (guarantee?.id && card.isConnected) {
      statusElement.textContent = 'Confirmada con garantía';
    }
  });
}
    if (status.includes('garantía')) card.classList.add('v5-guarantee');
    else if (status.includes('pendiente')) card.classList.add('v5-pending');
    const fields = [...meta.children].map(el => ({
      label:el.querySelector('strong')?.textContent?.trim().toLowerCase() || '',
      text:el.textContent?.trim().replace(/\s+/g,' ') || ''
    }));
    const find = term => fields.find(f => f.label === term)?.text.replace(new RegExp('^'+term+'\\s*','i'),'').trim() || '';
    const date = find('fecha'), hour = find('hora'), duration = find('duración'), payment = find('modalidad');
    const summary = document.createElement('div');
    summary.className = 'bookings-v5-summary';
    [date, hour, duration, payment].filter(Boolean).forEach(text => {
      const span=document.createElement('span');span.textContent=text;summary.appendChild(span);
    });
    header.insertAdjacentElement('afterend',summary);
    const details = document.createElement('details');
    details.className = 'bookings-v5-details';
    const heading = document.createElement('summary');
    heading.textContent = 'Ver detalle y gestionar consentimientos';
    details.appendChild(heading);
    // Move original elements. Existing click handlers are preserved.
    const notices = [...card.children].filter(el => el.classList?.contains('notice'));
    const liability = notices.find(el => (el.textContent||'').includes('Consentimientos'));
    if (liability) {
      const badge = document.createElement('div');
      const text = liability.querySelector('strong')?.textContent?.replace(/\s+/g,' ').trim() || 'Consentimientos: revisar detalle';
      const isCovered = /\b(\d+)\s*\/\s*\1\b/.test(text) || /sin participantes efectivos/i.test(text);
      badge.className = 'bookings-v5-consent' + (isCovered ? '' : ' warning');
      badge.textContent = text;
      summary.insertAdjacentElement('afterend',badge);
    } else {
      const badge=document.createElement('div');badge.className='bookings-v5-consent unknown';badge.textContent='Consentimientos: sin comprobar';summary.insertAdjacentElement('afterend',badge);
    }
    details.appendChild(meta);
    notices.forEach(el => details.appendChild(el));
    // Keep notes and other informative elements inside the disclosure, never action buttons.
    [...card.children].filter(el => el !== header && el !== summary && el !== actions && el !== details && !el.classList?.contains('bookings-v5-consent'))
      .forEach(el => details.appendChild(el));
    actions.insertAdjacentElement('beforebegin',details);
  }
  function enhance() {
    scheduled=false;
    if (!root.isConnected) return;
    const tabs = root.querySelector('.admin-tabs');
    if (!tabs) return;
    tabs.classList.add('bookings-v5-tabs');
    const hero = root.querySelector('.hero');
    if (hero) hero.classList.add('bookings-v5-hero');
    [...root.querySelectorAll('article.card')].forEach(compactCard);
  }
  const observer = new MutationObserver(() => {
    if (scheduled) return;
    scheduled=true;
    setTimeout(enhance,0);
  });
  observer.observe(root,{childList:true,subtree:true});
  enhance();
})();
