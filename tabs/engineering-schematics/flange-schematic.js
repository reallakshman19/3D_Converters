import { fmtDim, numVal, svgDimLine, svgText, wrapSchematicFigure } from './svg-primitives.js';

function pickLoadEntry(values, units, keys, defaultUnit, resultVal) {
  for (const key of keys) {
    const raw = values[key];
    if (raw !== '' && raw !== undefined && raw !== null) return fmtDim(raw, units[key] || defaultUnit);
  }
  return resultVal !== undefined ? fmtDim(resultVal, defaultUnit) : fmtDim(undefined, defaultUnit);
}

function ug44ForceAndMoment(values = {}, units = {}, result = null) {
  const ax = String(values.flangeAxis || '').toUpperCase();
  const forcePref = ax.includes('X') ? ['forceX', 'forceY', 'forceZ'] : ax.includes('Y') ? ['forceY', 'forceX', 'forceZ'] : ['forceZ', 'forceX', 'forceY'];
  const momPref = ax.includes('X') ? ['momentY', 'momentZ', 'momentX'] : ax.includes('Y') ? ['momentZ', 'momentX', 'momentY'] : ['momentX', 'momentY', 'momentZ'];
  return {
    force: pickLoadEntry(values, units, ['openingAxialForce', ...forcePref], 'N', result?.outputs?.openingAxialForce),
    moment: pickLoadEntry(values, units, ['bendingMoment', ...momPref], 'N*m', result?.outputs?.bendingMoment),
  };
}

function renderRatedOrGreFlange(id, values = {}, units = {}, result = null) {
  const isGre = id === 'FLANGE.GRE.CHECK';
  const gVal = isGre ? fmtDim(values.meanGasketDiameter, units.meanGasketDiameter || 'm') : fmtDim(values.gasketReactionDiameter, units.gasketReactionDiameter || 'm');
  const prVal = isGre ? fmtDim(values.flangeRating, units.flangeRating || 'Pa') : fmtDim(values.ratedPressure, units.ratedPressure || 'Pa');
  const pdVal = fmtDim(values.designPressure, units.designPressure || 'Pa');
  const { force, moment } = isGre
    ? { force: fmtDim(values.designAxialForce, units.designAxialForce || 'N'), moment: fmtDim(values.designBendingMoment, units.designBendingMoment || 'N*m') }
    : ug44ForceAndMoment(values, units, result);
  const u = result?.outputs?.utilization ?? result?.outputs?.governingUtilization;
  const statusText = u !== undefined ? `Util ${(u * 100).toFixed(1)}% (${(result.outputs.equationSatisfied ?? result.outputs.allCasesPass) ? 'PASS' : 'FAIL'})` : '';
  const body = `
    <rect x="210" y="96" width="120" height="36" rx="4" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
    <rect x="190" y="132" width="160" height="22" rx="3" fill="#334155" stroke="#38bdf8" stroke-width="2"/>
    <rect x="190" y="160" width="160" height="22" rx="3" fill="#334155" stroke="#38bdf8" stroke-width="2"/>
    <rect x="218" y="154" width="104" height="6" fill="#f59e0b"/>
    <line x1="270" y1="90" x2="270" y2="52" stroke="#f472b6" stroke-width="2.4" marker-end="url(#arr-pink)"/>
    <path d="M 332 76 A 42 42 0 0 1 356 120" fill="none" stroke="#34d399" stroke-width="2.2" marker-end="url(#arr-cyan)"/>
    ${svgDimLine(218, 212, 322, 212, `Gasket Ø G = ${gVal}`, { ly: 234, fill: '#fbbf24' })}
    ${svgText(270, 42, `Axial FE = ${force} | Moment ME = ${moment}`, { anchor: 'middle', fill: '#f472b6' })}
    ${svgText(270, 272, `Rated PR = ${prVal} | Design PD = ${pdVal}`, { anchor: 'middle', fill: '#e2e8f0' })}
  `;
  const missing = !(isGre ? numVal(values.meanGasketDiameter) : numVal(values.gasketReactionDiameter));
  return wrapSchematicFigure(isGre ? 'GRE Flange Equivalent Pressure' : 'ASME UG-44(b) Flanged Joint', 'Gasket reaction circle G + axial/bending equivalents', body, { isPlaceholder: missing, statusText });
}

function renderNcLeakageFlange(values = {}, units = {}, result = null) {
  const cVal = fmtDim(values.boltCircleDiameter, units.boltCircleDiameter || 'mm');
  const syVal = fmtDim(values.flangeYieldStrength, units.flangeYieldStrength || 'MPa');
  const prVal = fmtDim(values.ratedPressure, units.ratedPressure || 'MPa');
  const u = result?.outputs?.utilization;
  const statusText = u !== undefined ? `Util ${(u * 100).toFixed(1)}% (${result.outputs.pass ? 'PASS' : 'FAIL'})` : '';
  const bolts = [0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
    const a = (deg * Math.PI) / 180;
    return `<circle cx="${270 + Math.round(72 * Math.cos(a))}" cy="${152 + Math.round(72 * Math.sin(a))}" r="7" fill="#34d399" stroke="#0f172a" stroke-width="1.5"/>`;
  }).join('');
  const abVal = result?.outputs?.totalBoltRootArea ?? values.totalBoltRootArea;
  const abUnit = result?.outputs?.totalBoltRootArea !== undefined ? 'mm²' : (units.totalBoltRootArea || 'mm²');
  const body = `
    <circle cx="270" cy="152" r="95" fill="#1e293b" stroke="#38bdf8" stroke-width="2.2"/>
    <circle cx="270" cy="152" r="72" fill="none" stroke="#fbbf24" stroke-dasharray="5 4" stroke-width="1.6"/>
    <circle cx="270" cy="152" r="46" fill="#0b1220" stroke="#38bdf8" stroke-width="2"/>
    ${bolts}
    ${svgText(270, 40, `Bolt Circle C = ${cVal} | Basis: ${values.constantsBasis || '?'}`, { anchor: 'middle', fill: '#fbbf24' })}
    ${svgText(270, 278, `Yield Sy = ${syVal} | PR = ${prVal} | Ab = ${fmtDim(abVal, abUnit)}`, { anchor: 'middle', fill: '#e2e8f0' })}
  `;
  const missing = !numVal(values.boltCircleDiameter);
  return wrapSchematicFigure('NC-3658.3 Flange Leakage', 'Bolt circle C, root area Ab, bending/torsion Mfs/Mfd', body, { isPlaceholder: missing, statusText });
}

export function renderFlangeSvg(id, values = {}, units = {}, result = null) {
  if (id === 'FLANGE.LEAKAGE.CHECK') return renderNcLeakageFlange(values, units, result);
  return renderRatedOrGreFlange(id, values, units, result);
}
