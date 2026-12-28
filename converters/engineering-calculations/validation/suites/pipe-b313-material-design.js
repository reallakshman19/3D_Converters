// Validation suite: ASME B31.3 material factors plus wall selection (PIPE.B313.MATERIAL_DESIGN).
// PUBLISHED: the INL tube calculation again, this time with S, E, W and Y read from the app's material table.
// HAND: factor rows, an override and the schedule choice. The table itself is the owner's screening data.

import { PSI_PA } from './units.js';
import { INL_TUBE_INPUTS } from './pipe-b313-thickness.js';

const SCREENING = Object.freeze({ qualificationMode: 'screening' });
const KSI_MPA = PSI_PA / 1e3;
const out = (key) => (result) => result.outputs[key];
const num = (label, unit, expected, key, tolerance = 1e-9, note = '') => ({ label, unit, expected, actual: out(key), tolerance, note });
const text = (label, expected, key) => ({ label, unit: '', expected, actual: out(key) });

const ZERO = Object.freeze({ corrosionAllowance: 0, mechanicalAllowance: 0, erosionAllowance: 0, otherAllowance: 0, negativeMillTolerance: Object.freeze({ basis: 'percent', value: 0 }) });
const TP304_TUBE = Object.freeze({
  materialId: 'SS-A312-TP304', designTemperature: 20, manufacturingRoute: 'SEAMLESS',
  designPressure: INL_TUBE_INPUTS.designPressure, outsideDiameter: INL_TUBE_INPUTS.outsideDiameter, ...ZERO,
});
const A106_NPS10 = Object.freeze({
  materialId: 'CS-A106-B', designTemperature: 120, manufacturingRoute: 'SEAMLESS', designPressure: 5.11, outsideDiameter: 273,
  ...ZERO, corrosionAllowance: 6, negativeMillTolerance: Object.freeze({ basis: 'percent', value: 12.5 }), dn: 250, dimensionStandard: 'ASME B36.10M',
});

function publishedCase() {
  return {
    id: 'PUB_INL_TP304_TUBE', label: 'INL test loop: 10 mm TP304 tube at 1,350 psi', basis: 'PUBLISHED', source: 'inl-tube',
    note: 'The paper prints S = 20,000 psi for A269 TP304 and t = 0.329 mm. The app holds TP304 as A312 pipe. The paper\'s E, W and Y are lost in its PDF.',
    request: { inputs: { ...TP304_TUBE }, options: SCREENING },
    checks: [
      { label: 'Allowable stress S from the table', unit: 'psi', expected: 20000, actual: (r) => r.outputs.allowableStressMPa * 1e6 / PSI_PA, tolerance: 1e-9 },
      num('Pressure design thickness t', 'mm', 0.329, 'pressureDesignThicknessMm', 5e-4, 'Printed to 0.001 mm.'),
    ],
  };
}

const hand = (id, label, inputs, checks, note) => ({ id, label, basis: 'HAND', source: 'hand', note, request: { inputs, options: SCREENING }, checks });

function handCases() {
  return [
    hand('HAND_A106_NPS10', 'A106-B, NPS 10, 51.1 bar, 6 mm corrosion, 12.5 % mill tolerance', { ...A106_NPS10 }, [
      num('Allowable stress S = 20 ksi', 'MPa', 20 * KSI_MPA, 'allowableStressMPa'),
      num('Pressure design thickness t', 'mm', 4.984416588343584, 'pressureDesignThicknessMm'),
      num('Required minimum wall t + 6', 'mm', 10.984416588343584, 'requiredMinimumThicknessMm'),
      num('Required nominal wall', 'mm', 12.553618958106954, 'requiredNominalThicknessMm'),
      num('Selected wall 0.500 in', 'mm', 12.7, 'selectedNominalWallMm'),
      text('Selected schedule', '60', 'selectedSchedule'),
    ], 'The next standard NPS 10 wall above 12.55 mm is 0.500 in, schedule 60 / XS.'),
    hand('HAND_TP304_WELDED_300C', 'TP304 at 300 C, double butt welded: E = 0.85', { ...TP304_TUBE, designTemperature: 300, manufacturingRoute: 'EFW_DOUBLE_BUTT', designPressure: 5, outsideDiameter: 168.3 }, [
      num('Allowable stress S = 16.9 ksi', 'MPa', 16.9 * KSI_MPA, 'allowableStressMPa', 1e-9, 'Owner screening row, not checked against the Code table.'),
      num('Quality factor E', '', 0.85, 'qualityFactorE'),
      num('Pressure design thickness t', 'mm', 4.164060993897292, 'pressureDesignThicknessMm'),
    ]),
    hand('HAND_OVERRIDE', 'Factors typed in: S = 170 MPa, E = 1, W = 1, Y = 0.4', { ...TP304_TUBE, materialId: 'DSS-A790-S31803', designTemperature: 50, designPressure: 5, outsideDiameter: 168.3, factorOverrides: { S: 170, E: 1, W: 1, Y: 0.4 } }, [
      num('Pressure design thickness t', 'mm', 2.446220930232558, 'pressureDesignThicknessMm'),
      { label: 'S is marked as typed in', unit: '', expected: 'CALLER_OVERRIDE', actual: (r) => r.intermediates.factorSources.S.authority },
    ], 'There is no table row at 50 C, so the typed factors are the only source.'),
    hand('HAND_TYPED_FACTORS', 'Same case with S, E, W and Y typed in their own fields', { ...TP304_TUBE, materialId: 'DSS-A790-S31803', designTemperature: 50, designPressure: 5, outsideDiameter: 168.3, allowableStress: 170, qualityFactorE: 1, weldStrengthReductionW: 1, coefficientY: 0.4, typedFactorSource: 'Hand case' }, [
      num('Pressure design thickness t', 'mm', 2.446220930232558, 'pressureDesignThicknessMm'),
      { label: 'S is marked as typed in', unit: '', expected: 'CALLER_OVERRIDE', actual: (r) => r.intermediates.factorSources.S.authority },
      { label: 'The stated source is kept', unit: '', expected: 'Hand case', actual: (r) => r.provenance.typedFactors.source },
    ], 't = P D / (2 (S E W + P Y)) = 5 × 168.3 / (2 × (170 + 2)).'),
  ];
}

