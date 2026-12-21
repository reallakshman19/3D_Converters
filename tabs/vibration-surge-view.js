function esc(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function fmt(value, digits = 4) {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(digits) : '—';
}

function fieldStyle() {
  return 'background:#0f172a;color:#e2e8f0;border:1px solid #475569;border-radius:6px;padding:6px 8px;box-sizing:border-box;width:100%;';
}

function inp(label, key, value) {
  return `<label style="display:flex;flex-direction:column;gap:4px;">${label}<input data-t28-input="${key}" value="${esc(value)}" style="${fieldStyle()}" /></label>`;
}

export function renderSurgeSvg(result) {
  const o = result?.outputs || {};
  const fmax = o.peakForceKn ?? 0;
  const flim = o.limitForceKn ?? 0;
  const maxF = Math.max(fmax, flim, 0.1);
  const wMax = Math.min(440, 440 * (fmax / maxF));
  const wLim = Math.min(440, 440 * (flim / maxF));
  const color = (o.lof ?? 0) >= 1.0 ? '#ef4444' : (o.lof ?? 0) >= 0.3 ? '#f59e0b' : '#22c55e';
  return `<svg viewBox="0 0 640 165" role="img" aria-label="Surge Force vs Limit Force Comparison" style="width:100%;max-width:640px;height:auto;background:#0f172a;border:1px solid #334155;border-radius:8px;margin-top:8px;">
    <text x="20" y="28" fill="${color}" font-size="15" font-weight="700">${esc(o.operationCase || 'SURGE')} · LOF = ${esc(fmt(o.lof, 4))} · ${esc(o.branch || '')}</text>
    <rect x="130" y="50" width="${Math.max(6, wMax).toFixed(1)}" height="28" rx="4" fill="${color}"/>
    <text x="20" y="69" fill="#e2e8f0" font-size="14">Fmax (kN)</text>
    <text x="${(140 + wMax).toFixed(1)}" y="69" fill="#e2e8f0" font-size="14">${esc(fmt(fmax, 3))}</text>
    <rect x="130" y="94" width="${Math.max(6, wLim).toFixed(1)}" height="28" rx="4" fill="#38bdf8"/>
    <text x="20" y="113" fill="#e2e8f0" font-size="14">Flim (kN)</text>
    <text x="${(140 + wLim).toFixed(1)}" y="113" fill="#38bdf8" font-size="14">${flim ? esc(fmt(flim, 3)) : 'N/A (Gas Close)'}</text>
  </svg>`;
}

function renderScenarioInputs(state) {
  const op = state.operationCase;
  if (op === 'DRY_GAS_CLOSURE') {
    return '<div style="padding:8px;color:#cbd5e1;font-size:13px;">EI AVIFF T2.8.1: Dry gas rapid valve closure transient energy is absorbed via gas compression; LOF = 0.0.</div>';
  }
  const common = [
    inp('Dext (mm)', 'outsideDiameterMm', state.outsideDiameterMm),
    inp('Wall T (mm)', 'wallThicknessMm', state.wallThicknessMm),
    inp('Sch 40 T (mm)', 'schedule40ThicknessMm', state.schedule40ThicknessMm),
    `<label style="display:flex;flex-direction:column;gap:4px;">Support Stiffness<select data-t28-input="supportStiffness" style="${fieldStyle()}">${['STIFF', 'MEDIUM_STIFF', 'MEDIUM', 'FLEXIBLE'].map((k) => `<option value="${k}" ${state.supportStiffness === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>`,
  ];
  if (op === 'DRY_GAS_OPENING') {
    return [...common, inp('Mass flow W (kg/s)', 'massFlowKgS', state.massFlowKgS), inp('Gamma (Cp/Cv)', 'gamma', state.gamma), inp('Temp Te (K)', 'upstreamTemperatureK', state.upstreamTemperatureK), inp('Mw (g/mol)', 'molecularWeightKgPerKmol', state.molecularWeightKgPerKmol)].join('');
  }
  if (op === 'LIQUID_OPENING') {
    return [...common, inp('Density (kg/m³)', 'densityKgM3', state.densityKgM3), inp('Mass flow W (kg/s)', 'massFlowKgS', state.massFlowKgS), inp('Static dP (Pa)', 'staticPressureDropPa', state.staticPressureDropPa)].join('');
  }
  return [...common,
    `<label style="display:flex;flex-direction:column;gap:4px;">Valve Type<select data-t28-input="valveType" style="${fieldStyle()}">${['Globe', 'Butterfly', 'Gate', 'Full bore ball', 'Reduced bore ball'].map((v) => `<option value="${v}" ${state.valveType === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`,
    inp('Density (kg/m³)', 'densityKgM3', state.densityKgM3),
    inp('Mass flow W (kg/s)', 'massFlowKgS', state.massFlowKgS),
    inp('Upstream P1 (Pa abs)', 'upstreamPressurePa', state.upstreamPressurePa),
    inp('Bulk K (Pa)', 'bulkModulusPa', state.bulkModulusPa),
    inp('Pipe Eml (Pa)', 'youngsModulusPa', state.youngsModulusPa),
    inp('Lup (m)', 'upstreamLengthM', state.upstreamLengthM),
    inp('Tclose (s)', 'closureTimeS', state.closureTimeS),
  ].join('');
}

export function buildSurgeWorkspaceHtml(state, presets) {
  const btns = presets.map((p) => `<button type="button" class="engineering-console-btn" data-t28-preset="${esc(p.id)}">${esc(p.label)}</button>`).join('');
  const o = state.result?.outputs;
  const i = state.result?.intermediates;
  const color = !o ? '#38bdf8' : o.lof >= 1.0 ? '#ef4444' : o.lof >= 0.3 ? '#f59e0b' : '#22c55e';
  return `<div style="display:flex;flex-direction:column;gap:10px;">
    <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;align-items:center;">
      <h3 style="margin:0;">EI AVIFF 2nd Ed. Module T2.8 Surge &amp; Momentum Screening</h3>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="engineering-console-btn primary" data-t28-action="run">Run T2.8 Screening</button>
        <button type="button" class="engineering-console-btn" data-t28-action="export-json" ${state.result ? '' : 'disabled'}>Export T2.8 JSON</button>
      </div>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:8px;padding:8px;border:1px solid rgba(148,163,184,.22);border-radius:8px;">
      ${btns}
    </div>
    <label style="display:flex;flex-direction:column;gap:4px;max-width:340px;">Operating Case
      <select data-t28-input="operationCase" style="${fieldStyle()}">
        ${['LIQUID_CLOSURE', 'DRY_GAS_OPENING', 'LIQUID_OPENING', 'DRY_GAS_CLOSURE'].map((c) => `<option value="${c}" ${state.operationCase === c ? 'selected' : ''}>${c}</option>`).join('')}
      </select>
    </label>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;">
      ${renderScenarioInputs(state)}
    </div>
    ${state.error ? `<div data-t28-error style="color:#f87171;padding:6px 10px;border:1px solid #f87171;border-radius:6px;">${esc(state.error)}</div>` : ''}
    ${o ? `<div data-t28-result style="padding:12px;border:1px solid ${color};border-radius:8px;background:rgba(15,23,42,.55);">
      <div style="display:flex;flex-wrap:wrap;gap:14px;">
        <span><strong>LOF:</strong> <span data-t28-lof style="color:${color};font-weight:700;">${fmt(o.lof, 4)}</span></span>
        <span><strong>Branch:</strong> <span data-t28-branch>${esc(o.branch)}</span></span>
        <span><strong>Fmax:</strong> ${fmt(o.peakForceKn, 3)} kN</span>
        <span><strong>Flim:</strong> ${fmt(o.limitForceKn, 3)} kN</span>
        <span><strong>c:</strong> ${fmt(o.speedOfSoundMS, 2)} m/s</span>
        <span><strong>SBC Trigger:</strong> ${o.sbcAssessmentTriggered ? 'YES' : 'NO'}</span>
      </div>
      <div style="font-size:13px;color:#94a3b8;margin-top:4px;"><strong>Extent:</strong> ${esc(i?.extentOfExcitation || '')}</div>
      ${renderSurgeSvg(state.result)}
    </div>` : ''}
  </div>`;
}
