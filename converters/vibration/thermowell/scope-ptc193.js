// Thermowell geometry scope of ASME PTC 19.3 TW-2016 (Tables 4-1-1 and 4-2-1), as published in
// WIKA data sheet IN 00.15, edition 08/2025, page 8. Read 23 Dec 2026 from
// https://www.wika.com/media/Technical-information/English/ds_in0015_en_co.pdf
// This checks only whether a thermowell lies inside that scope. The wake frequency, stress and pressure checks
// of PTC 19.3 TW need the standard itself, so they are not done here.

export const THERMOWELL_SCOPE_SOURCE = Object.freeze({
  document: 'WIKA data sheet IN 00.15 (08/2025), p. 8, quoting ASME PTC 19.3 TW-2016 Tables 4-1-1 and 4-2-1',
  url: 'https://www.wika.com/media/Technical-information/English/ds_in0015_en_co.pdf',
});
export const THERMOWELL_SHANK_TYPES = Object.freeze(['TAPERED', 'STRAIGHT', 'STEPPED']);
export const THERMOWELL_ONE_PIECE = Object.freeze(['YES', 'NO']);

// All lengths in mm. Each range is inclusive.
export const THERMOWELL_SCOPE_LIMITS = Object.freeze({
  TAPERED: Object.freeze({ length: [63.5, 609.6], bore: [3.175, 20.9], tip: [9.2, 46.5], taper: [0.58, 1], boreRatio: [0.16, 0.71], aspectMin: 2, wallMin: 3 }),
  STEPPED: Object.freeze({ length: [127, 609.6], bore: [6.1, 6.7], stepRatio: Object.freeze({ 12.7: [0.5, 0.8], 22.2: [0.583, 0.875] }), stepLengthRatio: [0, 0.6], aspectMin: 2, wallMin: 3 }),
});
const ONE_PIECE_NOTE = 'Insertion lengths above 609.6 mm are permissible for a one-piece design (WIKA IN 00.15 p. 8, note 1).';
const TOL = 1e-9;
const STEP_TIP_TOL = 0.05;

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null));
const err = (code, message, field) => ({ code, message, field });
const within = (v, [lo, hi]) => v >= lo - TOL && v <= hi + TOL;
const round = (v, n = 4) => Number(v.toFixed(n));

function readInputs(input) {
  const shankType = String(input.shankType ?? '').trim().toUpperCase();
  const v = {
    shankType, L: num(input.insertionLengthMm), A: num(input.rootDiameterMm), B: num(input.tipDiameterMm),
    d: num(input.boreDiameterMm), Ls: num(input.stepLengthMm), onePiece: String(input.onePieceDesign ?? '').trim().toUpperCase(),
  };
  if (shankType === 'STRAIGHT' && v.A === null) v.A = v.B;
  return v;
}

function inputErrors(v) {
  if (!THERMOWELL_SHANK_TYPES.includes(v.shankType)) return [err('SHANK_TYPE_REQUIRED', `Choose the shank type: ${THERMOWELL_SHANK_TYPES.join(', ')}.`, 'shankType')];
  const need = [['L', 'insertionLengthMm', 'insertion length L'], ['B', 'tipDiameterMm', 'tip diameter B'], ['d', 'boreDiameterMm', 'bore diameter d'], ['A', 'rootDiameterMm', 'root diameter A']];
  if (v.shankType === 'STEPPED') need.push(['Ls', 'stepLengthMm', 'step length Ls']);
  const errors = need.filter(([k]) => v[k] === null).map(([, field, label]) => err(`${field.toUpperCase()}_REQUIRED`, `Enter the ${label}.`, field));
  if (errors.length) return errors;
  for (const [k, field, label] of need) if (v[k] <= 0 && !(k === 'Ls' && v[k] === 0)) errors.push(err('INPUT_INVALID', `The ${label} must be above zero.`, field));
  if (v.d >= v.B) errors.push(err('INPUT_INVALID', 'The bore d must be smaller than the tip diameter B.', 'boreDiameterMm'));
  if (v.B > v.A + TOL) errors.push(err('INPUT_INVALID', 'The tip diameter B must not exceed the root diameter A.', 'tipDiameterMm'));
  if (v.shankType === 'STRAIGHT' && Math.abs(v.A - v.B) > TOL) errors.push(err('INPUT_INVALID', 'A straight shank has the same root and tip diameter.', 'rootDiameterMm'));
  if (v.shankType === 'STEPPED' && v.Ls >= v.L) errors.push(err('INPUT_INVALID', 'The step length Ls must be shorter than the insertion length L.', 'stepLengthMm'));
  return errors;
}

