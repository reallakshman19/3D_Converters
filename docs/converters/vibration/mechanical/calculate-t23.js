// EI AVIFF 2nd Edition Module T2.3 Mechanical Excitation (Table T2-3 and T2.3.1, printed page 54, PDF page 62).
// The LOF values are read from the controlled table in t23-method.js, so the facility tab and this calc share one
// set of numbers. Nothing has a default. Unlike the facility tab, this calc also covers the two other rules on the
// page: the reduction to 0.4 after a dynamic analysis, and the LOF taken from a line on shared supports.
import {
  MECHANICAL_T23_DIRECT_BASELINE_ROWS, MECHANICAL_T23_DYNAMIC_REDUCTION_RULE, MECHANICAL_T23_SHARED_SUPPORT_RULE,
} from './t23-method.js';

export const T23_SOURCE = 'EI AVIFF 2nd Ed. Table T2-3, printed p. 54';
// EI prints one row for diesel and gas engines, but its reduction sentence names diesel engines only.
const MACHINE_ROWS = Object.freeze({
  RECIPROCATING_OR_PD_COMPRESSOR_OR_PUMP: 'RECIP_PD_COMPRESSOR_OR_PUMP',
  DIESEL_ENGINE: 'DIESEL_OR_GAS_ENGINE_DRIVE',
  GAS_ENGINE: 'DIESEL_OR_GAS_ENGINE_DRIVE',
  SCREW_COMPRESSOR_OR_PUMP: 'SCREW_COMPRESSOR_OR_PUMP',
  CENTRIFUGAL_PUMP: 'CENTRIFUGAL_PUMP',
  ELECTRIC_MOTOR_ALTERNATOR_15KW_OR_MORE: 'ELECTRIC_MOTOR_OR_ALTERNATOR_GE_15KW',
  ELECTRIC_MOTOR_ALTERNATOR_BELOW_15KW: 'ELECTRIC_MOTOR_OR_ALTERNATOR_LT_15KW',
  CENTRIFUGAL_COMPRESSOR: 'CENTRIFUGAL_COMPRESSOR',
  GAS_TURBINE: 'GAS_TURBINE',
  FAN: 'FAN_OR_BLOWER',
});
const REDUCIBLE = Object.freeze(['RECIPROCATING_OR_PD_COMPRESSOR_OR_PUMP', 'DIESEL_ENGINE']);
const TABLE_LOF = new Map(MECHANICAL_T23_DIRECT_BASELINE_ROWS.map((row) => [row.sourceKey, row.baselineLof]));

export const T23_MACHINES = Object.freeze(Object.keys(MACHINE_ROWS));
export const T23_MACHINE_FIELDS = Object.freeze(['machine1', 'machine2', 'machine3', 'machine4']);
export const T23_LOCATIONS = Object.freeze(['ATTACHED_TO_MACHINE', 'OFFSHORE_SAME_MODULE_OR_DECK', 'ONSHORE_NEAR_MACHINE', 'SHARED_SUPPORTS_ONLY']);
export const T23_DYNAMIC_ANALYSIS = Object.freeze(['NOT_DONE', 'DONE_NO_COINCIDENCE', 'DONE_COINCIDENCE_FOUND']);
const EXTENT = Object.freeze({
  ATTACHED_TO_MACHINE: 'EI T2.3.1 (i): pipework directly attached to the machine, such as its suction and discharge lines.',
  OFFSHORE_SAME_MODULE_OR_DECK: 'EI T2.3.1 (ii), offshore: pipework supported from the same module or deck as the machine, above or below.',
  ONSHORE_NEAR_MACHINE: 'EI T2.3.1 (ii), onshore: pipework within a radius of the machine equal to the maximum skid length.',
  SHARED_SUPPORTS_ONLY: 'EI T2.3.1 (iii): pipework sharing supports with a line that vibrates. EI says this can only practically be covered by a visual inspection.',
});

const blank = (v) => v === undefined || v === null || v === '';
const key = (v) => String(v ?? '').trim().toUpperCase();
const fail = (code, message, field) => Object.freeze({ ok: false, errors: [{ code, message, field }] });

function readMachines(input, location) {
  const machines = T23_MACHINE_FIELDS.filter((field) => !blank(input[field])).map((field) => ({ field, machine: key(input[field]) }));
  const unknown = machines.find((item) => !T23_MACHINES.includes(item.machine));
  if (unknown) return fail('T23_MACHINE_INVALID', `Choose the machine from EI Table T2-3: ${T23_MACHINES.join(', ')}.`, unknown.field);
  if (location === 'SHARED_SUPPORTS_ONLY' && machines.length) return fail('T23_MACHINE_NOT_USED', 'SHARED_SUPPORTS_ONLY takes the adjacent line LOF, not a machine. Clear the machine, or choose how the pipe is connected to it.', machines[0].field);
  if (location !== 'SHARED_SUPPORTS_ONLY' && !machines.length) return fail('T23_MACHINE_REQUIRED', 'Choose at least one machine.', 'machine1');
  return { ok: true, machines };
}

