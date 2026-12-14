(() => {
  'use strict';
  /* Hípica de Llívia | Inicio: reservas pendientes V2.
     Presentación + consultas de solo lectura. Las acciones de negocio
     siguen pasando por runAdminBookingActionFromHome de admin.js. */
  const STYLE_ID = 'homeBookingActionsV2Styles';
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const notify = message => typeof window.toast === 'function' ? window.toast(message) : alert(message);
  const allowed = () => !!state?.profile && ['staff','admin'].includes(state.profile.role);
  const STATUS = {accepted:'Firmado digitalmente',accepted_paper:'Firmado en papel',pending:'Pendiente de firma',identity_required:'Falta vincular participante',document_not_active:'Documento no activo',not_participating:'No participó'};
  const LEVELS = {none:'Sin experiencia',beginner:'Iniciación',intermediate:'Intermedio',advanced:'Avanzado'};
  let busy = false, scheduled = false;
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');style.id = STYLE_ID;
    style.textContent = `
      #staffHomePending .home-booking {padding:13px 12px;margin:10px 0;border:1px solid #e4ebe6;border-radius:13px;background:#fff}
      #staffHomePending .home-pending-consent {margin:9px 0;padding:7px 10px;border-radius:9px;font-size:12px;font-weight:750;background:#e4f2e9;color:#245b3d}
      #staffHomePending .home-pending-consent.warning {background:#fbf1d9;color:#805e25}
      #staffHomePending .home-pending-consent.unknown {background:#edf0ef;color:#52605a}
      #staffHomePending .home-pending-details {margin:10px 0;border-top:1px solid #edf0ee}
      #staffHomePending .home-pending-details summary {cursor:pointer;padding:10px 0 7px;color:#214d3d;font-size:12px;font-weight:750}
      #staffHomePending .home-pending-person {padding:9px 0;border-top:1px solid #edf0ee;font-size:12px}
      #staffHomePending .home-pending-person:first-of-type {border-top:0}
      #staffHomePending .home-pending-person .muted {margin-top:4px}
      #staffHomePending .home-pending-actions {display:flex;flex-wrap:wrap;gap:9px;margin:13px 0 9px;align-items:center}
      #staffHomePending .home-pending-actions button {width:auto!important;min-height:37px;margin:0!important;padding:8px 13px!important;border-radius:9px;font-size:12px;font-weight:750}
      #staffHomePending .home-pending-actions .home-pending-reject {background:#f7e6e1;color:#955247;border:1px solid #ecd0c9}
      #staffHomePending .home-pending-actions button:disabled {opacity:.55}
      #staffHomePending .home-pending-actions button[hidden] {display:none!important}
      #staffHomePending .home-pending-manage {display:block;width:max-content;max-width:100%;margin:7px 0 0!important;padding:7px 10px!important;font-size:12px;background:#fff;color:#214d3d;border:1px solid #d7e2da;border-radius:9px}
      #staffHomePending .home-pending-detail-action {width:auto!important;min-height:33px;margin:8px 0 0!important;padding:7px 10px!important;font-size:12px}
      @media(max-width:360px){#staffHomePending .home-pending-actions{gap:7px}#staffHomePending .home-pending-actions button{padding:7px 10px!important}}
    `;document.head.appendChild(style);
  }
  function makeButton(text, cls, action) {
    const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=text;b.dataset.pendingAction=action;return b;
  }
  async function runAction(action,id,row) {
    if (busy || !allowed()) return;
    if (typeof window.runAdminBookingActionFromHome !== 'function') return notify('No se ha cargado la gestión de reservas.');
    busy=true;
    const buttons=[...row.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);
    try {await window.runAdminBookingActionFromHome(action,id);}
    catch(error){console.error('Gestión desde Inicio:',error);notify('No se pudo completar la acción.');}
    finally {busy=false;buttons.forEach(b=>{if(b.isConnected)b.disabled=false;});}
  }
  function openDetail(id) {
    if (typeof window.openBookingDetailFromHome === 'function') return window.openBookingDetailFromHome(id);
    notify('No está disponible la ficha de reserva.');
  }
  async function loadDetail(id,row,details,indicator) {
    if (details.dataset.loaded==='1' || details.dataset.loading==='1')return;
    details.dataset.loading='1';
    try {
      const [participantsResult,consentResult,bookingResult]=await Promise.all([
        db.from('booking_participants').select('id,full_name,is_minor,age,rider_level,notes').eq('booking_id',id).order('created_at'),
        db.rpc('get_booking_liability_status',{p_booking_id:id}),
        db.from('bookings').select('id,contact_phone,customer_notes,pass_id,credit_cost,duration_minutes,participant_count,time_slots(service_id)').eq('id',id).single()
      ]);
      if (participantsResult.error) throw participantsResult.error;
      const participants=participantsResult.data||[];
      const consents=consentResult.error?null:(consentResult.data||[]);
      const effective=consents?.filter(x=>x.consent_status!=='not_participating');
      const covered=effective?.filter(x=>['accepted','accepted_paper'].includes(x.consent_status)).length;
      const expected=Math.max(participants.length,1);
      const missing=!consents?.length || effective.length!==Math.max(0,expected-consents.filter(x=>x.consent_status==='not_participating').length);
      const complete=!missing && covered===effective.length;
      indicator.className='home-pending-consent '+(consents===null||!consents.length?'unknown':complete?'':'warning');
      indicator.textContent=consents===null||!consents.length?'⚪ Consentimientos sin comprobar':complete?`✅ Consentimientos completos (${covered}/${effective.length})`:`🟠 Consentimientos pendientes (${covered}/${effective.length})`;
      const booking=bookingResult.error?null:bookingResult.data;
      const exceptionButton=row.querySelector('[data-pending-action="confirm-exception"]');
      if(exceptionButton){
        exceptionButton.hidden=true;
        if(booking && !booking.pass_id && booking.time_slots?.service_id &&
           Number.isInteger(Number(booking.duration_minutes)) && Number(booking.duration_minutes)>0 &&
           Number.isInteger(Number(booking.participant_count)) && Number(booking.participant_count)>0){
          const {data:ruleData,error:ruleError}=await db.rpc('get_stripe_guarantee',{
            p_service_id:booking.time_slots.service_id,
            p_duration_minutes:Number(booking.duration_minutes),
            p_participant_count:Number(booking.participant_count)
          });
          if(ruleError)console.error('Error consultando regla de garantía:',ruleError);
          else {
            const rule=Array.isArray(ruleData)?ruleData[0]:ruleData;
            exceptionButton.hidden=rule?.requires_card!==true;
          }
        }
      }
      const items=consents||[];
      const peopleHtml=participants.map(p=>{
        const c=items.find(x=>x.booking_participant_id===p.id);
        return `<div class="home-pending-person"><strong>${escapeHtml(p.full_name||'Participante')}</strong><div class="muted">${escapeHtml(LEVELS[p.rider_level]||p.rider_level||'Nivel no informado')} · ${p.is_minor?`Menor${p.age?` · ${Number(p.age)} años`:''}`:'Adulto'}</div><div class="muted">${escapeHtml(STATUS[c?.consent_status]||'Consentimiento sin comprobar')}</div>${p.notes?`<div class="muted">${escapeHtml(p.notes)}</div>`:''}</div>`;
      }).join('');
      details.innerHTML=`<summary>Ver detalle y consentimientos</summary><div class="muted">${participants.length||'Sin detalle de'} participante(s)${booking?.contact_phone?` · Tel.: ${escapeHtml(booking.contact_phone)}`:''}</div>${peopleHtml||'<p class="muted">Sin participantes individuales registrados.</p>'}${booking?.customer_notes?`<p class="muted">Observaciones: ${escapeHtml(booking.customer_notes)}</p>`:''}<button type="button" class="secondary home-pending-detail-action">Abrir ficha y gestionar consentimientos</button>`;
      details.querySelector('.home-pending-detail-action').onclick=()=>openDetail(id);
      details.dataset.loaded='1';
    } catch(error) {
      console.error('Detalle de reserva en Inicio:',error);
      indicator.className='home-pending-consent unknown';indicator.textContent='⚪ Consentimientos sin comprobar';
      details.innerHTML='<summary>Ver detalle y consentimientos</summary><p class="muted">No se pudo cargar el detalle. Puedes abrir la ficha completa.</p><button type="button" class="secondary home-pending-detail-action">Abrir ficha</button>';
      details.querySelector('button').onclick=()=>openDetail(id);
    } finally {delete details.dataset.loading;}
  }
  function enhance(){
    scheduled=false;if(!allowed())return;
    const root=document.getElementById('staffHomePending');if(!root)return;
    root.querySelectorAll('[data-home-manage-booking]').forEach(manage=>{
      const id=manage.dataset.homeManageBooking,row=manage.closest('.home-booking');
      if(!id||!row||row.dataset.homePendingV2==='1')return;
      row.dataset.homePendingV2='1';
      // Remove previous V1 action controls if the old script is still cached.
      row.querySelectorAll('.home-pending-actions').forEach(x=>x.remove());
      const originalContainer=manage.closest('.admin-actions');
      const indicator=document.createElement('div');indicator.className='home-pending-consent unknown';indicator.textContent='⚪ Consentimientos: consultar detalle';
      const details=document.createElement('details');details.className='home-pending-details';details.innerHTML='<summary>Ver detalle y consentimientos</summary><p class="muted">Pulsa para consultar participantes y firmas.</p>';
      details.addEventListener('toggle',()=>{if(details.open)loadDetail(id,row,details,indicator);});
      const actions=document.createElement('div');actions.className='home-pending-actions';
      const guarantee=(row.querySelector('.status')?.textContent||'').toLowerCase().includes('garantía');
      if (guarantee) {
        actions.appendChild(makeButton('Generar enlace de garantía','secondary','guarantee-link'));
        actions.appendChild(makeButton('Confirmar sin esperar garantía','secondary','confirm-exception'));
      } else {
        actions.appendChild(makeButton('Confirmar','primary','confirm'));
        actions.appendChild(makeButton('Confirmar sin esperar garantía','secondary','confirm-exception'));
        actions.appendChild(makeButton('Rechazar','home-pending-reject','reject'));
      }
      const exceptionButton=actions.querySelector('[data-pending-action="confirm-exception"]');
      if(exceptionButton) exceptionButton.hidden=true;
      actions.querySelectorAll('[data-pending-action]').forEach(b=>b.onclick=()=>runAction(b.dataset.pendingAction,id,row));
      manage.textContent='Gestión completa';manage.classList.add('home-pending-manage');
      row.insertBefore(indicator,originalContainer);
      row.insertBefore(details,originalContainer);
      row.insertBefore(actions,originalContainer);
      // Read-only status loaded when the card is shown, so the indicator is visible collapsed.
      loadDetail(id,row,details,indicator);
    });
  }
  const observer=new MutationObserver(()=>{if(scheduled||busy)return;scheduled=true;setTimeout(enhance,0);});
  observer.observe(document.body,{childList:true,subtree:true});
  enhance();
})();
