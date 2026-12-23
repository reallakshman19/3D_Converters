import { fmtDim, svgDimLine, svgText, wrapSchematicFigure } from './svg-primitives.js';

// Small-bore connections (EI AVIFF T3): one drawing per SBC type, with the lengths the method reads.
// Only rect, line, polygon, polyline and text, so the printed validation record can draw it too.

const PIPE = '#38bdf8';
const SBC = '#34d399';
const MASS = '#f59e0b';

function mainPipe(x1, x2, y = 222) {
  return `<rect x="${x1}" y="${y}" width="${x2 - x1}" height="30" fill="#1e293b" stroke="${PIPE}" stroke-width="2"/>`;
}

function valve(x, y, vertical = true) {
  if (vertical) {
    return `<polygon points="${x - 11},${y - 14} ${x + 11},${y - 14} ${x - 11},${y + 14} ${x + 11},${y + 14}" fill="#1e293b" stroke="${MASS}" stroke-width="2"/>`;
  }
  return `<polygon points="${x - 14},${y - 11} ${x - 14},${y + 11} ${x + 14},${y - 11} ${x + 14},${y + 11}" fill="#1e293b" stroke="${MASS}" stroke-width="2"/>`;
}

function deckSupport(x, y) {
  return `<polygon points="${x - 10},${y + 22} ${x + 10},${y + 22} ${x},${y + 4}" fill="#1e293b" stroke="#94a3b8" stroke-width="1.5"/>
    <line x1="${x - 16}" y1="${y + 24}" x2="${x + 16}" y2="${y + 24}" stroke="#94a3b8" stroke-width="2"/>`;
}

const line = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${SBC}" stroke-width="3"/>`;
const len = (values, units, key) => fmtDim(values[key], units[key] || 'mm');

function type1(values, units) {
  return `${mainPipe(60, 480)}${line(250, 222, 250, 96)}${valve(250, 110)}
    ${svgDimLine(292, 222, 292, 96, `L = ${len(values, units, 'branchLengthMm')}`, { lx: 300, ly: 164, anchor: 'start' })}
    ${svgText(250, 82, 'Cantilever, free end at the last valve', { anchor: 'middle', fill: MASS })}`;
}

function type2(values, units) {
  return `${mainPipe(60, 480)}${line(140, 222, 140, 110)}${line(140, 110, 400, 110)}${line(400, 110, 400, 222)}${valve(270, 110, false)}
    ${svgDimLine(140, 84, 270, 84, `A = ${len(values, units, 'legALengthMm')}`, { ly: 72 })}
    ${svgDimLine(270, 84, 400, 84, `B = ${len(values, units, 'legBLengthMm')}`, { ly: 72 })}
    ${svgText(270, 160, 'Split at mid span into two Type 1 (C.1.11)', { anchor: 'middle', fill: MASS })}`;
}

function type3(values, units) {
  const mass = values.firstSpanHasUnsupportedMass === true ? valve(120, 150) : '';
  return `${mainPipe(40, 200)}${line(120, 222, 120, 100)}${line(120, 100, 500, 100)}${mass}
    ${deckSupport(250, 100)}${deckSupport(420, 100)}${valve(335, 100, false)}
    ${svgDimLine(120, 70, 250, 70, `First span ${len(values, units, 'firstSpanLengthMm')}`, { ly: 58 })}
    ${svgDimLine(250, 70, 420, 70, `Later span ${len(values, units, 'subsequentMassSpanMm')}`, { ly: 58 })}
    ${svgText(335, 160, 'Supports to deck or steelwork', { anchor: 'middle', fill: '#94a3b8' })}`;
}

function type4(values, units) {
  return `${mainPipe(40, 200)}${mainPipe(340, 500, 150)}${line(120, 222, 120, 100)}${line(120, 100, 420, 100)}${line(420, 100, 420, 150)}
    ${valve(200, 100, false)}
    ${svgDimLine(120, 70, 270, 70, `H = ${len(values, units, 'legHLengthMm')}`, { ly: 58 })}
    ${svgDimLine(270, 70, 420, 70, `I = ${len(values, units, 'legILengthMm')}`, { ly: 58 })}
    ${svgText(120, 276, 'Main line 1', { anchor: 'middle', fill: PIPE })}${svgText(420, 204, 'Main line 2', { anchor: 'middle', fill: PIPE })}`;
}

const DRAW = Object.freeze({ TYPE_1: type1, TYPE_2: type2, TYPE_3: type3, TYPE_4: type4 });
const TITLE = Object.freeze({
  TYPE_1: 'Type 1, cantilever', TYPE_2: 'Type 2, in and out of the same main line',
  TYPE_3: 'Type 3, with intermediate supports', TYPE_4: 'Type 4, between two main lines',
});

export function renderSbcSvg(values = {}, units = {}, result = null) {
  const type = String(values.sbcType || '').toUpperCase();
  const draw = DRAW[type] ?? type1;
  const lof = result?.outputs?.sbcLof;
  const size = values.sbcMinDiameterIn ? `${values.sbcMinDiameterIn}" SBC` : '? SBC';
  const body = `${draw(values, units)}
    ${svgText(470, 290, `${size} on Sch ${values.parentSchedule || '?'} main line`, { anchor: 'end', fill: '#e2e8f0' })}`;
  const statusText = Number.isFinite(lof) ? `SBC LOF ${lof.toFixed(2)}` : '';
  return wrapSchematicFigure(`Small-Bore Connection (EI AVIFF T3): ${TITLE[type] ?? 'pick a type'}`,
    'The connection, its valves or flanges and the lengths EI T3 reads', body, { isPlaceholder: !DRAW[type], statusText });
}
