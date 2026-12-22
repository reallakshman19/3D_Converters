import { fmtDim, numVal, svgText, wrapSchematicFigure } from './svg-primitives.js';

export function renderReliefSvg(id, values = {}, units = {}, result = null) {
  const isGas = id === 'RELIEF.GAS.REACTION_FORCE';
  const flow = isGas
    ? fmtDim(values.massFlowRate, units.massFlowRate || 'kg/s')
    : fmtDim(values.requiredMassFlowRate, units.requiredMassFlowRate || 'kg/s');
  const pSet = isGas
    ? fmtDim(values.setPressure, units.setPressure || 'Pa')
    : fmtDim(values.inletPressure, units.inletPressure || 'Pa');
  const area = isGas
    ? fmtDim(values.closedSystemFlowArea, units.closedSystemFlowArea || 'm²')
    : fmtDim(values.selectedOrificeArea, units.selectedOrificeArea || 'm²');
  const thetaDeg = isGas ? 90 : numVal(values.componentAngle, 45);
  const rad = (Math.max(0, Math.min(90, thetaDeg)) * Math.PI) / 180;
  const jetLen = 84;
  const jx = 270 + Math.round(jetLen * Math.cos(rad));
  const jy = 148 - Math.round(jetLen * Math.sin(rad));
  const govForce = isGas ? result?.outputs?.governingForce : result?.outputs?.dynamicForce;
  const statusText = govForce !== undefined ? `Thrust ${(govForce / 1000).toFixed(2)} kN` : '';
  const body = `
    <rect x="242" y="160" width="56" height="84" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
    <path d="M 242 160 L 242 132 L 326 132 L 326 160 Z" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
    <line x1="270" y1="262" x2="270" y2="190" stroke="#34d399" stroke-width="2.4" marker-end="url(#arr-cyan)"/>
    <line x1="270" y1="148" x2="${jx}" y2="${jy}" stroke="#f59e0b" stroke-width="2.8" marker-end="url(#arr-amber)"/>
    <line x1="270" y1="148" x2="180" y2="148" stroke="#f472b6" stroke-width="2.4" marker-end="url(#arr-pink)"/>
    ${svgText(270, 286, `Inlet Ps = ${pSet} | W = ${flow}`, { anchor: 'middle', fill: '#34d399' })}
    ${svgText(172, 134, `Reaction Thrust F (${isGas ? 'API 520' : `θ=${thetaDeg}°`})`, { anchor: 'end', fill: '#f472b6' })}
    ${svgText(jx + 10, jy, `Discharge Orifice A = ${area}`, { fill: '#fbbf24' })}
    ${svgText(270, 40, `DLF = ${fmtDim(values.dynamicLoadFactor)}`, { anchor: 'middle', fill: '#e2e8f0' })}
  `;
  const missing = isGas ? !numVal(values.massFlowRate) : !numVal(values.requiredMassFlowRate);
  return wrapSchematicFigure(isGas ? 'Gas Relief Valve Reaction Thrust' : 'Liquid Relief Reaction Force', 'Inlet flow vector, orifice expansion & reaction thrust', body, { isPlaceholder: missing, statusText });
}
