import { fmtDim, numVal, svgDimLine, svgText, wrapSchematicFigure } from './svg-primitives.js';

function support(x) {
  return `<polygon points="${x - 14},214 ${x + 14},214 ${x},176" fill="#1e293b" stroke="#94a3b8" stroke-width="1.5"/>
    <line x1="${x - 22}" y1="216" x2="${x + 22}" y2="216" stroke="#94a3b8" stroke-width="2"/>`;
}

// The excited span's mode shape, drawn as a polyline so the printed record can draw it too.
const WAVE = Array.from({ length: 25 }, (_, i) => `${100 + i * 14},${(128 - 12 * Math.sin((i * Math.PI) / 24)).toFixed(1)}`).join(' ');

// FIT (EI AVIFF T2.6): one unsupported span between two supports, with the flow that excites it.
export function renderFitSvg(values = {}, units = {}, result = null) {
  const phase = String(values.phase || '?').toLowerCase();
  const size = `OD ${fmtDim(values.outsideDiameter, units.outsideDiameter || 'm')} x WT ${fmtDim(values.wallThickness, units.wallThickness || 'm')}`;
  const flow = fmtDim(values.massFlow, units.massFlow || 'kg/s');
  const density = fmtDim(values.density, units.density || 'kg/m3');
  const span = fmtDim(values.maximumUnsupportedSpan, units.maximumUnsupportedSpan || 'm');
  const lof = result?.outputs?.standardLof;
  const statusText = Number.isFinite(lof) ? `FIT LOF ${lof.toFixed(2)}` : '';
  const body = `
    <rect x="80" y="142" width="380" height="34" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
    <line x1="110" y1="159" x2="430" y2="159" stroke="#34d399" stroke-width="2.4" marker-end="url(#arr-cyan)"/>
    ${support(80)}${support(460)}
    <polyline points="${WAVE}" fill="none" stroke="#f472b6" stroke-width="2"/>
    ${svgDimLine(80, 246, 460, 246, `Unsupported span L = ${span}`, { ly: 274 })}
    ${svgText(270, 48, `${phase} | m = ${flow} | rho = ${density}`, { anchor: 'middle', fill: '#34d399' })}
    ${svgText(270, 80, size, { anchor: 'middle', fill: '#e2e8f0' })}
    ${svgText(270, 112, 'Turbulence excites the span', { anchor: 'middle', fill: '#f472b6' })}
  `;
  const missing = !numVal(values.maximumUnsupportedSpan) || !numVal(values.outsideDiameter);
  return wrapSchematicFigure('Flow-Induced Turbulence (EI AVIFF T2.6)', 'Unsupported span between two supports and the flow through it', body, { isPlaceholder: missing, statusText });
}

// AIV (EI AVIFF T2.6): a source valve, the run to the first discontinuity and the branch fitting there.
// Used by the D.2.3 validation record; labels come from the benchmark tables.
export function renderAivSourceToFittingSvg({ source = '?', flow = '?', pressure = '?', distance = '?', main = '?', branch = '?', fitting = '?' } = {}) {
  const body = `
    <polygon points="70,140 110,160 70,180" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
    <polygon points="150,140 110,160 150,180" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
    <rect x="150" y="146" width="330" height="28" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
    <rect x="364" y="96" width="18" height="50" fill="#1e293b" stroke="#f59e0b" stroke-width="2"/>
    <line x1="170" y1="160" x2="460" y2="160" stroke="#34d399" stroke-width="2.4" marker-end="url(#arr-cyan)"/>
    ${svgDimLine(150, 206, 373, 206, `Distance to fitting = ${distance}`, { ly: 232 })}
    ${svgText(110, 128, source, { anchor: 'start', fill: '#e2e8f0' })}
    ${svgText(270, 268, `W = ${flow} | P1 = ${pressure}`, { anchor: 'middle', fill: '#34d399' })}
    ${svgText(392, 90, `${fitting} ${branch} on ${main}`, { anchor: 'end', fill: '#fbbf24' })}
    ${svgText(270, 40, 'Acoustic energy from the valve reaches the first discontinuity', { anchor: 'middle', fill: '#f472b6' })}
  `;
  return wrapSchematicFigure('Acoustic-Induced Vibration (EI AVIFF T2.6)', 'Source valve, run length and first discontinuity', body, {});
}
