import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BOLT_CALC_IDS, BOLT_GRADE_GROUPS, BOLT_THREAD_SERIES, calculateEngineering, getEngineeringCalculationDefinition,
  listCatalogSelectors, lookupBoltThread, lookupBoltYield, resolveCatalogPrefill, unsourcedPrefillKeys,
} from '../converters/engineering-calculations/index.js';
import { convertEngineeringUnit } from '../converters/engineering-calculations/units.js';
import { applyCatalogSelectionToState, markFieldUserEntered } from '../tabs/engineering-console-prefill-state.js';
import { renderPrefillBar } from '../tabs/engineering-console-datasheet-bar.js';

const REF = JSON.parse(readFileSync(new URL('./fixtures/bolt-thread-reference-values.json', import.meta.url), 'utf8'));
const SHORT = 'BOLT.PRELOAD_TORQUE.SHORT_FORM';
const DETAILED = 'BOLT.TORQUE.DETAILED_FRICTION';
const INSTALL = 'BOLT.STRENGTH.INSTALLATION_AXIAL_TORSION';
const pick = (id, boltThread) => resolveCatalogPrefill(id, { boltThread });
const freshState = () => ({ draft: { values: {}, units: {} } });

// Half a unit of the last printed digit. The 0.000005 covers ties and the formulas' own four- and five-figure
// constants (0.9743, 0.64952).
const printedHalfUnit = (text) => 0.5 * 10 ** -(text.split('.')[1]?.length ?? 0) + 5e-6;
// H28 prints 1.78 for 8UN 1-5/8 in both the 1957 and 1969 editions; its own formula gives 1.7747, so the table was
// rounded twice (1.775, then 1.78). It is the only one of the 57 rows held to a full last digit.
const TWICE_ROUNDED = Object.freeze({ key: '8UN|1-5/8', stressAreaIn2: '1.78', formula: 1.7747 });
const withinPrint = (actual, text, what) => assert.ok(Math.abs(actual - Number(text)) <= printedHalfUnit(text), `${what}: ${actual} against printed ${text}`);

test('R9.6 benchmark: every UNC and 8UN size matches the pitch diameter, stress area and lead angle H28 prints', () => {
  for (const id of ['UNC', '8UN']) {
    const series = BOLT_THREAD_SERIES.find((s) => s.id === id);
    assert.deepEqual(series.rows.map((r) => r.key), REF[id].map((r) => r.key));
    for (const r of REF[id]) {
      const got = lookupBoltThread(r.key);
      withinPrint(got.pitchDiameter, r.pitchDiameterIn, `${r.key} pitch diameter`);
      if (r.key === TWICE_ROUNDED.key) {
        assert.equal(r.stressAreaIn2, TWICE_ROUNDED.stressAreaIn2);
        assert.ok(Math.abs(got.stressArea - TWICE_ROUNDED.formula) <= 5e-5, `${r.key} stress area ${got.stressArea}`);
      } else withinPrint(got.stressArea, r.stressAreaIn2, `${r.key} stress area`);
      const minutes = Math.atan(got.lead / (Math.PI * got.pitchDiameter)) * 180 / Math.PI * 60;
      assert.ok(Math.abs(minutes - (r.leadAngleDegMin[0] * 60 + r.leadAngleDegMin[1])) <= 0.51, `${r.key} lead angle ${minutes}`);
    }
  }
});

test('R9.6 HAND: metric coarse stress area and pitch diameter by hand from the cited formulas', () => {
  // No free source prints a metric stress area table, so these are hand-worked, not published:
  // M12 x 1.75: 12 - 0.9382 x 1.75 = 10.35815, squared 107.2913, x 0.785398 = 84.266 mm2; 12 - 0.64952 x 1.75 = 10.86334 mm.
  // M36 x 4: 36 - 3.7528 = 32.2472, squared 1039.8819, x 0.785398 = 816.72 mm2; 36 - 2.59808 = 33.40192 mm.
  const m12 = lookupBoltThread('METRIC|M12');
  assert.ok(Math.abs(m12.stressArea - 84.266) < 0.001, String(m12.stressArea));
  assert.ok(Math.abs(m12.pitchDiameter - 10.86334) < 1e-6);
  const m36 = lookupBoltThread('METRIC|M36');
  assert.ok(Math.abs(m36.stressArea - 816.72) < 0.01, String(m36.stressArea));
  assert.ok(Math.abs(m36.pitchDiameter - 33.40192) < 1e-6);
});

