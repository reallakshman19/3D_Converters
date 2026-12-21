import { renderSbcSvgSchematic } from './vibration-integrity-sbc-presets.js';

function esc(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function option(value, selected, label = value) {
  return `<option value="${esc(value)}"${String(value) === String(selected ?? '') ? ' selected' : ''}>${esc(label)}</option>`;
}

function field(label, key, value, type = 'text', unit = '') {
  return `<label>${esc(label)}${unit ? ` (${esc(unit)})` : ''}<input class="vi-cell-input" type="${type}" step="any" data-vi-sbc-screen-field="${esc(key)}" value="${esc(value ?? '')}"></label>`;
}

function selectField(label, key, value, choices) {
  return `<label>${esc(label)}<select data-vi-sbc-screen-field="${esc(key)}"><option value="">Select…</option>${choices.map(([k, text]) => option(k, value, text)).join('')}</select></label>`;
}

function checkboxField(label, key, checked) {
  return `<label class="vi-check"><input type="checkbox" data-vi-sbc-screen-field="${esc(key)}" ${checked === true || checked === 'true' ? 'checked' : ''}><span>${esc(label)}</span></label>`;
}

function metric(label, value, note = '') {
  const shown = value === null || value === undefined || value === '' ? '—' : value;
  return `<div class="vi-metric"><small>${esc(label)}</small><strong>${esc(shown)}</strong>${note ? `<span>${esc(note)}</span>` : ''}</div>`;
}

const FITTING_OPTIONS = [
  ['SHORT_CONTOURED_BODY', 'Short contoured body (FSF 1.0)'],
  ['CONTOURED_BODY', 'Contoured body (FSF 0.85)'],
  ['FORGED_REDUCING_TEE', 'Forged reducing tee (FSF 0.85)'],
  ['WELDED_TEE', 'Welded tee (FSF 0.85)'],
  ['WELDOLET', 'Weldolet (FSF 0.70)'],
  ['THREADOLET_FULLY_BACK_WELDED', 'Threadolet FBW (FSF 0.70)'],
  ['SCREWED_FULLY_BACK_WELDED', 'Screwed FBW (FSF 0.70)'],
  ['THREADOLET', 'Threadolet (FSF 0.65)'],
  ['SCREWED', 'Screwed (FSF 0.65)'],
  ['SOCKOLET', 'Sockolet (FSF 0.65)'],
  ['THREADOLET_PARTIALLY_BACK_WELDED', 'Threadolet PBW (FSF 0.60)'],
  ['SCREWED_PARTIALLY_BACK_WELDED', 'Screwed PBW (FSF 0.60)'],
  ['SET_ON', 'Set-on (FSF 0.55)'],
  ['SET_IN', 'Set-in (FSF 0.55)'],
  ['SET_THRU', 'Set-through (FSF 0.55)'],
];

function renderTypeSpecificFields(typeId, input) {
  if (typeId === 'TYPE_1') return field('Overall branch length', 'branchLengthMm', input.branchLengthMm, 'number', 'mm');
  if (typeId === 'TYPE_2') {
    return `${field('Leg A length', 'legALengthMm', input.legALengthMm, 'number', 'mm')}
      ${field('Leg B length', 'legBLengthMm', input.legBLengthMm, 'number', 'mm')}
      ${checkboxField('Intermediate support present (reclassify Type 3)', 'hasIntermediateSupport', input.hasIntermediateSupport)}`;
  }
  if (typeId === 'TYPE_3') {
    return `${field('First span mass branch length', 'branchLengthMm', input.branchLengthMm, 'number', 'mm')}
      ${selectField('First span unsupported mass', 'firstSpanHasUnsupportedMass', input.firstSpanHasUnsupportedMass, [['true', 'Yes (Fig T3-1 + Flowchart T3-3)'], ['false', 'No (Fig T3-2, C=0)']])}
      ${field('First span length', 'firstSpanLengthMm', input.firstSpanLengthMm, 'number', 'mm')}
      ${field('Max subsequent span w/ mass', 'subsequentMassSpanMm', input.subsequentMassSpanMm, 'number', 'mm')}
      ${field('Max subsequent span w/o mass', 'subsequentNoMassSpanMm', input.subsequentNoMassSpanMm, 'number', 'mm')}`;
  }
  return `${selectField('End I fitting', 'endIFittingKey', input.endIFittingKey || input.fittingKey, FITTING_OPTIONS)}
    ${field('End H leg length', 'legHLengthMm', input.legHLengthMm, 'number', 'mm')}
    ${field('End I leg length', 'legILengthMm', input.legILengthMm, 'number', 'mm')}
    ${checkboxField('Intermediate support present (reclassify Type 3)', 'hasIntermediateSupport', input.hasIntermediateSupport)}`;
}

function renderResult(result) {
  if (!result) return '<div class="vi-banner warn"><strong>READY TO EVALUATE</strong><span>Select a worked-example preset, import a Veridian .eit file, or enter inputs and click Evaluate SBC Screening.</span></div>';
  if (!result.ok) {
    const items = (result.errors ?? []).map((err) => `<li><strong>${esc(err.code)}</strong> · ${esc(err.message)}</li>`).join('');
    return `<div class="vi-banner bad"><strong>${esc(result.status)}</strong><span>Fail-closed guard triggered.</span></div><div class="vi-detail-body"><ul>${items}</ul></div>`;
  }
  const govGeom = result.lofGeom ?? Math.max(result.firstSpan?.lofGeom ?? 0, result.subsequentSpans?.lofGeom ?? 0);
  const govLoc = result.lofLoc ?? result.firstSpan?.lofLoc ?? 1.0;
  const t34Note = result.subsequentSpans?.curveG?.diagramBottomLabelNote;
  const advisories = result.actions?.advisories ?? [];
  return `<div class="vi-banner"><strong>SCREENING · AUTHORIZED BOUNDED</strong><span>Flowchart ${esc(result.flowchart)} · ${esc(result.actions?.band)} · Modules: ${esc((result.actions?.modules ?? []).join(', '))}</span></div>
    ${t34Note ? `<div class="vi-banner warn"><strong>Source erratum trace</strong><span>${esc(t34Note)}</span></div>` : ''}
    ${advisories.map((note) => `<div class="vi-banner warn"><strong>T3.1 Advisory</strong><span>${esc(note)}</span></div>`).join('')}
    <div class="vi-summary">
      ${metric('Governing LOFGEOM', govGeom.toFixed(4))}
      ${metric('Governing LOFLOC', govLoc.toFixed(4))}
      ${metric('SBC Modifier', result.sbcModifier.toFixed(4))}
      ${metric('1.42x Mainline', result.combination.adjustedMainLineLof.toFixed(4))}
      ${metric('Governing SBC LOF', result.lof.toFixed(4), result.actions?.severity)}
    </div>
    <p>${esc(result.actions?.summary)}</p>`;
}

function renderSbcEitDetails(state, eitReplay) {
  return `<details style="margin:10px 0;"><summary><strong>Veridian .eit v5 SBC Replay / Import</strong></summary>
    <div class="vi-filterbar" style="margin-top:8px;">
      <label style="flex:1 1 360px;">Paste .eit v5 JSON<textarea class="vi-cell-input" rows="2" data-vi-sbc-eit-text placeholder='{"options":{"version":5},"lines":[...]}'>${esc(state.sbcEitText ?? '')}</textarea></label>
      <button type="button" class="vi-btn" data-vi-sbc-eit-parse>Import .eit SBC line</button>
    </div>
    ${eitReplay ? `<div class="vi-banner"><strong>Veridian .eit imported</strong><span>${esc(eitReplay)}</span></div>` : ''}
  </details>`;
}

function renderSbcInputControls(typeId, input) {
  return `<div class="vi-filterbar">
    ${selectField('SBC fitting', 'fittingKey', input.fittingKey, FITTING_OPTIONS)}
    ${renderTypeSpecificFields(typeId, input)}
    ${field('Valve/flange class', 'valvePressureClass', input.valvePressureClass, 'number', 'ANSI')}
    ${selectField('Valve configuration', 'valveConfiguration', input.valveConfiguration, [['FLANGE_ONLY', 'Flange only'], ['ONE_VALVE_OR_INTEGRAL_DBB', 'One valve / integral DBB'], ['TWO_OR_MORE_VALVES', 'Two or more valves'], ['ONE_OR_MORE_VALVES', 'One or more valves (>= #900)']])}
    ${field('Parent pipe schedule', 'parentSchedule', input.parentSchedule)}
    ${field('SBC min nominal bore', 'sbcMinDiameterIn', input.sbcMinDiameterIn, 'number', 'in')}
    ${selectField('Parent location (C.1.10)', 'locationKey', input.locationKey, [['MID_SPAN', 'Mid span (0.7)'], ['BEND', 'Near bend +-10D (0.9)'], ['VALVE', 'Near valve +-10D (0.9)'], ['REDUCER', 'Near reducer +-10D (0.9)'], ['TEE', 'Near tee +-10D (0.9)'], ['PARTIALLY_FIXED_SUPPORT', 'Partially fixed +-2D (0.6)'], ['FIXED_SUPPORT', 'Fixed support +-2D (0.1)']])}
    ${selectField('Main-line status (#429)', 'mainLineStatus', input.mainLineStatus, [['QUALIFIED_ASSESSED', 'Qualified EI main-line assessment'], ['UNKNOWN_OR_STANDALONE_CONSERVATIVE', 'EI T3.1 Unknown / Standalone (1.0)'], ['FIT_ONLY', 'FIT_ONLY (Rejected by #429)']])}
    ${selectField('Main-line contract', 'mainLineSourceContract', input.mainLineSourceContract, [['QUALIFIED_EI_MAIN_LINE_ASSESSMENT', 'QUALIFIED_EI_MAIN_LINE_ASSESSMENT'], ['FIT_LOF_ONLY', 'FIT_LOF_ONLY (Rejected)']])}
    ${field('Main-line LOF', 'mainLineLof', input.mainLineLof, 'number')}
    ${field('Main-line evidence ref', 'mainLineSourceRef', input.mainLineSourceRef)}
  </div>`;
}

export function renderSbcScreeningPanel(state = {}, typeId = 'TYPE_1') {
  const input = state.sbcScreenInput ?? {};
  const result = state.sbcScreenResult ?? null;
  return `<section class="vi-card vi-sbc-screening-panel" data-vi-sbc-screening-panel>
    <div class="vi-section-head">
      <div><h3>EI AVIFF 2nd Ed. · ${esc(typeId.replace('_', ' '))} Screening Calculator</h3>
        <p>Uses digitized vector curves (Figures T3-1..T3-4), Tables T3-1..T3-3, and Flowchart T3-9. Design authority remains false.</p></div>
      <div class="vi-actions">
        <button type="button" class="vi-btn" data-vi-sbc-load-preset="D5">Load EI D.5</button>
        <button type="button" class="vi-btn" data-vi-sbc-load-preset="EIT4">Load .eit Line 4</button>
        <button type="button" class="vi-btn" data-vi-sbc-load-preset="D6">Load EI D.6</button>
        <button type="button" class="vi-btn" data-vi-sbc-load-preset="D7">Load EI D.7</button>
        <button type="button" class="vi-btn" data-vi-sbc-load-preset="D8">Load EI D.8</button>
        <button type="button" class="vi-btn primary" data-vi-sbc-screen-evaluate>Evaluate SBC Screening</button>
      </div>
    </div>
    <div class="vi-detail-grid" style="align-items:start;">
      ${renderSbcInputControls(typeId, input)}
      <div>${renderSbcSvgSchematic(typeId, result)}</div>
    </div>
    ${renderSbcEitDetails(state, state.sbcEitImportSummary ?? null)}
    ${renderResult(result)}
  </section>`;
}