const without = (key) => Object.fromEntries(Object.entries(A106_NPS10).filter(([name]) => name !== key));
const refusal = (id, label, inputs, code, options = SCREENING) => ({ id, label, basis: 'REFUSAL', source: 'hand', expectFailure: { code }, request: { inputs, options } });

function refusalCases() {
  return [
    refusal('REFUSE_NO_MATERIAL', 'Refusal: no material given', without('materialId'), 'INPUT_REQUIRED'),
    refusal('REFUSE_NO_CORROSION', 'Refusal: corrosion allowance left blank (no silent zero)', without('corrosionAllowance'), 'INPUT_REQUIRED'),
    refusal('REFUSE_TEMPERATURE', 'Refusal: 200 C has no table row (no interpolation)', { ...A106_NPS10, designTemperature: 200 }, 'B313_FACTOR_DATA_INCOMPLETE'),
    refusal('REFUSE_FACTOR_TWICE', 'Refusal: S typed in its own field and in Factor overrides', { ...A106_NPS10, allowableStress: 138, factorOverrides: { S: 130 } }, 'TYPED_FACTOR_GIVEN_TWICE'),
    refusal('REFUSE_STRICT', 'Refusal: strict mode does not accept screening rows', { ...A106_NPS10 }, 'B313_FACTOR_DATA_INCOMPLETE', { qualificationMode: 'strict' }),
  ];
}

export const PIPE_B313_MATERIAL_DESIGN_VALIDATION_SUITE = Object.freeze({
  calculationId: 'PIPE.B313.MATERIAL_DESIGN',
  title: 'ASME B31.3 material factors and wall selection',
  summary: 'One published tube calculation run from the material table, hand cases for the factor rows, overrides and schedule choice, and refusals for missing data.',
  fixtures: Object.freeze({}),
  sources: Object.freeze([
    { id: 'inl-tube', label: 'Kwon et al., Fabrication of Surrogate Oxide Spent Fuel ... Axial Gas Transport Apparatus, INL/JOU-23-74807 Rev. 2 (2025), section 2.2', detail: 'https://www.osti.gov/servlets/purl/2527253. S = 20,000 psi for TP304 and the tube wall to ASME B31.3-2016 para. 304.1.2.' },
    { id: 'hand', label: 'Hand calculation', detail: 'The table row at the exact temperature, then t = P D / (2 (S E W + P Y)). NPS 10 walls from ASME B36.10M.' },
  ]),
  scope: Object.freeze({
    covered: ['Material and route lookup at an exact temperature', 'Wall thickness from the looked-up factors', 'Typed-in factors, in their own fields or as JSON', 'Standard wall and schedule selection'],
    outOfScope: [
      'The material table: S, E, W and Y are the owner\'s screening values. Only S for TP304 at room temperature is confirmed here by a published source.',
      'Temperatures between table rows (refused, not interpolated) and materials outside the six held.',
      'Strict mode, which has no accepted table rows yet and refuses.',
    ],
  }),
  toleranceNote: 'Published thickness: half of its last printed digit (0.0005 mm). Hand cases: 1e-9.',
  buildCases: () => [publishedCase(), ...handCases(), ...refusalCases()],
});
