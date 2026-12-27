// Allowable external pressure of a cylinder (pipe or shell) by ASME VIII Div 1 UG-28(c), as in the
// workbook "External Pressure Calculation to ASME VIII Div1.xls" (CRF-4-1, Extended calc2).
// No imports outside this folder (Factor A formulas: external-pressure-factor-a.js). Lengths in mm, stresses, modulus and pressure in MPa. Basis and sources:
// EXTERNAL_PRESSURE_UG28_BASIS.md.
//
//   t     = T̄·(1 − tol%) or T̄ − tol, less corrosion allowance c       wall used for Do/t
//   L/Do  limited to 0.05 … 50 (UG-28(c)(1) Step 2)
//   A     Fig. G factor: entered by the user, or by public buckling formulas: the lower of Windenburg–Trilling and
//         bridged von Mises, not below the long-cylinder value 1.1(t/Do)² and not above 0.1
//         Do/t < 4: A = 1.1/(Do/t)², not more than 0.1 (UG-28(c)(2) Step 1)
//   B     material chart factor: entered by the user, or B = A·E/2 where A falls left of the material line, or
//         from the Div 2 Annex 3-D stress-strain curve by the tangent-modulus rule (external-pressure-material-curve.js)
//   Do/t ≥ 10: Pa = 4B / (3 Do/t)
//   Do/t < 10: Pa1 = (2.167/(Do/t) − 0.0833)·B, Pa2 = 2S/(Do/t)·(1 − 1/(Do/t)),
//              S = lesser of k × allowable stress and 0.9 × yield at design temperature; Pa = min(Pa1, Pa2)
//              k = 2 by VIII-1 UG-28(c)(2), or 1.5 (on the B31.3 Table A-1 stress) by B31.3 304.1.3 when chosen

import { FACTOR_A_L_DO_MAX, FACTOR_A_L_DO_MIN, FACTOR_A_MAX, factorAByFormula } from './external-pressure-factor-a.js';
import { ANNEX_3D_MATERIAL_CLASSES, annex3dFactorB } from './external-pressure-material-curve.js';

export const UG28_EXTERNAL_PRESSURE_METHOD = 'ASME_VIII_1_UG28C_CYLINDER';
// WINDENBURG_TRILLING_EQUATION is the stored name of the formula route; kept so saved cases still open.
export const UG28_FACTOR_A_METHODS = Object.freeze(['ENTERED_FIG_G', 'WINDENBURG_TRILLING_EQUATION']);
export const UG28_FACTOR_B_METHODS = Object.freeze(['ENTERED_MATERIAL_CHART', 'ELASTIC_LEFT_OF_MATERIAL_LINE', 'DIV2_ANNEX_3D_TANGENT_MODULUS']);
export const UG28_MATERIAL_CLASSES = Object.freeze(Object.keys(ANNEX_3D_MATERIAL_CLASSES));

// Stress limit in Pa2 for Do/t < 10: multiple of the entered allowable stress. Left blank, VIII-1 applies.
export const UG28_THICK_WALL_STRESS_RULES = Object.freeze({ ASME_VIII_1_UG_28: 2, ASME_B31_3_304_1_3: 1.5 });

const DO_T_MAX = 1000;
const FACTOR_A_CROSS_CHECK = 0.1;
// Chart E lines and the entered E differ by a few percent; flag B only when clearly above A·E/2.
const B_ELASTIC_MARGIN = 0.05;

function fail(field, message, code = 'INPUT_INVALID') {
  const error = new RangeError(message);
  error.code = code;
  error.field = field;
  throw error;
}

function has(value) {
  return value !== null && value !== undefined && value !== '';
}

function finite(value, field) {
  const number = Number(value);
  if (!has(value) || !Number.isFinite(number)) fail(field, `${field} must be a finite number.`);
  return number;
}

function positive(value, field) {
  const number = finite(value, field);
  if (!(number > 0)) fail(field, `${field} must be greater than zero.`);
  return number;
}

