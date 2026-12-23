// Validation suite: bolt preload and short-form torque T = K F d (BOLT.PRELOAD_TORQUE.SHORT_FORM).
// PUBLISHED: Sandia's bolted-joint guideline example (the Shigley 5/8-11 cap screw) and the torque-to-preload ratio
// in NUREG/CR-3853. HAND: the torque range over a published nut-factor scatter band.

import { LBF_N, PSI_PA } from './units.js';

const IN_M = 0.0254;
const IN_LBF = LBF_N * IN_M;
const out = (key) => (result) => result.outputs[key];
const inLbf = (label, expected, key, tolerance, note = '') => ({ label, unit: 'in-lbf', expected, actual: (r) => out(key)(r) / IN_LBF, tolerance, note });

// SAND2008-0371 Appendix C: 5/8-11, At = 0.226 in2, yield 100,000 psi, K = 0.2, preload 14,400 lbf.
const SANDIA = Object.freeze({
  tensileStressArea: 0.226 * IN_M ** 2, referenceStress: 100000 * PSI_PA, preloadFraction: 14400 / (0.226 * 100000),
  nominalDiameter: 0.625 * IN_M, nutFactorMin: 0.2, nutFactor: 0.2, nutFactorMax: 0.2,
});
const UNC_3_4 = Object.freeze({ ...SANDIA, tensileStressArea: 0.334 * IN_M ** 2, preloadFraction: 0.5, nominalDiameter: 0.75 * IN_M });

function publishedCases() {
  return [{
    id: 'PUB_SANDIA_5_8', label: 'Sandia guideline example: 5/8-11 cap screw, 14,400 lbf preload', basis: 'PUBLISHED', source: 'sandia',
    note: 'The preload share is the printed 14,400 lbf over 0.226 in2 x 100,000 psi.',
    request: { inputs: { ...SANDIA } },
    checks: [
      inLbf('Torque for the preload', 1800, 'torqueNominal', 1e-9),
      { label: 'Preload', unit: 'lbf', expected: 14400, actual: (r) => r.outputs.targetPreload / LBF_N, tolerance: 1e-9 },
    ],
  }, {
    id: 'PUB_NUREG_3_4_RATIO', label: 'NUREG/CR-3853: preload is about 6.7 T for a plain 3/4-10 bolt', basis: 'PUBLISHED', source: 'nureg',
    note: 'The report quotes the ratio from assembly torque recommendations and does not print K. K = 0.2 is the as-received steel value in the Sandia guideline.',
    request: { inputs: { ...UNC_3_4 } },
    checks: [{ label: 'Preload / torque', unit: '1/in', expected: 6.7, actual: (r) => r.outputs.targetPreload / r.outputs.torqueNominal * IN_M, tolerance: 0.05 / 6.7, note: 'Printed to 0.1.' }],
  }];
}

function handCase() {
  return {
    id: 'HAND_K_RANGE', label: 'Same 5/8-11 screw over the as-received nut factor range 0.158 to 0.267', basis: 'HAND', source: 'sandia',
    note: 'F d = 14,400 x 0.625 = 9,000 in-lbf, times each K from the guideline\'s Table 4.',
    request: { inputs: { ...SANDIA, nutFactorMin: 0.158, nutFactor: 0.2, nutFactorMax: 0.267 } },
    checks: [
      inLbf('Lowest torque 0.158 x 9,000', 1422, 'torqueMin', 1e-9),
      inLbf('Nominal torque 0.200 x 9,000', 1800, 'torqueNominal', 1e-9),
      inLbf('Highest torque 0.267 x 9,000', 2403, 'torqueMax', 1e-9),
      { label: 'Bolt stress 14,400 / 0.226', unit: 'psi', expected: 63716.814159292, actual: (r) => r.outputs.tensileStress / PSI_PA, tolerance: 1e-9 },
      { label: 'Share of the reference stress', unit: '', expected: 0.63716814159292, actual: out('utilization'), tolerance: 1e-9 },
    ],
  };
}

const without = (key) => Object.fromEntries(Object.entries(SANDIA).filter(([name]) => name !== key));
const refusal = (id, label, inputs, code) => ({ id, label, basis: 'REFUSAL', source: 'sandia', expectFailure: { code }, request: { inputs } });

function refusalCases() {
  return [
    refusal('REFUSE_NO_K', 'Refusal: nut factor K left blank (no default)', without('nutFactor'), 'INPUT_REQUIRED'),
    refusal('REFUSE_NO_FRACTION', 'Refusal: preload share left blank (no default)', without('preloadFraction'), 'INPUT_REQUIRED'),
    refusal('REFUSE_K_ORDER', 'Refusal: lowest K above the nominal K', { ...SANDIA, nutFactorMin: 0.3 }, 'CALCULATION_FAILED'),
  ];
}

export const BOLT_SHORT_FORM_VALIDATION_SUITE = Object.freeze({
  calculationId: 'BOLT.PRELOAD_TORQUE.SHORT_FORM',
  title: 'Bolt preload and short-form torque',
  summary: 'A worked example from Sandia\'s bolted-joint guideline, a published torque-to-preload ratio, a hand case over a nut-factor range, and refusals for blank factors.',
  fixtures: Object.freeze({}),
  sources: Object.freeze([
    { id: 'sandia', label: 'Brown et al., Guideline for Bolted Joint Design and Analysis: Version 1.0, SAND2008-0371 (2008), Table 4 and Appendix C', detail: 'https://www.osti.gov/servlets/purl/929124. T = K d P, equation (1).' },
    { id: 'nureg', label: 'Yahr, Preloading of Bolted Connections in Nuclear Reactor Component Supports, NUREG/CR-3853, ORNL-6093 (1984), page 33', detail: 'https://www.osti.gov/servlets/purl/6278683' },
  ]),
  scope: Object.freeze({
    covered: ['Preload from area, reference stress and share', 'Torque at the lowest, nominal and highest K', 'Bolt stress and its share of the reference stress'],
    outOfScope: [
      'Nut factors: they are typed in. Published values scatter widely (0.158 to 0.267 for as-received steel), and so does the real preload.',
      'Twist stress from tightening; see BOLT.STRENGTH.INSTALLATION_AXIAL_TORSION.',
      'Whether the reference stress is a Code allowable.',
    ],
  }),
  toleranceNote: 'Worked example and hand case: 1e-9. Ratio printed as 6.7: half of its last printed digit.',
  buildCases: () => [...publishedCases(), handCase(), ...refusalCases()],
});
