import { buildCaseLedgerDetails } from '../converters/engineering-calculations/validation/analysis-formatter.js';

// The result in one plain sentence, and the step breakdown, shown on the Results tab.

function esc(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

const num = (value, digits = 2) => Number(Number(value).toFixed(digits)).toString();
const torque = (value) => `${num(value, 1)} N·m`;
const share = (value) => `${num(value * 100, 1)} %`;

function wallLine(o) {
  const need = `Order a nominal wall of at least ${num(o.requiredNominalThicknessMm)} mm (${num(o.pressureDesignThicknessMm)} mm for pressure, ${num(o.totalAllowanceMm)} mm allowances, the rest for mill tolerance).`;
  if (o.providedNominalThicknessMm === undefined) return need;
  return `The ${num(o.providedNominalThicknessMm)} mm wall ${o.pass ? 'passes' : 'does not pass'}: as made it can be as thin as ${num(o.minimumAsManufacturedThicknessMm)} mm and ${num(o.requiredMinimumThicknessMm)} mm is needed.`;
}

function materialLine(o) {
  const need = `${o.materialId} at ${num(o.allowableStressMPa, 1)} MPa needs a nominal wall of at least ${num(o.requiredNominalThicknessMm)} mm.`;
  if (o.selectedNominalWallMm === undefined || o.selectedNominalWallMm === null) return need;
  return `${need} The first standard wall that meets it is ${num(o.selectedNominalWallMm)} mm${o.selectedSchedule ? ` (Sch ${o.selectedSchedule})` : ''}.`;
}

function weightLine(o) {
  return `The component weighs about ${num(o.weightKg, 1)} kg. This is an estimate (${o.approach}, confidence ${o.confidence}), not a vendor weight.`;
}

function aivLine(o) {
  const rows = o.assessmentResults ?? [];
  const top = rows.reduce((best, row) => (!best || row.lof > best.lof ? row : best), null);
  return top ? `The highest LOF is ${num(top.lof)} at ${top.assessmentCanonicalId} (${top.caseId}), of ${rows.length} assessed. It covers only the discontinuities entered.` : '';
}

const SBC_ACTIONS = Object.freeze({
  LOF_GE_0_7: '0.7 or more, so redesign, resupport or analyse it in detail (EI T3)',
  LOF_0_4_TO_LT_0_7: 'from 0.4 up to 0.7, so monitor its vibration or brace it, and survey it (EI T3)',
  LOF_LT_0_4: 'below 0.4, so a visual survey is enough (EI T3)',
});

function sbcLine(o) {
  return `The small-bore connection has an LOF of ${num(o.sbcLof, 3)}, ${SBC_ACTIONS[o.actionBand]}.`;
}

function slugLine(o) {
  if (o.fxKn !== null && o.fxKn !== undefined) return `The slug pushes the elbow with ${num(o.maxTotalForceKn)} kN: ${num(o.fxKn)} kN along the incoming pipe and ${num(o.fyKn)} kN across it, dynamic factor included.`;
  return `The largest slug force is ${num(o.maxTotalForceKn)} kN, over ${o.bendCount} bends in ${num(o.totalDurationMs, 0)} ms.`;
}

const LINES = Object.freeze({
  'PIPE.B313.THICKNESS': wallLine,
  'PIPE.B313.MATERIAL_DESIGN': materialLine,
  'BOLT.PRELOAD_TORQUE.SHORT_FORM': (o) => `Tighten to ${torque(o.torqueNominal)} for a preload of ${num(o.targetPreload / 1000, 1)} kN. With the nut factor range entered, the torque for that preload is ${torque(o.torqueMin)} to ${torque(o.torqueMax)}.`,
  'BOLT.TORQUE.DETAILED_FRICTION': (o) => `The wrench needs ${torque(o.totalTorque)}. Only ${share(o.pitchTorque / o.totalTorque)} of it stretches the bolt; the rest is friction.`,
  'BOLT.STRENGTH.INSTALLATION_AXIAL_TORSION': (o) => `Tightening stresses the bolt to ${num(o.vonMisesStress / 1e6, 1)} MPa, ${share(o.utilization)} of the reference stress entered, so it is ${o.withinReferenceStress ? 'within' : 'over'} the reference.`,
  'ESTIMATION.WEIGHT.EMPIRICAL': weightLine,
  'VIB.AIV.ACOUSTIC': aivLine,
  'VIB.SBC.SMALL_BORE': sbcLine,
  'VIB.SLUG.TIME_HISTORY': slugLine,
});

export function plainResultText(calculationId, result) {
  const line = LINES[calculationId];
  return result?.ok && line ? line(result.outputs ?? {}) : '';
}

export function renderPlainResult(calculationId, result) {
  const text = plainResultText(calculationId, result);
  return text ? `<div class="engineering-console-banner" data-plain-result="${esc(calculationId)}"><strong>Result:</strong> ${esc(text)}</div>` : '';
}

export function renderStepBreakdown(calculationId, result) {
  if (!result?.ok || !calculationId) return '';
  const steps = buildCaseLedgerDetails(calculationId, {}, result).analysisSteps;
  if (!steps.length || steps[0].label === 'Engine status') return '';
  const rows = steps.map((s) => `<tr><td>${esc(s.label)}</td><td>${esc(s.formula)}</td><td><strong>${esc(s.value)}</strong></td><td>${esc(s.unit || '—')}</td></tr>`).join('');
  return `<div class="engineering-console-card" data-step-breakdown="${esc(calculationId)}"><h3>Step by step</h3><div class="engineering-console-table-wrap"><table class="engineering-console-table"><thead><tr><th>Step</th><th>How</th><th>Value</th><th>Unit</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
}