function nonNegative(value, field) {
  const number = finite(value, field);
  if (number < 0) fail(field, `${field} must be zero or more.`);
  return number;
}

function optionalPositive(value, field) {
  return has(value) ? positive(value, field) : null;
}

function oneOf(value, values, field) {
  if (!values.includes(value)) fail(field, `${field} must be one of ${values.join(', ')}.`);
  return value;
}

// Exactly one of percent / absolute, as in the branch reinforcement kernel.
function millTolerance(tol, field) {
  const percent = has(tol?.percent) ? finite(tol.percent, `${field}.percent`) : null;
  const absoluteMm = has(tol?.absoluteMm) ? finite(tol.absoluteMm, `${field}.absoluteMm`) : null;
  if ((percent === null) === (absoluteMm === null)) fail(field, `${field}: enter either a percent or an absolute mill tolerance, not both or neither.`);
  if (percent !== null && (percent < 0 || percent >= 100)) fail(field, `${field}.percent must be >= 0 and < 100.`);
  if (absoluteMm !== null && absoluteMm < 0) fail(field, `${field}.absoluteMm must be zero or more.`);
  return percent !== null ? { basis: 'percent', percent } : { basis: 'absolute', absoluteMm };
}

function factorInputs(input) {
  const factorAMethod = oneOf(input.factorAMethod, UG28_FACTOR_A_METHODS, 'factorAMethod');
  const factorBMethod = oneOf(input.factorBMethod, UG28_FACTOR_B_METHODS, 'factorBMethod');
  const factorA = optionalPositive(input.factorA, 'factorA');
  const factorBMPa = optionalPositive(input.factorBMPa, 'factorBMPa');
  if (factorAMethod === 'ENTERED_FIG_G' && factorA === null) fail('factorA', 'factorA is required for ENTERED_FIG_G.');
  if (factorAMethod !== 'ENTERED_FIG_G' && factorA !== null) fail('factorA', 'factorA is used only with ENTERED_FIG_G.');
  if (factorA !== null && factorA > FACTOR_A_MAX) fail('factorA', 'factorA cannot exceed 0.1, the top of Fig. G.');
  if (factorBMethod === 'ENTERED_MATERIAL_CHART' && factorBMPa === null) fail('factorBMPa', 'factorBMPa is required for ENTERED_MATERIAL_CHART.');
  if (factorBMethod !== 'ENTERED_MATERIAL_CHART' && factorBMPa !== null) fail('factorBMPa', 'factorBMPa is used only with ENTERED_MATERIAL_CHART.');
  return { factorAMethod, factorBMethod, factorA, factorBMPa };
}

function normalize(input = {}) {
  const normalized = {
    outsideDiameterMm: positive(input.outsideDiameterMm, 'outsideDiameterMm'),
    nominalThicknessMm: positive(input.nominalThicknessMm, 'nominalThicknessMm'),
    millTolerance: millTolerance(input.millTolerance, 'millTolerance'),
    corrosionAllowanceMm: nonNegative(input.corrosionAllowanceMm, 'corrosionAllowanceMm'),
    unsupportedLengthMm: positive(input.unsupportedLengthMm, 'unsupportedLengthMm'),
    designExternalPressureMPa: positive(input.designExternalPressureMPa, 'designExternalPressureMPa'),
    elasticModulusMPa: optionalPositive(input.elasticModulusMPa, 'elasticModulusMPa'),
    allowableStressMPa: optionalPositive(input.allowableStressMPa, 'allowableStressMPa'),
    yieldStressMPa: optionalPositive(input.yieldStressMPa, 'yieldStressMPa'),
    tensileStrengthMPa: optionalPositive(input.tensileStrengthMPa, 'tensileStrengthMPa'),
    thickWallStressRule: has(input.thickWallStressRule) ? oneOf(input.thickWallStressRule, Object.keys(UG28_THICK_WALL_STRESS_RULES), 'thickWallStressRule') : null,
    materialClass: has(input.materialClass) ? oneOf(input.materialClass, UG28_MATERIAL_CLASSES, 'materialClass') : null,
    ...factorInputs(input),
  };
  curveInputs(normalized);
  if (normalized.factorBMethod === 'ELASTIC_LEFT_OF_MATERIAL_LINE' && normalized.elasticModulusMPa === null) {
    fail('elasticModulusMPa', 'elasticModulusMPa is required for ELASTIC_LEFT_OF_MATERIAL_LINE (B = A·E/2).');
  }
  return normalized;
}

