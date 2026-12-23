// Thermowell frequency, stress and pressure checks in the form of ASME PTC 19.3 TW, built only from what is public:
// the relationships that ASME's own worked example states ("Proper Design of a Thermowell in Power Piping", ASME
// PTC 19.3 TW example problem, asme.org) and textbook beam and pressure formulas. The factors that need the standard
// itself (Hf, Ha,f, Ha,s, Hc, GSP, Kt, the fatigue limit Sf, the shank and tip pressure ratings, the Strouhal number
// and the force coefficients) are required inputs with no defaults. All inputs are SI; lengths in mm.

export const THERMOWELL_STRESS_SOURCE = Object.freeze({
  document: 'ASME PTC 19.3 TW example problem "Proper Design of a Thermowell in Power Piping" (ASME, to PTC 19.3 TW-2010)',
  url: 'https://Asme.org/wwwasmeorg/media/ResourceFiles/AboutASME/PTC-19-3-TW-Example_Problem.pdf',
});
export const BEAM_CONSTANT = 1.875; // first cantilever mode root, beta1 L
export const FREQUENCY_RATIO_LIMIT = 0.4; // example eq. (6-8-7): fs < 0.4 fc
export const STEADY_STRESS_FACTOR = 1.5; // example eq. (6-12-2): von Mises <= 1.5 S

const NUMBER_FIELDS = Object.freeze([
  ['rootDiameterMm', 'Root diameter A'], ['tipDiameterMm', 'Tip diameter B'], ['boreDiameterMm', 'Bore diameter d'],
  ['unsupportedLengthMm', 'Unsupported length L'], ['fluidDensityKgM3', 'Fluid density'], ['fluidViscosityPaS', 'Fluid viscosity'],
  ['velocityMS', 'Fluid velocity V'], ['pressureMPa', 'Operating pressure P'], ['elasticModulusGPa', 'Modulus at temperature E'],
  ['referenceModulusGPa', 'Reference modulus E_ref'], ['allowableStressMPa', 'Allowable stress S'], ['fatigueLimitMPa', 'Fatigue limit Sf'],
  ['environmentFactor', 'Environment factor FE'], ['materialDensityKgM3', 'Thermowell material density'], ['dampingRatio', 'Damping ratio'],
  ['strouhalNumber', 'Strouhal number Ns'], ['steadyDragCoefficient', 'Steady drag coefficient C_D'], ['cyclicDragCoefficient', 'Cyclic drag coefficient C_d'],
  ['liftCoefficient', 'Lift coefficient C_l'], ['hf', 'Non-uniform shank factor Hf'], ['haFluid', 'Fluid added-mass factor Ha,f'],
  ['haSensor', 'Sensor added-mass factor Ha,s'], ['hc', 'Mounting compliance factor Hc'], ['gsp', 'Bending geometry factor GSP'],
  ['kt', 'Stress concentration factor Kt'], ['shankPressureRatingMPa', 'Shank pressure rating Pc'], ['tipPressureRatingMPa', 'Tip pressure rating Pt'],
]);
export const THERMOWELL_STRESS_FIELDS = NUMBER_FIELDS;

function readNumbers(input) {
  const v = {}, errors = [];
  for (const [key, label] of NUMBER_FIELDS) {
    const raw = input[key];
    const n = raw === '' || raw == null ? NaN : Number(raw);
    if (!Number.isFinite(n)) errors.push({ code: `${key.toUpperCase()}_REQUIRED`, field: key, message: `${label} is required.` });
    else if (!(n > 0)) errors.push({ code: 'INPUT_INVALID', field: key, message: `${label} must be > 0.` });
    else v[key] = n;
  }
  return { v, errors };
}

function geometryErrors(v) {
  const e = [];
  if (v.boreDiameterMm >= v.tipDiameterMm) e.push({ code: 'INPUT_INVALID', field: 'boreDiameterMm', message: 'Bore d must be smaller than tip B.' });
  if (v.tipDiameterMm > v.rootDiameterMm) e.push({ code: 'INPUT_INVALID', field: 'tipDiameterMm', message: 'Tip B must not exceed root A.' });
  if (v.dampingRatio >= 0.5) e.push({ code: 'INPUT_INVALID', field: 'dampingRatio', message: 'Damping ratio must be below 0.5.' });
  return e;
}

/** Natural frequencies: example eqs. (6-5-1), (6-5-6), (6-6-1). */
export function thermowellFrequencies(v) {
  const A = v.rootDiameterMm / 1e3, B = v.tipDiameterMm / 1e3, d = v.boreDiameterMm / 1e3, L = v.unsupportedLengthMm / 1e3;
  const Da = (A + B) / 2;
  const I = Math.PI * (Da ** 4 - d ** 4) / 64;
  const m = v.materialDensityKgM3 * Math.PI * (Da ** 2 - d ** 2) / 4;
  const fa = (BEAM_CONSTANT ** 2 / (2 * Math.PI)) * Math.sqrt(v.elasticModulusGPa * 1e9 * I / (m * L ** 4));
  const fn = v.hf * v.haFluid * v.haSensor * fa;
  return { A, B, d, L, Da, I, m, fa, fn, fc: v.hc * fn };
}

/** Flow terms: Reynolds (6-4-3), shedding frequency (6-4-1), in-line resonance velocity (6-8-3), magnification (6-9-1, 6-9-2). */
export function thermowellFlow(v, f) {
  const q = 0.5 * v.fluidDensityKgM3 * v.velocityMS ** 2;
  const fs = v.strouhalNumber * v.velocityMS / f.B;
  const r = fs / f.fc, rIn = 2 * fs / f.fc;
  return {
    re: v.fluidDensityKgM3 * v.velocityMS * f.B / v.fluidViscosityPaS, q, fs, r, rIn,
    vIr: f.B * f.fc / (2 * v.strouhalNumber),
    fm: r < 1 ? 1 / (1 - r ** 2) : null, fmIn: rIn < 1 ? 1 / (1 - rIn ** 2) : null,
  };
}

