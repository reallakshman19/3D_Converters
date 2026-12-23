// Validation suite: tension plus twist in a bolt while it is tightened (BOLT.STRENGTH.INSTALLATION_AXIAL_TORSION).
// PUBLISHED: a course example of a solid round bar under axial load and torque, which is the same section model.
// No published bolt example with a printed combined stress was found; the bolt case is HAND, from ORNL/Sub/2913-3.

import { LBF_N, PSI_PA } from './units.js';

const IN_M = 0.0254;
const IN_LBF = LBF_N * IN_M;
const psi = (label, expected, key, tolerance, note = '') => ({ label, unit: 'psi', expected, actual: (r) => r.outputs[key] / PSI_PA, tolerance, note });
const outcome = (label, expected) => ({ label, unit: '', expected, actual: (r) => r.assessment.outcome });
const roundArea = (diameterIn) => Math.PI * diameterIn ** 2 / 4;

// 3 in bar, 35,000 lbf and 1,000 ft-lbf. The course has no strength check; 36,000 psi is a test value.
const BAR = Object.freeze({
  preload: 35000 * LBF_N, tensileStressArea: roundArea(3) * IN_M ** 2, threadTorque: 12000 * IN_LBF,
  stressSectionDiameter: 3 * IN_M, referenceStress: 36000 * PSI_PA,
});

// ORNL/Sub/2913-3: 8 in class 900 joint, d = 1.375 in, bolt stress 40,000 psi, k = 0.2, half the torque in the bolt, 3 Sm = 105,000 psi.
const B165_BOLT = Object.freeze({
  preload: 40000 * roundArea(1.375) * LBF_N, tensileStressArea: roundArea(1.375) * IN_M ** 2,
  threadTorque: 0.5 * 0.2 * 1.375 * 40000 * roundArea(1.375) * IN_LBF, stressSectionDiameter: 1.375 * IN_M, referenceStress: 105000 * PSI_PA,
});

function publishedCase() {
  return {
    id: 'PUB_ROUND_BAR', label: 'Course example: 3 in round bar, 35,000 lbf and 1,000 ft-lbf', basis: 'PUBLISHED', source: 'suncam',
    note: 'A plain bar, not a bolt: it checks the two stresses and how they combine.',
    request: { inputs: { ...BAR } },
    checks: [
      psi('Axial stress', 4951.5, 'axialStress', 0.05 / 4951.5, 'Printed to 0.1 psi.'),
      psi('Twist shear stress', 2263.5, 'torsionalShearStress', 0.05 / 2263.5, 'Printed to 0.1 psi.'),
      psi('Combined stress', 6315.66, 'vonMisesStress', 0.1 / 6315.66, 'Not printed: worked from the printed Mohr\'s circle, sqrt(C2 + 3 R2) with C = 2475.75 and R = 3354.51 psi.'),
    ],
  };
}

const hand = (id, label, inputs, checks, note) => ({ id, label, basis: 'HAND', source: 'ornl', note, request: { inputs }, checks });

function handCases() {
  return [
    hand('HAND_B165_BOLT', '1-3/8 in bolt at 40,000 psi, torque from K = 0.2', { ...B165_BOLT }, [
      psi('Axial stress', 40000, 'axialStress', 1e-9),
      psi('Twist shear stress 2 k S', 16000, 'torsionalShearStress', 1e-9, 'Equation (20).'),
      psi('Combined stress 40,000 x sqrt(1.48)', 48662.10024238575, 'vonMisesStress', 1e-9),
      { label: 'Share of 105,000 psi', unit: '', expected: 0.46344857373700715, actual: (r) => r.outputs.utilization, tolerance: 1e-9 },
      outcome('Check against 105,000 psi', 'PASS'),
    ], 'The report gives the shear formula and combines it as a stress intensity; the app uses von Mises.'),
    hand('HAND_TWIST_GOVERNS', 'Same bolt against 45,000 psi: tension alone passes, with twist it fails', { ...B165_BOLT, referenceStress: 45000 * PSI_PA }, [
      outcome('Check against 45,000 psi', 'FAIL'),
    ]),
    hand('HAND_NO_TWIST', 'Same bolt pulled by a tensioner: no thread torque', { ...B165_BOLT, threadTorque: 0 }, [
      psi('Combined stress equals axial stress', 40000, 'vonMisesStress', 1e-9),
    ]),
  ];
}

const without = (key) => Object.fromEntries(Object.entries(B165_BOLT).filter(([name]) => name !== key));
const refusal = (id, label, inputs, code) => ({ id, label, basis: 'REFUSAL', source: 'ornl', expectFailure: { code }, request: { inputs } });

function refusalCases() {
  return [
    refusal('REFUSE_NO_TORQUE', 'Refusal: thread torque left blank (no silent zero)', without('threadTorque'), 'INPUT_REQUIRED'),
    refusal('REFUSE_NO_REFERENCE', 'Refusal: reference stress left blank (no default)', without('referenceStress'), 'INPUT_REQUIRED'),
  ];
}

export const BOLT_INSTALLATION_STRENGTH_VALIDATION_SUITE = Object.freeze({
  calculationId: 'BOLT.STRENGTH.INSTALLATION_AXIAL_TORSION',
  title: 'Bolt tension and twist while tightening',
  summary: 'A published round-bar example of axial load with torque, hand cases for a 1-3/8 in flange bolt using an ORNL shear formula, and refusals for blank inputs.',
  fixtures: Object.freeze({}),
  sources: Object.freeze([
    { id: 'suncam', label: 'Doane, Combined Stress and Mohr\'s Circle, SunCam course 307 (2018), section 4.1, pages 33-36', detail: 'https://s3.amazonaws.com/suncam/docs/307.pdf' },
    { id: 'ornl', label: 'Rodabaugh and Moore, Evaluation of the Bolting and Flanges of ANSI B16.5 Flanged Joints, ORNL/Sub/2913-3 (1976), pages 32-35', detail: 'https://www.osti.gov/servlets/purl/7246900. Equations (19) and (20).' },
  ]),
  scope: Object.freeze({
    covered: ['Axial stress', 'Twist shear on a solid round section', 'Von Mises combination', 'Check against the entered reference stress, pass and fail'],
    outOfScope: [
      'No published bolt example with a printed combined stress was found: the published case is a plain bar, and the bolt cases are hand checked.',
      'Which stress area, section diameter and reference stress to use: they are typed in.',
      'Bending, thread-root stress peaks, and twist left after tightening.',
    ],
  }),
  toleranceNote: 'Printed stresses: half of the last printed digit (0.05 psi). Combined stress from the rounded circle values: 0.1 psi. Hand cases: 1e-9.',
  buildCases: () => [publishedCase(), ...handCases(), ...refusalCases()],
});
