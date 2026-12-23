// Validation suite: bolt torque from thread and nut-face friction (BOLT.TORQUE.DETAILED_FRICTION).
// PUBLISHED: NUREG/CR-3853 Table 5, preload from torque in a 3/4-10 UNC bolt for seven friction cases, plus its
// frictionless value. HAND: an M10 case that checks each part of the torque.

import { LBF_N } from './units.js';

const IN_M = 0.0254;
const out = (key) => (result) => result.outputs[key];

// Pitch diameter 0.6850 in: NBS Handbook H28 (1969), 3/4-10 UNC. Nut face radius: mean of a 1-1/8 in hex nut
// across flats and the 3/4 in bolt, (1.125 + 0.75) / 4.
const UNC_3_4 = Object.freeze({
  preload: 10000 * LBF_N, nominalDiameter: 0.75 * IN_M, pitchDiameter: 0.685 * IN_M, lead: 0.1 * IN_M,
  threadHalfAngleDeg: 30, bearingFrictionRadius: 0.46875 * IN_M,
});
const M10 = Object.freeze({
  preload: 10000, nominalDiameter: 0.01, pitchDiameter: 0.009026, lead: 0.0015, threadHalfAngleDeg: 30,
  threadFrictionCoefficient: 0.15, bearingFrictionCoefficient: 0.12, bearingFrictionRadius: 0.007,
});

// [case, conditions, thread friction, nut-face friction, printed P / T in 1/in]
const TABLE_5 = Object.freeze([
  ['1', 'static, dry', 0.78, 0.78, 1.4],
  ['2', 'sliding, dry', 0.42, 0.42, 2.6],
  ['3', 'static, castor oil', 0.15, 0.15, 6.8],
  ['4', 'sliding, castor oil', 0.081, 0.081, 11.6],
  ['5', 'static, lard oil on threads, castor oil on nut', 0.11, 0.15, 7.7],
  ['6', 'static, lard oil', 0.11, 0.11, 9.0],
  ['7', 'static, stearic acid', 0.0052, 0.0052, 49.0],
  ['0', 'no friction (text below the table)', 0, 0, 62.8],
]);

function table5Case([number, conditions, thread, bearing, ratio]) {
  return {
    id: `PUB_NUREG_T5_CASE_${number}`, label: `NUREG/CR-3853 Table 5${number === '0' ? '' : ` case ${number}`}: 3/4-10 UNC, ${conditions}`, basis: 'PUBLISHED', source: 'nureg',
    note: number === '0' ? '' : 'The report does not print its two radii; see the scope notes for the ones used here.',
    request: { inputs: { ...UNC_3_4, threadFrictionCoefficient: thread, bearingFrictionCoefficient: bearing } },
    checks: [{
      label: 'Preload / torque', unit: '1/in', expected: ratio, tolerance: 0.05 / ratio, note: 'Printed to 0.1.',
      actual: (r) => UNC_3_4.preload / r.outputs.totalTorque * IN_M,
    }],
  };
}

function handCase() {
  const row = (label, expected, key) => ({ label, unit: 'N·m', expected, actual: out(key), tolerance: 1e-9 });
  return {
    id: 'HAND_M10_PARTS', label: 'M10 x 1.5 at 10 kN: each part of the torque', basis: 'HAND', source: 'hand',
    note: 'tan(helix) = 0.0015 / (pi x 0.009026) = 0.052899; thread friction on the flank = 0.15 / cos 30 = 0.173205.',
    request: { inputs: { ...M10 } },
    checks: [
      row('Torque that stretches the bolt F x lead / 2 pi', 2.3873241463784303, 'pitchTorque'),
      row('Thread torque', 10.29842719335916, 'threadTorque'),
      row('Friction under the nut 10,000 x 0.12 x 0.007', 8.4, 'bearingTorque'),
      row('Total torque', 18.69842719335916, 'totalTorque'),
      { label: 'Same as a nut factor K', unit: '', expected: 0.18698427193359157, actual: out('effectiveNutFactor'), tolerance: 1e-9 },
    ],
  };
}

const without = (key) => Object.fromEntries(Object.entries(M10).filter(([name]) => name !== key));
const refusal = (id, label, inputs, code) => ({ id, label, basis: 'REFUSAL', source: 'hand', expectFailure: { code }, request: { inputs } });

function refusalCases() {
  return [
    refusal('REFUSE_NO_THREAD_FRICTION', 'Refusal: thread friction left blank (no default)', without('threadFrictionCoefficient'), 'INPUT_REQUIRED'),
    refusal('REFUSE_NO_BEARING_FRICTION', 'Refusal: nut-face friction left blank (no default)', without('bearingFrictionCoefficient'), 'INPUT_REQUIRED'),
    refusal('REFUSE_THREAD_LOCKS', 'Refusal: friction and slope so high that the thread locks', { ...M10, lead: 0.05, threadFrictionCoefficient: 1 }, 'CALCULATION_FAILED'),
  ];
}

export const BOLT_DETAILED_FRICTION_VALIDATION_SUITE = Object.freeze({
  calculationId: 'BOLT.TORQUE.DETAILED_FRICTION',
  title: 'Bolt torque from thread and nut-face friction',
  summary: 'All seven friction cases of NUREG/CR-3853 Table 5 and its frictionless value, a hand case that checks each part of the torque, and refusals for blank friction values.',
  fixtures: Object.freeze({}),
  sources: Object.freeze([
    { id: 'nureg', label: 'Yahr, Preloading of Bolted Connections in Nuclear Reactor Component Supports, NUREG/CR-3853, ORNL-6093 (1984), Table 5 and pages 31-33', detail: 'https://www.osti.gov/servlets/purl/6278683. Equation (24), after Bickford and Motosh.' },
    { id: 'hand', label: 'Hand calculation', detail: 'T = F d2/2 (tan a + u/cos b) / (1 - tan a u/cos b) + F un rn.' },
  ]),
  scope: Object.freeze({
    covered: ['Thread torque with helix and flank angle', 'Friction under the nut', 'Equal and unequal friction values from 0 to 0.78', 'Equivalent nut factor K'],
    outOfScope: [
      'The report does not print the radii behind Table 5. Used here: half of the 0.6850 in pitch diameter, and 0.46875 in at the nut face (1-1/8 in hex nut, 3/4 in bolt).',
      'The report\'s equation leaves out the small term 1 - tan a u/cos b that the app keeps. The term changes the total by up to 2 % here (case 1). With these radii the report\'s own equation gives 6.87 for case 3, printed 6.8; the app gives 6.84.',
      'Friction values: they are typed in. Preload scatter, relaxation and lock-nut torque are not modelled.',
    ],
  }),
  toleranceNote: 'Table 5: half of the last printed digit (0.05), which is 3.6 % for case 1 and 0.1 % for case 7. Hand case: 1e-9.',
  buildCases: () => [...TABLE_5.map(table5Case), handCase(), ...refusalCases()],
});
