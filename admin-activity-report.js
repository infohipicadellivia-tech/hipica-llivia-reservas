(() => {
  'use strict';

  /*
   * ==========================================
   * HÍPICA DE LLÍVIA
   * INFORME DE ACTIVIDAD V1.0
   * ==========================================
   *
   * Pantalla única de administración.
   *
   * Incluye:
   * 1. Resumen económico
   * 2. Pupilaje
   * 3. Actividad y reservas
   * 4. Vacaciones y asuntos propios
   * 5. Control horario
   * 6. Evolución y alertas
   *
   * Solo lectura.
   * No modifica datos de negocio.
   */

  const STYLE_ID = 'adminActivityReportStyles';

  let selectedYear = new Date().getFullYear();
  let reportData = [];

  /*
   * ==========================================
   * SEGURIDAD
   * ==========================================
   */

  function isAdmin() {
    return (
      typeof state !== 'undefined' &&
      state?.profile?.role === 'admin' &&
      state?.profile?.active === true
    );
  }

  /*
   * ==========================================
   * UTILIDADES
   * ==========================================
   */

  function safeHtml(value) {
    return String(value ?? '').replace(
      /[&<>"']/g,
      char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      })[char]
    );
  }

  function number(value, decimals = 0) {
    const n = Number(value);

    if (!Number.isFinite(n)) {
      return '—';
    }

    return n.toLocaleString('es-ES', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  function unavailable() {
    return `
      <div class="activity-empty">
        Pendiente de conectar datos
      </div>
    `;
  }

  /*
   * ==========================================
   * ESTILOS
   * ==========================================
   */

  function installStyles() {

    if (document.getElementById(STYLE_ID)) {
      return;
    }

    const style = document.createElement('style');

    style.id = STYLE_ID;

    style.textContent = `

      .activity-report {
        max-width: 1200px;
        margin: 0 auto;
        padding: 14px;
        color: #243d32;
      }

      .activity-header {
        background: linear-gradient(
          135deg,
          #214d3d,
          #38785b
        );
        color: white;
        padding: 24px;
        border-radius: 20px;
        margin-bottom: 18px;
      }

      .activity-header h2 {
        margin: 0 0 8px;
        font-size: 25px;
        color: white;
      }

      .activity-header p {
        margin: 0;
        opacity: .9;
      }

      .activity-filters {
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
        align-items: center;
        margin-bottom: 18px;
      }

      .activity-filters select {
        padding: 10px;
        border: 1px solid #d7e5dc;
        border-radius: 10px;
        background: white;
        color: #243d32;
      }

      .activity-section {
        background: white;
        border: 1px solid #e2ebe5;
        border-radius: 18px;
        padding: 20px;
        margin-bottom: 16px;
        box-shadow:
          0 4px 18px rgba(25,55,39,.05);
      }

      .activity-section h3 {
        margin: 0 0 16px;
        color: #214d3d;
        font-size: 19px;
      }

      .activity-grid {
        display: grid;
        grid-template-columns:
          repeat(4, minmax(0,1fr));
        gap: 12px;
      }

      .activity-card {
        background: #f6faf7;
        border: 1px solid #e2ebe5;
        border-radius: 13px;
        padding: 15px;
        min-width: 0;
      }

      .activity-card-label {
        font-size: 12px;
        color: #64776c;
        margin-bottom: 8px;
      }

      .activity-card-value {
        font-size: 23px;
        font-weight: 800;
        color: #214d3d;
        overflow-wrap: anywhere;
      }

      .activity-empty {
        padding: 18px;
        background: #f6f8f6;
        border-radius: 12px;
        color: #78877e;
        text-align: center;
        font-size: 13px;
      }

      .activity-table-wrapper {
        overflow-x: auto;
      }

      .activity-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 13px;
      }

      .activity-table th,
      .activity-table td {
        padding: 11px 9px;
        border-bottom: 1px solid #e5ede7;
        text-align: left;
      }

      .activity-table th {
        background: #f2f7f3;
        color: #214d3d;
        font-weight: 700;
      }

      .activity-table td {
        white-space: nowrap;
      }

      .activity-note {
        margin-top: 12px;
        color: #697a70;
        font-size: 12px;
        line-height: 1.5;
      }

      .activity-alert {
        background: #fff5df;
        border: 1px solid #f0dca9;
        padding: 12px;
        border-radius: 10px;
        color: #77551c;
      }

      .activity-actions {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
      }

      .activity-actions button {
        width: auto;
        min-height: 40px;
      }

      @media (max-width: 700px) {

        .activity-grid {
          grid-template-columns:
            repeat(2, minmax(0,1fr));
        }

        .activity-section {
          padding: 14px;
        }

        .activity-card {
          padding: 12px;
        }

        .activity-card-value {
          font-size: 19px;
        }

        .activity-header {
          padding: 18px;
        }

      }
    `;

    document.head.appendChild(style);
  }

  /*
   * ==========================================
   * TARJETAS
   * ==========================================
   */

  function metric(label, value = '—') {

    return `
      <div class="activity-card">

        <div class="activity-card-label">
          ${safeHtml(label)}
        </div>

        <div class="activity-card-value">
          ${safeHtml(value)}
        </div>

      </div>
    `;
  }

  /*
   * ==========================================
   * PANTALLA PRINCIPAL
   * ==========================================
   */

  function openAdminActivityReport() {

    if (!isAdmin()) {
      return;
    }

    installStyles();

    state.view = 'admin_activity_report';

    const title =
      document.getElementById('pageTitle');

    if (title) {
      title.textContent = 'Informe de actividad';
    }

    content.innerHTML = `

      <div class="activity-report">

        <div class="activity-actions"
             style="margin-bottom:14px">

          <button
            id="activityBack"
            class="ghost"
            type="button"
          >
            ← Volver al inicio
          </button>

        </div>

        <header class="activity-header">

          <h2>
            📊 Informe de actividad
          </h2>

          <p>
            Hípica de Llívia ·
            Performance del negocio
          </p>

        </header>

        <div class="activity-filters">

          <label for="activityYear">
            Año
          </label>

          <select id="activityYear">
          </select>

          <button
            id="activityRefresh"
            class="secondary"
            type="button"
          >
            Actualizar
          </button>

          <button
            id="activityExport"
            class="secondary"
            type="button"
          >
            Exportar personal CSV
          </button>

        </div>

        <!-- 1. ECONOMÍA -->

        <section class="activity-section">

          <h3>
            💶 Resumen económico
          </h3>

          <div class="activity-grid">

            ${metric('Ingresos totales')}
            ${metric('Gastos totales')}
            ${metric('Resultado')}
            ${metric('Variación anual')}

          </div>

          <p class="activity-note">
            Pendiente de conectar facturación,
            cobros y gastos reales.
          </p>

        </section>

       <!-- 2. PUPILAJE -->

<section class="activity-section">

  <h3>🐴 Pupilaje</h3>

  <div id="activityBoardingSummary">
    Cargando datos de pupilaje…
  </div>

  <h4 style="margin-top:20px">
    📅 Evolución mensual
  </h4>

  <div
    id="activityBoardingTable"
    class="activity-table-wrapper"
  >
    Cargando evolución…
  </div>

  <p class="activity-note">
    Las cuotas previstas se calculan según
    los contratos, las tarifas vigentes
    y los días de estancia.

    Los importes cobrados y pendientes
    corresponden a cargos emitidos.

    Los cargos sin mes de facturación
    no se incluyen en este desglose.
  </p>

</section>


       <!-- 3. ACTIVIDAD -->

<section class="activity-section">

  <h3>📅 Actividad y reservas</h3>

  <div id="activityBookingsSummary">
    Cargando actividad…
  </div>

  <h4 style="margin-top:20px">
    📊 Evolución mensual
  </h4>

  <div
    id="activityBookingsTable"
    class="activity-table-wrapper"
  >
    Cargando reservas…
  </div>

  <p class="activity-note">
    Las reservas confirmadas representan
    actividad prevista.

    Las actividades realizadas corresponden
    únicamente a reservas marcadas
    como completadas.
  </p>

</section>

        <!-- 4. PERSONAL -->

        <section class="activity-section">

          <h3>
            👷 Vacaciones y asuntos propios
          </h3>

          <div id="activityStaffSummary">
            Cargando información…
          </div>

          <div
            id="activityStaffTable"
            class="activity-table-wrapper"
          >
            Cargando trabajadores…
          </div>

          <p class="activity-note">
            Se muestran únicamente los saldos
            correspondientes al año seleccionado.
            Las solicitudes pendientes se
            descuentan provisionalmente
            del saldo disponible.
          </p>

        </section>

        <!-- 5. CONTROL HORARIO -->

        <section class="activity-section">

          <h3>
            ⏱️ Control horario
          </h3>

          <div class="activity-grid">

            ${metric('Horas previstas')}
            ${metric('Horas registradas')}
            ${metric('Jornadas pendientes')}
            ${metric('Diferencia horaria')}

          </div>

          <p class="activity-note">
            Resumen operativo de la plantilla.
            Pendiente de conectar los registros
            horarios existentes.
          </p>

        </section>

        <!-- 6. EVOLUCIÓN -->

        <section class="activity-section">

          <h3>
            📈 Evolución y alertas
          </h3>

          ${unavailable()}

          <p class="activity-note">
            Aquí aparecerán tendencias
            mensuales, cobros pendientes,
            ocupación y alertas operativas.
          </p>

        </section>

      </div>
    `;

    /*
     * SELECTOR DE AÑO
     */

    const yearSelect =
      document.getElementById('activityYear');

    const currentYear =
      new Date().getFullYear();

    const years = [];

    for (
      let year = 2026;
      year <= Math.max(currentYear + 1, selectedYear);
      year++
    ) {
      years.push(year);
    }

    yearSelect.innerHTML = years.map(
      year => `
        <option
          value="${year}"
          ${year === selectedYear ? 'selected' : ''}
        >
          ${year}
        </option>
      `
    ).join('');

   yearSelect.onchange = () => {
  selectedYear = Number(yearSelect.value);

  loadStaffReport();
  loadBoardingReport();
     loadBookingsReport();
};

    document.getElementById(
  'activityRefresh'
).onclick = () => {
  loadStaffReport();
  loadBoardingReport();
      loadBookingsReport();
};

    document.getElementById(
      'activityExport'
    ).onclick = exportStaffCSV;

    document.getElementById(
      'activityBack'
    ).onclick = () => {

      if (
        typeof window.renderStaffHomeV2 ===
        'function'
      ) {
        window.renderStaffHomeV2();
      }

    };

   loadStaffReport();
loadBoardingReport();
    loadBookingsReport();
  }
/*
 * ==========================================
 * INFORME DE PUPILAJE
 * ==========================================
 */
/*
 * ==========================================
 * ACTIVIDAD Y RESERVAS
 * ==========================================
 */

async function loadBookingsReport() {

  if (!isAdmin()) return;

  const summary = document.getElementById(
    'activityBookingsSummary'
  );

  const table = document.getElementById(
    'activityBookingsTable'
  );

  if (!summary || !table) return;

  const year = selectedYear;

  summary.textContent = 'Consultando actividad…';
  table.textContent = 'Cargando reservas…';

  try {

    const { data, error } = await db.rpc(
      'admin_get_activity_report',
      { p_year: year }
    );

    if (error) throw error;

    if (
      !summary.isConnected ||
      !table.isConnected ||
      year !== selectedYear
    ) return;

    const rows = data || [];

    const total = field =>
      rows.reduce(
        (sum, row) =>
          sum + Number(row[field] || 0),
        0
      );

    summary.innerHTML = `

      <div class="activity-grid">

        ${metric(
          'Reservas totales',
          number(total('total_bookings'))
        )}

        ${metric(
          'Confirmadas',
          number(total('confirmed_bookings'))
        )}

        ${metric(
          'Cancelaciones',
          number(total('cancelled_bookings'))
        )}

        ${metric(
          'No-shows',
          number(total('no_shows'))
        )}

        ${metric(
          'Clases realizadas',
          number(total('classes_completed'))
        )}

        ${metric(
          'Paseos realizados',
          number(total('rides_completed'))
        )}

        ${metric(
          'Participantes',
          number(total('participants'))
        )}

        ${metric(
          'Pendientes',
          number(total('pending_bookings'))
        )}

      </div>
    `;

    const months = [
      'Enero', 'Febrero', 'Marzo',
      'Abril', 'Mayo', 'Junio',
      'Julio', 'Agosto', 'Septiembre',
      'Octubre', 'Noviembre', 'Diciembre'
    ];

    table.innerHTML = `

      <table class="activity-table">

        <thead>
          <tr>
            <th>Mes</th>
            <th>Reservas</th>
            <th>Confirmadas</th>
            <th>Realizadas</th>
            <th>Pendientes</th>
            <th>Canceladas</th>
            <th>No-shows</th>
            <th>Clientes únicos</th>
          </tr>
        </thead>

        <tbody>

          ${rows.map(row => {

            const monthIndex =
              Number(
                row.activity_month.slice(5, 7)
              ) - 1;

            return `
              <tr>
                <td>
                  <strong>
                    ${months[monthIndex]}
                  </strong>
                </td>

                <td>${number(row.total_bookings)}</td>
                <td>${number(row.confirmed_bookings)}</td>
                <td>${number(row.completed_bookings)}</td>
                <td>${number(row.pending_bookings)}</td>
                <td>${number(row.cancelled_bookings)}</td>
                <td>${number(row.no_shows)}</td>
                <td>${number(row.unique_clients)}</td>
              </tr>
            `;

          }).join('')}

        </tbody>

      </table>
    `;

  } catch (error) {

    console.error(
      'Error cargando actividad:',
      error
    );

    if (summary.isConnected) {
      summary.textContent =
        'No se pudo cargar la actividad.';
    }

    if (table.isConnected) {
      table.innerHTML = '';
    }
  }
}
async function loadBoardingReport() {

  if (!isAdmin()) return;

  const summary = document.getElementById(
    'activityBoardingSummary'
  );

  const table = document.getElementById(
    'activityBoardingTable'
  );

  if (!summary || !table) return;

  const year = selectedYear;

  summary.textContent = 'Consultando pupilaje…';
  table.textContent = 'Cargando evolución…';

  try {

    const { data, error } = await db.rpc(
      'admin_get_boarding_activity_report',
      { p_year: year }
    );

    if (error) throw error;

    if (
      !summary.isConnected ||
      !table.isConnected ||
      year !== selectedYear
    ) return;

    const rows = data || [];

    const total = field =>
      rows.reduce(
        (sum, row) =>
          sum + Number(row[field] || 0),
        0
      );

    const expected = total('expected_amount');
    const issued = total('issued_amount');
    const paid = total('paid_amount');
    const pending = total('pending_amount');

    const today = new Intl.DateTimeFormat(
      'sv-SE',
      { timeZone: 'Europe/Madrid' }
    ).format(new Date());

    const currentMonth = today.slice(0, 7) + '-01';

    const referenceRow =
      rows.find(row =>
        row.billing_month === currentMonth
      );

    const horses = referenceRow
      ? referenceRow.horses_boarded
      : null;

    const euro = value =>
      Number(value).toLocaleString('es-ES', {
        style: 'currency',
        currency: 'EUR'
      });

    summary.innerHTML = `

      <div class="activity-grid">

        ${metric(
          'Caballos alojados este mes',
          horses === null ? '—' : number(horses)
        )}

        ${metric(
          'Cuotas previstas del año',
          euro(expected)
        )}

        ${metric(
          'Cuotas cobradas',
          euro(paid)
        )}

        ${metric(
          'Cuotas pendientes',
          euro(pending)
        )}

      </div>

      <p class="activity-note">
        Cuotas emitidas:
        <strong>${euro(issued)}</strong>.
        Las previsiones futuras no representan
        cargos pendientes de pago.
      </p>
    `;

    const months = [
      'Enero', 'Febrero', 'Marzo',
      'Abril', 'Mayo', 'Junio',
      'Julio', 'Agosto', 'Septiembre',
      'Octubre', 'Noviembre', 'Diciembre'
    ];

    table.innerHTML = `

      <table class="activity-table">

        <thead>
          <tr>
            <th>Mes</th>
            <th>Caballos</th>
            <th>Previsto</th>
            <th>Emitido</th>
            <th>Cobrado</th>
            <th>Pendiente</th>
          </tr>
        </thead>

        <tbody>

          ${rows.map(row => {

            const monthIndex =
              Number(row.billing_month.slice(5, 7)) - 1;

            return `
              <tr>

                <td>
                  <strong>
                    ${months[monthIndex]}
                  </strong>
                </td>

                <td>
                  ${number(row.horses_boarded)}
                </td>

                <td>
                  ${euro(row.expected_amount)}
                </td>

                <td>
                  ${euro(row.issued_amount)}
                </td>

                <td>
                  ${euro(row.paid_amount)}
                </td>

                <td>
                  ${euro(row.pending_amount)}
                </td>

              </tr>
            `;

          }).join('')}

        </tbody>

      </table>
    `;

  } catch (error) {

    console.error(
      'Error cargando informe de pupilaje:',
      error
    );

    if (summary.isConnected) {
      summary.textContent =
        'No se pudo cargar el informe de pupilaje.';
    }

    if (table.isConnected) {
      table.innerHTML = '';
    }

  }
}
  /*
   * ==========================================
   * INFORME REAL DE VACACIONES
   * ==========================================
   */

  async function loadStaffReport() {

    if (!isAdmin()) {
      return;
    }

    const summary =
      document.getElementById(
        'activityStaffSummary'
      );

    const table =
      document.getElementById(
        'activityStaffTable'
      );

    if (!summary || !table) {
      return;
    }

    summary.textContent =
      'Consultando saldos…';

    table.textContent =
      'Cargando trabajadores…';

    reportData = [];

    try {

      const { data, error } = await db.rpc(
        'admin_get_staff_activity_report',
        {
          p_year: selectedYear
        }
      );

      if (error) {
        throw error;
      }

      if (
        !summary.isConnected ||
        !table.isConnected
      ) {
        return;
      }

      reportData = data || [];

      if (!reportData.length) {

        summary.textContent =
          'No hay trabajadores activos para consultar.';

        table.innerHTML = '';

        return;
      }

      const totalEntitlement =
        reportData.reduce(
          (sum, row) =>
            sum + Number(
              row.vacation_entitlement || 0
            ),
          0
        );

      const totalTaken =
        reportData.reduce(
          (sum, row) =>
            sum + Number(
              row.vacation_taken || 0
            ),
          0
        );

      const totalScheduled =
        reportData.reduce(
          (sum, row) =>
            sum + Number(
              row.vacation_scheduled || 0
            ),
          0
        );

      const totalPending =
        reportData.reduce(
          (sum, row) =>
            sum + Number(
              row.vacation_pending || 0
            ),
          0
        );

      const totalAvailable =
        reportData.reduce(
          (sum, row) =>
            sum + Number(
              row.vacation_available || 0
            ),
          0
        );

      summary.innerHTML = `

        <div class="activity-grid"
             style="margin-bottom:16px">

          ${metric(
            'Vacaciones asignadas',
            number(totalEntitlement, 2)
          )}

          ${metric(
            'Disfrutadas',
            number(totalTaken)
          )}

          ${metric(
            'Programadas',
            number(totalScheduled)
          )}

          ${metric(
            'Solicitadas',
            number(totalPending)
          )}

        </div>

        <div class="activity-alert"
             style="margin-bottom:16px">

          Vacaciones disponibles:
          <strong>
            ${number(totalAvailable, 2)}
            días
          </strong>

        </div>

      `;

      table.innerHTML = `

        <table class="activity-table">

          <thead>
            <tr>
              <th>Trabajador</th>
              <th>Derecho</th>
              <th>Disfrutadas</th>
              <th>Programadas</th>
              <th>Solicitadas</th>
              <th>Disponibles</th>
              <th>Asuntos propios aprobados</th>
              <th>Asuntos propios pendientes</th>
              <th>Asuntos propios libres</th>
            </tr>
          </thead>

          <tbody>

            ${reportData.map(row => `

              <tr>

                <td>
                  <strong>
                    ${safeHtml(row.staff_name)}
                  </strong>
                </td>

                <td>
                  ${number(
                    row.vacation_entitlement,
                    2
                  )}
                </td>

                <td>
                  ${number(row.vacation_taken)}
                </td>

                <td>
                  ${number(row.vacation_scheduled)}
                </td>

                <td>
                  ${number(row.vacation_pending)}
                </td>

                <td>
                  <strong>
                    ${number(
                      row.vacation_available,
                      2
                    )}
                  </strong>
                </td>

                <td>
                  ${number(row.personal_approved)}
                </td>

                <td>
                  ${number(row.personal_pending)}
                </td>

                <td>
                  ${number(row.personal_available)}
                </td>

              </tr>

            `).join('')}

          </tbody>

        </table>

        <p class="activity-note">
          Desglose de vacaciones disfrutadas
          y programadas provisional:
          pendiente de validar la compatibilidad
          con registros históricos.
        </p>

      `;

    } catch (error) {

      console.error(
        'Error informe personal:',
        error
      );

      if (summary.isConnected) {
        summary.textContent =
          'No se pudo cargar el informe de personal.';
      }

      if (table.isConnected) {
        table.innerHTML = '';
      }

    }
  }

  /*
   * ==========================================
   * EXPORTACIÓN CSV
   * ==========================================
   */

  function exportStaffCSV() {

    if (!isAdmin()) {
      return;
    }

    if (!reportData.length) {
      alert(
        'No hay datos de personal para exportar.'
      );
      return;
    }

    const rows = [
      [
        'Trabajador',
        'Año',
        'Vacaciones asignadas',
        'Disfrutadas provisionales',
        'Programadas provisionales',
        'Solicitadas',
        'Disponibles',
        'Asuntos propios aprobados',
        'Asuntos propios pendientes',
        'Asuntos propios disponibles'
      ]
    ];

    reportData.forEach(row => {

      rows.push([
        row.staff_name,
        row.balance_year,
        row.vacation_entitlement,
        row.vacation_taken,
        row.vacation_scheduled,
        row.vacation_pending,
        row.vacation_available,
        row.personal_approved,
        row.personal_pending,
        row.personal_available
      ]);

    });

    const csv = '\uFEFF' + rows.map(
      row => row.map(
        value =>
          '"' +
          String(value ?? '')
            .replace(/"/g, '""') +
          '"'
      ).join(';')
    ).join('\r\n');

    const blob = new Blob(
      [csv],
      {
        type: 'text/csv;charset=utf-8'
      }
    );

    const url =
      URL.createObjectURL(blob);

    const link =
      document.createElement('a');

    link.href = url;

    link.download =
      `hipica-personal-${selectedYear}.csv`;

    document.body.appendChild(link);

    link.click();

    link.remove();

    setTimeout(
      () => URL.revokeObjectURL(url),
      1000
    );
  }

  /*
   * ==========================================
   * FUNCIÓN PÚBLICA
   * ==========================================
   */

  window.openAdminActivityReport =
    openAdminActivityReport;

})();