function curveInputs(n) {
  if (n.factorBMethod !== 'DIV2_ANNEX_3D_TANGENT_MODULUS') {
    if (n.materialClass !== null || n.tensileStrengthMPa !== null) fail('materialClass', 'materialClass and tensileStrengthMPa are used only with DIV2_ANNEX_3D_TANGENT_MODULUS.');
    return;
  }
  for (const key of ['elasticModulusMPa', 'yieldStressMPa', 'tensileStrengthMPa', 'materialClass']) {
    if (n[key] === null) fail(key, `${key} is required for DIV2_ANNEX_3D_TANGENT_MODULUS.`);
  }
}

function wallThickness(n) {
  const tol = n.millTolerance;
  const minimum = tol.basis === 'percent' ? n.nominalThicknessMm * (1 - tol.percent / 100) : n.nominalThicknessMm - tol.absoluteMm;
  const thickness = minimum - n.corrosionAllowanceMm;
  if (!(thickness > 0)) fail('nominalThicknessMm', 'Wall less mill tolerance and corrosion allowance must be greater than zero.');
  return { minimumMm: minimum, thicknessMm: thickness };
}

// Fig. G by formula, geometry only (external-pressure-factor-a.js).
export function ug28FactorAEquation(diameterRatio, lengthRatio) {
  return factorAByFormula(positive(diameterRatio, 'diameterRatio'), positive(lengthRatio, 'lengthRatio'));
}

function geometry(n) {
  const wall = wallThickness(n);
  const doT = n.outsideDiameterMm / wall.thicknessMm;
  if (doT > DO_T_MAX) fail('nominalThicknessMm', `Do/t = ${doT.toFixed(1)} is above ${DO_T_MAX}, the range of Fig. G.`, 'OUTSIDE_SCOPE');
  const lDoRaw = n.unsupportedLengthMm / n.outsideDiameterMm;
  const lDo = Math.min(FACTOR_A_L_DO_MAX, Math.max(FACTOR_A_L_DO_MIN, lDoRaw));
  return { ...wall, doT, lDoRaw, lDo };
}

function factorA(n, g) {
  const equation = ug28FactorAEquation(g.doT, g.lDo);
  if (g.doT < 4) return { value: equation.factorA, source: 'UG28_C2_DO_T_BELOW_4', equation, enteredIgnored: n.factorA !== null };
  if (n.factorAMethod === 'ENTERED_FIG_G') return { value: n.factorA, source: 'ENTERED_FIG_G', equation, enteredIgnored: false };
  return { value: equation.factorA, source: 'WINDENBURG_TRILLING_EQUATION', equation, enteredIgnored: false };
}

function factorB(n, a) {
  const elastic = n.elasticModulusMPa === null ? null : (a * n.elasticModulusMPa) / 2;
  if (n.factorBMethod === 'ELASTIC_LEFT_OF_MATERIAL_LINE') return { valueMPa: elastic, source: 'ELASTIC_B_EQUALS_AE_OVER_2', elasticMPa: elastic, curve: null };
  if (n.factorBMethod === 'DIV2_ANNEX_3D_TANGENT_MODULUS') {
    const curve = annex3dFactorB(a, {
      elasticModulus: n.elasticModulusMPa, yieldStress: n.yieldStressMPa, tensileStrength: n.tensileStrengthMPa, materialClass: n.materialClass,
    });
    return { valueMPa: curve.factorB, source: 'DIV2_ANNEX_3D_TANGENT_MODULUS', elasticMPa: elastic, curve };
  }
  return { valueMPa: n.factorBMPa, source: 'ENTERED_MATERIAL_CHART', elasticMPa: elastic, curve: null };
}