test('R9.6: metric coarse pitches are the H28 table 14.1 values and stop at M68', () => {
  const metric = BOLT_THREAD_SERIES.find((s) => s.id === 'METRIC');
  const pitches = Object.fromEntries(metric.rows.map((r) => [`M${r.size}`, r.pitch]));
  assert.deepEqual(pitches, {
    M6: 1, M8: 1.25, M10: 1.5, M12: 1.75, M14: 2, M16: 2, M18: 2.5, M20: 2.5, M22: 2.5, M24: 3, M27: 3, M30: 3.5,
    M33: 3.5, M36: 4, M39: 4, M42: 4.5, M45: 4.5, M48: 5, M52: 5, M56: 5.5, M60: 5.5, M64: 6, M68: 6,
  });
});

test('R4.3: the picker fills thread geometry only, with a source and a unit on every field', () => {
  const expected = {
    [SHORT]: ['nominalDiameter', 'tensileStressArea'],
    [DETAILED]: ['lead', 'nominalDiameter', 'pitchDiameter', 'threadHalfAngleDeg'],
    [INSTALL]: ['stressSectionDiameter', 'tensileStressArea'],
  };
  assert.deepEqual([...BOLT_CALC_IDS].sort(), Object.keys(expected).sort());
  for (const id of BOLT_CALC_IDS) {
    assert.deepEqual(listCatalogSelectors(id).map((s) => s.key), ['boltThread']);
    const inputs = new Map(getEngineeringCalculationDefinition(id).inputs.map((f) => [f.key, f]));
    for (const { rows } of BOLT_THREAD_SERIES) for (const row of rows) {
      const got = pick(id, row.key);
      assert.equal(got.ok, true, `${id} ${row.key}`);
      assert.deepEqual(Object.keys(got.values).sort(), expected[id]);
      assert.deepEqual(unsourcedPrefillKeys(got), []);
      for (const key of Object.keys(got.values)) {
        const field = inputs.get(key);
        assert.ok(field, `${id} has no input ${key}`);
        if (field.canonicalUnit) assert.ok(convertEngineeringUnit(got.values[key], field.quantity, got.inputUnits[key], field.canonicalUnit) > 0);
      }
    }
  }
});

test('R4.3: no pick or an unknown pick fills nothing', () => {
  for (const key of ['', undefined, 'UNC|5', 'METRIC|M72', 'M12']) {
    const got = resolveCatalogPrefill(SHORT, { boltThread: key ?? '' });
    assert.equal(got.ok, false);
    assert.match(got.message, /Pick a bolt size/);
  }
});

test('R4.3: without a grade no strength is filled, preload and friction never are; leaving them blank stops the calc', () => {
  const picked = pick(SHORT, 'UNC|3/4');
  const blank = calculateEngineering({ calculationId: SHORT, inputs: picked.values, inputUnits: picked.inputUnits });
  assert.notEqual(blank.ok, true);
  assert.match(JSON.stringify(blank), /INPUT_REQUIRED/);
});

test('R4.3: a pick runs the short-form torque to the hand value', () => {
  // HAND: 3/4-10 UNC, As 0.334 in2 as H28 prints it, 50 % of 105,000 psi, K 0.2:
  // F = 0.5 x 105,000 x 0.334 = 17,535 lbf; T = 0.2 x 17,535 x 0.75 / 12 = 219.19 lbf ft. The printed area is good
  // to 0.0005 in2, so the torque is good to 0.0005/0.334 = 0.15 %. The stress is a typed example, not table data.
  const picked = pick(SHORT, 'UNC|3/4');
  const run = calculateEngineering({
    calculationId: SHORT,
    inputs: { ...picked.values, referenceStress: 105000, preloadFraction: 0.5, nutFactorMin: 0.2, nutFactor: 0.2, nutFactorMax: 0.2 },
    inputUnits: { ...picked.inputUnits, referenceStress: 'psi' },
  });
  const torque = convertEngineeringUnit(run.outputs.torqueNominal, 'moment', 'N*m', 'lbf*ft');
  assert.ok(Math.abs(torque - 219.19) <= 219.19 * 0.0005 / 0.334, String(torque));
});

test('R4.3: a second pick replaces the first and a typed value loses its source note', () => {
  const definition = getEngineeringCalculationDefinition(DETAILED);
  const state = freshState();
  applyCatalogSelectionToState(state, definition, { boltThread: '8UN|1-1/2' });
  assert.equal(state.draft.values.nominalDiameter, '1.5');
  assert.equal(state.draft.units.nominalDiameter, 'in');
  assert.equal(state.draft.values.threadHalfAngleDeg, '30');
  applyCatalogSelectionToState(state, definition, { boltThread: 'METRIC|M36' });
  assert.equal(state.draft.values.nominalDiameter, '36');
  assert.equal(state.draft.units.nominalDiameter, 'mm');
  assert.match(state.draft.fieldSources.lead.source, /H28/);
  assert.equal(state.draft.values.threadFrictionCoefficient, undefined);
  markFieldUserEntered(state.draft, 'lead');
  assert.equal(state.draft.fieldSources.lead, undefined);
});

