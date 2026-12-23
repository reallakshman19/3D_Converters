import { fmtDim, numVal, svgDimLine, svgText, wrapSchematicFigure } from './svg-primitives.js';

export function renderBranchReinforcementSvg(values = {}, units = {}, result = null) {
  const p = fmtDim(values.designPressure, units.designPressure || 'MPa');
  const dh = fmtDim(values.headerOutsideDiameter, units.headerOutsideDiameter || 'mm');
  const th = fmtDim(values.headerNominalThickness, units.headerNominalThickness || 'mm');
  const db = fmtDim(values.branchOutsideDiameter, units.branchOutsideDiameter || 'mm');
  const tb = fmtDim(values.branchNominalThickness, units.branchNominalThickness || 'mm');
  const betaRaw = numVal(values.branchAngle, 90);
  const betaDeg = Math.max(45, Math.min(90, betaRaw));
  const hasPad = numVal(values.padOutsideDiameter, 0) > 0 && numVal(values.padNominalThickness, 0) > 0;
  const rad = (betaDeg * Math.PI) / 180;
  const cx = 270;
  const topY = 192;
  const dx = Math.round(92 / Math.tan(rad));
  const brTopX = cx + dx;
  const brTopY = 66;
  const u = result?.outputs?.areaUtilization;
  const statusText = u !== undefined ? `Util ${(u * 100).toFixed(1)}% (${result.outputs.adequate ? 'PASS' : 'FAIL'})` : '';

  const padSvg = hasPad
    ? `<rect x="165" y="182" width="210" height="10" rx="2" fill="#f59e0b" fill-opacity="0.35" stroke="#f59e0b" stroke-width="1.5"/>`
      + svgText(382, 184, `Pad Tr=${fmtDim(values.padNominalThickness, units.padNominalThickness || 'mm')}`, { fill: '#fbbf24' })
    : '';
  const body = `
    <rect x="65" y="192" width="410" height="72" rx="4" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
    <line x1="65" y1="204" x2="475" y2="204" stroke="#38bdf8" stroke-dasharray="5 4" stroke-width="1.5"/>
    <line x1="65" y1="252" x2="475" y2="252" stroke="#38bdf8" stroke-dasharray="5 4" stroke-width="1.5"/>
    ${padSvg}
    <polygon points="${cx - 34},${topY} ${brTopX - 34},${brTopY} ${brTopX + 34},${brTopY} ${cx + 34},${topY}" fill="#0f172a" stroke="#34d399" stroke-width="2"/>
    <rect x="135" y="148" width="270" height="62" fill="none" stroke="#f472b6" stroke-dasharray="6 4" stroke-width="1.5"/>
    ${svgDimLine(48, 192, 48, 264, `Dh ${dh}`, { lx: 24, ly: 178, anchor: 'start', fill: '#38bdf8' })}
    ${svgText(80, 232, `Header Th=${th} | P=${p}`, { fill: '#e2e8f0' })}
    ${svgText(brTopX, 52, `Branch Db=${db}, tb=${tb}`, { anchor: 'middle', fill: '#34d399' })}
    ${svgText(142, 140, `Zone 2·d2 & L4 | β=${fmtDim(betaRaw, '°')}`, { fill: '#f472b6' })}
  `;
  const missing = !numVal(values.headerOutsideDiameter) || !numVal(values.branchOutsideDiameter);
  return wrapSchematicFigure('Branch Connection (B31.3 304.3.3)', 'Area replacement zone A1 vs A2 + A3 + A4', body, { isPlaceholder: missing, statusText });
}

const FACTOR_B_LABELS = Object.freeze({
  ENTERED_MATERIAL_CHART: 'Factor B from the material chart',
  ELASTIC_LEFT_OF_MATERIAL_LINE: 'Factor B = A·E/2 (elastic)',
  DIV2_ANNEX_3D_TANGENT_MODULUS: 'Factor B from Div 2 Annex 3-D',
});
// Four significant digits, so full vacuum reads 0.1013 and not 0.1.
const pressureText = (value, unit) => (numVal(value) === null ? '?' : `${Number(numVal(value).toPrecision(4))} ${unit}`);

export function renderExternalPressureSvg(values = {}, units = {}, result = null) {
  const doVal = fmtDim(values.outsideDiameter, units.outsideDiameter || 'mm');
  const tVal = fmtDim(values.nominalThickness, units.nominalThickness || 'mm');
  const lVal = fmtDim(values.unsupportedLength, units.unsupportedLength || 'mm');
  const pExt = pressureText(values.designExternalPressure, units.designExternalPressure || 'MPa');
  const pa = result?.outputs?.allowableExternalPressure;
  // The calc already returns the allowable pressure in MPa.
  const adequate = result?.outputs?.adequate;
  const statusText = pa ? `Pa ${pressureText(pa, 'MPa')} (${adequate ? 'PASS' : 'FAIL'})` : '';
  const pressureArrows = [145, 220, 295, 370].map((x) => `
    <line x1="${x}" y1="68" x2="${x}" y2="112" stroke="#f59e0b" stroke-width="2" marker-end="url(#arr-amber)"/>
    <line x1="${x}" y1="258" x2="${x}" y2="214" stroke="#f59e0b" stroke-width="2" marker-end="url(#arr-amber)"/>
  `).join('');
  const body = `
    <rect x="115" y="114" width="310" height="98" rx="6" fill="#1e293b" stroke="#38bdf8" stroke-width="2.2"/>
    <rect x="115" y="127" width="310" height="72" fill="#0f172a" stroke="#38bdf8" stroke-dasharray="5 4" stroke-width="1.3"/>
    <line x1="115" y1="100" x2="115" y2="226" stroke="#94a3b8" stroke-width="2"/>
    <line x1="425" y1="100" x2="425" y2="226" stroke="#94a3b8" stroke-width="2"/>
    ${pressureArrows}
    ${svgDimLine(115, 276, 425, 276, `Unsupported Span L = ${lVal}`, { ly: 297, fill: '#cbd5e1' })}
    ${svgDimLine(82, 114, 82, 212, `Do ${doVal}`, { lx: 14, ly: 96, anchor: 'start', fill: '#38bdf8' })}
    ${svgText(270, 56, `P_ext = ${pExt} (External Buckling)`, { anchor: 'middle', fill: '#fbbf24' })}
    ${svgText(270, 158, `t_nom = ${tVal}`, { anchor: 'middle', fill: '#e2e8f0' })}
    ${svgText(270, 180, FACTOR_B_LABELS[values.factorBMethod] ?? '', { anchor: 'middle', fill: '#e2e8f0' })}
  `;
  const missing = !numVal(values.outsideDiameter) || !numVal(values.unsupportedLength);
  return wrapSchematicFigure('Cylinder External Pressure (UG-28)', 'External pressure & unsupported buckling span', body, { isPlaceholder: missing, statusText, statusKind: adequate ? 'ok' : 'warn' });
}
