// EI AVIFF 2nd Ed. Module T2.8 Flowchart T2-7: Liquid or Multiphase Valve Closure.
import { calculateTransientLimitForce } from './limit-force.js';

export const T28_CLOSURE_VALVE_COEFFICIENTS = Object.freeze({
  FULL_BORE_BALL: Object.freeze({ label: 'Full bore ball', a: -1.281, b: -0.27 }),
  REDUCED_BORE_BALL: Object.freeze({ label: 'Reduced bore ball', a: -1.268, b: -0.362 }),
  BUTTERFLY: Object.freeze({ label: 'Butterfly', a: -2.877, b: -0.275 }),
  GLOBE: Object.freeze({ label: 'Globe', a: -2.266, b: -0.32 }),
  GATE: Object.freeze({ label: 'Gate', a: -3.41, b: -0.315 }),
});

const ALIASES = Object.freeze({
  FULL_BORE_BALL: 'FULL_BORE_BALL',
  REDUCED_BORE_BALL: 'REDUCED_BORE_BALL',
  BUTTERFLY: 'BUTTERFLY',
  GLOBE: 'GLOBE',
  GATE: 'GATE',
});

function resolveValveSpec(rawType, rawTclose, outsideDiameterMm, useUnknownRule) {
  const cleanType = String(rawType ?? '').trim().toUpperCase().replaceAll(/[\s-]+/gu, '_');
  let key = ALIASES[cleanType] || null;
  let assumedUnknown = false;
  if (!key) {
    // A blank type is missing input, not an unknown valve: the Globe / 1 s per inch rule needs the user's
    // explicit UNKNOWN or the opt-in, never an empty field.
    if (!useUnknownRule && !cleanType) {
      return { ok: false, code: 'T28_VALVE_TYPE_REQUIRED', message: 'Closure valve type is required (or enter UNKNOWN, or opt in to the EI unknown-valve rule).' };
    }
    if (!useUnknownRule && cleanType !== 'UNKNOWN') {
      return { ok: false, code: 'T28_UNKNOWN_VALVE_TYPE', message: `Unsupported closure valve type "${rawType}".` };
    }
    key = 'GLOBE';
    assumedUnknown = true;
  }
  let tclose = rawTclose !== undefined && rawTclose !== null && rawTclose !== '' ? Number(rawTclose) : NaN;
  if (!Number.isFinite(tclose) || tclose <= 0) {
    if (!useUnknownRule && !assumedUnknown && String(rawType ?? '').toUpperCase() !== 'UNKNOWN') {
      return { ok: false, code: 'T28_INVALID_CLOSURE_TIME', message: 'Closure time Tclose (s) must be in (0, 30] s (or opt in to Unknown 1 s/inch rule).' };
    }
    tclose = outsideDiameterMm / 25.4;
    assumedUnknown = true;
  }
  if (tclose > 30) {
    return { ok: false, code: 'T28_CLOSURE_TIME_EXCEEDS_30S', message: `Closure time ${tclose} s exceeds Flowchart T2-7 applicability (<= 30 s).` };
  }
  const coef = T28_CLOSURE_VALVE_COEFFICIENTS[key];
  return { ok: true, valveKey: key, valveLabel: coef.label, tcloseS: tclose, phi: coef.a / tclose + coef.b, assumedUnknown };
}

function resolveVelocity(input, insideDiameterMm) {
  if (input.velocityMS !== undefined && input.velocityMS !== null && input.velocityMS !== '') {
    const v = Number(input.velocityMS);
    return Number.isFinite(v) && v > 0 ? { ok: true, velocityMS: v } : { ok: false, code: 'T28_INVALID_VELOCITY', message: 'Fluid velocity v must be > 0 m/s.' };
  }
  const rho = Number(input.densityKgM3);
  const w = Number(input.massFlowKgS);
  if (Number.isFinite(w) && w > 0 && rho > 0) {
    const areaM2 = (Math.PI / 4) * ((insideDiameterMm / 1000) ** 2);
    return { ok: true, velocityMS: (w / rho) / areaM2 };
  }
  return { ok: false, code: 'T28_VELOCITY_OR_FLOW_REQUIRED', message: 'Supply fluid velocityMS (m/s) or massFlowKgS (kg/s).' };
}

