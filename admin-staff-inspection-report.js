(() => {
  'use strict';

  // Informe laboral administrativo.
  // Lectura de datos y exportación local.

  const $ = id => document.getElementById(id);

  const admin = () =>
    state?.profile?.role === 'admin' &&
    state?.profile?.active === true;

  const esc = v =>
    String(v ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));

  const date = v =>
    v
      ? new Date(
          String(v).slice(0, 10) + 'T12:00:00'
        ).toLocaleDateString('es-ES')
      : '—';

  const time = v =>
    v ? String(v).slice(0, 5) : '—';

  const number = v =>
    Number(v || 0).toLocaleString('es-ES');

  const today = () =>
    new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Europe/Madrid'
    }).format(new Date());

  const minutes = v => {
    const n = Number(v || 0);
    const sign = n < 0 ? '−' : '';

    return `${sign}${Math.floor(Math.abs(n) / 60)} h ${String(
      Math.abs(n) % 60
    ).padStart(2, '0')} min`;
  };

  const statusNames = {
    registered: 'Registrado',
    approved_absence: 'Ausencia aprobada',
    non_working: 'Día no laborable',
    missing: 'Sin registrar',
    missing_partial_absence: 'Sin registrar (ausencia parcial)',
    current_day: 'Día actual',
    not_classified: 'Sin clasificar'
  };

  let report = null;
  let generation = 0;
  let staffDirectory = [];

  // =====================================================
  // ESTILOS
  // =====================================================

  function style() {

    if ($('staffInspectionStyles')) return;

    const s = document.createElement('style');

    s.id = 'staffInspectionStyles';

    s.textContent = `
      .inspection {
        max-width: 1150px;
        margin: auto;
        padding: 12px;
        color: #233e32;
      }

      .inspection-card {
        background: white;
        border: 1px solid #dbe8df;
        border-radius: 14px;
        padding: 16px;
        margin: 14px 0;
      }

      .inspection-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 12px;
      }

      .inspection label {
        display: block;
        font-size: 13px;
        font-weight: 650;
      }

      .inspection input,
      .inspection select {
        width: 100%;
        box-sizing: border-box;
        margin-top: 6px;
      }

      .inspection-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 15px;
      }

      .inspection-actions button {
        width: auto;
      }

      .inspection-tablewrap {
        overflow-x: auto;
      }

      .inspection table {
        width: 100%;
        border-collapse: collapse;
        font-size: 12px;
      }

      .inspection th,
      .inspection td {
        padding: 8px;
        border-bottom: 1px solid #e4eee7;
        text-align: left;
        white-space: nowrap;
      }

      .inspection th {
        background: #edf6f0;
      }

      .inspection summary {
        cursor: pointer;
        font-weight: 700;
        padding: 9px;
      }

      .inspection-note {
        font-size: 12px;
        color: #66796d;
        line-height: 1.5;
      }

      @media (max-width: 700px) {
        .inspection-grid {
          grid-template-columns: 1fr;
        }
      }
    `;

    document.head.appendChild(s);
  }

  // =====================================================
  // RESUMEN MENSUAL
  // =====================================================

  function monthSummary(rows) {

    return rows.map(r => ({
      Trabajador: r.staff_name,
      Mes: date(r.report_month),

      'Jornadas registradas': r.registered_days,

      'Horas previstas (min)': r.expected_minutes,

      'Horas realizadas (min)': r.worked_minutes,

      'Diferencia (min)': r.registered_difference_minutes,

      Descansos: r.rest_days,
      Festivos: r.holiday_days,

      'Ausencias completas': r.approved_absence_days,

      'Sin registrar': r.missing_days,

      'Ausencia parcial sin registro':
        r.partial_absence_missing_days,

      'Día actual': r.current_days,

      'Sin clasificar': r.unclassified_days,

      Correcciones: r.corrections_count
    }));
  }

  // =====================================================
  // TABLAS
  // =====================================================

  function rowsTable(rows, keys) {

    if (!rows.length) {
      return '<p>No hay registros para esta sección.</p>';
    }

    return `
      <div class="inspection-tablewrap">
        <table>
          <thead>
            <tr>
              ${keys.map(k => `<th>${esc(k)}</th>`).join('')}
            </tr>
          </thead>

          <tbody>
            ${rows.map(row => `
              <tr>
                ${keys.map(k =>
                  `<td>${esc(row[k] ?? '')}</td>`
                ).join('')}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  // =====================================================
  // DETALLE DIARIO
  // =====================================================

  function dailyRows(rows) {

    const dayLabels = {
      work: 'Jornada laborable',
      rest: 'Descanso semanal',
      holiday: 'Festivo',
      rest_holiday: 'Descanso semanal coincidente con festivo'
    };

    const absenceLabels = {
      vacation: 'Vacaciones',
      sick_leave: 'Baja médica'
    };

    return rows.map(r => {

      let situation = 'Pendiente de clasificar';

      // Identificar primero los descansos y festivos.

      if (r.day_type === 'rest_holiday') {

        situation =
          'Descanso semanal coincidente con festivo';

      } else if (r.day_type === 'holiday') {

        situation = 'Festivo';

      } else if (r.day_type === 'rest') {

        situation = 'Descanso semanal';

      } else if (
        r.inspection_status === 'approved_absence'
      ) {

        situation =
          absenceLabels[r.absence_type] ||
          'Ausencia aprobada';

      } else if (r.day_type === 'work') {

        situation = 'Jornada laborable';

      } else if (
        r.inspection_status === 'non_working'
      ) {

        situation = 'Día no laborable';

      }

      // Determinar horas trabajadas.

      let workedText;

      if (
        r.inspection_status === 'non_working' ||
        r.inspection_status === 'approved_absence'
      ) {

        workedText = 'No corresponde';

      } else if (r.worked_minutes == null) {

        workedText = 'Sin registro';

      } else {

        workedText = minutes(r.worked_minutes);

      }

      return {

        Trabajador: r.staff_name,

        Fecha: date(r.work_date),

        'Situación del día': situation,

        Ausencia: r.absence_type || '',

        Previsto: minutes(r.expected_minutes),

        Trabajado: workedText,

        'Entrada 1': time(r.actual_start_1),

        'Salida 1': time(r.actual_end_1),

        'Entrada 2': time(r.actual_start_2),

        'Salida 2': time(r.actual_end_2),

        'Registrado el':
          r.submitted_at
            ? new Date(
                r.submitted_at
              ).toLocaleString('es-ES')
            : ''

      };

    });
  }

  // =====================================================
  // HISTÓRICO DE CORRECCIONES
  // =====================================================

  function correctionRows(rows) {

    return rows.map(r => ({

      Trabajador: r.staff_name,

      Fecha: date(r.work_date),

      'Corregido el':
        new Date(r.corrected_at).toLocaleString('es-ES'),

      Responsable:
        r.corrected_by_name || r.corrected_by,

      Motivo: r.reason,

      'Valores anteriores':
        JSON.stringify(r.previous_data),

      'Valores nuevos':
        JSON.stringify(r.new_data)

    }));
  }

  // =====================================================
  // CONDICIONES CONTRACTUALES
  // =====================================================

  function contractRows(rows) {

    return rows.map(r => ({

      Trabajador: r.staff_name,

      Inicio: date(r.employment_start_date),

      Fin:
        r.employment_end_date
          ? date(r.employment_end_date)
          : 'Abierto',

      Contrato: r.contract_type || '',

      Jornada:
        r.weekly_hours == null
          ? ''
          : `${r.weekly_hours} h/semana`,

      Categoría: r.professional_category || '',

      Convenio: r.collective_agreement || '',

      Centro: r.workplace_name || ''

    }));
  }

  // =====================================================
  // DATOS DE EMPRESA
  // =====================================================

  const companyRows = c => c ? [{

    'Razón social': c.legal_name || '',

    'CIF/NIF': c.tax_id || '',

    'Domicilio fiscal': c.registered_address || '',

    'CP': c.postal_code || '',

    'Municipio': c.municipality || '',

    'Provincia': c.province || '',

    'CCC': c.social_security_account || '',

    'Centro': c.workplace_name || '',

    'Dirección centro': c.workplace_address || ''

  }] : [];

  const identifiersRows = r =>
    r?.identifiers?.length
      ? r.identifiers.map(x => ({
          Trabajador: x.name,
          NAF: x.naf || 'No informado'
        }))
      : [];

  // =====================================================
  // VISTA PRINCIPAL DEL INFORME
  // =====================================================

  function view() {

    if (!report) return;

    const root = $('inspectionResult');

    if (!root) return;

    const sections = [

      [
        'Identificación de empresa',
        companyRows(report.company)
      ],

      ...(
        report.includeIdentifiers
          ? [[
              'Identificación laboral adicional',
              identifiersRows(report)
            ]]
          : []
      ),

      [
        'Resumen mensual',
        monthSummary(report.summary)
      ],

      [
        'Detalle diario',
        dailyRows(report.daily)
      ],

      [
        'Jornadas registradas',

        report.records.map(r => ({

          Trabajador: r.staff_name,

          Fecha: date(r.work_date),

          'Entrada 1': time(r.actual_start_1),

          'Salida 1': time(r.actual_end_1),

          'Entrada 2': time(r.actual_start_2),

          'Salida 2': time(r.actual_end_2),

          'Horas realizadas':
            minutes(r.worked_minutes),

          'Registrado el':
            r.submitted_at
              ? new Date(
                  r.submitted_at
                ).toLocaleString('es-ES')
              : '',

          Notas: r.notes || ''

        }))

      ],

      [
        'Histórico de correcciones',
        correctionRows(report.corrections)
      ],

      [
        'Condiciones contractuales',
        contractRows(report.contracts)
      ]

    ];

    root.innerHTML = `

      <div class="inspection-card">

        <h3>
          Expediente laboral ·
          ${esc(report.from)} a ${esc(report.to)}
        </h3>

        <p>
          Empresa: Hípica de Llívia SL ·
          Trabajador: ${esc(report.staffName)} ·
          Generado:
          ${esc(new Date().toLocaleString('es-ES'))}
        </p>

        <p class="inspection-note">
          Documento de consulta.
          No certifica por sí solo cumplimiento legal.
          Horarios previstos de días sin registro
          pueden depender de la configuración actual.
          Las condiciones contractuales se muestran
          según los registros disponibles.
        </p>

        ${sections.map(([name, rows], i) => `

          <details ${i === 0 ? 'open' : ''}>

            <summary>
              ${esc(name)} (${rows.length})
            </summary>

            ${rowsTable(
              rows,
              rows.length ? Object.keys(rows[0]) : []
            )}

          </details>

        `).join('')}

        <div class="inspection-actions">

          <button
            type="button"
            id="inspectionPrint"
            class="secondary"
          >
            📄 Imprimir / guardar PDF
          </button>

          <button
            type="button"
            id="inspectionExcel"
            class="secondary"
          >
            📊 Descargar Excel (.xls)
          </button>

        </div>

      </div>
    `;

    $('inspectionPrint').onclick = printReport;

    $('inspectionExcel').onclick = exportExcel;
  }

  // =====================================================
  // DESCARGA DE ARCHIVOS
  // =====================================================

  function download(blob, filename) {

    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');

    a.href = url;
    a.download = filename;

    document.body.appendChild(a);

    a.click();
    a.remove();

    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  // =====================================================
  // INFORME PDF
  // =====================================================

  function printReport() {

    if (!report) return;

    const sections = [

      [
        'Identificación de empresa',
        companyRows(report.company)
      ],

      ...(
        report.includeIdentifiers
          ? [[
              'Identificación laboral adicional',
              identifiersRows(report)
            ]]
          : []
      ),

      [
        'Resumen mensual',
        monthSummary(report.summary)
      ],

      [
        'Detalle diario',
        dailyRows(report.daily)
      ],

      [
        'Jornadas registradas',

        report.records.map(r => ({

          Trabajador: r.staff_name,

          Fecha: date(r.work_date),

          'Entrada 1': time(r.actual_start_1),

          'Salida 1': time(r.actual_end_1),

          'Entrada 2': time(r.actual_start_2),

          'Salida 2': time(r.actual_end_2),

          'Horas realizadas':
            minutes(r.worked_minutes)

        }))

      ],

      [
        'Correcciones',
        correctionRows(report.corrections)
      ],

      [
        'Contratos',
        contractRows(report.contracts)
      ]

    ];

    const html = `

      <!doctype html>

      <html lang="es">

      <head>

        <meta charset="utf-8">

        <title>
          Informe de inspección laboral
        </title>

        <style>

          body {
            font-family: Arial, sans-serif;
            font-size: 11px;
            color: #243d32;
          }

          h1 {
            font-size: 20px;
          }

          h2 {
            margin-top: 24px;
            font-size: 15px;
            break-after: avoid;
          }

          table {
            border-collapse: collapse;
            width: 100%;
            font-size: 9px;
          }

          th, td {
            border: 1px solid #ccd9d0;
            padding: 5px;
            text-align: left;
            overflow-wrap: anywhere;
          }

          th {
            background: #edf5ef;
          }

          tr {
            break-inside: avoid;
          }

          p {
            line-height: 1.4;
          }

          @page {
            size: A4 landscape;
            margin: 12mm;
          }

        </style>

      </head>

      <body>

        <h1>
          Hípica de Llívia · Informe laboral
        </h1>

        <p>
          Trabajador: ${esc(report.staffName)}
          <br>
          Período:
          ${esc(report.from)} a ${esc(report.to)}
          <br>
          Generado:
          ${esc(new Date().toLocaleString('es-ES'))}
        </p>

        <p>
          Consulta administrativa.
          Requiere revisión de integridad e históricos
          antes de aportación oficial.
        </p>

        ${sections.map(([name, rows]) => `

          <h2>${esc(name)}</h2>

          ${rowsTable(
            rows,
            rows.length ? Object.keys(rows[0]) : []
          )}

        `).join('')}

      </body>

      </html>
    `;

    const w = window.open('', '_blank');

    if (!w) {

      alert(
        'Permite las ventanas emergentes para imprimir el informe.'
      );

      return;
    }

    w.document.open();
    w.document.write(html);
    w.document.close();

    w.focus();

    setTimeout(() => w.print(), 350);
  }

  // =====================================================
  // EXPORTACIÓN EXCEL
  // =====================================================

  function exportExcel() {

    if (!report) return;

    const sheets = [

      [
        'Empresa',
        companyRows(report.company)
      ],

      ...(
        report.includeIdentifiers
          ? [[
              'Identificadores',
              identifiersRows(report)
            ]]
          : []
      ),

      [
        'Resumen',
        monthSummary(report.summary)
      ],

      [
        'Diario',
        dailyRows(report.daily)
      ],

      [
        'Registros',

        report.records.map(r => ({

          Trabajador: r.staff_name,

          Fecha: date(r.work_date),

          'Entrada 1': time(r.actual_start_1),

          'Salida 1': time(r.actual_end_1),

          'Entrada 2': time(r.actual_start_2),

          'Salida 2': time(r.actual_end_2),

          Minutos: r.worked_minutes,

          Notas: r.notes || ''

        }))

      ],

      [
        'Correcciones',
        correctionRows(report.corrections)
      ],

      [
        'Contratos',
        contractRows(report.contracts)
      ]

    ];

    const xmlEsc = v =>
      String(v ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&apos;'
      }[c]));

    const cell = v => `
      <Cell>
        <Data ss:Type="String">
          ${xmlEsc(v)}
        </Data>
      </Cell>
    `;

    const xml = `

      <?xml version="1.0" encoding="UTF-8"?>

      <Workbook
        xmlns="urn:schemas-microsoft-com:office:spreadsheet"
        xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
      >

        ${sheets.map(([name, rows]) => `

          <Worksheet ss:Name="${name}">

            <Table>

              ${rows.length ? `

                <Row>
                  ${Object.keys(rows[0]).map(cell).join('')}
                </Row>

                ${rows.map(r => `

                  <Row>
                    ${Object.values(r).map(cell).join('')}
                  </Row>

                `).join('')}

              ` : ''}

            </Table>

          </Worksheet>

        `).join('')}

      </Workbook>
    `.trim();

    download(

      new Blob(
        ['\uFEFF' + xml],
        {
          type:
            'application/vnd.ms-excel;charset=utf-8'
        }
      ),

      `hipica-inspeccion-${report.from}-${report.to}.xls`

    );
  }

  // =====================================================
  // CARGA DE DATOS
  // =====================================================

  async function load() {

    if (!admin()) return;

    const token = ++generation;

    const from = $('inspectionFrom').value;

    const to = $('inspectionTo').value;

    const staff =
      $('inspectionStaff').value || null;

    const includeIdentifiers =
      !!$('inspectionIncludeIds')?.checked;

    const msg = $('inspectionMessage');

    report = null;

    $('inspectionResult').innerHTML = '';

    if (
      !from ||
      !to ||
      from > to ||
      to > today() ||
      Math.round(
        (new Date(to) - new Date(from)) / 86400000
      ) > 366
    ) {

      msg.textContent =
        'Elige un período válido de hasta 366 días, sin fechas futuras.';

      return;
    }

    msg.textContent =
      'Consultando los datos del informe…';

    const params = {
      p_from: from,
      p_to: to,
      p_staff_user_id: staff
    };

    try {

      const calls = await Promise.all([

        db.rpc(
          'admin_get_staff_monthly_inspection_summary',
          params
        ),

        db.rpc(
          'admin_get_staff_daily_inspection_history',
          params
        ),

        db.rpc(
          'admin_get_staff_time_history',
          params
        ),

        db.rpc(
          'admin_get_staff_time_corrections_history',
          params
        )

      ]);

      if (calls.some(r => r.error)) {

        throw calls.find(r => r.error).error;
      }

      if (
        token !== generation ||
        !$('inspectionRoot')?.isConnected
      ) return;

      const [
        summary,
        daily,
        records,
        corrections
      ] = calls.map(r => r.data || []);

      // Datos legales de la empresa.

      const companyResult =
        await db.rpc(
          'admin_get_company_legal_details'
        );

      if (companyResult.error) {
        throw companyResult.error;
      }

      const company =
        companyResult.data?.[0] || null;

      // Trabajadores incluidos.

      const targetStaff = staff
        ? staffDirectory.filter(
            x => x.staff_user_id === staff
          )
        : staffDirectory;

      // Condiciones contractuales.

      const employmentResults =
        await Promise.all(

          targetStaff.map(x =>
            db.rpc(
              'admin_get_staff_employment',
              {
                p_staff_user_id:
                  x.staff_user_id
              }
            )
          )

        );

      if (
        employmentResults.some(r => r.error)
      ) {

        throw employmentResults.find(
          r => r.error
        ).error;
      }

      if (
        token !== generation ||
        !$('inspectionRoot')?.isConnected
      ) return;

      const contracts =
        employmentResults.flatMap((r, i) =>

          (r.data || [])

            .filter(c =>
              c.employment_start_date <= to &&
              (
                !c.employment_end_date ||
                c.employment_end_date >= from
              )
            )

            .map(c => ({
              ...c,
              staff_name:
                targetStaff[i].full_name
            }))

        );

      const staffName = staff

        ? (
            $('inspectionStaff')
              .selectedOptions[0]
              ?.textContent || 'Trabajador'
          )

        : 'Toda la plantilla';

      // Identificadores laborales opcionales.

      let identifiers = [];

      if (includeIdentifiers) {

        if (!staff) {

          throw new Error(
            'Para incluir identificadores selecciona un único trabajador.'
          );
        }

        const identifierResult =
          await db.rpc(
            'admin_get_staff_legal_identifier',
            {
              p_staff_user_id: staff
            }
          );

        if (identifierResult.error) {
          throw identifierResult.error;
        }

        identifiers = [{

          name: staffName,

          naf:
            identifierResult.data?.[0]
              ?.social_security_number || ''

        }];
      }

      // Informe completo.

      report = {

        from,
        to,
        staffName,

        summary,
        daily,
        records,
        corrections,
        contracts,
        company,

        includeIdentifiers,
        identifiers

      };

      msg.textContent =
        'Consulta completada. Revisa los datos antes de exportar.';

      view();

    } catch (error) {

      console.error(
        'Error informe inspección:',
        error
      );

      if (token === generation) {

        msg.textContent =
          'No se pudo generar el informe: ' +
          (
            error.message ||
            'Error desconocido'
          );
      }
    }
  }

  // =====================================================
  // APERTURA DEL INFORME
  // =====================================================

  async function open() {

    if (!admin()) return;

    generation++;

    style();

    state.view = 'admin';

    const month = today().slice(0, 7);

    const first = month + '-01';

    content.innerHTML = `

      <main
        id="inspectionRoot"
        class="inspection"
      >

        <button
          type="button"
          class="ghost"
          id="inspectionBack"
        >
          ← Gestión de personal
        </button>

        <h2>
          📄 Informe para Inspección de Trabajo
        </h2>

        <p class="inspection-note">
          Consulta de solo lectura.
          Solo administración.
          El documento requiere revisión de integridad
          y de los requisitos legales antes de
          aportarlo oficialmente.
        </p>

        <section class="inspection-card">

          <div class="inspection-grid">

            <label>
              Trabajador

              <select id="inspectionStaff">

                <option value="">
                  Cargando…
                </option>

              </select>
            </label>

            <label>
              Desde

              <input
                id="inspectionFrom"
                type="date"
                value="${first}"
              >
            </label>

            <label>
              Hasta

              <input
                id="inspectionTo"
                type="date"
                max="${today()}"
                value="${today()}"
              >
            </label>

          </div>

          <label style="margin-top:12px">

            <input
              id="inspectionIncludeIds"
              type="checkbox"
              style="width:auto"
            >

            Incluir NAF en el expediente completo
            (solo un trabajador; contiene datos personales)

          </label>

          <div class="inspection-actions">

            <button
              type="button"
              class="primary"
              id="inspectionLoad"
            >
              Generar vista previa
            </button>

          </div>

          <p
            id="inspectionMessage"
            role="status"
            aria-live="polite"
          ></p>

        </section>

        <div id="inspectionResult"></div>

      </main>
    `;

    // Volver al menú de personal.

    $('inspectionBack').onclick = () => {

      generation++;

      if (
        typeof window.openStaffManagementMenu ===
        'function'
      ) {

        window.openStaffManagementMenu();

      } else if (
        typeof window.renderStaffHomeV2 ===
        'function'
      ) {

        window.renderStaffHomeV2();
      }
    };

    // Generar informe.

    $('inspectionLoad').onclick = load;

    // Cargar trabajadores.

    try {

      const { data, error } =
        await db.rpc(
          'admin_list_staff_for_time_corrections'
        );

      if (error) throw error;

      if (
        !$('inspectionRoot')?.isConnected
      ) return;

      staffDirectory = data || [];

      $('inspectionStaff').innerHTML =

        '<option value="">Toda la plantilla</option>' +

        staffDirectory.map(r => `

          <option value="${esc(r.staff_user_id)}">

            ${esc(r.full_name)}

            ${r.active ? '' : ' (inactivo)'}

          </option>

        `).join('');

    } catch (error) {

      console.error(error);

      if ($('inspectionRoot')) {

        $('inspectionMessage').textContent =
          'No se pudo cargar el listado de trabajadores.';
      }
    }
  }

  // =====================================================
  // FUNCIÓN PÚBLICA
  // =====================================================

  window.openAdminStaffInspectionReport = open;

})();
