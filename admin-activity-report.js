(() => {
  'use strict';
  // HÍPICA DE LLÍVIA · INFORME DE ACTIVIDAD V6
  // Consultas de solo lectura. La exportación CSV es local.
  const STYLE_ID = 'adminActivityReportStyles';
  let selectedYear = new Date().getFullYear();
  let reportData = [];
  let reportDataYear = null;
  let viewToken = 0;

  function isAdmin() {
    return typeof state !== 'undefined' && state?.profile?.role === 'admin' && state?.profile?.active === true;
  }
  function safeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function number(value, decimals = 0) {
    const n = Number(value);
    return Number.isFinite(n) ? n.toLocaleString('es-ES', {minimumFractionDigits:decimals,maximumFractionDigits:decimals}) : '—';
  }
  function euro(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n.toLocaleString('es-ES', {style:'currency',currency:'EUR'}) : '—';
  }
  function hours(minutes) {
    const n = Number(minutes);
    if (!Number.isFinite(n)) return '—';
    const sign = n < 0 ? '−' : '';
    const abs = Math.round(Math.abs(n));
    return `${sign}${Math.floor(abs / 60)} h ${String(abs % 60).padStart(2,'0')} min`;
  }
  const MONTHS = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  const monthName = key => MONTHS[Number(String(key).slice(5,7))-1] || '—';
  const total = (rows, field) => rows.reduce((sum,row) => sum + (Number(row[field]) || 0), 0);
  const metric = (label, value='—') => `<div class="activity-card"><div class="activity-card-label">${safeHtml(label)}</div><div class="activity-card-value">${safeHtml(value)}</div></div>`;
  const unavailable = () => '<div class="activity-empty">Pendiente de conectar datos</div>';
  function activeBox(id, token, year) {
    const box = document.getElementById(id);
    return token === viewToken && year === selectedYear && box?.isConnected ? box : null;
  }

  function installStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .activity-report{max-width:1200px;margin:0 auto;padding:14px;color:#243d32}
      .activity-header{background:linear-gradient(135deg,#214d3d,#38785b);color:#fff;padding:24px;border-radius:20px;margin-bottom:18px}
      .activity-header h2{margin:0 0 8px;font-size:25px;color:#fff}.activity-header p{margin:0;opacity:.9}
      .activity-filters{display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin-bottom:18px}
      .activity-filters select{padding:10px;border:1px solid #d7e5dc;border-radius:10px;background:white;color:#243d32}
      .activity-section{background:#fff;border:1px solid #e2ebe5;border-radius:18px;padding:20px;margin-bottom:16px;box-shadow:0 4px 18px rgba(25,55,39,.05)}
      .activity-section h3{margin:0 0 16px;color:#214d3d;font-size:19px}
      .activity-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
      .activity-card{background:#f6faf7;border:1px solid #e2ebe5;border-radius:13px;padding:15px;min-width:0}
      .activity-card-label{font-size:12px;color:#64776c;margin-bottom:8px}
      .activity-card-value{font-size:23px;font-weight:800;color:#214d3d;overflow-wrap:anywhere}
      .activity-empty{padding:18px;background:#f6f8f6;border-radius:12px;color:#66776c;text-align:center;font-size:13px}
      .activity-signal{border-left:4px solid #a4b0a8}
      .activity-signal-red{border-left-color:#c53b32;background:#fff6f4}
      .activity-signal-orange{border-left-color:#c48122;background:#fff9ee}
      .activity-signal-yellow{border-left-color:#b59a2a;background:#fffdf1}
      .activity-signal-neutral{border-left-color:#91a39a}
      .activity-signal-value{font-size:18px;font-weight:800;color:#214d3d;overflow-wrap:anywhere}
      .activity-signal-caption{font-size:12px;color:#64776c;margin-top:6px}
      .activity-alert-list{display:grid;gap:10px}
      .activity-alert-item{padding:12px 14px;border:1px solid #e2ebe5;border-left-width:4px;border-radius:10px;background:#fff}
      .activity-alert-item-head{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
      .activity-alert-item-head span{font-size:12px;font-weight:700}
      .activity-alert-item p{margin:8px 0;line-height:1.5}
      .activity-details{margin-top:16px;border:1px solid #e2ebe5;border-radius:12px;padding:10px 12px;background:#fafcfb}
      .activity-details summary{cursor:pointer;color:#214d3d;font-weight:750;padding:6px 2px;list-style-position:inside}
      .activity-details summary:focus-visible{outline:2px solid #38785b;outline-offset:3px}
      .activity-details[open] summary{margin-bottom:12px}
      .activity-table-wrapper{overflow-x:auto}.activity-table{width:100%;border-collapse:collapse;font-size:13px}
      .activity-table th,.activity-table td{padding:11px 9px;border-bottom:1px solid #e5ede7;text-align:left;white-space:nowrap}
      .activity-table th{background:#f2f7f3;color:#214d3d;font-weight:700}
      .activity-note{margin-top:12px;color:#697a70;font-size:12px;line-height:1.5}
      .activity-alert{background:#fff5df;border:1px solid #f0dca9;padding:12px;border-radius:10px;color:#77551c}
      .activity-actions{display:flex;gap:10px;flex-wrap:wrap}.activity-actions button{width:auto;min-height:40px}
      @media(max-width:700px){.activity-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.activity-section{padding:14px}.activity-card{padding:12px}.activity-card-value{font-size:19px}.activity-header{padding:18px}}
    `;
    document.head.appendChild(style);
  }

  function openAdminActivityReport() {
    if (!isAdmin()) return;
    installStyles();
    state.view = 'admin_activity_report';
    window.staffManagementMenuActive = false;
    const title = document.getElementById('pageTitle');
    if (title) title.textContent = 'Informe de actividad';
    content.innerHTML = `
      <div class="activity-report">
        <div class="activity-actions" style="margin-bottom:14px"><button id="activityBack" class="ghost" type="button">← Volver al inicio</button></div>
        <header class="activity-header"><h2>📊 Informe de actividad</h2><p>Hípica de Llívia · Indicadores del negocio</p></header>
        <div class="activity-filters">
          <label for="activityYear">Año</label><select id="activityYear"></select>
          <button id="activityRefresh" class="secondary" type="button">Actualizar</button>
          <button id="activityExport" class="secondary" type="button">Exportar personal CSV</button>
        </div>
        <!-- 1. ECONOMÍA -->
        <section class="activity-section"><h3>💶 Resumen económico</h3>
          <div class="activity-grid">${metric('Ingresos totales')}${metric('Gastos totales')}${metric('Resultado')}${metric('Variación anual')}</div>
          <p class="activity-note">Pendiente de conectar facturación, cobros y gastos reales.</p>
        </section>
        <!-- 2. EVOLUCIÓN -->
        <section class="activity-section"><h3>📈 Evolución y alertas de gestión</h3>
          <div id="activityAlertsSummary" aria-live="polite">Consultando alertas de gestión…</div>
          <details class="activity-details"><summary>🔎 Ver alertas y desviaciones</summary>
            <div id="activityAlertsDetail">Cargando alertas…</div>
          </details>
          <p class="activity-note">Se analizan caídas de reservas, ocupación de pupilaje, cuotas vencidas y desviaciones del control horario del personal. Sin alertas detectadas no significa necesariamente ausencia de problemas: puede faltar histórico o no haberse superado los umbrales. La comparación de tendencias usa los dos últimos meses completos cuando ambos pertenecen al año seleccionado.</p>
        </section>
        <!-- 3. PUPILAJE -->
        <section class="activity-section"><h3>🐴 Pupilaje</h3>
          <div id="activityBoardingSummary">Cargando datos de pupilaje…</div>
          <details class="activity-details"><summary>📅 Ver detalle mensual de pupilaje</summary>
            <div id="activityBoardingTable" class="activity-table-wrapper">Cargando evolución…</div>
          </details>
          <p class="activity-note">Las cuotas previstas se calculan con contratos, tarifas vigentes y días de estancia. Cobradas y pendientes corresponden a cargos emitidos. Se excluyen cargos sin mes de facturación y no se incluyen costes ni rentabilidad.</p>
        </section>
        <!-- 4. ACTIVIDAD -->
        <section class="activity-section"><h3>📅 Actividad y reservas</h3>
          <div id="activityBookingsSummary">Cargando actividad…</div>
          <details class="activity-details"><summary>📊 Ver detalle mensual de actividad y reservas</summary>
            <div id="activityBookingsTable" class="activity-table-wrapper">Cargando reservas…</div>
          </details>
          <p class="activity-note">Confirmadas significa actividad prevista. Realizadas cuenta solo reservas con estado completed. Los clientes únicos son por mes y no se suman para obtener el total anual.</p>
        </section>
        <!-- 5. PERSONAL -->
        <section class="activity-section"><h3>👷 Vacaciones y asuntos propios</h3>
          <div id="activityStaffSummary">Cargando información…</div>
          <div id="activityStaffTable" class="activity-table-wrapper">Cargando trabajadores…</div>
          <p class="activity-note">Saldos del año seleccionado. Las solicitudes pendientes se descuentan provisionalmente del saldo disponible. El desglose disfrutadas/programadas está pendiente de validación histórica.</p>
        </section>
        <!-- 6. CONTROL HORARIO -->
        <section class="activity-section"><h3>⏱️ Control horario del personal</h3>
          <div id="activityTimeSummary">Cargando control horario…</div>
          <h4 style="margin-top:20px">📅 Evolución mensual</h4>
          <div id="activityTimeTable" class="activity-table-wrapper">Cargando jornadas…</div>
          <p class="activity-note">Solo trabajadores activos con rol staff e incorporación registrada. No incluye los fichajes de administración. Las horas previstas abarcan jornadas sin registrar y se excluyen el día actual y fechas futuras. La diferencia total no equivale necesariamente a horas trabajadas de menos.</p>
        </section>

      </div>`;
    const select = document.getElementById('activityYear');
    const currentYear = new Date().getFullYear();
    for (let y=2026; y<=Math.max(currentYear+1,selectedYear); y++) {
      const opt=document.createElement('option');opt.value=String(y);opt.textContent=String(y);select.appendChild(opt);
    }
    select.value=String(selectedYear);
    select.onchange=()=>{selectedYear=Number(select.value);loadAllReports();};
    document.getElementById('activityRefresh').onclick=loadAllReports;
    document.getElementById('activityExport').onclick=exportStaffCSV;
    document.getElementById('activityBack').onclick=()=>{
      ++viewToken;
      if(typeof window.renderStaffHomeV2==='function') window.renderStaffHomeV2();
    };
    loadAllReports();
  }

  function loadAllReports() {
    if (!isAdmin()) return;
    const token=++viewToken;
    const year=selectedYear;
    loadStaffReport(year,token);
    loadBoardingReport(year,token);
    loadBookingsReport(year,token);
    loadTimeActivityReport(year,token);
    loadManagementAlerts(year,token);
  }

  async function loadManagementAlerts(year, token) {
    const summary = activeBox('activityAlertsSummary', token, year);
    const detail = activeBox('activityAlertsDetail', token, year);
    if (!summary || !detail) return;
    summary.textContent = 'Consultando alertas de gestión…';
    detail.textContent = 'Cargando alertas…';
    const groups = [
      {key:'bookings', icon:'📉', label:'Tendencia de reservas'},
      {key:'boarding', icon:'🐴', label:'Ocupación de pupilaje'},
      {key:'payments', icon:'💶', label:'Cuotas vencidas'},
      {key:'staff_time', icon:'⏱️', label:'Control horario'}
    ];
    try {
      const {data,error} = await db.rpc('admin_get_management_alerts', {p_year:year});
      if (error) throw error;
      if (!activeBox('activityAlertsSummary',token,year)) return;
      const rows = Array.isArray(data) ? data : [];
      const severityRank = {red:3, orange:2, yellow:1};
      const severityText = {red:'Atención prioritaria', orange:'Revisar', yellow:'Seguimiento'};
      summary.innerHTML = `<div class="activity-grid">${groups.map(g=>{
        const found=rows.filter(r=>r.category===g.key);
        const highest=found.reduce((best,r)=> (severityRank[r.severity]||0)>(severityRank[best]||0)?r.severity:best, '');
        const value = found.length ? `${found.length} alerta${found.length===1?'':'s'}` : 'Sin alertas detectadas';
        return `<div class="activity-card activity-signal ${highest ? 'activity-signal-'+highest : 'activity-signal-neutral'}">
          <div class="activity-card-label">${g.icon} ${safeHtml(g.label)}</div>
          <div class="activity-signal-value">${safeHtml(value)}</div>
          <div class="activity-signal-caption">${safeHtml(highest ? severityText[highest] || 'Revisar' : 'No implica validación completa')}</div>
        </div>`;
      }).join('')}</div>`;
      if (!rows.length) {
        detail.innerHTML='<div class="activity-empty">Sin alertas detectadas para los criterios evaluados. Puede faltar histórico suficiente.</div>';
        return;
      }
      detail.innerHTML = `<div class="activity-alert-list">${rows.map(r=>{
        const group=groups.find(g=>g.key===r.category);
        const severity=['red','orange','yellow'].includes(r.severity) ? r.severity : 'neutral';
        const label=r.category==='payments' ? euro(r.metric_value) :
          r.category==='bookings' ? `${number(r.metric_value,2)} %` :
          r.category==='staff_time' && String(r.title||'').toLowerCase().includes('hora') ? hours(r.metric_value) :
          number(r.metric_value,0);
        return `<article class="activity-alert-item activity-signal-${severity}">
          <div class="activity-alert-item-head"><strong>${safeHtml(group?.icon || '⚠️')} ${safeHtml(r.title)}</strong><span>${safeHtml(severityText[severity] || 'Información')}</span></div>
          <p>${safeHtml(r.detail)}</p>
          <div class="activity-note">${safeHtml(group?.label || r.category)} · Valor: ${safeHtml(label)}${r.reference_month ? ' · Referencia: '+safeHtml(monthName(r.reference_month))+' '+safeHtml(String(r.reference_month).slice(0,4)) : ''}</div>
        </article>`;
      }).join('')}</div>`;
    } catch (err) {
      console.error('Error alertas de gestión:',err);
      if (activeBox('activityAlertsSummary',token,year)) {
        summary.innerHTML='<div class="activity-alert">No se pudieron consultar las alertas de gestión.</div>';
        detail.textContent='Consulta no disponible.';
      }
    }
  }

  async function loadBoardingReport(year,token) {
    const summary=activeBox('activityBoardingSummary',token,year);
    const table=activeBox('activityBoardingTable',token,year);
    if(!summary || !table)return;
    summary.textContent='Consultando pupilaje…';table.textContent='Cargando evolución…';
    try {
      const {data,error}=await db.rpc('admin_get_boarding_activity_report',{p_year:year});
      if(error)throw error;
      if(!activeBox('activityBoardingSummary',token,year))return;
      const rows=data||[];
      const currentMonth=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit'}).format(new Date())+'-01';
      const currentRow=rows.find(r=>r.billing_month===currentMonth);
      summary.innerHTML=`<div class="activity-grid">
        ${metric('Caballos alojados este mes',currentRow?number(currentRow.horses_boarded):'—')}
        ${metric('Cuotas previstas del año',euro(total(rows,'expected_amount')))}
        ${metric('Cuotas cobradas',euro(total(rows,'paid_amount')))}
        ${metric('Cuotas pendientes',euro(total(rows,'pending_amount')))}</div>
        <p class="activity-note">Cuotas emitidas: <strong>${euro(total(rows,'issued_amount'))}</strong>. La previsión futura no equivale a deuda emitida.</p>`;
      table.innerHTML=`<table class="activity-table"><thead><tr><th>Mes</th><th>Caballos</th><th>Previsto</th><th>Emitido</th><th>Cobrado</th><th>Pendiente</th></tr></thead><tbody>
        ${rows.map(r=>`<tr><td><strong>${monthName(r.billing_month)}</strong></td><td>${number(r.horses_boarded)}</td><td>${euro(r.expected_amount)}</td><td>${euro(r.issued_amount)}</td><td>${euro(r.paid_amount)}</td><td>${euro(r.pending_amount)}</td></tr>`).join('')}
        </tbody></table>`;
    } catch(err) {
      console.error('Error informe pupilaje:',err);
      if(activeBox('activityBoardingSummary',token,year)){summary.textContent='No se pudo cargar el informe de pupilaje.';table.innerHTML='';}
    }
  }

  async function loadBookingsReport(year,token) {
    const summary=activeBox('activityBookingsSummary',token,year);
    const table=activeBox('activityBookingsTable',token,year);
    if(!summary||!table)return;
    summary.textContent='Consultando actividad…';table.textContent='Cargando reservas…';
    try {
      const {data,error}=await db.rpc('admin_get_activity_report',{p_year:year});
      if(error)throw error;
      if(!activeBox('activityBookingsSummary',token,year))return;
      const rows=data||[];
      summary.innerHTML=`<div class="activity-grid">
        ${metric('Reservas totales',number(total(rows,'total_bookings')))}
        ${metric('Confirmadas',number(total(rows,'confirmed_bookings')))}
        ${metric('Cancelaciones',number(total(rows,'cancelled_bookings')))}
        ${metric('No-shows',number(total(rows,'no_shows')))}
        ${metric('Clases realizadas',number(total(rows,'classes_completed')))}
        ${metric('Paseos realizados',number(total(rows,'rides_completed')))}
        ${metric('Participantes',number(total(rows,'participants')))}
        ${metric('Pendientes',number(total(rows,'pending_bookings')))}</div>`;
      table.innerHTML=`<table class="activity-table"><thead><tr><th>Mes</th><th>Reservas</th><th>Confirmadas</th><th>Realizadas</th><th>Pendientes</th><th>Canceladas</th><th>No-shows</th><th>Clientes únicos</th></tr></thead><tbody>
        ${rows.map(r=>`<tr><td><strong>${monthName(r.activity_month)}</strong></td><td>${number(r.total_bookings)}</td><td>${number(r.confirmed_bookings)}</td><td>${number(r.completed_bookings)}</td><td>${number(r.pending_bookings)}</td><td>${number(r.cancelled_bookings)}</td><td>${number(r.no_shows)}</td><td>${number(r.unique_clients)}</td></tr>`).join('')}
        </tbody></table>`;
    } catch(err) {
      console.error('Error informe actividad:',err);
      if(activeBox('activityBookingsSummary',token,year)){summary.textContent='No se pudo cargar la actividad.';table.innerHTML='';}
    }
  }

  async function loadTimeActivityReport(year,token) {
    const summary=activeBox('activityTimeSummary',token,year);
    const table=activeBox('activityTimeTable',token,year);
    if(!summary||!table)return;
    summary.textContent='Consultando jornadas…';table.textContent='Cargando evolución…';
    try {
      const {data,error}=await db.rpc('admin_get_staff_time_activity_report',{p_year:year});
      if(error)throw error;
      if(!activeBox('activityTimeSummary',token,year))return;
      const rows=data||[];
      const registered=total(rows,'registered_days');
      const missing=total(rows,'missing_days');
      if(!registered && !missing){
        summary.innerHTML='<div class="activity-empty">Sin actividad registrada del personal para el período seleccionado.</div>';
        table.innerHTML='';return;
      }
      summary.innerHTML=`<div class="activity-grid">
        ${metric('Horas previstas',hours(total(rows,'expected_minutes')))}
        ${metric('Horas registradas',hours(total(rows,'worked_minutes')))}
        ${metric('Jornadas registradas',number(registered))}
        ${metric('Jornadas pendientes',number(missing))}</div>`;
      table.innerHTML=`<table class="activity-table"><thead><tr><th>Mes</th><th>Previstas</th><th>Registradas</th><th>Diferencia</th><th>Jornadas</th><th>Pendientes</th></tr></thead><tbody>
        ${rows.map(r=>`<tr><td><strong>${monthName(r.activity_month)}</strong></td><td>${hours(r.expected_minutes)}</td><td>${hours(r.worked_minutes)}</td><td>${hours(r.difference_minutes)}</td><td>${number(r.registered_days)}</td><td>${number(r.missing_days)}</td></tr>`).join('')}
        </tbody></table>`;
    } catch(err) {
      console.error('Error informe horario:',err);
      if(activeBox('activityTimeSummary',token,year)){summary.textContent='No se pudo cargar el control horario.';table.innerHTML='';}
    }
  }

  async function loadStaffReport(year,token) {
    const summary=activeBox('activityStaffSummary',token,year);
    const table=activeBox('activityStaffTable',token,year);
    if(!summary||!table)return;
    summary.textContent='Consultando saldos…';table.textContent='Cargando trabajadores…';
    reportData=[];reportDataYear=null;
    try {
      const {data,error}=await db.rpc('admin_get_staff_activity_report',{p_year:year});
      if(error)throw error;
      if(!activeBox('activityStaffSummary',token,year))return;
      reportData=data||[];reportDataYear=year;
      if(!reportData.length){summary.textContent='No hay trabajadores activos para consultar.';table.innerHTML='';return;}
      const rows=reportData;
      summary.innerHTML=`<div class="activity-grid" style="margin-bottom:16px">
        ${metric('Vacaciones asignadas',number(total(rows,'vacation_entitlement'),2))}
        ${metric('Disfrutadas',number(total(rows,'vacation_taken')))}
        ${metric('Programadas',number(total(rows,'vacation_scheduled')))}
        ${metric('Solicitadas',number(total(rows,'vacation_pending')))}</div>
        <div class="activity-alert" style="margin-bottom:16px">Vacaciones disponibles: <strong>${number(total(rows,'vacation_available'),2)} días</strong></div>`;
      table.innerHTML=`<table class="activity-table"><thead><tr><th>Trabajador</th><th>Derecho</th><th>Disfrutadas</th><th>Programadas</th><th>Solicitadas</th><th>Disponibles</th><th>Asuntos propios aprobados</th><th>Asuntos propios pendientes</th><th>Asuntos propios libres</th></tr></thead><tbody>
        ${rows.map(r=>`<tr><td><strong>${safeHtml(r.staff_name)}</strong></td><td>${number(r.vacation_entitlement,2)}</td><td>${number(r.vacation_taken)}</td><td>${number(r.vacation_scheduled)}</td><td>${number(r.vacation_pending)}</td><td><strong>${number(r.vacation_available,2)}</strong></td><td>${number(r.personal_approved)}</td><td>${number(r.personal_pending)}</td><td>${number(r.personal_available)}</td></tr>`).join('')}
        </tbody></table><p class="activity-note">Desglose de vacaciones disfrutadas y programadas provisional: pendiente de validar la compatibilidad con registros históricos.</p>`;
    } catch(err) {
      console.error('Error informe personal:',err);
      if(activeBox('activityStaffSummary',token,year)){summary.textContent='No se pudo cargar el informe de personal.';table.innerHTML='';}
    }
  }

  function exportStaffCSV() {
    if(!isAdmin())return;
    if(!reportData.length || reportDataYear!==selectedYear){alert('No hay datos de personal cargados para el año seleccionado.');return;}
    const rows=[['Trabajador','Año','Vacaciones asignadas','Disfrutadas provisionales','Programadas provisionales','Solicitadas','Disponibles','Asuntos propios aprobados','Asuntos propios pendientes','Asuntos propios disponibles']];
    reportData.forEach(r=>rows.push([r.staff_name,r.balance_year,r.vacation_entitlement,r.vacation_taken,r.vacation_scheduled,r.vacation_pending,r.vacation_available,r.personal_approved,r.personal_pending,r.personal_available]));
    const csv='\uFEFF'+rows.map(row=>row.map(value=>'"'+String(value??'').replace(/"/g,'""')+'"').join(';')).join('\r\n');
    const blob=new Blob([csv],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob);
    const link=document.createElement('a');link.href=url;link.download=`hipica-personal-${selectedYear}.csv`;
    document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  window.openAdminActivityReport=openAdminActivityReport;
})();

