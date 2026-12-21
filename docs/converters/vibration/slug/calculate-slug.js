import { computeTrapezoidalPulseDlf } from './caesar-pulse.js';
import { calculateSingleElbowSlugLoad } from './single-elbow.js';
import { calculateTravelingSlugTimeHistory } from './traveling-wave.js';

export const SLUG_MODES = Object.freeze(['TRAVELING_WAVE_THA', 'SINGLE_ELBOW_MOMENTUM']);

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

export function calculateSlugTimeHistory(input = {}) {
  const mode = String(input.mode || (Array.isArray(input.bends) ? 'TRAVELING_WAVE_THA' : 'SINGLE_ELBOW_MOMENTUM')).trim().toUpperCase();
  if (!SLUG_MODES.includes(mode)) {
    return Object.freeze({ ok: false, errors: [{ code: 'SLUG_INVALID_MODE', message: `mode must be one of ${SLUG_MODES.join(', ')}.` }] });
  }
  if (mode === 'SINGLE_ELBOW_MOMENTUM') {
    const res = calculateSingleElbowSlugLoad(input);
    return !res.ok ? res : Object.freeze({ ...res, mode, maxTotalForceKn: res.resultantKn, sdofEnvelope: null, caesarExportRows: Object.freeze([]) });
  }
  const wave = calculateTravelingSlugTimeHistory(input);
  if (!wave.ok) return wave;
  const firstBend = wave.bends[0];
  const hasDamping = input.dampingRatio !== undefined && input.dampingRatio !== null && input.dampingRatio !== '';
  const dampingRatio = hasDamping ? Number(input.dampingRatio) : 0.02;
  if (!Number.isFinite(dampingRatio) || dampingRatio < 0 || dampingRatio >= 0.5) {
    return Object.freeze({ ok: false, errors: [{ code: 'SLUG_INVALID_DAMPING_RATIO', message: 'dampingRatio must be finite and within [0, 0.5).' }] });
  }
  const fnHz = input.naturalFrequencyHz !== undefined && input.naturalFrequencyHz !== null && input.naturalFrequencyHz !== ''
    ? Number(input.naturalFrequencyHz) : null;
  const sdofEnvelope = fnHz > 0 ? computeTrapezoidalPulseDlf({
    rampTimeMs: firstBend.rampTimeMs,
    fullLoadTimeMs: firstBend.fullLoadTimeMs,
    naturalFrequencyHz: fnHz,
    dampingRatio,
  }) : null;
  return Object.freeze({ ...wave, mode, sdofEnvelope, caesarExportRows: buildCaesarExportRows(wave.bends) });
}