function thickWallStress(n) {
  if (n.allowableStressMPa === null || n.yieldStressMPa === null) {
    fail('allowableStressMPa', 'Do/t < 10: allowable stress and yield stress at design temperature are both required (UG-28(c)(2) Step 3).');
  }
  const multiple = UG28_THICK_WALL_STRESS_RULES[n.thickWallStressRule ?? 'ASME_VIII_1_UG_28'];
  return Math.min(multiple * n.allowableStressMPa, 0.9 * n.yieldStressMPa);
}

function allowablePressure(n, g, bMPa) {
  if (g.doT >= 10) return { paMPa: (4 * bMPa) / (3 * g.doT), pa1MPa: null, pa2MPa: null, sMPa: null, branch: 'DO_T_AT_LEAST_10' };
  const sMPa = thickWallStress(n);
  const pa1MPa = (2.167 / g.doT - 0.0833) * bMPa;
  const pa2MPa = ((2 * sMPa) / g.doT) * (1 - 1 / g.doT);
  return { paMPa: Math.min(pa1MPa, pa2MPa), pa1MPa, pa2MPa, sMPa, branch: 'DO_T_BELOW_10' };
}

export function calculateUg28ExternalPressure(input) {
  const n = normalize(input);
  const g = geometry(n);
  const a = factorA(n, g);
  const b = factorB(n, a.value);
  const p = allowablePressure(n, g, b.valueMPa);
  const utilization = n.designExternalPressureMPa / p.paMPa;
  const deviation = a.source === 'ENTERED_FIG_G' ? a.value / a.equation.factorA - 1 : null;
  return {
    method: UG28_EXTERNAL_PRESSURE_METHOD,
    inputs: n,
    minimumWallMm: g.minimumMm,
    thicknessMm: g.thicknessMm,
    diameterRatioDoT: g.doT,
    lengthRatioLDoRaw: g.lDoRaw,
    lengthRatioLDo: g.lDo,
    factorA: a.value,
    factorASource: a.source,
    factorAEquation: a.equation.factorA,
    factorAEquationBasis: a.equation.basis,
    factorACapped: a.source !== 'ENTERED_FIG_G' && a.equation.capped,
    factorAEnteredIgnored: a.enteredIgnored,
    factorAEnteredDeviation: deviation,
    factorAEnteredDeviationFlag: deviation !== null && Math.abs(deviation) > FACTOR_A_CROSS_CHECK,
    factorBMPa: b.valueMPa,
    factorBSource: b.source,
    factorBElasticMPa: b.elasticMPa,
    factorBYieldLimited: b.curve ? b.curve.yieldLimited : false,
    materialCurveTemperatureLimitC: b.curve ? b.curve.parameters.limitC : null,
    factorBAboveElasticLine: b.source === 'ENTERED_MATERIAL_CHART' && b.elasticMPa !== null && b.valueMPa > b.elasticMPa * (1 + B_ELASTIC_MARGIN),
    pressureBranch: p.branch,
    pa1MPa: p.pa1MPa,
    pa2MPa: p.pa2MPa,
    thickWallStressMPa: p.sMPa,
    thickWallStressRule: p.sMPa === null ? null : (n.thickWallStressRule ?? 'ASME_VIII_1_UG_28'),
    thickWallStressRuleChosen: n.thickWallStressRule !== null,
    allowableExternalPressureMPa: p.paMPa,
    utilization,
    adequate: utilization <= 1,
  };
}
