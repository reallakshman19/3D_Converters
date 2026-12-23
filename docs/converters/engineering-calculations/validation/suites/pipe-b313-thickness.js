// Validation suite: ASME B31.3 straight-pipe wall thickness under internal pressure (PIPE.B313.THICKNESS).
// PUBLISHED: an Idaho National Laboratory paper that sizes its own test tubing by B31.3 para. 304.1.2. It prints one
// wall thickness, so the allowance, mill tolerance and provided-wall steps are HAND cases, worked outside the app.

import { PSI_PA } from './units.js';

const psiToMpa = (psi) => psi * PSI_PA / 1e6;
const out = (key) => (result) => result.outputs[key];
const mm = (label, expected, key, tolerance = 1e-9, note = '') => ({ label, unit: 'mm', expected, actual: out(key), tolerance, note });
const NO_ALLOWANCES = Object.freeze({ corrosionAllowance: 0, mechanicalAllowance: 0, erosionAllowance: 0, otherAllowance: 0 });
const NO_MILL_TOLERANCE = Object.freeze({ basis: 'percent', value: 0 });

export const INL_TUBE_INPUTS = Object.freeze({
  designPressure: psiToMpa(1350), outsideDiameter: 10, allowableStress: psiToMpa(20000),
  qualityFactorE: 1, weldStrengthReductionW: 1, coefficientY: 0.4, ...NO_ALLOWANCES, negativeMillTolerance: NO_MILL_TOLERANCE,
});

// 10 in pipe with every factor below 1 and all four allowances in use, so a missed or doubled term shows.
const HAND_INPUTS = Object.freeze({
  designPressure: 5, outsideDiameter: 273, allowableStress: 130, qualityFactorE: 0.85, weldStrengthReductionW: 0.95, coefficientY: 0.4,
  corrosionAllowance: 3, mechanicalAllowance: 0.5, erosionAllowance: 0.25, otherAllowance: 0.25,
  negativeMillTolerance: Object.freeze({ basis: 'percent', value: 12.5 }),
});
const HAND_T = 6.379995326010751; // 5 x 273 / (2 x (130 x 0.85 x 0.95 + 5 x 0.4)) = 1365 / 213.95
const HAND_TM = 10.379995326010751; // t + 4

function publishedCase() {
  return {
    id: 'PUB_INL_10MM_TUBE', label: 'INL test loop: 10 mm stainless tube at 1,350 psi', basis: 'PUBLISHED', source: 'inl-tube',
    note: 'The paper prints P, S, the 10 mm outside diameter and the answer. Its E, W and Y values are lost in the published PDF; E = 1 (seamless), W = 1 and Y = 0.4 are used here.',
    request: { inputs: { ...INL_TUBE_INPUTS } },
    checks: [mm('Pressure design thickness t', 0.329, 'pressureDesignThicknessMm', 5e-4, 'Printed to 0.001 mm.')],
  };
}

const hand = (id, label, inputs, checks, note) => ({ id, label, basis: 'HAND', source: 'hand', note, request: { inputs }, checks });