function computeAcousticAndJoukowsky(rho, kPa, dext, tMm, emlPa, dint, v) {
  if (!(rho > 0) || !(kPa > 0) || !(emlPa > 0)) {
    return { ok: false, code: 'T28_INVALID_FLUID_PROPERTIES', message: 'Density rho, bulk modulus K, and Eml must be strictly positive.' };
  }
  // EI T2-7 prints Dext / (1000 T Eml) with Dext in mm, so T there is in metres. With both in mm the wall
  // term is just Dext / (T Eml); EI D.4.2 gets c = 1293 m/s this way. Reading T in mm into the printed form
  // shrinks the wall term 1000-fold and returns the rigid-pipe speed of sound instead (1480 m/s there).
  const c = 1 / Math.sqrt(rho * (1 / kPa + dext / (tMm * emlPa)));
  const pmaxPa = rho * c * v;
  const fmaxInitialKn = (pmaxPa * Math.PI * (dint ** 2)) / 4e9;
  return { ok: true, c, pmaxPa, fmaxInitialKn };
}

const EXTENT_CLOSURE = 'Entire upstream main-line length to next major vessel/2:1 diameter change plus 2 supports downstream.';

function closureEarlyGateResult(branch, lof, ac, vRes, lim) {
  return Object.freeze({
    ok: true,
    methodId: 'VIB.SURGE.MOMENTUM',
    operationCase: 'LIQUID_CLOSURE',
    lof,
    branch,
    speedOfSoundMS: ac.c,
    velocityMS: vRes.velocityMS,
    initialPressureSurgePa: ac.pmaxPa,
    initialForceKn: ac.fmaxInitialKn,
    limitForceKn: lim.limitForceKn,
    extentOfExcitation: EXTENT_CLOSURE,
  });
}

function buildDesignExceedsResult(ac, vRes, valveRes, omega, psurgePa, pTotalPa, lim) {
  return Object.freeze({
    ok: true,
    methodId: 'VIB.SURGE.MOMENTUM',
    operationCase: 'LIQUID_CLOSURE',
    lof: 1.0,
    branch: 'PTOTAL_EXCEEDS_PIPING_DESIGN_PRESSURE',
    speedOfSoundMS: ac.c,
    velocityMS: vRes.velocityMS,
    initialPressureSurgePa: ac.pmaxPa,
    initialForceKn: ac.fmaxInitialKn,
    phi: valveRes.phi,
    omega,
    closureAdjustedSurgePa: psurgePa,
    pTotalPa,
    limitForceKn: lim.limitForceKn,
    valveType: valveRes.valveLabel,
    closureTimeS: valveRes.tcloseS,
    extentOfExcitation: EXTENT_CLOSURE,
  });
}

function buildAdjustedClosureResult(ac, vRes, valveRes, lim, omega, psurgePa, pTotalPa, suddenClosureThresholdS, isSuddenClosure, rawPsurgePa) {
  const closureAdjustedForceKn = (psurgePa * Math.PI * (lim.insideDiameterMm ** 2)) / 4e9;
  const branch = isSuddenClosure ? 'SUDDEN_CLOSURE_JOUKOWSKY_LOF'
    : rawPsurgePa > ac.pmaxPa ? 'JOUKOWSKY_CAPPED_CLOSURE_LOF' : 'CLOSURE_TIME_ADJUSTED_LOF';
  return Object.freeze({
    ok: true, methodId: 'VIB.SURGE.MOMENTUM', operationCase: 'LIQUID_CLOSURE', branch,
    speedOfSoundMS: ac.c, velocityMS: vRes.velocityMS, initialPressureSurgePa: ac.pmaxPa, initialForceKn: ac.fmaxInitialKn,
    valveType: valveRes.valveLabel, closureTimeS: valveRes.tcloseS, assumedUnknownValveDefaults: valveRes.assumedUnknown,
    suddenClosureThresholdS, suddenClosureApplied: isSuddenClosure, joukowskyCapped: isSuddenClosure || rawPsurgePa > ac.pmaxPa,
    phi: valveRes.phi, omega, closureAdjustedSurgePa: psurgePa, pTotalPa,
    peakForceKn: closureAdjustedForceKn, psi: lim.psi, theta: lim.theta, limitForceKn: lim.limitForceKn,
    lof: closureAdjustedForceKn / lim.limitForceKn, extentOfExcitation: EXTENT_CLOSURE,
  });
}

