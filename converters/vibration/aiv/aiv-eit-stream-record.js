import { aivEitMassFlowKgH, aivEitMolecularWeightGPerMol, aivEitPressureBarAbsolute, aivEitTemperatureC } from './aiv-eit-units.js';
import { parseStrictFiniteNumber } from '../validation/strict-number.js';

function numberText(value) {
  const n = parseStrictFiniteNumber(value);
  if (n === null) throw new TypeError('AIV .eit export requires finite numerical result.');
  return String(n);
}

export function buildAivEitStream(source, streamId) {
  return {
    desc: source.sourceCanonicalId,
    phase: String(source.phase ?? '').toLowerCase(),
    si: streamId,
    mfr: numberText(aivEitMassFlowKgH(source.massFlow)),
    t: numberText(aivEitTemperatureC(source.upstreamTemperature)),
    p: numberText(aivEitPressureBarAbsolute(source, 'upstreamPressure')),
    mw: numberText(aivEitMolecularWeightGPerMol(source.molecularWeight)),
    sourceCanonicalId: source.sourceCanonicalId,
    caseId: source.caseId,
  };
}
