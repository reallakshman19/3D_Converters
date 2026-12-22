import { computeTrapezoidalPulseDlf } from './caesar-pulse.js';
import { calculateSingleElbowSlugLoad } from './single-elbow.js';
import { calculateTravelingSlugTimeHistory } from './traveling-wave.js';

export const SLUG_MODES = Object.freeze(['TRAVELING_WAVE_THA', 'SINGLE_ELBOW_MOMENTUM']);

const fail = (code, message) => Object.freeze({ ok: false, errors: [{ code, message }] });
const blank = (value) => value === undefined || value === null || value === '';

function buildCaesarExportRows(bends) {
  const rows = [];
  for (const bend of bends) {
    for (const pt of bend.pointsMsForceN) {
      rows.push(Object.freeze({
        bendNo: bend.bendNo,
        nodeNo: bend.nodeNo,
        tMs: Number(pt.tMs.toFixed(4)),
        forceN: Number(pt.forceN.toFixed(3)),
        comp1N: pt.forceN > 0 ? Number(bend.comp1ForceN.toFixed(3)) : 0,
        comp2N: pt.forceN > 0 ? Number(bend.comp2ForceN.toFixed(3)) : 0,
      }));
    }
  }
  return Object.freeze(rows);
}

// The natural frequency is optional; when it is given the damping ratio must be given too (no default).
function readSdofInput(input) {
  if (blank(input.naturalFrequencyHz)) return { ok: true, fnHz: null };
  const fnHz = Number(input.naturalFrequencyHz);
  if (!(fnHz > 0)) return { ok: false, error: fail('SLUG_INVALID_NATURAL_FREQUENCY', 'Natural frequency must be positive.') };
  if (blank(input.dampingRatio)) {
    return { ok: false, error: fail('SLUG_DAMPING_RATIO_REQUIRED', 'Enter the damping ratio for the natural frequency check (0 for undamped).') };
  }
  const zeta = Number(input.dampingRatio);
  if (!(zeta >= 0 && zeta < 0.5)) return { ok: false, error: fail('SLUG_INVALID_DAMPING_RATIO', 'Damping ratio must be 0 or more and under 0.5.') };
  return { ok: true, fnHz, zeta };
}

// Governing dynamic load factor over all bends: each bend has its own ramp and plateau times.
function sdofEnvelopeOverBends(bends, fnHz, zeta) {
  let governing = null;
  for (const bend of bends) {
    const env = computeTrapezoidalPulseDlf({
      rampTimeMs: bend.rampTimeMs, fullLoadTimeMs: bend.fullLoadTimeMs, naturalFrequencyHz: fnHz, dampingRatio: zeta,
    });
    if (env && (!governing || env.dlfMax > governing.dlfMax)) governing = Object.freeze({ ...env, bendNo: bend.bendNo });
  }
  return governing;
}

function travellingWave(input) {
  const sdof = readSdofInput(input);
  if (!sdof.ok) return sdof.error;
  const wave = calculateTravelingSlugTimeHistory(input);
  if (!wave.ok) return wave;
  const sdofEnvelope = sdof.fnHz ? sdofEnvelopeOverBends(wave.bends, sdof.fnHz, sdof.zeta) : null;
  return Object.freeze({
    ...wave,
    mode: 'TRAVELING_WAVE_THA',
    sdofEnvelope,
    shortSlugBends: Object.freeze(wave.bends.filter((b) => b.shortSlugClipped).map((b) => b.bendNo)),
    caesarExportRows: buildCaesarExportRows(wave.bends),
  });
}

export function calculateSlugTimeHistory(input = {}) {
  const mode = String(input.mode ?? '').trim().toUpperCase();
  if (!SLUG_MODES.includes(mode)) return fail('SLUG_MODE_REQUIRED', `Choose the method: ${SLUG_MODES.join(' or ')}.`);
  if (mode === 'TRAVELING_WAVE_THA') return travellingWave(input);
  const res = calculateSingleElbowSlugLoad(input);
  if (!res.ok) return res;
  return Object.freeze({ ...res, mode, maxTotalForceKn: res.resultantKn, sdofEnvelope: null, caesarExportRows: Object.freeze([]) });
}