test('R4.3: the page shows the picker grouped by series and keeps the choice', () => {
  const html = renderPrefillBar(getEngineeringCalculationDefinition(INSTALL), { catalogSelections: { boltThread: { boltThread: '8UN|2' } } });
  assert.equal((html.match(/<optgroup/g) ?? []).length, 3 + BOLT_GRADE_GROUPS.length);
  assert.match(html, /<option value="8UN\|2" selected>2 in - 8UN<\/option>/);
});

const GRADES = BOLT_GRADE_GROUPS.flatMap((g) => g.grades);
const yieldAt = (grade, thread) => lookupBoltYield(grade, lookupBoltThread(thread));

test('R9.6: yield at the band edges matches the owner-supplied table, typed separately in the fixture', () => {
  for (const [grade, thread, value, unit] of REF.gradeYield) {
    const got = yieldAt(grade, thread);
    assert.equal(got.ok, true, `${grade} ${thread}: ${got.message}`);
    assert.deepEqual([got.minYield, got.unit], [value, unit], `${grade} ${thread}`);
  }
});

test('R9.6: the inch and metric tables of each grade agree, band by band', () => {
  // The two tables come from different pages. Published metric yields are the ksi value rounded to 5 MPa, or one step off.
  let compared = 0;
  for (const { label, bands } of GRADES) {
    if (bands.in.length !== bands.mm.length) continue;
    bands.in.forEach(([, , ksi], i) => {
      const mpa = convertEngineeringUnit(ksi, 'stress', 'ksi', 'MPa');
      assert.ok(Math.abs(mpa - bands.mm[i][2]) <= 5, `${label} band ${i + 1}: ${ksi} ksi against ${bands.mm[i][2]} MPa`);
      compared += 1;
    });
  }
  assert.equal(compared, 21);
});

test('R9.6: bands are in order and every row names its source', () => {
  for (const { label, bands } of GRADES) for (const rows of [bands.in, bands.mm]) rows.forEach(([over, upTo, value, source], i) => {
    assert.ok(upTo > over && value > 0, label);
    if (i) assert.equal(over, rows[i - 1][1], `${label}: gap between bands`);
    assert.match(source, /^(ASTM|ISO) .*(table \d|fsrak|autusbolts)/, label);
  });
});

test('R9.6: a size outside the sourced bands fills nothing and says why', () => {
  for (const [grade, thread] of [['A193-B8M-2', '8UN|1-5/8'], ['A320-L7', 'UNC|2-3/4'], ['A320-L7M', 'METRIC|M20'], ['A320-L43', 'METRIC|M20'],
    ['ISO-8.8', 'METRIC|M42'], ['ISO-8.8', 'UNC|3/4'], ['A320-B8-2', 'METRIC|M20']]) {
    const got = resolveCatalogPrefill(INSTALL, { boltThread: thread, boltGrade: grade });
    assert.equal(got.ok, false, `${grade} ${thread}`);
    assert.match(got.message, /no sourced yield/);
  }
  assert.match(resolveCatalogPrefill(INSTALL, { boltThread: 'UNC|3/4', boltGrade: 'A193-B99' }).message, /Pick a bolt grade/);
});

test('R9.6: a grade fills the reference stress on the two stress pages only, and dropping it clears the old value', () => {
  for (const id of [SHORT, INSTALL]) {
    const definition = getEngineeringCalculationDefinition(id);
    const state = freshState();
    applyCatalogSelectionToState(state, definition, { boltThread: 'UNC|3/4', boltGrade: 'A193-B8M-2' });
    assert.deepEqual([state.draft.values.referenceStress, state.draft.units.referenceStress], ['95', 'ksi']);
    assert.match(state.draft.fieldSources.referenceStress.source, /Minimum yield of A193 B8M class 2.*A193M-22 table 2/);
    applyCatalogSelectionToState(state, definition, { boltThread: 'UNC|1', boltGrade: '' });
    assert.equal(state.draft.values.referenceStress ?? '', '');
    state.draft.values.referenceStress = '60';
    markFieldUserEntered(state.draft, 'referenceStress');
    applyCatalogSelectionToState(state, definition, { boltThread: 'UNC|3/4', boltGrade: '' });
    assert.equal(state.draft.values.referenceStress, '60', 'a typed stress stays');
  }
  assert.equal(resolveCatalogPrefill(DETAILED, { boltThread: 'UNC|3/4', boltGrade: 'A193-B7' }).values.referenceStress, undefined);
  assert.equal(listCatalogSelectors(DETAILED)[0].grades, undefined);
});
