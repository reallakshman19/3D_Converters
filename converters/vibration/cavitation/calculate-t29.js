// EI AVIFF 2nd Edition Module T2.9 Cavitation and Flashing (Flowchart T2-9, printed page 69).
// Inputs are canonical: absolute pressures in Pa. Nothing has a default: the discontinuity type, the valve type
// (or FL) and the three pressures come from the user.
import { T29_FL_SOURCE, T29_VALVE_TYPES, eiTypicalFl } from './t29-valve-fl.js';
import { lookupLiquidVapourPressure } from './liquid-vapour-pressure.js';

export const T29_DISCONTINUITY_TYPES = Object.freeze(['VALVE', 'RESTRICTION']);
// LIQUID_TABLE: pick the liquid and temperature; ENTERED: Pv typed; NOT_KNOWN_EI_B5: oil, glycol or condensate
// with no known Pv, which EI Appendix B.5 (printed p. 157) scores LOF 1 without further calculation.
export const T29_PV_BASES = Object.freeze(['LIQUID_TABLE', 'ENTERED', 'NOT_KNOWN_EI_B5']);
// EI's simplified critical pressure ratio factor in delta = FL^2 (P1 - 0.96 Pv) (T2.9.2 note).
export const T29_PV_FACTOR = 0.96;
export const T29_EXTENT = 'EI T2.9.1: apply this LOF to the pipework up to two partial or full pipe supports upstream and downstream of the discontinuity (not spring hangers or constant load supports).';
// Floating point only: a ratio built to equal 1 can land one ulp below it. Not an engineering margin.
const ROUND_OFF = 1e-12;

const blank = (v) => v === undefined || v === null || v === '';
const fail = (code, message, field) => Object.freeze({ ok: false, errors: [{ code, message, field }] });

function resolvePv(input) {
  if (input.vapourPressureBasis === 'LIQUID_TABLE') {
    const res = lookupLiquidVapourPressure(input.liquid, input.upstreamTemperatureC);
    return res.ok ? { ok: true, pv: res.pvPa, pvSource: res.source } : fail(res.code, res.message, res.field);
  }
  if (blank(input.vapourPressurePa)) return fail('T29_INPUT_REQUIRED', 'Vapour pressure Pv is required (absolute) for an entered Pv.', 'vapourPressurePa');
  return { ok: true, pv: Number(input.vapourPressurePa), pvSource: 'ENTERED' };
}

function readPressures(input) {
  for (const [key, label] of [['upstreamPressurePa', 'Upstream pressure P1'], ['downstreamPressurePa', 'Downstream pressure P2']]) {
    if (blank(input[key])) return fail('T29_INPUT_REQUIRED', `${label} is required (absolute).`, key);
    if (!Number.isFinite(Number(input[key]))) return fail('T29_INPUT_INVALID', `${label} must be a number.`, key);
  }
  const pvRes = resolvePv(input);
  if (!pvRes.ok) return pvRes;
  const p1 = Number(input.upstreamPressurePa);
  const p2 = Number(input.downstreamPressurePa);
  const pv = pvRes.pv;
  if (!(p1 > 0) || p2 < 0 || !(pv > 0)) return fail('T29_NONPHYSICAL_PRESSURE', 'Absolute pressures need P1 > 0, P2 >= 0 and Pv > 0.', 'upstreamPressurePa');
  if (p2 > p1) return fail('T29_P2_ABOVE_P1', 'P2 is above P1: this is not a pressure drop.', 'downstreamPressurePa');
  return { ok: true, p1, p2, pv, pvSource: pvRes.pvSource };
}

function resolveFl(input) {
  const valveType = String(input.valveType ?? '').trim().toUpperCase();
  if (!T29_VALVE_TYPES.includes(valveType)) return fail('T29_VALVE_TYPE_REQUIRED', `Choose the valve type: ${T29_VALVE_TYPES.join(', ')}.`, 'valveType');
  if (!blank(input.liquidPressureRecoveryFactor)) {
    const fl = Number(input.liquidPressureRecoveryFactor);
    if (!(fl > 0 && fl <= 1)) return fail('T29_FL_INVALID', 'FL must be above 0 and at most 1.', 'liquidPressureRecoveryFactor');
    return { ok: true, valveType, fl, flSource: 'ENTERED (valve datasheet)' };
  }
  const fl = eiTypicalFl(valveType);
  if (fl === null) return fail('T29_FL_REQUIRED', 'EI lists no typical FL for this valve type: enter FL from the valve datasheet.', 'liquidPressureRecoveryFactor');
  return { ok: true, valveType, fl, flSource: T29_FL_SOURCE };
}