// Onshore, EI counts a machine as close within one maximum skid length. It calls this a rule of thumb.
function checkDistance(input, location) {
  if (location !== 'ONSHORE_NEAR_MACHINE') return { ok: true, distanceM: null, skidMaxLengthM: null };
  const read = {};
  for (const [field, label] of [['distanceToMachineM', 'Distance from the machine to the pipe'], ['skidMaxLengthM', 'Maximum skid length']]) {
    if (blank(input[field])) return fail('T23_DISTANCE_REQUIRED', `${label} is required for onshore pipework near a machine.`, field);
    read[field] = Number(input[field]);
    if (!(read[field] >= 0) || (field === 'skidMaxLengthM' && read[field] === 0)) return fail('T23_DISTANCE_INVALID', `${label} must be ${field === 'skidMaxLengthM' ? 'more than 0' : '0 or more'}.`, field);
  }
  if (read.distanceToMachineM > read.skidMaxLengthM) return fail('T23_NOT_CLOSE_OUTSIDE_APPLICABILITY', 'The pipe is further from the machine than the maximum skid length, so the EI T2.3.1 rule of thumb does not count it as close. No T2.3 LOF is given.', 'distanceToMachineM');
  return { ok: true, distanceM: read.distanceToMachineM, skidMaxLengthM: read.skidMaxLengthM };
}

function resolveReduction(input, machines) {
  const analysis = key(input.dynamicAnalysis);
  if (analysis && !T23_DYNAMIC_ANALYSIS.includes(analysis)) return fail('T23_ANALYSIS_INVALID', `Choose the dynamic analysis state: ${T23_DYNAMIC_ANALYSIS.join(', ')}.`, 'dynamicAnalysis');
  const reducible = machines.some((item) => REDUCIBLE.includes(item.machine));
  if (reducible && !analysis) return fail('T23_ANALYSIS_REQUIRED', 'Say whether a detailed dynamic analysis (EI TM-09) was done for the reciprocating, PD or diesel machine.', 'dynamicAnalysis');
  if (!reducible && analysis === 'DONE_NO_COINCIDENCE') return fail('T23_REDUCTION_NOT_COVERED', 'EI T2.3.2 allows the reduction to 0.4 only for reciprocating or PD pumps and compressors and for diesel engines. It does not name gas engines. None of those is selected.', 'dynamicAnalysis');
  return { ok: true, analysis: analysis || null, reduce: analysis === 'DONE_NO_COINCIDENCE' };
}

function machineItem({ machine }, reduce) {
  const tableLof = TABLE_LOF.get(MACHINE_ROWS[machine]);
  const reduced = reduce && REDUCIBLE.includes(machine);
  return { source: machine, tableLof, lof: reduced ? MECHANICAL_T23_DYNAMIC_REDUCTION_RULE.reducedLof : tableLof, reduced };
}

function adjacentItem(input, location) {
  if (blank(input.adjacentPipeworkLof)) {
    return location === 'SHARED_SUPPORTS_ONLY' ? fail('T23_ADJACENT_LOF_REQUIRED', 'Enter the LOF of the line that shares the supports.', 'adjacentPipeworkLof') : { ok: true, items: [] };
  }
  const lof = Number(input.adjacentPipeworkLof);
  const limit = MECHANICAL_T23_SHARED_SUPPORT_RULE.adjacentLofThreshold;
  if (!(lof >= 0)) return fail('T23_ADJACENT_LOF_INVALID', 'The adjacent line LOF must be a number of 0 or more.', 'adjacentPipeworkLof');
  if (lof < limit) return fail('T23_ADJACENT_LOF_OUTSIDE_APPLICABILITY', `EI Table T2-3 counts a line on shared supports only when its LOF is ${limit} or more. Leave this blank.`, 'adjacentPipeworkLof');
  return { ok: true, items: [{ source: 'ADJACENT_PIPEWORK_ON_SHARED_SUPPORTS', tableLof: lof, lof, reduced: false }] };
}

export function calculateT23MechanicalExcitation(input = {}) {
  const location = key(input.pipeLocation);
  if (!T23_LOCATIONS.includes(location)) return fail('T23_LOCATION_REQUIRED', `Choose where the pipe is: ${T23_LOCATIONS.join(', ')}.`, 'pipeLocation');
  const picked = readMachines(input, location);
  if (!picked.ok) return picked;
  const distance = checkDistance(input, location);
  if (!distance.ok) return distance;
  const reduction = resolveReduction(input, picked.machines);
  if (!reduction.ok) return reduction;
  const adjacent = adjacentItem(input, location);
  if (!adjacent.ok) return adjacent;
  const items = [...picked.machines.map((item) => machineItem(item, reduction.reduce)), ...adjacent.items].map((item) => Object.freeze(item));
  const governing = items.reduce((top, item) => (item.lof > top.lof ? item : top));
  return Object.freeze({
    ok: true, pipeLocation: location, extentOfExcitation: EXTENT[location], source: T23_SOURCE,
    distanceM: distance.distanceM, skidMaxLengthM: distance.skidMaxLengthM, dynamicAnalysis: reduction.analysis,
    items: Object.freeze(items), lof: governing.lof, governingSource: governing.source,
    lofBeforeReduction: Math.max(...items.map((item) => item.tableLof)), sbcAssessmentTriggered: governing.lof >= 0.3,
  });
}