/** Pressure stresses (6-11-1 to 6-11-3), steady drag stress (6-10-4) and von Mises (6-12-2), Pa. */
export function thermowellSteadyStress(v, f, fl) {
  const P = v.pressureMPa * 1e6, k = (f.d / f.A) ** 2;
  const sr = P, st = P * (1 + k) / (1 - k), sa = P / (1 - k);
  const sD = v.gsp * v.steadyDragCoefficient * fl.q;
  const sMax = sD + sa;
  const vonMises = Math.sqrt(0.5 * ((st - sr) ** 2 + (sMax - st) ** 2 + (sMax - sr) ** 2));
  return { sr, st, sa, sD, sMax, vonMises, limit: STEADY_STRESS_FACTOR * v.allowableStressMPa * 1e6 };
}

/** Cyclic stresses (6-10-5, 6-10-6), peak (6-12-3) and fatigue limit (6-12-5, 6-12-6), Pa. */
export function thermowellDynamicStress(v, f, fl) {
  const ft = v.elasticModulusGPa / v.referenceModulusGPa;
  const limit = ft * v.environmentFactor * v.fatigueLimitMPa * 1e6;
  const qIr = 0.5 * v.fluidDensityKgM3 * fl.vIr ** 2;
  const sdIr = v.gsp * (1 / (2 * v.dampingRatio)) * v.cyclicDragCoefficient * qIr;
  const resonance = { qIr, sdIr, soIr: v.kt * sdIr, magnification: 1 / (2 * v.dampingRatio) };
  if (fl.fm == null || fl.fmIn == null) return { ft, limit, sd: null, sl: null, so: null, resonance };
  const sd = v.gsp * fl.fmIn * v.cyclicDragCoefficient * fl.q, sl = v.gsp * fl.fm * v.liftCoefficient * fl.q;
  return { ft, limit, sd, sl, so: v.kt * Math.hypot(sd, sl), resonance };
}

function check(id, label, status, observed, limit, note) { return { id, label, status, observed, limit, note }; }

function buildChecks(v, fl, st, dy) {
  const frequency = fl.r < FREQUENCY_RATIO_LIMIT
    ? check('FREQUENCY_LIMIT', 'Shedding frequency below 0.4 fc', 'PASS', fl.r, FREQUENCY_RATIO_LIMIT, 'fs / fc below 0.4.')
    : check('FREQUENCY_LIMIT', 'Shedding frequency below 0.4 fc', 'INDETERMINATE', fl.r, FREQUENCY_RATIO_LIMIT, 'fs / fc is 0.4 or more; the higher frequency bands need the Scruton-number rules of PTC 19.3 TW, which are not in the app.');
  const steady = check('STEADY_STRESS', 'Steady stress, von Mises against 1.5 S', st.vonMises <= st.limit ? 'PASS' : 'FAIL', st.vonMises / 1e6, st.limit / 1e6, null);
  const dynamic = dy.so == null
    ? check('DYNAMIC_STRESS', 'Peak oscillating stress against the fatigue limit', 'INDETERMINATE', null, dy.limit / 1e6, 'At or above resonance (fs or 2 fs not below fc); the magnification factor is not defined there.')
    : check('DYNAMIC_STRESS', 'Peak oscillating stress against the fatigue limit', dy.so <= dy.limit ? 'PASS' : 'FAIL', dy.so / 1e6, dy.limit / 1e6, null);
  const rating = Math.min(v.shankPressureRatingMPa, v.tipPressureRatingMPa);
  const pressure = check('PRESSURE', 'Operating pressure against the lower of the shank and tip ratings', v.pressureMPa <= rating ? 'PASS' : 'FAIL', v.pressureMPa, rating, null);
  const below = v.velocityMS < fl.vIr;
  const passThrough = check('IN_LINE_RESONANCE', 'Peak stress if the well passes through in-line resonance',
    below ? 'NOT_APPLICABLE' : (dy.resonance.soIr <= dy.limit ? 'PASS' : 'FAIL'), dy.resonance.soIr / 1e6, dy.limit / 1e6,
    below ? 'The design velocity is below the in-line resonance velocity, so the well does not pass through it.' : 'The design velocity reaches the in-line resonance velocity.');
  return [frequency, steady, dynamic, pressure, passThrough];
}

/** Full evaluation. Returns { ok, errors } or the results with checks and a verdict. */
export function evaluateThermowellStress(input = {}) {
  const { v, errors } = readNumbers(input);
  if (errors.length) return { ok: false, errors };
  const geo = geometryErrors(v);
  if (geo.length) return { ok: false, errors: geo };
  const f = thermowellFrequencies(v), fl = thermowellFlow(v, f);
  const st = thermowellSteadyStress(v, f, fl), dy = thermowellDynamicStress(v, f, fl);
  const checks = buildChecks(v, fl, st, dy);
  const main = checks.slice(0, 4);
  const verdict = main.some((c) => c.status === 'FAIL') ? 'FAIL' : main.every((c) => c.status === 'PASS') ? 'PASS' : 'INDETERMINATE';
  return { ok: true, input: v, frequencies: f, flow: fl, steady: st, dynamic: dy, checks, verdict, source: THERMOWELL_STRESS_SOURCE };
}