const check = (id, label, observed, range, passed, note) => ({ id, label, observed, min: range?.[0] ?? null, max: range?.[1] ?? null, status: passed === null ? 'INDETERMINATE' : passed ? 'PASS' : 'FAIL', note: note ?? null });

function lengthCheck(v, range) {
  if (v.L <= range[1] + TOL) return check('LENGTH', 'Insertion length L (mm)', v.L, range, v.L >= range[0] - TOL);
  if (v.onePiece === 'YES') return check('LENGTH', 'Insertion length L (mm)', v.L, range, true, ONE_PIECE_NOTE);
  return check('LENGTH', 'Insertion length L (mm)', v.L, range, v.onePiece === 'NO' ? false : null, ONE_PIECE_NOTE);
}

function commonChecks(v, lim) {
  const wall = (v.B - v.d) / 2;
  return [
    lengthCheck(v, lim.length),
    check('BORE', 'Bore diameter d (mm)', v.d, lim.bore, within(v.d, lim.bore)),
    check('ASPECT', 'Aspect ratio L / B', round(v.L / v.B), [lim.aspectMin, null], v.L / v.B >= lim.aspectMin - TOL),
    check('WALL', 'Minimum wall (B - d) / 2 (mm)', round(wall, 3), [lim.wallMin, null], wall >= lim.wallMin - TOL),
  ];
}

function taperedChecks(v) {
  const lim = THERMOWELL_SCOPE_LIMITS.TAPERED;
  return [
    ...commonChecks(v, lim),
    check('TIP', 'Tip diameter B (mm)', v.B, lim.tip, within(v.B, lim.tip)),
    check('TAPER', 'Taper ratio B / A', round(v.B / v.A), lim.taper, within(v.B / v.A, lim.taper)),
    check('BORE_RATIO', 'Bore ratio d / B', round(v.d / v.B), lim.boreRatio, within(v.d / v.B, lim.boreRatio)),
  ];
}

function steppedChecks(v) {
  const lim = THERMOWELL_SCOPE_LIMITS.STEPPED;
  const tipKey = Object.keys(lim.stepRatio).find((b) => Math.abs(Number(b) - v.B) <= STEP_TIP_TOL);
  const ratio = v.B / v.A;
  const stepCheck = tipKey
    ? check('STEP_RATIO', `Step ratio B / A at B = ${tipKey} mm`, round(ratio), lim.stepRatio[tipKey], within(ratio, lim.stepRatio[tipKey]))
    : check('STEP_RATIO', 'Step ratio B / A', round(ratio), null, false, 'PTC 19.3 TW gives the step ratio only for a step diameter B of 12.7 mm or 22.2 mm.');
  return [...commonChecks(v, lim), stepCheck, check('STEP_LENGTH', 'Step length ratio Ls / L', round(v.Ls / v.L), lim.stepLengthRatio, within(v.Ls / v.L, lim.stepLengthRatio))];
}

/** Checks a thermowell's geometry against the PTC 19.3 TW-2016 scope. Never runs the stress or frequency checks. */
export function evaluateThermowellScope(input = {}) {
  const v = readInputs(input);
  const errors = inputErrors(v);
  if (errors.length) return { ok: false, errors };
  const checks = v.shankType === 'STEPPED' ? steppedChecks(v) : taperedChecks(v);
  const failed = checks.filter((c) => c.status === 'FAIL').map((c) => c.id);
  const open = checks.filter((c) => c.status === 'INDETERMINATE').map((c) => c.id);
  return {
    ok: true, shankType: v.shankType, checks, failed, open,
    inScope: failed.length === 0 && open.length === 0,
    wallMm: round((v.B - v.d) / 2, 3), aspectRatio: round(v.L / v.B), taperRatio: round(v.B / v.A), boreRatio: round(v.d / v.B),
    stepLengthRatio: v.shankType === 'STEPPED' ? round(v.Ls / v.L) : null,
    source: THERMOWELL_SCOPE_SOURCE,
  };
}
