import { fmtDim, numVal, svgText, wrapSchematicFigure } from './svg-primitives.js';

// Three bolt pictures on one base: the bolt through two plates, with the quantities of each calc on the right.

const STEEL = '#38bdf8';
const LOAD = '#f59e0b';
const TURN = '#f472b6';
const DIM = '#cbd5e1';
const SOFT = '#94a3b8';
const GOOD = '#34d399';
const BAD = '#f87171';
const PX = 286;
const PW = 234;

function threads() {
  return [222, 230, 238, 246, 254].map((y) => `<line x1="133" y1="${y}" x2="167" y2="${y - 5}" stroke="${STEEL}" stroke-width="1.3"/>`).join('');
}

function boltView({ turn = true, preloadLabel = 'F' } = {}) {
  const arc = turn ? `<polyline points="98,226 104,240 122,250 150,253 178,250 196,240 202,228" fill="none" stroke="${TURN}" stroke-width="2.6" marker-end="url(#arr-pink)"/>${svgText(214, 246, 'T', { fill: TURN, size: 16 })}` : '';
  return `<rect x="54" y="92" width="192" height="48" fill="#1e293b" stroke="#475569" stroke-width="1.5"/>
    <rect x="54" y="140" width="192" height="48" fill="#1e293b" stroke="#475569" stroke-width="1.5"/>
    <rect x="133" y="62" width="34" height="200" fill="#0f172a" stroke="${STEEL}" stroke-width="2"/>${threads()}
    <rect x="108" y="62" width="84" height="30" fill="#334155" stroke="${STEEL}" stroke-width="2"/>
    <rect x="108" y="188" width="84" height="30" fill="#334155" stroke="${STEEL}" stroke-width="2"/>
    <line x1="150" y1="130" x2="150" y2="98" stroke="${LOAD}" stroke-width="3" marker-end="url(#arr-amber)"/>
    <line x1="150" y1="150" x2="150" y2="182" stroke="${LOAD}" stroke-width="3" marker-end="url(#arr-amber)"/>
    ${svgText(150, 48, `Preload ${preloadLabel}`, { anchor: 'middle', fill: LOAD })}${arc}`;
}

function lines(rows, y0 = 48, step = 21) {
  return rows.map(([text, fill], k) => svgText(PX, y0 + k * step, text, { fill: fill || DIM })).join('');
}

// Share of the reference stress used: the bar runs to 120 % so that a breach stays visible.
function usageBar(y, share, label) {
  const color = share > 1 ? BAD : GOOD;
  const w = Math.max(2, Math.min(share, 1.2) / 1.2 * PW);
  const limit = PX + PW / 1.2;
  return `<rect x="${PX}" y="${y}" width="${PW}" height="14" fill="#1e293b" stroke="#475569"/>
    <rect x="${PX}" y="${y}" width="${w.toFixed(1)}" height="14" fill="${color}" fill-opacity="0.6"/>
    <line x1="${limit}" y1="${y - 5}" x2="${limit}" y2="${y + 19}" stroke="${DIM}" stroke-width="2"/>
    ${svgText(PX, y - 8, label, { fill: color })}`;
}

function missing(values, keys) {
  return keys.some((key) => numVal(values[key]) === null);
}

const show = (values, units, key, unit) => fmtDim(values[key], units[key] || unit);
const kN = (n) => fmtDim(n / 1000, 'kN');
const mpa = (pa) => fmtDim(pa / 1e6, 'MPa');
const nm = (n) => fmtDim(n, 'N*m');

function torqueRange(out) {
  const top = out.torqueMax || 1;
  const at = (n) => PX + (n / top) * PW;
  return `<line x1="${PX}" y1="204" x2="${PX + PW}" y2="204" stroke="#475569" stroke-width="2"/>
    <rect x="${at(out.torqueMin).toFixed(1)}" y="197" width="${(at(out.torqueMax) - at(out.torqueMin)).toFixed(1)}" height="14" fill="${TURN}" fill-opacity="0.35" stroke="${TURN}"/>
    <line x1="${at(out.torqueNominal).toFixed(1)}" y1="190" x2="${at(out.torqueNominal).toFixed(1)}" y2="218" stroke="${TURN}" stroke-width="3"/>
    ${svgText(PX, 184, `T = ${nm(out.torqueNominal)}`, { fill: TURN, size: 16 })}
    ${svgText(PX, 232, `${nm(out.torqueMin)} to ${nm(out.torqueMax)}`, { fill: TURN })}`;
}

export function renderBoltShortFormSvg(values = {}, units = {}, result = null) {
  const out = result?.ok ? result.outputs : null;
  const rows = [
    [`d = ${show(values, units, 'nominalDiameter', 'm')}`],
    [`Stress area = ${show(values, units, 'tensileStressArea', 'm2')}`],
    [`Reference stress = ${show(values, units, 'referenceStress', 'Pa')}`],
    [`Preload share = ${numVal(values.preloadFraction, '?')}`],
    [`K = ${numVal(values.nutFactorMin, '?')} / ${numVal(values.nutFactor, '?')} / ${numVal(values.nutFactorMax, '?')}`],
  ];
  const lower = out
    ? `${torqueRange(out)}${usageBar(270, out.utilization, `Bolt stress ${mpa(out.tensileStress)}, ${fmtDim(out.utilization * 100)} %`)}`
    : svgText(PX, 190, 'T = K F d', { fill: SOFT, size: 16 });
  const isPlaceholder = missing(values, ['nominalDiameter', 'tensileStressArea', 'referenceStress', 'preloadFraction', 'nutFactorMin', 'nutFactor', 'nutFactorMax']);
  return wrapSchematicFigure('Bolt preload and torque', 'Torque on the nut stretches the bolt to the target preload',
    `${boltView({ preloadLabel: out ? kN(out.targetPreload) : 'F' })}${lines(rows)}${lower}`,
    { isPlaceholder, statusText: out ? `Torque ${nm(out.torqueNominal)}` : '', statusKind: out?.withinReferenceStress === false ? 'warn' : 'ok' });
}

