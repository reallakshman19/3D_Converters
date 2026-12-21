function esc(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function fmt(value, digits = 2) {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(digits) : '—';
}

function fieldStyle(extra = '') {
  return `background:#0f172a;color:#e2e8f0;border:1px solid #475569;border-radius:6px;padding:6px 8px;box-sizing:border-box;${extra}`;
}

export function renderSlugPulseSvg(result) {
  const bends = result?.intermediates?.bends || [];
  const o = result?.outputs || {};
  if (o.mode === 'SINGLE_ELBOW_MOMENTUM') {
    return `<svg viewBox="0 0 640 165" role="img" aria-label="Single Elbow Slug Force Components" style="width:100%;max-width:640px;height:auto;background:#0f172a;border:1px solid #334155;border-radius:8px;margin-top:8px;">
      <text x="20" y="34" fill="#38bdf8" font-size="15" font-weight="700">SINGLE ELBOW · Resultant = ${esc(fmt(o.maxTotalForceKn, 2))} kN</text>
      <text x="20" y="75" fill="#fbbf24" font-size="14">Axial Fx = ${esc(fmt(o.fxKn, 2))} kN · Perpendicular Fy = ${esc(fmt(o.fyKn, 2))} kN</text>
      <text x="20" y="115" fill="#cbd5e1" font-size="14">Ka = ${esc(fmt(result?.intermediates?.ka, 4))} · Kp = ${esc(fmt(result?.intermediates?.kp, 4))}</text>
    </svg>`;
  }
  const maxT = Math.max(o.totalDurationMs || 1, 1);
  const maxF = Math.max(o.maxTotalForceKn * 1000 || 1, 1);
  const palette = ['#38bdf8', '#22c55e', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6', '#f97316'];
  const paths = bends.slice(0, 7).map((b, idx) => {
    const pts = (b.pointsMsForceN || []).map((pt) => {
      const x = 56 + 530 * (pt.tMs / maxT);
      const y = 148 - 102 * (pt.forceN / maxF);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    return `<polyline fill="none" stroke="${palette[idx % palette.length]}" stroke-width="2.5" points="${pts}"/>`;
  }).join('');
  return `<svg viewBox="0 0 640 185" role="img" aria-label="Traveling Slug Force Time History" style="width:100%;max-width:640px;height:auto;background:#0f172a;border:1px solid #334155;border-radius:8px;margin-top:8px;">
    <line x1="56" y1="148" x2="590" y2="148" stroke="#64748b" stroke-width="1.5"/>
    <line x1="56" y1="36" x2="56" y2="148" stroke="#64748b" stroke-width="1.5"/>
    ${paths}
    <text x="56" y="26" fill="#e2e8f0" font-size="14" font-weight="700">Peak = ${esc(fmt(o.maxTotalForceKn, 2))} kN · DLF = ${esc(fmt(o.dlfMax, 3))} (${esc(o.dlfRegime)})</text>
    <text x="56" y="172" fill="#cbd5e1" font-size="14">0 ms</text>
    <text x="210" y="172" fill="#94a3b8" font-size="14">${esc(String(bends.length))} Traveling Bend Pulses</text>
    <text x="590" y="172" text-anchor="end" fill="#cbd5e1" font-size="14">${esc(fmt(maxT, 1))} ms</text>
  </svg>`;
}

function renderWaveTable(result) {
  const bends = result?.intermediates?.bends;
  if (!bends?.length) return '';
  const rows = bends.map((b) => `<tr>
    <td>B${esc(b.bendNo)} (${esc(b.nodeNo)})</td>
    <td>${fmt(b.bendAngleDeg, 0)}°</td>
    <td>${fmt(b.totalForceN, 0)}</td>
    <td>${fmt(b.comp1ForceN, 0)} / ${fmt(b.comp2ForceN, 0)}</td>
    <td>${fmt(b.tn1Ms, 1)}</td><td>${fmt(b.tn2Ms, 1)}</td>
    <td>${fmt(b.tn3Ms, 1)}</td><td>${fmt(b.tn4Ms, 1)}</td>
    <td>${fmt(b.rampTimeMs, 1)}</td><td>${fmt(b.fullLoadTimeMs, 1)}</td>
  </tr>`).join('');
  return `<div style="overflow-x:auto;margin-top:8px;"><table style="width:100%;border-collapse:collapse;font-size:13px;">
    <thead><tr><th align="left">Bend (Node)</th><th align="left">Angle</th><th align="left">Total (N)</th><th align="left">F1 / F2 (N)</th><th align="left">tn1</th><th align="left">tn2</th><th align="left">tn3</th><th align="left">tn4 (ms)</th><th align="left">Ramp</th><th align="left">Dwell</th></tr></thead>
    <tbody>${rows}</tbody>
  </table></div>`;
}

function renderBendInputs(bends) {
  const rows = bends.map((b, i) => `<tr>
    <td><input data-slug-bend="${i}" data-field="nodeNo" value="${esc(b.nodeNo)}" style="${fieldStyle('width:64px;')}"/></td>
    <td><input data-slug-bend="${i}" data-field="outsideDiameterMm" value="${esc(b.outsideDiameterMm)}" style="${fieldStyle('width:76px;')}"/></td>
    <td><input data-slug-bend="${i}" data-field="wallThicknessMm" value="${esc(b.wallThicknessMm)}" style="${fieldStyle('width:70px;')}"/></td>
    <td><input data-slug-bend="${i}" data-field="tanToTanMm" value="${esc(b.tanToTanMm ?? '')}" placeholder="-" style="${fieldStyle('width:86px;')}"/></td>
    <td><input data-slug-bend="${i}" data-field="bendRadiusMm" value="${esc(b.bendRadiusMm)}" style="${fieldStyle('width:70px;')}"/></td>
    <td><input data-slug-bend="${i}" data-field="bendAngleDeg" value="${esc(b.bendAngleDeg)}" style="${fieldStyle('width:64px;')}"/></td>
    <td><button type="button" class="engineering-console-btn" data-slug-remove="${i}">Remove</button></td>
  </tr>`).join('');
  return `<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:13px;">
    <thead><tr><th align="left">Node</th><th align="left">OD (mm)</th><th align="left">WT (mm)</th><th align="left">Tan/Tan (mm)</th><th align="left">Radius</th><th align="left">Angle</th><th></th></tr></thead>
    <tbody>${rows}</tbody>
  </table></div>`;
}

function renderSlugResultBox(state) {
  const o = state.result?.outputs;
  if (!o) return '';
  const dlfLabel = o.mode === 'SINGLE_ELBOW_MOMENTUM' ? 'Elbow DLF' : 'SDOF DLF';
  const spanLabel = o.totalDurationMs === null || o.totalDurationMs === undefined ? '—' : `${fmt(o.totalDurationMs, 1)} ms`;
  return `<div data-slug-result style="padding:12px;border:1px solid #38bdf8;border-radius:8px;background:rgba(15,23,42,.55);">
    <div style="display:flex;flex-wrap:wrap;gap:14px;">
      <span><strong>Peak Force:</strong> <span data-slug-peak style="color:#38bdf8;font-weight:700;">${fmt(o.maxTotalForceKn, 3)}</span> kN</span>
      <span><strong>${dlfLabel}:</strong> <span data-slug-dlf>${fmt(o.dlfMax, 3)}</span> (${esc(o.dlfRegime)})</span>
      <span><strong>Span:</strong> ${spanLabel}</span>
    </div>
    ${renderWaveTable(state.result)}
    ${renderSlugPulseSvg(state.result)}
  </div>`;
}

export function buildSlugWorkspaceHtml(state, presets) {
  const btns = presets.map((p) => `<button type="button" class="engineering-console-btn" data-slug-preset="${esc(p.id)}">${esc(p.label)}</button>`).join('');
  const o = state.result?.outputs;
  const isSingle = state.mode === 'SINGLE_ELBOW_MOMENTUM';
  return `<div style="display:flex;flex-direction:column;gap:10px;">
    <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;align-items:center;">
      <h3 style="margin:0;">Slug Load Time History &amp; CAESAR II THA Pulse Workbench</h3>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${isSingle ? '' : '<button type="button" class="engineering-console-btn" data-slug-action="add-bend">Add Bend</button>'}
        <button type="button" class="engineering-console-btn primary" data-slug-action="run">Run Slug THA</button>
        <button type="button" class="engineering-console-btn" data-slug-action="export-csv" ${o && !isSingle ? '' : 'disabled'}>Export CAESAR THA CSV</button>
        <button type="button" class="engineering-console-btn" data-slug-action="export-json" ${o ? '' : 'disabled'}>Export Slug JSON</button>
      </div>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:8px;padding:8px;border:1px solid rgba(148,163,184,.22);border-radius:8px;">${btns}</div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;">
      <label style="display:flex;flex-direction:column;gap:4px;">Mode<select data-slug-param="mode" style="${fieldStyle('width:100%;')}">
        <option value="TRAVELING_WAVE_THA" ${!isSingle ? 'selected' : ''}>TRAVELING_WAVE_THA</option>
        <option value="SINGLE_ELBOW_MOMENTUM" ${isSingle ? 'selected' : ''}>SINGLE_ELBOW_MOMENTUM</option>
      </select></label>
      <label style="display:flex;flex-direction:column;gap:4px;">Velocity (m/s)<input data-slug-param="velocityMS" value="${esc(isSingle ? state.singleVelocityMS : state.initialSlugVelocityMS)}" style="${fieldStyle('width:100%;')}"/></label>
      <label style="display:flex;flex-direction:column;gap:4px;">Density (kg/m³)<input data-slug-param="densityKgM3" value="${esc(isSingle ? state.singleDensityKgM3 : state.slugDensityKgM3)}" style="${fieldStyle('width:100%;')}"/></label>
      ${isSingle
        ? `<label style="display:flex;flex-direction:column;gap:4px;">ID (m)<input data-slug-param="insideDiameterM" value="${esc(state.insideDiameterM)}" style="${fieldStyle('width:100%;')}"/></label>
           <label style="display:flex;flex-direction:column;gap:4px;">Elbow Angle (deg)<input data-slug-param="elbowAngleDeg" value="${esc(state.elbowAngleDeg)}" style="${fieldStyle('width:100%;')}"/></label>`
        : `<label style="display:flex;flex-direction:column;gap:4px;">Slug Length (m)<input data-slug-param="slugLengthM" value="${esc(state.slugLengthM)}" style="${fieldStyle('width:100%;')}"/></label>
           <label style="display:flex;flex-direction:column;gap:4px;">Span fn (Hz)<input data-slug-param="naturalFrequencyHz" value="${esc(state.naturalFrequencyHz)}" style="${fieldStyle('width:100%;')}"/></label>`}
    </div>
    ${isSingle ? '' : renderBendInputs(state.bends)}
    ${state.error ? `<div data-slug-error style="color:#f87171;padding:6px 10px;border:1px solid #f87171;border-radius:6px;">${esc(state.error)}</div>` : ''}
    ${renderSlugResultBox(state)}
  </div>`;
}