function handCases() {
  return [
    hand('HAND_ALLOWANCES_PERCENT', '10 in pipe: E, W, Y, four allowances and 12.5 % mill tolerance', { ...HAND_INPUTS }, [
      mm('Pressure design thickness t', HAND_T, 'pressureDesignThicknessMm'),
      mm('Allowances 3 + 0.5 + 0.25 + 0.25', 4, 'totalAllowanceMm'),
      mm('Required minimum wall t + 4', HAND_TM, 'requiredMinimumThicknessMm'),
      mm('Required nominal wall tm / 0.875', 11.862851801155143, 'requiredNominalThicknessMm'),
    ]),
    hand('HAND_TOLERANCE_ABSOLUTE', 'Same pipe with a 1.2 mm mill tolerance', { ...HAND_INPUTS, negativeMillTolerance: { basis: 'absolute', value: 1.2, unit: 'mm' } }, [
      mm('Required nominal wall tm + 1.2', 11.579995326010751, 'requiredNominalThicknessMm'),
    ]),
    hand('HAND_PROVIDED_PASS', 'Same pipe, 12.70 mm wall provided', { ...HAND_INPUTS, providedNominalThickness: 12.7 }, [
      mm('Thinnest as made 12.7 x 0.875', 11.1125, 'minimumAsManufacturedThicknessMm'),
      mm('Margin', 0.732504673989249, 'marginMm'),
      { label: 'Utilization', unit: '', expected: 0.934082818988594, actual: out('utilization'), tolerance: 1e-9 },
      { label: 'Provided wall check', unit: '', expected: 'PASS', actual: (r) => r.assessment.outcome },
    ]),
    hand('HAND_PROVIDED_FAIL', 'Same pipe, 11.13 mm wall provided', { ...HAND_INPUTS, providedNominalThickness: 11.13 }, [
      mm('Margin', -0.641245326010751, 'marginMm'),
      { label: 'Provided wall check', unit: '', expected: 'FAIL', actual: (r) => r.assessment.outcome },
    ], '11.13 mm is above tm but below the required nominal wall, so only the mill tolerance makes it fail.'),
  ];
}

const without = (key) => Object.fromEntries(Object.entries(HAND_INPUTS).filter(([name]) => name !== key));
const refusal = (id, label, inputs, code, note = '') => ({ id, label, basis: 'REFUSAL', source: 'hand', expectFailure: { code, note }, request: { inputs } });

function refusalCases() {
  return [
    refusal('REFUSE_NO_CORROSION', 'Refusal: corrosion allowance left blank (no silent zero)', without('corrosionAllowance'), 'INPUT_REQUIRED'),
    refusal('REFUSE_NO_E', 'Refusal: quality factor E left blank (no default)', without('qualityFactorE'), 'INPUT_REQUIRED'),
    refusal('REFUSE_THICK_WALL', 'Refusal: pressure so high that t is not below D/6', { ...HAND_INPUTS, designPressure: 60 }, 'UNSUPPORTED_B313_EQUATION_SCOPE', 'P / SE = 0.54 (limit 0.385) and t = 63.5 mm (limit 45.5 mm).'),
  ];
}

export const PIPE_B313_THICKNESS_VALIDATION_SUITE = Object.freeze({
  calculationId: 'PIPE.B313.THICKNESS',
  title: 'ASME B31.3 straight-pipe wall thickness',
  summary: 'One published B31.3 para. 304.1.2 tube calculation, hand cases for the allowances, mill tolerance and provided wall, and refusals for blank inputs and thick walls.',
  fixtures: Object.freeze({}),
  sources: Object.freeze([
    { id: 'inl-tube', label: 'Kwon et al., Fabrication of Surrogate Oxide Spent Fuel ... Axial Gas Transport Apparatus, INL/JOU-23-74807 Rev. 2 (2025), section 2.2', detail: 'https://www.osti.gov/servlets/purl/2527253. Tube wall to ASME B31.3-2016 para. 304.1.2.' },
    { id: 'hand', label: 'Hand calculation', detail: 't = P D / (2 (S E W + P Y)); tm = t + allowances; nominal = tm / (1 - tolerance) or tm + tolerance.' },
  ]),
  scope: Object.freeze({
    covered: ['Pressure design thickness t', 'Four allowances', 'Mill tolerance in percent and in mm', 'Provided wall, pass and fail', 'Thick-wall limits t < D/6 and P/SE <= 0.385'],
    outOfScope: [
      'Only the pressure design thickness has a published example; the allowance, mill tolerance and provided-wall steps are hand checked.',
      'The published example is to the 2016 edition; the app names the 2024 edition. Check S, E, W and Y against the edition you use.',
      'External pressure, bends, thick walls (t >= D/6) and Chapter IX high pressure.',
    ],
  }),
  toleranceNote: 'Published value: half of its last printed digit (0.0005 mm). Hand cases: 1e-9.',
  buildCases: () => [publishedCase(), ...handCases(), ...refusalCases()],
});
