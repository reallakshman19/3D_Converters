function esc(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function fmt(value, digits = 3) {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(digits) : '—';
}

function fieldStyle(extra = '') {
  return `background:#0f172a;color:#e2e8f0;border:1px solid #475569;border-radius:6px;padding:6px 8px;box-sizing:border-box;width:100%;${extra}`;
}

export function renderCavitationSvg(result) {
  const i = result?.intermediates;
  const o = result?.outputs;
  const p1 = (i?.upstreamPressurePa ?? 0) / 1e5;
  const p2 = (i?.downstreamPressurePa ?? 0) / 1e5;
  const pv = (i?.vapourPressurePa ?? 0) / 1e5;
  const maxP = Math.max(p1, p2, pv, 1);
  const xP2 = 60 + 440 * (p2 / maxP);
  const xPv = 60 + 440 * (pv / maxP);
  const xP1 = 60 + 440 * (p1 / maxP);
  const regime = o?.regime || 'NOT_RUN';
  const color = o?.lof === 1.0 ? '#ef4444' : o?.lof === 0.7 ? '#f59e0b' : '#22c55e';
  return `<svg viewBox="0 0 620 175" role="img" aria-label="Cavitation and Flashing Pressure Profile" style="width:100%;max-width:620px;height:auto;background:#0f172a;border:1px solid #334155;border-radius:8px;margin-top:8px;">
    <line x1="60" y1="110" x2="540" y2="110" stroke="#64748b" stroke-width="2"/>
    <line x1="${xPv.toFixed(1)}" y1="42" x2="${xPv.toFixed(1)}" y2="128" stroke="#38bdf8" stroke-width="2" stroke-dasharray="5 4"/>
    <circle cx="${xP2.toFixed(1)}" cy="110" r="8" fill="${color}"/>
    <circle cx="${xP1.toFixed(1)}" cy="110" r="8" fill="#cbd5e1"/>
    <text x="60" y="34" fill="${color}" font-size="15" font-weight="700">${esc(regime)} · LOF = ${esc(fmt(o?.lof, 1))} · Ratio = ${esc(fmt(o?.pressureDropRatio, 3))}</text>
    <text x="${Math.min(430, xPv + 6).toFixed(1)}" y="58" fill="#38bdf8" font-size="14">Pv = ${esc(fmt(pv, 2))} bara</text>
    <text x="60" y="152" fill="#e2e8f0" font-size="14">P2 = ${esc(fmt(p2, 2))} bara</text>
    <text x="535" y="152" text-anchor="end" fill="#cbd5e1" font-size="14">P1 = ${esc(fmt(p1, 2))} bara</text>
  </svg>`;
}

function renderResultSection(state) {
  if (!state.result) return '';
  const o = state.result.outputs;
  const i = state.result.intermediates;
  const badgeColor = o.lof >= 1.0 ? '#ef4444' : o.lof >= 0.7 ? '#f59e0b' : '#22c55e';
  return `<div data-t29-result style="padding:12px;border:1px solid ${badgeColor};border-radius:8px;background:rgba(15,23,42,.55);">
    <div style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;margin-bottom:8px;">
      <span><strong>Regime:</strong> <span data-t29-regime style="color:${badgeColor};font-weight:700;">${esc(o.regime)}</span></span>
      <span><strong>LOF:</strong> <span data-t29-lof style="font-weight:700;">${fmt(o.lof, 1)}</span></span>
      <span><strong>(P1-P2)/delta:</strong> <span data-t29-ratio>${fmt(o.pressureDropRatio, 4)}</span></span>
      <span><strong>delta:</strong> ${fmt(o.deltaPa / 1e5, 4)} bar</span>
      <span><strong>FL:</strong> ${fmt(o.flUsed, 2)}</span>
      <span><strong>SBC Trigger (&ge;0.3):</strong> ${o.sbcAssessmentTriggered ? 'YES' : 'NO'}</span>
    </div>
    <div style="font-size:13px;color:#cbd5e1;"><strong>Flowchart Path:</strong> ${esc(i.flowchartPath)}</div>
    <div style="font-size:13px;color:#94a3b8;margin-top:4px;"><strong>T2.9.1 Extent:</strong> ${esc(i.extentOfExcitation)}</div>
    ${renderCavitationSvg(state.result)}
  </div>`;
}

function renderCavitationInputGrid(state) {
  const uLower = String(state.pressureUnit || '').toLowerCase();
  const showGaugeAtm = uLower === 'barg' || uLower === 'psig' || uLower === 'kpag';
  return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:10px;">
    <label style="display:flex;flex-direction:column;gap:4px;">Source Type<select data-t29-input="pressureDropSource" style="${fieldStyle()}">
      <option value="VALVE" ${state.pressureDropSource === 'VALVE' ? 'selected' : ''}>VALVE (FL² rule)</option>
      <option value="RESTRICTION" ${state.pressureDropSource === 'RESTRICTION' ? 'selected' : ''}>RESTRICTION (P1 - Pv)</option>
    </select></label>
    <label style="display:flex;flex-direction:column;gap:4px;">Valve Type (T2.9.2)<select data-t29-input="valveType" style="${fieldStyle()}">
      <option value="Globe" ${state.valveType === 'Globe' ? 'selected' : ''}>Globe (FL = 0.90)</option>
      <option value="Butterfly" ${state.valveType === 'Butterfly' ? 'selected' : ''}>Butterfly (FL = 0.62)</option>
      <option value="Ball" ${state.valveType === 'Ball' ? 'selected' : ''}>Ball (FL = 0.60)</option>
      <option value="Gate" ${state.valveType === 'Gate' ? 'selected' : ''}>Gate (FL = 0.60)</option>
    </select></label>
    <label style="display:flex;flex-direction:column;gap:4px;">Unit<select data-t29-input="pressureUnit" style="${fieldStyle()}">
      <option value="bara" ${state.pressureUnit === 'bara' ? 'selected' : ''}>bara</option>
      <option value="barg" ${state.pressureUnit === 'barg' ? 'selected' : ''}>barg (+ Patm)</option>
      <option value="kPag" ${state.pressureUnit === 'kPag' ? 'selected' : ''}>kPag (+ Patm)</option>
      <option value="psig" ${state.pressureUnit === 'psig' ? 'selected' : ''}>psig (+ Patm)</option>
      <option value="Pa" ${state.pressureUnit === 'Pa' ? 'selected' : ''}>Pa (abs)</option>
      <option value="kPa" ${state.pressureUnit === 'kPa' ? 'selected' : ''}>kPa (abs)</option>
      <option value="psia" ${state.pressureUnit === 'psia' ? 'selected' : ''}>psia</option>
    </select></label>
    <label style="display:flex;flex-direction:column;gap:4px;">P1 Upstream <input data-t29-input="upstreamPressure" value="${esc(state.upstreamPressure)}" style="${fieldStyle()}" /></label>
    <label style="display:flex;flex-direction:column;gap:4px;">P2 Downstream <input data-t29-input="downstreamPressure" value="${esc(state.downstreamPressure)}" style="${fieldStyle()}" /></label>
    <label style="display:flex;flex-direction:column;gap:4px;">Pv Vapour Pressure <input data-t29-input="vapourPressure" value="${esc(state.vapourPressure)}" style="${fieldStyle()}" /></label>
    ${showGaugeAtm ? `<label style="display:flex;flex-direction:column;gap:4px;">Patm (bara) <input data-t29-input="atmosphericPressure" value="${esc(state.atmosphericPressure)}" style="${fieldStyle()}" /></label>` : ''}
  </div>`;
}

export function buildCavitationWorkspaceHtml(state, presets) {
  const presetBtns = presets.map((p) => `<button type="button" class="engineering-console-btn" data-t29-preset="${esc(p.id)}">${esc(p.label)}</button>`).join('');
  return `<div style="display:flex;flex-direction:column;gap:10px;">
    <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;align-items:center;">
      <h3 style="margin:0;">EI AVIFF 2nd Ed. Module T2.9 Cavitation &amp; Flashing Screening</h3>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="engineering-console-btn primary" data-t29-action="run">Run T2.9 Screening</button>
        <button type="button" class="engineering-console-btn" data-t29-action="export-json" ${state.result ? '' : 'disabled'}>Export T2.9 JSON</button>
      </div>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:8px;padding:8px;border:1px solid rgba(148,163,184,.22);border-radius:8px;">
      <span style="align-self:center;font-size:13px;color:#cbd5e1;">Benchmarks / .eit Replay:</span>
      ${presetBtns}
    </div>
    ${renderCavitationInputGrid(state)}
    ${state.error ? `<div data-t29-error style="color:#f87171;padding:6px 10px;border:1px solid #f87171;border-radius:6px;">${esc(state.error)}</div>` : ''}
    ${renderResultSection(state)}
  </div>`;
}
