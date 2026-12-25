// EI AVIFF Guidelines, 2nd edition, Flowchart T2-6 (page 61): likelihood of failure at one welded discontinuity,
// worked out from the discontinuity's own geometry and sound power. Nothing here falls back to the D.2.3 worked
// example: a missing value stops the calculation with the value named.
//
//   s  = 91.9 - Dext/T                                                         Flowchart T2-6, page 61
//   a  = 3.28e-7 (Dext/T)^3 - 8.503e-5 (Dext/T)^2 + 7.063e-3 (Dext/T) + 0.816   Flowchart T2-6, page 61
//   B  = a (PWL - 0.112762 s - 0.001812 s^2 + 4.307277e-5 s^3)                  Flowchart T2-6, page 61
//   log10 N from B by the errata feed equation                                  EI official errata 1, page 61
//   FLM1 = -0.07 + 0.91 r + 1.32/r - 0.48 r^1.5 + 0.065 r^2 if r = Dext/dext < 10, else 0.5
//   FLM2 = 0.29 + 0.09 tanh[(PWL - 172)/2.9] for a weldolet type fitting only
//   FLM3 = 0.263 + 0.087 tanh[(PWL - 172)/2.9] for duplex piping only
//   Lf = -0.1303 ln(N) + 3.1, taken as 0 if <= 0 and 1 if >= 1; LOF = Lf if Lf >= 0.5, else 0.29
// PWL is the total sound power at the discontinuity (Flowchart T2-5), Dext and T the main line's outside diameter
// and wall thickness, dext the branch outside diameter.
import { AIV_T2_6_ERRATA_FEED_EQUATION } from './aiv-errata-evidence.js';

const T26 = 'EI AVIFF Guidelines 2nd ed., Flowchart T2-6, page 61';
export const AIV_T26_SOURCES = Object.freeze({
  s: `${T26}: s = 91.9 - Dext/T`,
  a: `${T26}: a = 3.28e-7 (Dext/T)^3 - 8.503e-5 (Dext/T)^2 + 7.063e-3 (Dext/T) + 0.816`,
  B: `${T26}: B = a (PWL - 0.112762 s - 0.001812 s^2 + 4.307277e-5 s^3)`,
  log10N: `${AIV_T2_6_ERRATA_FEED_EQUATION.locator} (errata to ${T26})`,
  FLM1: `${T26}: FLM1 formula when Dext/dext < 10, else 0.5`,
  FLM2: `${T26}: FLM2 for a weldolet type fitting`,
  FLM3: `${T26}: FLM3 for duplex piping`,
  Lf: `${T26}: Lf = -0.1303 ln(N) + 3.1, limited to 0..1; LOF = Lf if Lf >= 0.5, else 0.29`,
});

const OVERRIDABLE = Object.freeze(['A', 'S', 'B', 'FLM1']);

function lengthMm(quantity, label) {
  const value = Number(quantity?.value);
  const unit = String(quantity?.unit ?? '').trim();
  if (!(value > 0)) {
    throw new TypeError(`AIV discontinuity needs ${label} (EI Flowchart T2-6); it is missing, and no example value is used in its place.`);
  }
  if (unit === 'mm') return value;
  if (unit === 'm') return value * 1000;
  throw new TypeError(`AIV ${label} must use mm or m.`);
}

export function eiT26StressParameters(dOverT, pointPwlDb) {
  const s = 91.9 - dOverT;
  const a = 3.28e-7 * dOverT ** 3 - 8.503e-5 * dOverT ** 2 + 7.063e-3 * dOverT + 0.816;
  const B = a * (pointPwlDb - 0.112762 * s - 0.001812 * s ** 2 + 4.307277e-5 * s ** 3);
  return { A: a, S: s, B };
}

export function eiT26Log10N(B) {
  const c = AIV_T2_6_ERRATA_FEED_EQUATION.coefficients;
  return c.c0 + c.cLog10B * Math.log10(B) + c.cInvSqrtB / Math.sqrt(B) + c.cInvBPower / (B ** 0.1);
}

export function eiT26Flm1(ratio) {
  if (!(ratio < 10)) return 0.5;
  return -0.07 + 0.91 * ratio + 1.32 / ratio - 0.48 * ratio ** 1.5 + 0.065 * ratio ** 2;
}

export const eiT26Flm2 = (pwl) => 0.29 + 0.09 * Math.tanh((pwl - 172) / 2.9);
export const eiT26Flm3 = (pwl) => 0.263 + 0.087 * Math.tanh((pwl - 172) / 2.9);

export function eiT26Lof(N) {
  const unlimited = -0.1303 * Math.log(N) + 3.1;
  const Lf = Math.min(1, Math.max(0, unlimited));
  return { LfUnlimited: unlimited, Lf, lof: Lf >= 0.5 ? Lf : 0.29 };
}

