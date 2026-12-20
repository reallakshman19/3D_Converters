// Welded branch connection reinforcement by area replacement, ASME B31.3 para. 304.3.3 (Fig. 304.3.3),
// as implemented in the controlled workbook PEC-EN-VSS-L-3478 Rev 0 ("Appendix 1. Calculation").
// Self-contained: no imports. Lengths in mm, stresses and pressure in MPa, angle in degrees.
//
//   t   = P·D / (2·(S·E·W + P·Y))                pressure design thickness, 304.1.2 Eq. (3a), header and branch
//   T   = T̄·(1 − tol%) or T̄ − tol               minimum wall (nominal less mill tolerance); same for the pad Tr
//   d1  = (Db − 2(Tb − cb)) / sinβ
//   d2  = max(d1, (Tb − cb) + (Th − ch) + d1/2), not more than Dh
//   L4  = min(2.5(Th − ch), 2.5(Tb − cb) + Tr)
//   A1  = th·d1·(2 − sinβ)                        required area
//   A2  = (2d2 − d1)(Th − th − ch)                excess run wall
//   A3  = 2·L4·(Tb − tb − cb)/sinβ, reduced by Sb/Sh when Sb < Sh (workbook: MIN(A3, A3·Sb/Sh))
//   A4  = pad + branch weld + pad weld inside the zone
//         pad = min(Tr, L4)·(min(Dr, 2d2) − Db/sinβ), reduced by Sr/Sh when Sr < Sh
//         45° fillets, throat tc and tr: area 2·tc² and 2·tr², less the part outside the zone (workbook geometry)
//   adequate when A2 + A3 + A4 ≥ A1

export const BRANCH_REINFORCEMENT_METHOD = 'B313_304_3_3_AREA_REPLACEMENT_PEC_EN_VSS_L_3478';
export const BRANCH_WELD_AREA_BASES = Object.freeze(['CODE_MINIMUM_328_5_4', 'ENTERED_THROAT', 'EXCLUDED']);

const SQRT2 = Math.SQRT2;
const DEG = Math.PI / 180;

function fail(field, message, code = 'INPUT_INVALID') {
  const error = new RangeError(message);
  error.code = code;
  error.field = field;
  throw error;
}

