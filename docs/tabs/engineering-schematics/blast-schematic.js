import { fmtDim, svgText, wrapSchematicFigure } from './svg-primitives.js';
import { calculateBlastLoad } from '../../converters/hazard/blast/index.js';

// Blast load on a pipe: the blast front, drag and overpressure arrows, and the equivalent wind load CAESAR takes.
// Only rect, line, polygon, polyline and text, so the printed record can draw it too.

const PIPE = '#38bdf8';
const DRAG = '#f59e0b';
const OVER = '#f472b6';

function arrows(y0, count, color, label) {
  const lines = Array.from({ length: count }, (_, k) => {
    const y = y0 + k * 22;
    return `<line x1="70" y1="${y}" x2="200" y2="${y}" stroke="${color}" stroke-width="3" marker-end="url(#arr-${color === DRAG ? 'amber' : 'pink'})"/>`;
  }).join('');
  return `${lines}${svgText(70, y0 - 12, label, { fill: color })}`;
}

// With no result yet (or in a printed record), compute the load straight from the inputs when they are complete.
function loadFor(values, result) {
  if (result?.ok) return result.outputs;
  const r = calculateBlastLoad(values);
  return r.ok ? r : null;
}

export function renderBlastSvg(values = {}, units = {}, result = null) {
  const res = loadFor(values, result);
  const regime = String(values.regime || '').toUpperCase();
  const withOver = regime === 'OVERPRESSURE_AND_DRAG' && res?.activeBranch !== 'OD_LT_300MM';
  const od = fmtDim(values.pipeOutsideDiameterMm, 'mm');
  const body = `<polyline points="40,60 52,110 40,160 52,210 40,260" fill="none" stroke="#94a3b8" stroke-width="2"/>
    ${svgText(30, 285, 'blast front', { fill: '#94a3b8' })}
    ${arrows(withOver ? 80 : 110, 3, DRAG, 'drag')}
    ${withOver ? arrows(190, 2, OVER, 'overpressure (OD 300 mm or more)') : ''}
    <rect x="240" y="120" width="70" height="70" fill="#1e293b" stroke="${PIPE}" stroke-width="2"/>
    ${svgText(275, 210, `OD ${od}`, { anchor: 'middle', fill: PIPE })}
    <line x1="340" y1="155" x2="440" y2="155" stroke="${DRAG}" stroke-width="4" marker-end="url(#arr-amber)"/>
    ${svgText(390, 140, 'CAESAR wind load', { anchor: 'middle', fill: DRAG })}
    ${svgText(390, 185, res ? `Cw ${res.windShapeFactorCw.toFixed(3)}` : 'Cw = Cd P / Pref', { anchor: 'middle', fill: '#e2e8f0' })}
    ${svgText(390, 210, res ? `P ${res.equivalentPressureKpa.toFixed(2)} kPa` : 'P = (drag [+ over]) x FDLF', { anchor: 'middle', fill: '#e2e8f0' })}`;
  return wrapSchematicFigure('Blast load on piping', 'Drag (and overpressure for OD 300 mm or more) turned into a CAESAR wind shape factor',
    body, { isPlaceholder: !res, statusText: res ? `Cw ${res.windShapeFactorCw.toFixed(2)}` : '' });
}
