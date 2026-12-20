function esc(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function option(value, selected, label = value) {
  return `<option value="${esc(value)}"${String(value) === String(selected ?? '') ? ' selected' : ''}>${esc(label)}</option>`;
}

function field(label, key, value, type = 'text', unit = '') {
  return `<label>${esc(label)}${unit ? ` (${esc(unit)})` : ''}<input class="vi-cell-input" type="${type}" step="any" data-vi-sbc-type1-field="${esc(key)}" value="${esc(value ?? '')}"></label>`;
}

function selectField(label, key, value, choices) {
  return `<label>${esc(label)}<select data-vi-sbc-type1-field="${esc(key)}"><option value="">Select…</option>${choices.map(([k, text]) => option(k, value, text)).join('')}</select></label>`;
}

function metric(label, value, note = '') {
  const shown = value === null || value === undefined || value === '' ? '—' : value;
  return `<div class="vi-metric"><small>${esc(label)}</small><strong>${esc(shown)}</strong>${note ? `<span>${esc(note)}</span>` : ''}</div>`;
}

function renderType1Result(result) {
  if (!result) return '<div class="vi-banner warn"><strong>INPUT / MAIN-LINE REQUIRED</strong><span>Load EI Appendix D.5 or enter explicit Type-1 inputs, Location LOF, and Qualified Main-Line LOF (FIT-only is rejected).</span></div>';
  if (!result.ok) {
    const items = (result.problems ?? []).map((p) => `<li><strong>${esc(p.field)}</strong> · ${esc(p.status)} · ${esc(p.reason)}</li>`).join('');
    return `<div class="vi-banner warn"><strong>BLOCKED / INCOMPLETE</strong><span>Type-1 evaluation failed closed until all gates are satisfied.</span></div><div class="vi-detail-body"><ul>${items}</ul></div>`;
  }
  const trace = (result.scores ?? []).map((s) => `${s.field}=${s.score}`).join(' · ');
  return `<div class="vi-banner"><strong>TYPE-1 CANDIDATE · NOT SCREENING AUTHORITY</strong><span>${esc(trace)}</span></div>
    <div class="vi-summary">
      ${metric('Geometry LOF (5-mean)', result.geometryLof.toFixed(4))}
      ${metric('Explicit Location LOF', result.locationLof.toFixed(4))}
      ${metric('SBC Modifier', result.sbcModifier.toFixed(4))}
      ${metric('Main-line adjusted (1.42x)', result.mainline.adjustedLof.toFixed(4))}
      ${metric('Type-1 Candidate LOF', result.lof.toFixed(4), 'CANDIDATE ONLY')}
    </div>`;
}

export function renderSbcType1CandidatePanel(state = {}) {
  const input = state.sbcType1Input ?? {};
  return `<section class="vi-card vi-sbc-type1-panel" data-vi-sbc-type1-panel>
    <div class="vi-section-head"><div><h3>SBC Type-1 · Cantilever Candidate (EI D.5)</h3><p>Computes the 5-factor geometry mean, explicit Location LOF cap, and non-FIT-only main-line cap. Controlled PDF Flowchart T3-2 review remains required for Screening promotion.</p></div>
      <div class="vi-actions"><button type="button" class="vi-btn" data-vi-sbc-type1-load-d5>Load EI D.5 (Pressure tapping)</button><button type="button" class="vi-btn primary" data-vi-sbc-type1-evaluate>Evaluate Type-1 candidate</button></div></div>
    <div class="vi-filterbar">
      ${selectField('SBC fitting', 'fittingKey', input.fittingKey, [['WELDOLET', 'Weldolet'], ['SOCKOLET', 'Sockolet'], ['FORGED_REDUCING_TEE', 'Forged reducing tee'], ['WELDED_TEE', 'Welded tee'], ['SET_ON', 'Set-on'], ['SET_IN', 'Set-in'], ['SET_THRU', 'Set-through'], ['SHORT_CONTOURED_BODY', 'Short contoured body'], ['CONTOURED_BODY', 'Contoured body']])}
      ${field('Branch length', 'branchLengthMm', input.branchLengthMm, 'number', 'mm')}
      ${field('Valve pressure class', 'valvePressureClass', input.valvePressureClass, 'number', 'ANSI')}
      ${selectField('Valve / flange configuration', 'valveConfiguration', input.valveConfiguration, [['FLANGE_ONLY', 'Flange only'], ['ONE_VALVE_OR_INTEGRAL_DBB', 'One valve / integral DBB'], ['TWO_OR_MORE_VALVES', 'Two or more valves'], ['ONE_OR_MORE_VALVES', 'One or more valves (>= #900)']])}
      ${field('Parent pipe schedule', 'parentSchedule', input.parentSchedule)}
      ${field('Minimum SBC diameter', 'sbcMinDiameterIn', input.sbcMinDiameterIn, 'number', 'in')}
      ${field('Explicit Location LOF (<= 1.0)', 'locationLof', input.locationLof, 'number')}
      ${field('Main-line LOF', 'mainlineLof', input.mainlineLof, 'number')}
      ${selectField('Main-line assessment contract', 'mainlineSourceContract', input.mainlineSourceContract, [['QUALIFIED_EI_MAIN_LINE_ASSESSMENT', 'QUALIFIED_EI_MAIN_LINE_ASSESSMENT'], ['FIT_ONLY', 'FIT_ONLY (Blocked by #429)']])}
      ${field('Main-line evidence reference', 'mainlineSourceRef', input.mainlineSourceRef)}
    </div>
    ${renderType1Result(state.sbcType1Result ?? null)}
  </section>`;
}
