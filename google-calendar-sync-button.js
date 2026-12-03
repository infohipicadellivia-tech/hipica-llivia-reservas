(() => {
  'use strict';

  /*
   * HÍPICA DE LLÍVIA
   * GOOGLE CALENDAR V2.0
   *
   * La sincronización automática
   * se gestiona desde Supabase.
   *
   * El botón manual queda desactivado
   * en la interfaz.
   *
   * Conservamos una función manual
   * para diagnóstico y recuperación.
   */

  async function syncBooking(bookingId) {
    if (!bookingId) {
      console.error(
        'Falta el identificador de la reserva.'
      );
      return false;
    }

    const { data, error } =
      await db.functions.invoke(
        'sync-google-calendar-session',
        {
          body: {
            booking_id: bookingId
          }
        }
      );

    if (error || data?.error) {
      console.error(
        'Error sincronizando Google Calendar:',
        error,
        data
      );

      return false;
    }

    console.log(
      'Google Calendar sincronizado:',
      data
    );

    return true;
  }

  /*
   * Función manual disponible
   * únicamente para diagnóstico.
   *
   * No se muestra ningún botón.
   */

  window.syncBookingGoogleCalendarManual =
    syncBooking;

})();