function criticalDrop(type, p, flRes) {
  if (type === 'VALVE') return { deltaPa: flRes.fl ** 2 * (p.p1 - T29_PV_FACTOR * p.pv), deltaRule: 'delta = FL^2 (P1 - 0.96 Pv)' };
  return { deltaPa: p.p1 - p.pv, deltaRule: 'delta = P1 - Pv' };
}

function classify(ratio, p) {
  if (ratio < 1 - ROUND_OFF) return { regime: 'NO_CAVITATION_OR_FLASHING', lof: 0, path: '(P1 - P2)/delta < 1: LOF 0.0' };
  if (p.p2 >= p.pv * (1 - ROUND_OFF)) return { regime: 'CAVITATION', lof: 0.7, path: '(P1 - P2)/delta >= 1 and P2 >= Pv: cavitation, LOF 0.7' };
  return { regime: 'FLASHING', lof: 1, path: '(P1 - P2)/delta >= 1 and P2 < Pv: flashing, LOF 1.0' };
}

function pvNotKnownResult(type) {
  return Object.freeze({
    ok: true, discontinuityType: type, vapourPressureBasis: 'NOT_KNOWN_EI_B5', pvSource: 'NOT KNOWN',
    regime: 'PV_NOT_KNOWN_EI_B5', lof: 1, flowchartPath: 'EI Appendix B.5: vapour pressure not known (oil, glycol or condensate): LOF 1.0',
    deltaPa: null, pressureDropPa: null, pressureDropRatio: null, fl: null, flSource: 'NOT_USED',
    sbcAssessmentTriggered: true, extentOfExcitation: T29_EXTENT,
  });
}

export function calculateT29CavitationFlashing(input = {}) {
  const type = String(input.discontinuityType ?? '').trim().toUpperCase();
  if (!T29_DISCONTINUITY_TYPES.includes(type)) return fail('T29_DISCONTINUITY_REQUIRED', 'Choose the discontinuity: VALVE or RESTRICTION (orifice, reducer or other discrete pressure drop).', 'discontinuityType');
  const basis = String(input.vapourPressureBasis ?? '').trim().toUpperCase();
  if (!T29_PV_BASES.includes(basis)) return fail('T29_PV_BASIS_REQUIRED', `Choose how Pv is found: ${T29_PV_BASES.join(', ')}.`, 'vapourPressureBasis');
  if (basis === 'NOT_KNOWN_EI_B5') return pvNotKnownResult(type);
  const p = readPressures({ ...input, vapourPressureBasis: basis });
  if (!p.ok) return p;
  const flRes = type === 'VALVE' ? resolveFl(input) : { ok: true, valveType: null, fl: null, flSource: 'NOT_USED (restriction)' };
  if (!flRes.ok) return flRes;
  const { deltaPa, deltaRule } = criticalDrop(type, p, flRes);
  // Below Pv the upstream fluid is already boiling, so T2.9's liquid-side test does not describe it.
  if (!(deltaPa > 0) || p.p1 < p.pv) {
    return fail('T29_P1_AT_OR_BELOW_PV', `P1 (${p.p1.toFixed(0)} Pa) is at or below the vapour pressure (${p.pv.toFixed(0)} Pa), so the liquid already flashes upstream (${deltaRule} = ${deltaPa.toFixed(0)} Pa). EI T2.9 does not cover this; treat the line as two-phase.`, 'upstreamPressurePa');
  }
  const pressureDropPa = p.p1 - p.p2;
  const ratio = pressureDropPa / deltaPa;
  const cls = classify(ratio, p);
  return Object.freeze({
    ok: true,
    discontinuityType: type, valveType: flRes.valveType, fl: flRes.fl, flSource: flRes.flSource,
    vapourPressureBasis: basis, pvSource: p.pvSource,
    upstreamPressurePa: p.p1, downstreamPressurePa: p.p2, vapourPressurePa: p.pv,
    deltaPa, deltaRule, pressureDropPa, pressureDropRatio: ratio,
    regime: cls.regime, lof: cls.lof, flowchartPath: cls.path,
    sbcAssessmentTriggered: cls.lof >= 0.3, extentOfExcitation: T29_EXTENT,
  });
}
