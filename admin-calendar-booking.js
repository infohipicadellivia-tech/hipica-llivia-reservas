(() => {
  'use strict';
  // Hípica de Llívia: crear y añadir reservas en calendario V4.3.
  // No modifica las validaciones de la reserva; delega en openAdminPhoneBooking.
  const isStaff = () => !!state?.profile && ['staff', 'admin'].includes(state.profile.role);
  let running = false;

  function installStyles() {
    if (document.getElementById('calendarBookingV43Styles')) return;
    const style = document.createElement('style');
    style.id = 'calendarBookingV43Styles';
    style.textContent = `
      .calendar-slot-actions [data-calendar-booking] {
        width:auto;
        min-height:35px;
        margin:0;
        padding:8px 13px;
        border-radius:10px;
        background:#214d3d;
        border:0;
        color:white;
        font-size:12px;
        font-weight:800;
      }
      .calendar-slot-actions [data-calendar-booking]:disabled {opacity:.6;cursor:wait}
    `;
    document.head.appendChild(style);
  }

  function addButtons() {
    if (!isStaff() || running) return;
    running = true;
    try {
      for (const slot of content.querySelectorAll('.calendar-slot')) {
        if (slot.classList.contains('calendar-closed') || slot.querySelector('[data-calendar-booking]')) continue;
        const entry = slot.querySelector('.calendar-entry > div:nth-child(2)');
        if (!entry) continue;
        const date = slot.closest('[data-calendar-date]')?.dataset.calendarDate ||
          slot.querySelector('[data-slot-close], [data-slot-open], [data-flex-change]')?.dataset.date;
        const time = slot.querySelector('.calendar-slot-time')?.textContent?.trim();
        const name = entry.querySelector('.row strong')?.textContent?.trim();
        if (!date || !/^\d{2}:\d{2}$/.test(time || '') || !name) continue;
        // The calendar may omit "Cerrar franja" when a booking exists.
        // We therefore locate the actions independently of that button.
        const actions = [...entry.querySelectorAll(':scope > .calendar-slot-actions')].at(-1);
        if (!actions) continue;
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.calendarBooking = '1';
        button.className = 'primary';
        const occupied = !!slot.querySelector('.calendar-booking-item, .calendar-session-summary');
        const label = occupied ? '+ Añadir reserva' : '+ Crear reserva';
        button.textContent = label;
        button.onclick = async () => {
          button.disabled = true;
          button.textContent = 'Abriendo…';
          try {
            const result = await db.from('services')
              .select('id,name,duration_minutes,service_durations(duration_minutes)')
              .eq('active',true).eq('name',name).limit(1);
            if (result.error || !result.data?.length) {
              console.error('Actividad:',result.error);
              return typeof toast === 'function' ? toast('No se encontró la actividad de esta franja.') : alert('No se encontró la actividad.');
            }
            const service = result.data[0];
            const durations = (service.service_durations || []).map(x => Number(x.duration_minutes))
              .filter(x => Number.isFinite(x) && x > 0).sort((a,b) => a-b);
            if (typeof window.openAdminPhoneBooking !== 'function') {
              return typeof toast === 'function' ? toast('No se ha cargado el formulario de reservas.') : alert('Formulario no disponible.');
            }
            window.openAdminPhoneBooking({
              serviceId:service.id, serviceName:service.name, date, time,
              duration:durations[0] || service.duration_minutes || 60,
              calendarMode:'today'
            });
          } catch (error) {
            console.error('Abriendo reserva:',error);
            if (typeof toast === 'function') toast('No se pudo abrir el formulario.');
          } finally {
            if (button.isConnected) {
              button.disabled = false;
              button.textContent = label;
            }
          }
        };
        actions.prepend(button);
      }
    } finally {running = false;}
  }
  installStyles();
  const observer = new MutationObserver(() => setTimeout(addButtons,0));
  observer.observe(content,{childList:true,subtree:true});
  const timer = setInterval(() => {
    if (state?.profile) {addButtons();clearInterval(timer);}
  },250);
})();
