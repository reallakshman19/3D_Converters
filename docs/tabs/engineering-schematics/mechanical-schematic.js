import { fmtDim, numVal, svgText, wrapSchematicFigure } from './svg-primitives.js';
import { T23_MACHINE_FIELDS, calculateT23MechanicalExcitation } from '../../converters/vibration/mechanical/calculate-t23.js';
import { convertEngineeringUnit } from '../../converters/engineering-calculations/units.js';

// Mechanical excitation (EI AVIFF T2.3): the machine set and how the pipe is connected to it, over one LOF bar per
// source. The bars are to scale up to LOF 1; the machines are only numbered boxes.
// Only rect, line, polyline, circle, polygon and text, so the printed record can draw it too.

const PIPE = '#38bdf8';
const MACHINE = '#f59e0b';
const DIM = '#94a3b8';
const PLAIN = '#64748b';
const GOVERNS = '#f472b6';
const BAR_X = 232;
const BAR_W = 230;
const LENGTHS = ['distanceToMachineM', 'skidMaxLengthM'];
const SHORT = Object.freeze({
  RECIPROCATING_OR_PD_COMPRESSOR_OR_PUMP: 'reciprocating or PD',
  DIESEL_ENGINE: 'diesel engine',
  GAS_ENGINE: 'gas engine',
  SCREW_COMPRESSOR_OR_PUMP: 'screw machine',
  CENTRIFUGAL_PUMP: 'centrifugal pump',
  ELECTRIC_MOTOR_ALTERNATOR_15KW_OR_MORE: 'motor 15 kW or more',
  ELECTRIC_MOTOR_ALTERNATOR_BELOW_15KW: 'motor below 15 kW',
  CENTRIFUGAL_COMPRESSOR: 'centrifugal compressor',
  GAS_TURBINE: 'gas turbine',
  FAN: 'fan',
  ADJACENT_PIPEWORK_ON_SHARED_SUPPORTS: 'line on shared supports',
});

function resultFor(values, units) {
  try {
    const canonical = { ...values };
    for (const key of LENGTHS) if (numVal(values[key]) !== null) canonical[key] = convertEngineeringUnit(values[key], 'length', units[key] || 'm', 'm');
    const res = calculateT23MechanicalExcitation(canonical);
    return res.ok ? res : null;
  } catch {
    return null;
  }
}

// Numbered boxes on one skid, joined by the shaft. Before a machine is chosen, one empty box shows the place.
function machineSet(values, x, y) {
  const count = Math.max(1, T23_MACHINE_FIELDS.filter((field) => values[field]).length);
  const boxes = Array.from({ length: count }, (_, k) => {
    const left = x + 8 + k * 46;
    return `<rect x="${left}" y="${y - 40}" width="36" height="34" rx="4" fill="#1e293b" stroke="${MACHINE}" stroke-width="2"/>
      ${svgText(left + 18, y - 18, String(k + 1), { anchor: 'middle', fill: MACHINE })}`;
  }).join('');
  const width = count * 46 + 6;
  return { width, svg: `<line x1="${x + 26}" y1="${y - 23}" x2="${x + width - 24}" y2="${y - 23}" stroke="${MACHINE}" stroke-width="2"/>${boxes}
    <rect x="${x}" y="${y - 6}" width="${width}" height="8" fill="${DIM}"/>` };
}

const pipeRun = (points) => `<polyline points="${points}" fill="none" stroke="${PIPE}" stroke-width="7"/>`;
const ground = (y, x1 = 40, x2 = 500) => `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${DIM}" stroke-width="2"/>`;
const pipeEnd = (x, y) => `<circle cx="${x}" cy="${y}" r="9" fill="#1e293b" stroke="${PIPE}" stroke-width="3"/>`;
const post = (x, y1, y2) => `<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke="${DIM}" stroke-width="3"/>`;

function attached(values) {
  const set = machineSet(values, 80, 132);
  const x = 80 + set.width;
  return `${ground(136)}${pipeRun(`${x - 24},92 ${x - 24},62 490,62`)}${set.svg}${post(430, 66, 136)}
    ${svgText(484, 48, 'pipe attached to the machine', { anchor: 'end', fill: PIPE })}`;
}

function offshore(values) {
  const set = machineSet(values, 90, 102);
  return `<rect x="40" y="104" width="460" height="8" fill="${DIM}"/>${set.svg}
    ${post(370, 112, 128)}${pipeEnd(370, 138)}${svgText(388, 143, 'below the deck', { fill: PIPE })}
    ${post(430, 80, 104)}${pipeEnd(430, 71)}${svgText(430, 50, 'above the deck', { anchor: 'middle', fill: PIPE })}
    ${svgText(52, 132, 'same module or deck', { fill: DIM })}`;
}

