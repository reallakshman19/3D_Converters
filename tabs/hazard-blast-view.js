function esc(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function fmt(value, digits = 4) {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(digits) : '—';
}

export function renderPulseSvg(state) {
  const zones = state.result?.intermediates?.zones || [];
  const govId = state.result?.intermediates?.summary?.governingZoneId;
  const peak = zones.find((z) => z.zoneId === govId) || zones.find((z) => z.status === 'SCREENED');
  const peakKpa = peak ? ((peak.overpressureBar ?? peak.dragBar ?? 0) * 100) : 0;
  const td = peak?.durationS ?? 0.12;
  const cw = peak?.windShapeFactorCw ?? 0;
  const tPeak = td * 0.30;
  const peq = peak?.equivalentWindPressureKnM2 ?? 0;
  return `<svg viewBox="0 0 640 190" role="img" aria-label="Triangular pressure wave and equivalent wind pressure" style="width:100%;max-width:640px;height:auto;background:#0f172a;border:1px solid #334155;border-radius:8px;margin-top:8px;">
    <line x1="56" y1="145" x2="600" y2="145" stroke="#64748b" stroke-width="1.5"/>
    <line x1="56" y1="24" x2="56" y2="145" stroke="#64748b" stroke-width="1.5"/>
    <polygon points="56,145 190,46 520,145" fill="rgba(56,189,248,0.22)" stroke="#38bdf8" stroke-width="2.5"/>
    <line x1="56" y1="36" x2="520" y2="36" stroke="#f59e0b" stroke-width="2" stroke-dasharray="6 4"/>
    <text x="64" y="30" fill="#fbbf24" font-size="14" font-weight="700">P_equiv = ${esc(fmt(peq, 2))} kN/m² · Cw = ${esc(fmt(cw, 3))}</text>
    <text x="200" y="64" fill="#e2e8f0" font-size="14">Peak ${esc(fmt(peakKpa, 1))} kPa @ t=${esc(fmt(tPeak, 3))}s</text>
    <text x="56" y="172" fill="#cbd5e1" font-size="14">0 s</text>
    <text x="150" y="172" fill="#94a3b8" font-size="14">Triangular Pulse Profile</text>
    <text x="590" y="172" text-anchor="end" fill="#cbd5e1" font-size="14">td = ${esc(fmt(td, 3))} s</text>
  </svg>`;
}

export function renderCustodyBanner(state) {
  if (!state.result) {
    return `<div data-blast-custody="PROJECT_INPUT_REQUIRED" style="padding:10px 12px;border-radius:8px;border:1px solid #f59e0b;background:rgba(245,158,11,0.12);margin-bottom:10px;">
      <strong>Project Blast Pressure Custody:</strong> Supply facility/CFD zone overpressures or explicitly load a <code>BENCHMARK_OR_SAMPLE_ONLY</code> reference dataset before screening.
    </div>`;
  }
  const isSample = state.result.assessment?.projectTruth === false;
  const badge = isSample ? 'BENCHMARK_OR_SAMPLE_ONLY (projectTruth=false)' : 'PROJECT_SUPPLIED_DATA';
  const color = isSample ? '#f59e0b' : '#22c55e';
  const bg = isSample ? 'rgba(245,158,11,0.14)' : 'rgba(34,197,94,0.12)';
  return `<div data-blast-custody="${isSample ? 'BENCHMARK_OR_SAMPLE_ONLY' : 'PROJECT_SUPPLIED_DATA'}" style="padding:10px 12px;border-radius:8px;border:1px solid ${color};background:${bg};margin-bottom:10px;">
    <strong>Dataset Custody: ${esc(badge)}</strong>
    <span> · ${isSample ? esc(state.sampleLabel || 'Non-project sample; replace with project CFD blast pressures before issue.') : 'User/project supplied zone blast pressures.'}</span>
  </div>`;
}

export function renderResultsTable(state) {
  const zones = state.result?.intermediates?.zones;
  if (!zones?.length) return '';
  const summary = state.result.intermediates.summary;
  const rows = zones.map((z) => {
    const excluded = z.status === 'NOT_REQUIRED_ZERO_BLAST';
    return `<tr>
      <td>${esc(z.zoneId)}</td><td>${esc(z.areaName || '—')}</td>
      <td>${excluded ? '— (excluded)' : fmt(z.overpressureBar, 3)}</td>
      <td>${excluded ? '—' : fmt(z.dragBar, 4)}</td>
      <td>${excluded ? '0.000' : fmt(z.equivalentWindPressureKnM2, 3)}</td>
      <td>${excluded ? '0.000' : fmt(z.windShapeFactorCw, 4)}</td>
      <td>${excluded ? '—' : fmt(z.windShapeFactorCwGe300, 4)} / ${excluded ? '—' : fmt(z.windShapeFactorCwLt300, 4)}</td>
      <td>${excluded ? '—' : fmt(z.distributedLineLoadKnPerM, 3)}</td>
      <td>${excluded ? 'NOT REQUIRED' : esc(z.activeBranch)}</td>
    </tr>`;
  }).join('');
  return `<div style="margin-top:12px;">
    <div style="display:flex;flex-wrap:wrap;gap:12px;margin-bottom:8px;">
      <span><strong>Governing Zone:</strong> <span data-blast-governing>${esc(summary.governingZoneId)}</span></span>
      <span><strong>Max P_equiv:</strong> <span data-blast-max-peq>${fmt(summary.maxEquivalentWindPressureKnM2, 3)}</span> kN/m²</span>
      <span><strong>Max Cw:</strong> <span data-blast-max-cw>${fmt(summary.maxWindShapeFactorCw, 4)}</span></span>
      <span><strong>Max q:</strong> ${fmt(summary.maxDistributedLineLoadKnPerM, 3)} kN/m</span>
    </div>
    <div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:13px;">
      <thead><tr><th align="left">Zone</th><th align="left">Area</th><th align="left">Overp (bar)</th><th align="left">Drag (bar)</th><th align="left">P_equiv (kN/m²)</th><th align="left">Active Cw</th><th align="left">Cw (&ge;300 / &lt;300)</th><th align="left">q (kN/m)</th><th align="left">Branch</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
    ${renderPulseSvg(state)}
  </div>`;
}

function fieldStyle(extra = '') {
  return `background:#0f172a;color:#e2e8f0;border:1px solid #475569;border-radius:6px;padding:6px 8px;box-sizing:border-box;${extra}`;
}

function renderZoneInputs(state) {
  return state.zones.map((z, idx) => `<tr>
    <td><input data-blast-row="${idx}" data-field="zoneId" value="${esc(z.zoneId)}" style="${fieldStyle('width:100px;')}"/></td>
    <td><input data-blast-row="${idx}" data-field="areaName" value="${esc(z.areaName)}" style="${fieldStyle('width:180px;')}"/></td>
    <td><input data-blast-row="${idx}" data-field="overpressureBar" value="${esc(z.overpressureBar)}" placeholder="bar" style="${fieldStyle('width:86px;')}"/></td>
    <td><input data-blast-row="${idx}" data-field="dragBar" value="${esc(z.dragBar)}" placeholder="auto" style="${fieldStyle('width:86px;')}"/></td>
    <td><input data-blast-row="${idx}" data-field="durationS" value="${esc(z.durationS)}" placeholder="0.12" style="${fieldStyle('width:76px;')}"/></td>
    <td><button type="button" class="engineering-console-btn" data-blast-remove="${idx}">Remove</button></td>
  </tr>`).join('');
}

export function buildBlastWorkspaceHtml(state, sampleDatasets) {
  const sampleOpts = sampleDatasets.map((s) => `<option value="${esc(s.id)}" ${state.sampleDatasetId === s.id ? 'selected' : ''}>${esc(s.label)}</option>`).join('');
  return `<div style="display:flex;flex-direction:column;gap:10px;">
    <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;align-items:center;">
      <h3 style="margin:0;">Blast Load Zone Screening &amp; CAESAR II Wind Shape Factor Workbench</h3>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="engineering-console-btn" data-blast-action="add-zone">Add Zone</button>
        <button type="button" class="engineering-console-btn primary" data-blast-action="run">Run Blast Screening</button>
        <button type="button" class="engineering-console-btn" data-blast-action="export-csv" ${state.result ? '' : 'disabled'}>Export CAESAR Wind CSV</button>
        <button type="button" class="engineering-console-btn" data-blast-action="export-json" ${state.result ? '' : 'disabled'}>Export Blast JSON</button>
      </div>
    </div>
    ${renderCustodyBanner(state)}
    <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:end;padding:10px;border:1px solid rgba(148,163,184,.22);border-radius:8px;">
      <label style="display:flex;flex-direction:column;gap:4px;min-width:260px;">Load Sample Dataset (Non-Project)
        <select data-blast-param="sampleSelect" style="${fieldStyle('width:100%;')}"><option value="">-- Select public/benchmark sample --</option>${sampleOpts}</select>
      </label>
      <button type="button" class="engineering-console-btn" data-blast-action="load-sample">Load Selected Sample</button>
      <label style="display:flex;flex-direction:column;gap:4px;">Import Project Zones (CSV/JSON)
        <input type="file" accept=".csv,.json" data-blast-file style="${fieldStyle('padding:4px 6px;')}" />
      </label>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;">
      <label style="display:flex;flex-direction:column;gap:4px;">Regime <select data-blast-param="regime" style="${fieldStyle('width:100%;')}"><option value="OVERPRESSURE_AND_DRAG_CRIT2" ${state.regime === 'OVERPRESSURE_AND_DRAG_CRIT2' ? 'selected' : ''}>OVERPRESSURE_AND_DRAG_CRIT2</option><option value="DRAG_ONLY" ${state.regime === 'DRAG_ONLY' ? 'selected' : ''}>DRAG_ONLY</option></select></label>
      <label style="display:flex;flex-direction:column;gap:4px;">Pipe O/D (mm) <input data-blast-param="pipeOutsideDiameterMm" value="${esc(state.pipeOutsideDiameterMm)}" style="${fieldStyle('width:100%;')}" /></label>
      <label style="display:flex;flex-direction:column;gap:4px;">FDLF (td/T&gt;3: 1.25) <input data-blast-param="fdlf" value="${esc(state.fdlf)}" style="${fieldStyle('width:100%;')}" /></label>
      <label style="display:flex;flex-direction:column;gap:4px;">Drag Coeff CD <input data-blast-param="dragCoefficient" value="${esc(state.dragCoefficient)}" style="${fieldStyle('width:100%;')}" /></label>
      <label style="display:flex;flex-direction:column;gap:4px;">CAESAR Wind Ref (kN/m²) <input data-blast-param="referenceWindPressureKnM2" value="${esc(state.referenceWindPressureKnM2)}" style="${fieldStyle('width:100%;')}" /></label>
    </div>
    ${state.error ? `<div data-blast-error style="color:#f87171;padding:6px 10px;border:1px solid #f87171;border-radius:6px;">${esc(state.error)}</div>` : ''}
    <div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:13px;">
      <thead><tr><th align="left">Zone ID</th><th align="left">Area Description</th><th align="left">Overpressure (bar)</th><th align="left">Drag (bar, blank=auto)</th><th align="left">td (s)</th><th></th></tr></thead>
      <tbody>${renderZoneInputs(state)}</tbody>
    </table></div>
    ${renderResultsTable(state)}
  </div>`;
}