function finite(value, field) {
  const number = Number(value);
  if (value === null || value === undefined || value === '' || !Number.isFinite(number)) fail(field, `${field} must be a finite number.`);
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

function factor(value, field, { allowZero = false } = {}) {
  const number = finite(value, field);
  if ((allowZero ? number < 0 : number <= 0) || number > 1) fail(field, `${field} must be ${allowZero ? '>= 0' : '> 0'} and <= 1.`);
  return number;
}

function has(value) {
  return value !== null && value !== undefined && value !== '';
}

// Exactly one of percent / absolute, as the workbook's "Do not enter values for both" guard.
function millTolerance(tol, field) {
  const percent = has(tol?.percent) ? finite(tol.percent, `${field}.percent`) : null;
  const absoluteMm = has(tol?.absoluteMm) ? finite(tol.absoluteMm, `${field}.absoluteMm`) : null;
  if ((percent === null) === (absoluteMm === null)) fail(field, `${field}: enter either a percent or an absolute mill tolerance, not both or neither.`);
  if (percent !== null && (percent < 0 || percent >= 100)) fail(field, `${field}.percent must be >= 0 and < 100.`);
  if (absoluteMm !== null && absoluteMm < 0) fail(field, `${field}.absoluteMm must be zero or more.`);
  return percent !== null ? { basis: 'percent', percent } : { basis: 'absolute', absoluteMm };
}

function minimumWall(nominal, tol) {
  return tol.basis === 'percent' ? nominal * (1 - tol.percent / 100) : nominal - tol.absoluteMm;
}

function pipe(input, field) {
  const p = input ?? {};
  return {
    outsideDiameterMm: positive(p.outsideDiameterMm, `${field}.outsideDiameterMm`),
    nominalThicknessMm: positive(p.nominalThicknessMm, `${field}.nominalThicknessMm`),
    allowableStressMPa: positive(p.allowableStressMPa, `${field}.allowableStressMPa`),
    qualityFactorE: factor(p.qualityFactorE, `${field}.qualityFactorE`),
    weldStrengthFactorW: factor(p.weldStrengthFactorW, `${field}.weldStrengthFactorW`),
    coefficientY: factor(p.coefficientY, `${field}.coefficientY`, { allowZero: true }),
    corrosionAllowanceMm: nonNegative(p.corrosionAllowanceMm, `${field}.corrosionAllowanceMm`),
    millTolerance: millTolerance(p.millTolerance, `${field}.millTolerance`),
  };
}

function normalize(input = {}) {
  const designPressureMPa = positive(input.designPressureMPa, 'designPressureMPa');
  const header = pipe(input.header, 'header');
  const branch = pipe(input.branch, 'branch');
  const angleDeg = finite(input.branch?.angleDeg, 'branch.angleDeg');
  let pad = null;
  if (input.pad) {
    pad = {
      outsideDiameterMm: positive(input.pad.outsideDiameterMm, 'pad.outsideDiameterMm'),
      nominalThicknessMm: positive(input.pad.nominalThicknessMm, 'pad.nominalThicknessMm'),
      allowableStressMPa: positive(input.pad.allowableStressMPa, 'pad.allowableStressMPa'),
      millTolerance: millTolerance(input.pad.millTolerance, 'pad.millTolerance'),
    };
  }
  const basis = input.welds?.basis;
  if (!BRANCH_WELD_AREA_BASES.includes(basis)) fail('welds.basis', `welds.basis must be one of ${BRANCH_WELD_AREA_BASES.join(', ')}.`);
  const welds = { basis, branchThroatMm: null, padThroatMm: null };
  if (basis === 'ENTERED_THROAT') {
    welds.branchThroatMm = nonNegative(input.welds.branchThroatMm, 'welds.branchThroatMm');
    if (pad) welds.padThroatMm = nonNegative(input.welds.padThroatMm, 'welds.padThroatMm');
  }
  return { designPressureMPa, header, branch: { ...branch, angleDeg }, pad, welds };
}

function pressureDesignThickness(P, p) {
  return (P * p.outsideDiameterMm) / (2 * (p.allowableStressMPa * p.qualityFactorE * p.weldStrengthFactorW + P * p.coefficientY));
}

// 304.1.2 Eq. (3a) envelope (same limits as converters/b313-thickness): t < D/6 and P/(S·E) <= 0.385.
function thicknessEnvelope(P, p, t, field) {
  const pOverSE = P / (p.allowableStressMPa * p.qualityFactorE);
  return [
    { id: `${field}.P_OVER_SE`, value: pOverSE, limit: 0.385, operator: '<=', pass: pOverSE <= 0.385 },
    { id: `${field}.T_OVER_D`, value: t / p.outsideDiameterMm, limit: 1 / 6, operator: '<', pass: t < p.outsideDiameterMm / 6 },
  ];
}

// 304.3.1(b) validity, also data sheet 6.3 to 6.5 of PEC-EN-VSS-L-3478.
function branchEnvelope({ Dh, Th, Db, angleDeg }) {
  const dOverT = Dh / Th;
  const dbOverDh = Db / Dh;
  const ratioRule = dOverT < 100
    ? { id: 'DB_OVER_DH_WHEN_DH_OVER_TH_LT_100', value: dbOverDh, limit: 1, operator: '<=', pass: dbOverDh <= 1 }
    : { id: 'DB_OVER_DH_WHEN_DH_OVER_TH_GE_100', value: dbOverDh, limit: 0.5, operator: '<', pass: dbOverDh < 0.5 };
  return [
    { id: 'DH_OVER_TH', value: dOverT, limit: 100, operator: 'info', pass: true },
    ratioRule,
    { id: 'BRANCH_ANGLE_MIN', value: angleDeg, limit: 45, operator: '>=', pass: angleDeg >= 45 },
    { id: 'BRANCH_ANGLE_MAX', value: angleDeg, limit: 90, operator: '<=', pass: angleDeg <= 90 },
  ];
}

// Two 45° fillets with throat a, legs a·√2: area 2·a². Trim the part beyond `limit`, measured from `start` along the leg.
function weldAreaInZone(throat, start, limit) {
  const full = 2 * throat * throat;
  const end = start + throat * SQRT2;
  if (end <= limit) return { full, inZone: full };
  if (start >= limit) return { full, inZone: 0 };
  const excess = end - limit;
  return { full, inZone: full - excess * excess };
}

export function calculateBranchReinforcement(input = {}) {
  const n = normalize(input);
  const P = n.designPressureMPa;
  const { header: h, branch: b, pad } = n;

  const th = pressureDesignThickness(P, h);
  const tb = pressureDesignThickness(P, b);
  const Th = minimumWall(h.nominalThicknessMm, h.millTolerance);
  const Tb = minimumWall(b.nominalThicknessMm, b.millTolerance);
  const Tr = pad ? minimumWall(pad.nominalThicknessMm, pad.millTolerance) : 0;
  if (!(Th > 0)) fail('header.millTolerance', 'Header minimum wall after mill tolerance must be greater than zero.');
  if (!(Tb > 0)) fail('branch.millTolerance', 'Branch minimum wall after mill tolerance must be greater than zero.');
  if (pad && !(Tr > 0)) fail('pad.millTolerance', 'Pad minimum thickness after mill tolerance must be greater than zero.');

  const ch = h.corrosionAllowanceMm;
  const cb = b.corrosionAllowanceMm;
  const Dh = h.outsideDiameterMm;
  const Db = b.outsideDiameterMm;

  const envelope = [
    ...thicknessEnvelope(P, h, th, 'HEADER'),
    ...thicknessEnvelope(P, b, tb, 'BRANCH'),
    ...branchEnvelope({ Dh, Th, Db, angleDeg: b.angleDeg }),
  ];
  const failedEnvelope = envelope.filter((item) => !item.pass);
  if (failedEnvelope.length) {
    const error = new RangeError(`Outside the B31.3 304.1.2 / 304.3.1(b) scope of this method: ${failedEnvelope.map((item) => item.id).join(', ')}.`);
    error.code = 'OUTSIDE_METHOD_SCOPE';
    error.details = { envelope };
    throw error;
  }

  const sinB = Math.sin(b.angleDeg * DEG);
  const d1 = (Db - 2 * (Tb - cb)) / sinB;
  const d2Uncapped = Math.max(d1, (Tb - cb) + (Th - ch) + d1 / 2);
  const d2 = Math.min(d2Uncapped, Dh);
  const L4 = Math.min(2.5 * (Th - ch), 2.5 * (Tb - cb) + Tr);

  const A1 = th * d1 * (2 - sinB);
  const A2 = (2 * d2 - d1) * (Th - th - ch);
  const branchStressRatio = b.allowableStressMPa / h.allowableStressMPa;
  const A3Unreduced = (2 * L4 * (Tb - tb - cb)) / sinB;
  const A3 = Math.min(A3Unreduced, A3Unreduced * branchStressRatio);

  let padArea = 0;
  let padAreaUnreduced = 0;
  let padStressRatio = null;
  let effectivePadWidth = null;
  let effectivePadThickness = null;
  if (pad) {
    effectivePadWidth = Math.min(pad.outsideDiameterMm, 2 * d2);
    effectivePadThickness = Math.min(Tr, L4);
    const holeLength = Db / sinB;
    if (!(effectivePadWidth > holeLength)) {
      fail('pad.outsideDiameterMm', 'Pad width inside the reinforcement zone must exceed the branch hole length Db/sinβ.');
    }
    padAreaUnreduced = effectivePadThickness * (effectivePadWidth - holeLength);
    padStressRatio = pad.allowableStressMPa / h.allowableStressMPa;
    padArea = padAreaUnreduced * Math.min(1, padStressRatio);
  }

  let branchThroat = 0;
  let padThroat = 0;
  if (n.welds.basis === 'CODE_MINIMUM_328_5_4') {
    branchThroat = Math.min(0.7 * b.nominalThicknessMm, 6);
    padThroat = pad ? 0.5 * pad.nominalThicknessMm : 0;
  } else if (n.welds.basis === 'ENTERED_THROAT') {
    branchThroat = n.welds.branchThroatMm;
    padThroat = pad ? n.welds.padThroatMm : 0;
  }
  // Branch weld sits on the pad (or the run): base at height Tr above the run surface, trimmed at L4.
  const branchWeld = weldAreaInZone(branchThroat, Tr, L4);
  // Pad weld at the pad edge Dr/2 from the branch axis, trimmed at the zone half-width d2.
  const padWeld = pad ? weldAreaInZone(padThroat, pad.outsideDiameterMm / 2, d2) : { full: 0, inZone: 0 };

  const A4 = padArea + branchWeld.inZone + padWeld.inZone;
  const available = A2 + A3 + A4;
  const adequate = available >= A1;

  return {
    method: BRANCH_REINFORCEMENT_METHOD,
    inputs: n,
    headerPressureDesignThicknessMm: th,
    branchPressureDesignThicknessMm: tb,
    headerMinimumThicknessMm: Th,
    branchMinimumThicknessMm: Tb,
    padMinimumThicknessMm: Tr,
    openingLengthD1Mm: d1,
    zoneHalfWidthD2Mm: d2,
    zoneHalfWidthD2UncappedMm: d2Uncapped,
    zoneHeightL4Mm: L4,
    effectivePadWidthMm: effectivePadWidth,
    effectivePadThicknessMm: effectivePadThickness,
    branchWeldThroatMm: branchThroat,
    padWeldThroatMm: padThroat,
    requiredAreaA1Mm2: A1,
    runExcessAreaA2Mm2: A2,
    branchExcessAreaA3Mm2: A3,
    branchExcessAreaA3UnreducedMm2: A3Unreduced,
    branchStressRatio,
    padAreaMm2: padArea,
    padAreaUnreducedMm2: padAreaUnreduced,
    padStressRatio,
    branchWeldAreaFullMm2: branchWeld.full,
    branchWeldAreaMm2: branchWeld.inZone,
    padWeldAreaFullMm2: padWeld.full,
    padWeldAreaMm2: padWeld.inZone,
    otherAreaA4Mm2: A4,
    availableAreaMm2: available,
    areaUtilization: A1 / available,
    areaMarginMm2: available - A1,
    adequate,
    runWallExcessMm: Th - th - ch,
    branchWallExcessMm: Tb - tb - cb,
    envelope,
  };
}
