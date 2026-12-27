// ASME III Div 1 NC-3658.3 flanged-joint moment check (B16.5 flanges with high-strength bolting).
//
//   Mfs <= K * (Sy / Sref) * C * Ab     Design / Service Levels A and B, sustained moments   (eq. 12)
//   Mfd <= 2 K * (Sy / Sref) * C * Ab   Design / Service Levels A and B, incl. dynamic loads (eq. 13)
//   Sy / Sref is not taken greater than 1.
//   Mfs, Mfd: bending or torsional moment, considered separately (the larger governs).
//   Pressure must not exceed the flange rated pressure (Level A).
//
// K and Sref: US customary form K = 3125 psi, Sref = 36,000 psi (converted exactly to MPa here);
// SI form as used by the Ithaca NC-3658.3 workbook and the CAESAR II SI implementation, K = 21.7 MPa, Sref = 250 MPa.
// Basis and sources: flange/NC3658_3_BASIS.md. Benchmark only; not Code or design authority.

export const NC3658_CONSTANTS_BASES = Object.freeze(['US_CUSTOMARY', 'SI_EDITION']);
export const NC3658_MOMENT_CATEGORIES = Object.freeze(['SUSTAINED_MFS', 'INCLUDING_DYNAMIC_MFD']);

const PSI_TO_MPA = 0.006894757293168361;

export const NC3658_CONSTANTS = Object.freeze({
  US_CUSTOMARY: Object.freeze({ coefficientMPa: 3125 * PSI_TO_MPA, yieldReferenceMPa: 36000 * PSI_TO_MPA, label: '3125 (Sy/36,000) C Ab, psi converted exactly' }),
  SI_EDITION: Object.freeze({ coefficientMPa: 21.7, yieldReferenceMPa: 250, label: '21.7 (Sy/250) C Ab' }),
});

// NC-3658.3 applies only where the bolting has an allowable stress S at 100 °F (38 °C) of 20,000 psi or more.
export const NC3658_MIN_BOLTING_ALLOWABLE_MPA = 20000 * PSI_TO_MPA; // 137.895 MPa
// 20,000 psi typed in MPa to three decimals (137.895) is 1e-6 below the exact value; rounding must not refuse it.
const BOLTING_ROUNDING = 1e-5;

const CATEGORY_FACTOR = Object.freeze({ SUSTAINED_MFS: 1, INCLUDING_DYNAMIC_MFD: 2 });

function inputError(message, field, code = 'INPUT_INVALID') {
  const error = new RangeError(message);
  error.code = code;
  error.field = field;
  return error;
}

function positive(value, field) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) throw inputError(`${field} must be a finite number greater than 0.`, field);
  return number;
}

function nonNegative(value, field) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) throw inputError(`${field} must be a finite number of 0 or more.`, field);
  return number;
}

/**
 * @param {object} input
 * @param {'US_CUSTOMARY'|'SI_EDITION'} input.constantsBasis
 * @param {'SUSTAINED_MFS'|'INCLUDING_DYNAMIC_MFD'} input.momentCategory
 * @param {number} input.boltCircleDiameterMm   C
 * @param {number} input.totalBoltRootAreaMm2   Ab, all bolts, at the thread root (least section under stress)
 * @param {number} input.flangeYieldStrengthMPa Sy of the flange material at design temperature
 * @param {number} input.boltingAllowableAt38CMPa bolting allowable stress S at 38 °C (applicability gate)
 * @param {number} input.ratedPressureMPa       flange rated pressure at design temperature
 * @param {number} input.designPressureMPa      pressure concurrent with the moments
 * @param {number} input.bendingMomentNm        bending moment at the joint (in-plane resultant)
 * @param {number} input.torsionalMomentNm      torsional moment at the joint
 */