// Values the user entered in place of the calculated ones: { A, S, B, FLM1, source }. Each one is reported.
function enteredValues(overrides) {
  if (!overrides || typeof overrides !== 'object') return {};
  const out = {};
  for (const key of OVERRIDABLE) {
    if (overrides[key] === undefined || overrides[key] === null || overrides[key] === '') continue;
    const value = Number(overrides[key]);
    if (!Number.isFinite(value) || value <= 0) throw new TypeError(`AIV entered ${key} must be a number greater than 0.`);
    out[key] = value;
  }
  if (Object.keys(out).length && !String(overrides.source ?? '').trim()) {
    throw new TypeError('AIV entered T2-6 values need their source.');
  }
  return out;
}

function geometryOf(assessment) {
  const mainOutsideDiameterMm = lengthMm(assessment?.mainOutsideDiameter, 'the main line outside diameter (Dext)');
  const mainWallThicknessMm = lengthMm(assessment?.mainWallThickness, 'the main line wall thickness (T)');
  const branchOutsideDiameterMm = lengthMm(assessment?.branchOutsideDiameter, 'the branch outside diameter (dext)');
  return { mainOutsideDiameterMm, mainWallThicknessMm, branchOutsideDiameterMm };
}

function fittingFactors(assessment, pwl, warnings) {
  const weldolet = assessment?.assessmentType === 'WELDOLET';
  const duplex = assessment?.duplexState === 'YES';
  if (assessment?.duplexState === 'UNRESOLVED') {
    warnings.push({ code: 'AIV_DUPLEX_STATE_UNRESOLVED', message: 'Duplex state is unresolved, so FLM3 is not applied. If the piping is duplex, the LOF is higher.' });
  }
  return { weldolet, duplex, FLM2: weldolet ? eiT26Flm2(pwl) : null, FLM3: duplex ? eiT26Flm3(pwl) : null };
}

function fatigueChain(N, FLM1, factors) {
  const NAfterFLM1 = N * FLM1;
  const NAfterFLM2 = NAfterFLM1 * (factors.FLM2 ?? 1);
  const NAfterFLM3 = NAfterFLM2 * (factors.FLM3 ?? 1);
  return {
    NAfterFLM1,
    FLM2: factors.FLM2, FLM2Applied: factors.weldolet, NAfterFLM2,
    FLM3: factors.FLM3, FLM3Applied: factors.duplex, NAfterFLM3,
    ...eiT26Lof(NAfterFLM3),
  };
}

function enteredNote(entered, source, warnings) {
  const keys = Object.keys(entered);
  if (!keys.length) return null;
  warnings.push({ code: 'AIV_T26_VALUES_ENTERED', message: `${keys.join(', ')} entered by the user, not calculated from this discontinuity (${source}).` });
  return { ...entered, source };
}

export function calculateEiT26Discontinuity({ assessment, pointPwlDb }) {
  const pwl = Number(pointPwlDb);
  if (!Number.isFinite(pwl)) throw new TypeError('AIV discontinuity needs the sound power at the discontinuity.');
  const geometry = geometryOf(assessment);
  const entered = enteredValues(assessment?.t26EnteredValues);
  const warnings = [];
  const dOverT = geometry.mainOutsideDiameterMm / geometry.mainWallThicknessMm;
  const calculated = eiT26StressParameters(dOverT, pwl);
  const B = entered.B ?? calculated.B;
  const log10N = eiT26Log10N(B);
  const diameterRatio = geometry.mainOutsideDiameterMm / geometry.branchOutsideDiameterMm;
  const calculatedFLM1FromGeometry = eiT26Flm1(diameterRatio);
  const FLM1 = entered.FLM1 ?? calculatedFLM1FromGeometry;
  const chain = fatigueChain(10 ** log10N, FLM1, fittingFactors(assessment, pwl, warnings));
  return {
    model: 'EI_T2_6_FROM_GEOMETRY',
    ...geometry,
    pointPwlDb: pwl,
    dOverT,
    A: entered.A ?? calculated.A, S: entered.S ?? calculated.S, B,
    calculatedA: calculated.A, calculatedS: calculated.S, calculatedB: calculated.B,
    log10N, N: 10 ** log10N,
    diameterRatio, FLM1, calculatedFLM1FromGeometry,
    FLM1Rule: diameterRatio < 10 ? 'FORMULA_RATIO_LT_10' : 'HALF_RATIO_GE_10',
    ...chain,
    enteredValues: enteredNote(entered, assessment?.t26EnteredValues?.source, warnings),
    sources: AIV_T26_SOURCES,
    warnings,
  };
}
