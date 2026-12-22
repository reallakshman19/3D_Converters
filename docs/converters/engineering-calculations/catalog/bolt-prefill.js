// R9.6 / R4.3: bolt size, thread and grade picker for the three bolt calcs. The grade is optional and fills the
// reference stress with its minimum yield. Preload, preload fraction, friction and nut factors stay the engineer's.
import { BOLT_GRADE_GROUPS } from './bolt-grade-data.js';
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
const GRADE_FIELD = 'referenceStress';
const GRADE_CALC_IDS = Object.freeze(['BOLT.PRELOAD_TORQUE.SHORT_FORM', 'BOLT.STRENGTH.INSTALLATION_AXIAL_TORSION']);

export function boltThreadSelector(calculationId) {
  const groups = BOLT_THREAD_SERIES.map((s) => ({ label: s.label, options: s.rows.map((r) => ({ id: r.key, label: r.label })) }));
  if (!GRADE_CALC_IDS.includes(calculationId)) return { key: 'boltThread', label: 'Bolt size and thread (fills the thread geometry)', groups };
  const grades = BOLT_GRADE_GROUPS.map((g) => ({ label: g.label, options: g.grades.map(({ key, label }) => ({ id: key, label })) }));
  return { key: 'boltThread', label: 'Bolt size and thread, and grade (fills the thread geometry and the minimum yield)', groups, grades };
}

// Minimum yield of a grade at a bolt size, or the reason there is none.
export function lookupBoltYield(gradeKey, { nominalDiameter, lengthUnit, label }) {
  const grade = BOLT_GRADE_GROUPS.flatMap((g) => g.grades).find((g) => g.key === gradeKey);
  if (!grade) return { ok: false, message: 'Pick a bolt grade from the list.' };
  const band = grade.bands[lengthUnit].find(([over, upTo]) => nominalDiameter > over && nominalDiameter <= upTo);
  if (!band) return { ok: false, message: `${grade.label}: no sourced yield for ${label}. Clear the grade to fill the thread only, then type the reference stress.` };
  return { ok: true, label: grade.label, minYield: band[2], unit: lengthUnit === 'in' ? 'ksi' : 'MPa', source: band[3] };
}

const roundTo = (value, digits) => Number(value.toPrecision(digits));

export function resolveBoltThreadPrefill(calculationId, { boltThread, boltGrade } = {}) {
  const fields = FIELD_MAPS[calculationId];
  if (!fields) return { ok: false, message: `No bolt thread prefill for ${calculationId}.` };
  const found = lookupBoltThread(boltThread);
  if (!found.ok) return { ok: false, message: found.message };
  const usesGrade = GRADE_CALC_IDS.includes(calculationId);
  const grade = usesGrade && boltGrade ? lookupBoltYield(boltGrade, found) : null;
  if (grade && !grade.ok) return { ok: false, message: grade.message };
  const out = { values: {}, inputUnits: {}, fieldSources: {} };
  for (const [key, { prop, kind }] of Object.entries(fields)) {
    out.values[key] = roundTo(found[prop], 6);
    out.fieldSources[key] = found.sources[prop];
    if (kind) out.inputUnits[key] = kind === 'area' ? found.areaUnit : found.lengthUnit;
  }
  if (grade) {
    out.values[GRADE_FIELD] = grade.minYield;
    out.inputUnits[GRADE_FIELD] = grade.unit;
    out.fieldSources[GRADE_FIELD] = `Minimum yield of ${grade.label} at ${found.label}: ${grade.source}`;
  }
  return {
    ok: true, ...out, clearKeys: [], pickerId: BOLT_PICKER_ID, pickerKeys: [...Object.keys(fields), ...(usesGrade ? [GRADE_FIELD] : [])],
    metadata: { source: `${found.label} (${found.standard})${grade ? `, ${grade.label}` : ''}`, disclaimer: `Basic dimensions of a standard single-start thread, no manufacturing tolerance taken off. A reduced-shank bolt needs its own area. ${grade ? 'The reference stress is the minimum yield at room temperature; check it against your bolt specification. ' : ''}Type the ${grade || !usesGrade ? '' : 'reference stress, '}friction and preload yourself.` },
  };
}