export function calculateNc3658FlangeMoment(input = {}) {
  const basis = NC3658_CONSTANTS[input.constantsBasis];
  if (!basis) throw inputError(`constantsBasis must be one of: ${NC3658_CONSTANTS_BASES.join(', ')}.`, 'constantsBasis');
  const factor = CATEGORY_FACTOR[input.momentCategory];
  if (!factor) throw inputError(`momentCategory must be one of: ${NC3658_MOMENT_CATEGORIES.join(', ')}.`, 'momentCategory');

  const C = positive(input.boltCircleDiameterMm, 'boltCircleDiameterMm');
  const Ab = positive(input.totalBoltRootAreaMm2, 'totalBoltRootAreaMm2');
  const Sy = positive(input.flangeYieldStrengthMPa, 'flangeYieldStrengthMPa');
  const boltS = positive(input.boltingAllowableAt38CMPa, 'boltingAllowableAt38CMPa');
  const PR = positive(input.ratedPressureMPa, 'ratedPressureMPa');
  const P = nonNegative(input.designPressureMPa, 'designPressureMPa');
  const Mb = nonNegative(input.bendingMomentNm, 'bendingMomentNm');
  const Mt = nonNegative(input.torsionalMomentNm, 'torsionalMomentNm');

  if (boltS < NC3658_MIN_BOLTING_ALLOWABLE_MPA * (1 - BOLTING_ROUNDING)) {
    throw inputError(
      `NC-3658.3 needs bolting with an allowable stress at 38 °C of at least ${NC3658_MIN_BOLTING_ALLOWABLE_MPA.toFixed(3)} MPa (20,000 psi); ${boltS} MPa was entered. Use NC-3658.1 or NC-3658.2 instead.`,
      'boltingAllowableAt38C',
      'METHOD_NOT_APPLICABLE',
    );
  }

  const yieldRatioRaw = Sy / basis.yieldReferenceMPa;
  const yieldRatio = Math.min(1, yieldRatioRaw);
  // N·mm -> N·m
  const allowableMomentNm = (factor * basis.coefficientMPa * yieldRatio * C * Ab) / 1000;

  const governingMomentNm = Math.max(Mb, Mt);
  const governingComponent = Mt > Mb ? 'TORSION' : 'BENDING';
  const momentUtilization = governingMomentNm / allowableMomentNm;
  const pressureUtilization = P / PR;

  // Equivalent-stress form used by CAESAR II: S = Sref * M / (K C Ab) <= factor * min(Sy, Sref).
  const equivalentStressMPa = (basis.yieldReferenceMPa * governingMomentNm * 1000) / (basis.coefficientMPa * C * Ab);
  const allowableEquivalentStressMPa = factor * Math.min(Sy, basis.yieldReferenceMPa);

  const momentPass = governingMomentNm <= allowableMomentNm;
  const pressurePass = P <= PR;

  return Object.freeze({
    constantsBasis: input.constantsBasis,
    constantsLabel: basis.label,
    coefficientMPa: basis.coefficientMPa,
    yieldReferenceMPa: basis.yieldReferenceMPa,
    momentCategory: input.momentCategory,
    categoryFactor: factor,
    yieldRatioRaw,
    yieldRatio,
    yieldRatioCapped: yieldRatioRaw > 1,
    allowableMomentNm,
    bendingMomentNm: Mb,
    torsionalMomentNm: Mt,
    governingMomentNm,
    governingComponent,
    bendingUtilization: Mb / allowableMomentNm,
    torsionUtilization: Mt / allowableMomentNm,
    momentUtilization,
    pressureUtilization,
    utilization: Math.max(momentUtilization, pressureUtilization),
    equivalentStressMPa,
    allowableEquivalentStressMPa,
    momentPass,
    pressurePass,
    pass: momentPass && pressurePass,
    inputs: Object.freeze({
      boltCircleDiameterMm: C,
      totalBoltRootAreaMm2: Ab,
      flangeYieldStrengthMPa: Sy,
      boltingAllowableAt38CMPa: boltS,
      ratedPressureMPa: PR,
      designPressureMPa: P,
    }),
  });
}

export const NC3658_FLANGE_AXIS_VALUES = Object.freeze(['X', 'Y', 'Z']);
const AXIS_INDEX = Object.freeze({ X: 0, Y: 1, Z: 2 });

// Splits a moment vector at the joint (model axes) into bending (in the flange plane) and torsion (about the
// flange axis). Only the axis line matters, not its sense, because NC-3658.3 uses moment magnitudes.
export function resolveNc3658Moments({ momentNm, flangeAxis } = {}) {
  const index = AXIS_INDEX[flangeAxis];
  if (index === undefined) throw inputError(`flangeAxis must be one of: ${NC3658_FLANGE_AXIS_VALUES.join(', ')}.`, 'flangeAxis');
  if (!Array.isArray(momentNm) || momentNm.length !== 3) throw inputError('momentNm must have three components.', 'momentNm');
  const m = momentNm.map((value, i) => {
    const number = Number(value);
    if (!Number.isFinite(number)) throw inputError(`momentNm[${i}] must be a finite number.`, 'momentNm');
    return number;
  });
  const inPlane = m.filter((_, i) => i !== index);
  return Object.freeze({
    flangeAxis,
    bendingMomentNm: Math.hypot(inPlane[0], inPlane[1]),
    torsionalMomentNm: Math.abs(m[index]),
  });
}