function onshore(values, units) {
  const set = machineSet(values, 60, 132);
  const x = 60 + set.width;
  return `${ground(136)}${set.svg}${post(450, 96, 136)}${pipeEnd(450, 87)}
    <line x1="${x + 6}" y1="87" x2="436" y2="87" stroke="${DIM}" stroke-width="1.5" marker-start="url(#arr-dim)" marker-end="url(#arr-dim)"/>
    ${svgText(Math.max((x + 436) / 2, 300), 74, `${fmtDim(values.distanceToMachineM, units.distanceToMachineM || 'm')} away`, { anchor: 'middle' })}
    ${svgText(484, 48, `close = within one skid length, ${fmtDim(values.skidMaxLengthM, units.skidMaxLengthM || 'm')}`, { anchor: 'end', fill: DIM })}`;
}

function sharedSupports(values) {
  return `${ground(136)}${post(150, 92, 136)}${post(390, 92, 136)}<rect x="110" y="84" width="320" height="8" fill="${DIM}"/>
    ${pipeEnd(200, 74)}${pipeEnd(340, 74)}
    ${svgText(200, 54, 'this line', { anchor: 'middle', fill: PIPE })}
    ${svgText(340, 54, `vibrating line, LOF ${fmtDim(values.adjacentPipeworkLof)}`, { anchor: 'middle', fill: GOVERNS })}`;
}

const PICTURES = Object.freeze({
  ATTACHED_TO_MACHINE: attached, OFFSHORE_SAME_MODULE_OR_DECK: offshore, ONSHORE_NEAR_MACHINE: onshore, SHARED_SUPPORTS_ONLY: sharedSupports,
});

const scaleX = (lof) => Number((BAR_X + BAR_W * Math.min(1, lof)).toFixed(1));

function bar(item, k, governs) {
  const y = 178 + k * 22;
  const color = governs ? GOVERNS : PLAIN;
  const was = item.reduced ? `<rect x="${BAR_X}" y="${y}" width="${scaleX(item.tableLof) - BAR_X}" height="14" fill="none" stroke="${DIM}" stroke-width="1.2" stroke-dasharray="4 3"/>` : '';
  const name = item.source.startsWith('ADJACENT') ? SHORT[item.source] : `${k + 1}  ${SHORT[item.source]}`;
  return `${svgText(40, y + 12, name, { fill: governs ? '#e2e8f0' : DIM })}${was}
    <rect x="${BAR_X}" y="${y}" width="${scaleX(item.lof) - BAR_X}" height="14" fill="${color}"/>
    ${svgText(500, y + 12, fmtDim(item.lof), { anchor: 'end', fill: governs ? GOVERNS : DIM })}`;
}

function lofBars(res) {
  const bottom = 178 + res.items.length * 22;
  const trigger = scaleX(0.3);
  return `${svgText(40, 166, 'LOF by source', { fill: DIM })}${res.items.map((item, k) => bar(item, k, item.source === res.governingSource)).join('')}
    <line x1="${trigger}" y1="172" x2="${trigger}" y2="${bottom}" stroke="#e2e8f0" stroke-width="1.2" stroke-dasharray="3 3"/>
    ${svgText(trigger, 166, '0.3: check the SBCs', { anchor: 'middle', fill: DIM })}`;
}

function genericRule() {
  return `${svgText(270, 192, 'LOF by machine type, 0.2 to 0.9 (EI Table T2-3)', { anchor: 'middle', fill: MACHINE })}
    ${svgText(270, 220, 'with several sources, the highest LOF governs', { anchor: 'middle' })}
    ${svgText(270, 248, 'a line on shared supports counts from LOF 0.5', { anchor: 'middle', fill: DIM })}`;
}

export function renderMechanicalSvg(values = {}, units = {}) {
  const res = resultFor(values, units);
  const picture = PICTURES[String(values.pipeLocation ?? '').toUpperCase()] ?? attached;
  return wrapSchematicFigure('Mechanical Excitation (EI AVIFF T2.3)', 'How the pipe is connected to the machine, and the LOF of each source', `${picture(values, units)}${res ? lofBars(res) : genericRule()}`, {
    isPlaceholder: !res, statusText: res ? `LOF ${fmtDim(res.lof)}, ${SHORT[res.governingSource]}` : '',
  });
}