function torqueShares(out) {
  const parts = [
    ['stretch', out.pitchTorque, LOAD],
    ['thread friction', out.threadFrictionAndCouplingTorque, STEEL],
    ['under-nut friction', out.bearingTorque, TURN],
  ];
  let x = PX;
  const bars = parts.map(([, value, color]) => {
    const w = (value / out.totalTorque) * PW;
    const rect = `<rect x="${x.toFixed(1)}" y="196" width="${w.toFixed(1)}" height="16" fill="${color}" fill-opacity="0.5" stroke="${color}"/>`;
    x += w;
    return rect;
  }).join('');
  const labels = parts.map(([name, value, color], k) => svgText(PX, 232 + k * 19, `${((value / out.totalTorque) * 100).toFixed(0)} % ${name}, ${nm(value)}`, { fill: color })).join('');
  return `${svgText(PX, 186, `T = ${nm(out.totalTorque)}`, { fill: '#e2e8f0', size: 16 })}${bars}${labels}
    ${svgText(PX, 291, `Same as nut factor K = ${out.effectiveNutFactor.toFixed(3)}`, { fill: SOFT })}`;
}

export function renderBoltDetailedFrictionSvg(values = {}, units = {}, result = null) {
  const out = result?.ok ? result.outputs : null;
  const rows = [
    [`d = ${show(values, units, 'nominalDiameter', 'm')}`],
    [`Pitch dia = ${show(values, units, 'pitchDiameter', 'm')}`],
    [`Lead = ${show(values, units, 'lead', 'm')}, half-angle ${numVal(values.threadHalfAngleDeg, '?')} deg`],
    [`Thread friction = ${numVal(values.threadFrictionCoefficient, '?')}`, STEEL],
    [`Under-nut friction = ${numVal(values.bearingFrictionCoefficient, '?')}`, TURN],
    [`acting at radius ${show(values, units, 'bearingFrictionRadius', 'm')}`, TURN],
  ];
  const faces = `<line x1="108" y1="188" x2="192" y2="188" stroke="${TURN}" stroke-width="5"/>
    <line x1="133" y1="190" x2="133" y2="217" stroke="${STEEL}" stroke-width="5"/><line x1="167" y1="190" x2="167" y2="217" stroke="${STEEL}" stroke-width="5"/>`;
  const isPlaceholder = missing(values, ['preload', 'nominalDiameter', 'pitchDiameter', 'lead', 'threadHalfAngleDeg', 'threadFrictionCoefficient', 'bearingFrictionCoefficient', 'bearingFrictionRadius']);
  const body = `${boltView({ preloadLabel: show(values, units, 'preload', 'N') })}${faces}${lines(rows, 44, 20)}
    ${out ? torqueShares(out) : svgText(PX, 190, 'T = thread + under-nut', { fill: SOFT, size: 16 })}`;
  return wrapSchematicFigure('Bolt torque with friction', 'Where the wrench torque goes: stretch, thread friction, friction under the nut',
    body, { isPlaceholder, statusText: out ? `Total torque ${nm(out.totalTorque)}` : '' });
}

export function renderBoltInstallationStrengthSvg(values = {}, units = {}, result = null) {
  const out = result?.ok ? result.outputs : null;
  const rows = [
    [`Thread torque = ${show(values, units, 'threadTorque', 'N*m')}`, TURN],
    [`Stress area = ${show(values, units, 'tensileStressArea', 'm2')}`],
    [`Section dia = ${show(values, units, 'stressSectionDiameter', 'm')}`],
    [`Reference stress = ${show(values, units, 'referenceStress', 'Pa')}`],
  ];
  const stresses = out
    ? `${lines([[`Tension = ${mpa(out.axialStress)}`, LOAD], [`Twist shear = ${mpa(out.torsionalShearStress)}`, TURN], [`Combined = ${mpa(out.vonMisesStress)}`, '#e2e8f0']], 154)}
      ${usageBar(252, out.utilization, `${fmtDim(out.utilization * 100)} % of the reference stress`)}`
    : svgText(PX, 160, 'sqrt(tension^2 + 3 shear^2)', { fill: SOFT });
  const isPlaceholder = missing(values, ['preload', 'tensileStressArea', 'threadTorque', 'stressSectionDiameter', 'referenceStress']);
  const statusText = !out ? '' : `${fmtDim(out.utilization * 100)} % used, ${out.withinReferenceStress ? 'within' : 'over'} the reference`;
  return wrapSchematicFigure('Bolt strength while tightening', 'Tension from the preload plus twist from the thread torque',
    `${boltView({ preloadLabel: show(values, units, 'preload', 'N') })}${lines(rows)}${stresses}`,
    { isPlaceholder, statusText, statusKind: out?.withinReferenceStress === false ? 'warn' : 'ok' });
}
