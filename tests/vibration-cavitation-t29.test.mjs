import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  EI_AVIFF_T29_QUALIFIED_MASTER_ID,
  buildEiAviffT29QualifiedRegistry,
  listT29ValveTypes,
  resolveT29ValveRecoveryFactor,
} from '../converters/vibration/masters/index.js';
import {
  calculateT29CavitationFlashing,
  replayVeridianEitCafLine,
} from '../converters/vibration/cavitation/t29-method.js';

const ROOT = new URL('../', import.meta.url);
const BENCHMARK = JSON.parse(fs.readFileSync(new URL('../Benchmarks/VibrationCavitation/cavitation-t29-benchmarks-v1.json', import.meta.url), 'utf8'));

test('T2.9 modules stay under 300 lines, use named exports, and match docs mirrors', () => {
  for (const rel of [
    'converters/vibration/masters/ei-aviff-t29-qualified.js',
    'converters/vibration/masters/index.js',
    'converters/vibration/cavitation/t29-method.js',
  ]) {
    const src = fs.readFileSync(new URL(rel, ROOT), 'utf8');
    const doc = fs.readFileSync(new URL(`docs/${rel}`, ROOT), 'utf8');
    assert.equal(src, doc, `${rel} out of sync with docs/${rel}`);
    assert(src.split(/\r?\n/u).length < 300, `${rel} exceeds 300 lines`);
    assert.equal(/\bexport\s+default\b/u.test(src), false, `${rel} uses forbidden default export`);
  }
});

test('qualified EI T2.9.2 master seals cleanly and enforces exact 4-row valve table without fallback', async () => {
  const registry = await buildEiAviffT29QualifiedRegistry();
  const master = registry.records.find((r) => r.masterId === EI_AVIFF_T29_QUALIFIED_MASTER_ID);
  assert.equal(master.publicationState, 'ACTIVE');
  assert.equal(master.source.locator.printedPage, 69);
  assert.deepEqual(listT29ValveTypes(), ['Ball', 'Butterfly', 'Globe', 'Gate']);
  for (const row of BENCHMARK.valveFactors) {
    const resolved = resolveT29ValveRecoveryFactor(row.valveType);
    assert.equal(resolved.ok, true);
    assert.equal(resolved.fl, row.fl);
  }
  assert.equal(resolveT29ValveRecoveryFactor('Rotary plug').code, 'T29_UNKNOWN_VALVE_TYPE');
  assert.equal(resolveT29ValveRecoveryFactor('').code, 'T29_UNKNOWN_VALVE_TYPE');
});

test('Flowchart T2-9 reproduces all controlled decision branches, equality boundaries, and units', () => {
  for (const c of BENCHMARK.cases) {
    const res = calculateT29CavitationFlashing(c.input);
    assert.equal(res.ok, true, c.id);
    assert.equal(res.regime, c.expected.regime, `${c.id} regime`);
    assert.equal(res.lof, c.expected.lof, `${c.id} LOF`);
    if (c.expected.deltaPa !== undefined) {
      assert(Math.abs(res.deltaPa - c.expected.deltaPa) < 1e-4, `${c.id} deltaPa`);
    }
  }
  const gaugeRes = calculateT29CavitationFlashing({
    pressureDropSource: 'VALVE', valveType: 'Globe',
    upstreamPressure: 5.48675, downstreamPressure: 1.48675, vapourPressure: 0.98675,
    pressureUnit: 'barg', atmosphericPressure: 1.01325, atmosphericPressureUnit: 'bara',
  });
  assert.equal(gaugeRes.ok, true);
  assert.equal(gaugeRes.regime, 'CAVITATION');
  assert.equal(gaugeRes.lof, 0.7);
  const missingAtm = calculateT29CavitationFlashing({
    pressureDropSource: 'VALVE', valveType: 'Globe',
    upstreamPressure: 5.5, downstreamPressure: 1.5, vapourPressure: 1.0, pressureUnit: 'barg',
  });
  assert.equal(missingAtm.ok, false);
  assert.equal(missingAtm.errors[0].code, 'T29_GAUGE_REQUIRES_ATM_REF');
});

test('Veridian .eit Line 12 caf_data replays exact caf=0 and delta=370980 Pa', () => {
  const replay = replayVeridianEitCafLine({ rid: BENCHMARK.eitLine12.rid, caf_data: BENCHMARK.eitLine12.caf_data });
  assert.equal(replay.ok, true);
  assert.equal(replay.maxLof, BENCHMARK.eitLine12.caf);
  assert(Math.abs(replay.entries[0].deltaPa - BENCHMARK.eitLine12.expected.deltaPa) < 1e-6);
  assert.equal(replay.entries[0].regime, BENCHMARK.eitLine12.expected.regime);
});
