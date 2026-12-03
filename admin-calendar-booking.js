(() => {
  'use strict';
  // Calendario V4.4: los botones se insertan sin depender de Cerrar franja.
  const isStaff = () => !!state?.profile && ['staff', 'admin'].includes(state.profile.role);
  const style = document.createElement('style');
  style.id = 'calendarBookingV44Styles';
  style.textContent = `
    .calendar-slot-actions [data-calendar-booking]{width:auto!important;margin:0!important;padding:8px 13px!important;min-height:35px;background:#214d3d!important;color:white!important;border:0;border-radius:10px;font-size:12px;font-weight:800}
    .calendar-slot-actions [data-calendar-booking]:disabled{opacity:.6}
  `;
  document.getElementById(style.id)?.remove();document.head.appendChild(style);
  let pending = false;
  function addButtons() {
    if (!isStaff() || pending) return;
    pending = true;
    try {
      for (const slot of content.querySelectorAll('.calendar-slot')) {
        if (slot.classList.contains('calendar-closed') || slot.querySelector('[data-calendar-booking]')) continue;
        // A blocked slot has another activity occupying the same interval.
        if (slot.dataset.calendarBlocked === '1') continue;
        const entry = slot.querySelector('.calendar-entry > div:nth-child(2)');
        const date = slot.closest('[data-calendar-date]')?.dataset.calendarDate;
        const time = slot.querySelector('.calendar-slot-time')?.textContent?.trim();
        const name = entry?.querySelector('.row strong')?.textContent?.trim();
        const actions = [...(entry?.querySelectorAll(':scope > .calendar-slot-actions') || [])].at(-1);
        if (!date || !/^\d{2}:\d{2}$/.test(time || '') || !name || !actions) continue;
        const occupied = slot.dataset.calendarHasBookings === '1' || !!slot.querySelector('.calendar-session-summary');
        const label = occupied ? '+ Añadir reserva' : '+ Crear reserva';
        const button = document.createElement('button');
        button.type = 'button';button.className = 'primary';button.dataset.calendarBooking = '1';button.textContent = label;
        button.onclick = async () => {
          button.disabled = true;button.textContent = 'Abriendo…';
          try {
            const result = await db.from('services')
              .select('id,name,duration_minutes,service_durations(duration_minutes)')
              .eq('active',true).eq('name',name).limit(1);
            if (result.error || !result.data?.length) {
              console.error(result.error);return toast('No se encontró la actividad de esta franja.');
            }
            const service = result.data[0];
            const durations = (service.service_durations || []).map(x => Number(x.duration_minutes))
              .filter(x => Number.isFinite(x) && x > 0).sort((a,b) => a-b);
            if (typeof window.openAdminPhoneBooking !== 'function') return toast('No se ha cargado el formulario de reservas.');
            window.openAdminPhoneBooking({
              serviceId:service.id,serviceName:service.name,date,time,
              duration:durations[0] || service.duration_minutes || 60,calendarMode:'today'
            });
          } catch (error) {console.error(error);toast('No se pudo abrir el formulario.');}
          finally {if(button.isConnected){button.disabled=false;button.textContent=label;}}
        };
        actions.prepend(button);
      }
    } finally {pending = false;}
  }
  const observer = new MutationObserver(() => setTimeout(addButtons,0));
  observer.observe(content,{childList:true,subtree:true});
  const timer = setInterval(() => {if(state?.profile){addButtons();clearInterval(timer);}},250);
})();