function buildClosureSurgeOutput(input, lup, p1Pa, rho, ac, vRes, lim, valveRes) {
  const omega = (rho * vRes.velocityMS * lup * valveRes.phi) / p1Pa;
  const suddenClosureThresholdS = (2 * lup) / ac.c;
  const isSuddenClosure = valveRes.tcloseS <= suddenClosureThresholdS;
  const rawPsurgePa = p1Pa * ((omega ** 2) / 2 + (omega ** 2) * Math.sqrt(0.25 + 1 / (omega ** 2)));
  const psurgePa = isSuddenClosure ? ac.pmaxPa : Math.min(ac.pmaxPa, rawPsurgePa);
  const isDownstreamPump = Boolean(input.isDownstreamOfPump);
  const pShutInPa = isDownstreamPump ? Number(input.pumpShutInPressurePa) : null;
  if (isDownstreamPump && !(pShutInPa >= 0)) {
    return Object.freeze({ ok: false, errors: [{ code: 'T28_PUMP_SHUT_IN_REQUIRED', message: 'pumpShutInPressurePa is required when valve is downstream of a pump.' }] });
  }
  const pDesignPa = input.designPressurePa !== undefined && input.designPressurePa !== null && input.designPressurePa !== '' ? Number(input.designPressurePa) : null;
  const pTotalPa = isDownstreamPump ? (psurgePa + pShutInPa - p1Pa) : psurgePa;
  if (pDesignPa !== null && pTotalPa > pDesignPa) {
    return buildDesignExceedsResult(ac, vRes, valveRes, omega, psurgePa, pTotalPa, lim);
  }
  return buildAdjustedClosureResult(ac, vRes, valveRes, lim, omega, psurgePa, pTotalPa, suddenClosureThresholdS, isSuddenClosure, rawPsurgePa);
}

export function calculateLiquidValveClosure(input = {}) {
  const lim = calculateTransientLimitForce(input);
  if (!lim.ok) return Object.freeze({ ok: false, errors: [lim] });
  const vRes = resolveVelocity(input, lim.insideDiameterMm);
  if (!vRes.ok) return Object.freeze({ ok: false, errors: [vRes] });
  const rho = Number(input.densityKgM3);
  const ac = computeAcousticAndJoukowsky(rho, Number(input.bulkModulusPa), Number(input.outsideDiameterMm), Number(input.wallThicknessMm), Number(input.youngsModulusPa), lim.insideDiameterMm, vRes.velocityMS);
  if (!ac.ok) return Object.freeze({ ok: false, errors: [ac] });
  const lup = Number(input.upstreamLengthM);
  const p1Pa = Number(input.upstreamPressurePa);
  if (!(lup > 0) || !(p1Pa > 0)) {
    return Object.freeze({ ok: false, errors: [{ code: 'T28_INVALID_UPSTREAM_STATE', message: 'upstreamLengthM and upstreamPressurePa must be strictly positive.' }] });
  }
  if (lup > 100) return closureEarlyGateResult('UPSTREAM_LENGTH_GT_100M_DETAILED_SURGE', 1.0, ac, vRes, lim);
  if (ac.fmaxInitialKn < 1) return closureEarlyGateResult('INITIAL_FORCE_LT_1KN', 0.0, ac, vRes, lim);
  const valveRes = resolveValveSpec(input.valveType, input.closureTimeS, Number(input.outsideDiameterMm), Boolean(input.assumeUnknownValveDefaults));
  if (!valveRes.ok) return Object.freeze({ ok: false, errors: [valveRes] });
  return buildClosureSurgeOutput(input, lup, p1Pa, rho, ac, vRes, lim, valveRes);
}
