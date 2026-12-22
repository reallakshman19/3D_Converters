// R9.6 / R4.3: bolt size and thread picker for the three bolt calcs. Preload, preload fraction, friction,
// nut factors and the reference stress stay the engineer's.
import { BOLT_THREAD_SERIES, lookupBoltThread } from './bolt-threads.js';

export const BOLT_PICKER_ID = 'BOLT_THREAD_TABLE';

const AREA = Object.freeze({ prop: 'stressArea', kind: 'area' });
const NOMINAL = Object.freeze({ prop: 'nominalDiameter', kind: 'length' });
// Per calc: input key -> property of the thread lookup.
const FIELD_MAPS = Object.freeze({
  'BOLT.PRELOAD_TORQUE.SHORT_FORM': { tensileStressArea: AREA, nominalDiameter: NOMINAL },
  'BOLT.TORQUE.DETAILED_FRICTION': {
    nominalDiameter: NOMINAL,
    pitchDiameter: { prop: 'pitchDiameter', kind: 'length' },
    lead: { prop: 'lead', kind: 'length' },
    threadHalfAngleDeg: { prop: 'halfAngle', kind: null },
  },
  'BOLT.STRENGTH.INSTALLATION_AXIAL_TORSION': { tensileStressArea: AREA, stressSectionDiameter: { prop: 'stressDiameter', kind: 'length' } },
});
export const BOLT_CALC_IDS = Object.freeze(Object.keys(FIELD_MAPS));

export function boltThreadSelector() {
  const groups = BOLT_THREAD_SERIES.map((s) => ({ label: s.label, options: s.rows.map((r) => ({ id: r.key, label: r.label })) }));
  return { key: 'boltThread', label: 'Bolt size and thread (fills the thread geometry)', groups };
}

const roundTo = (value, digits) => Number(value.toPrecision(digits));

export function resolveBoltThreadPrefill(calculationId, { boltThread } = {}) {
  const fields = FIELD_MAPS[calculationId];
  if (!fields) return { ok: false, message: `No bolt thread prefill for ${calculationId}.` };
  const found = lookupBoltThread(boltThread);
  if (!found.ok) return { ok: false, message: found.message };
  const out = { values: {}, inputUnits: {}, fieldSources: {} };
  for (const [key, { prop, kind }] of Object.entries(fields)) {
    out.values[key] = roundTo(found[prop], 6);
    out.fieldSources[key] = found.sources[prop];
    if (kind) out.inputUnits[key] = kind === 'area' ? found.areaUnit : found.lengthUnit;
  }
  return {
    ok: true, ...out, clearKeys: [], pickerId: BOLT_PICKER_ID, pickerKeys: Object.keys(fields),
    metadata: { source: `${found.label} (${found.standard})`, disclaimer: 'Basic dimensions of a standard single-start thread, no manufacturing tolerance taken off. A reduced-shank bolt needs its own area. Type the bolt strength, friction and preload yourself.' },
  };
}
