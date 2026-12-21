import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  calculateEngineering,
  getEngineeringCalculationDefinition,
} from '../converters/engineering-calculations/index.js';
import { PENDING_ENGINEERING_CALCULATION_DEFINITIONS } from '../converters/engineering-calculations/pending-definitions.js';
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
    'converters/engineering-calculations/adapters/vibration-cavitation.js',
    'tabs/vibration-cavitation-view.js',
    'tabs/vibration-cavitation-workspace.js',
  ]) {
    const src = fs.readFileSync(new URL(rel, ROOT), 'utf8');
    const doc = fs.readFileSync(new URL(`docs/${rel}`, ROOT), 'utf8');
    assert.equal(src, doc, `${rel} out of sync with docs/${rel}`);
    assert(src.split(/\r?\n/u).length < 300, `${rel} exceeds 300 lines`);
    assert.equal(/\bexport\s+default\b/u.test(src), false, `${rel} uses forbidden default export`);
  }
});

test('VIB.CAVITATION.FLASHING adapter is promoted out of pending and enforces qualification modes', () => {
  assert.equal(PENDING_ENGINEERING_CALCULATION_DEFINITIONS.some((d) => d.id === 'VIB.CAVITATION.FLASHING'), false);
  const def = getEngineeringCalculationDefinition('VIB.CAVITATION.FLASHING');
  assert.equal(def.authority.qualificationState, 'SCREENING');
  assert.equal(def.ui.productSurface, 'VIBRATION_CAVITATION_WORKSPACE');

  const strictRes = calculateEngineering({
    calculationId: 'VIB.CAVITATION.FLASHING',
    inputs: { pressureDropSource: 'VALVE', valveType: 'Globe', upstreamPressure: 6.5, downstreamPressure: 2.5, vapourPressure: 2.0 },
    options: { qualificationMode: 'strict' },
  });
  assert.equal(strictRes.ok, false);
  assert.equal(strictRes.errors[0].code, 'ENGINEERING_METHOD_NOT_QUALIFIED');

  const cavRes = calculateEngineering({
    calculationId: 'VIB.CAVITATION.FLASHING',
    inputs: { pressureDropSource: 'VALVE', valveType: 'Globe', upstreamPressure: 6.5, downstreamPressure: 2.5, vapourPressure: 2.0 },
    options: { qualificationMode: 'screening' },
  });
  assert.equal(cavRes.ok, true);
  assert.equal(cavRes.outputs.regime, 'CAVITATION');
  assert.equal(cavRes.outputs.lof, 0.7);
  assert.equal(cavRes.qualification.designAuthority, false);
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

  for (const upperUnit of ['BARG', 'PSIG', 'kPag']) {
    const blocked = calculateT29CavitationFlashing({
      pressureDropSource: 'VALVE', valveType: 'Globe',
      upstreamPressure: 5.5, downstreamPressure: 1.5, vapourPressure: 1.0, pressureUnit: upperUnit,
    });
    assert.equal(blocked.ok, false, upperUnit);
    assert.equal(blocked.errors[0].code, 'T29_GAUGE_REQUIRES_ATM_REF');
  }

  const kpagOk = calculateT29CavitationFlashing({
    pressureDropSource: 'VALVE', valveType: 'Globe',
    upstreamPressure: 550, downstreamPressure: 150, vapourPressure: 100,
    pressureUnit: 'kPag', atmosphericPressure: 101.325, atmosphericPressureUnit: 'kPa',
  });
  assert.equal(kpagOk.ok, true);
  assert.equal(kpagOk.regime, 'CAVITATION');

  const badUnit = calculateT29CavitationFlashing({
    pressureDropSource: 'VALVE', valveType: 'Globe',
    upstreamPressure: 5, downstreamPressure: 2, vapourPressure: 1, pressureUnit: 'fooBar',
  });
  assert.equal(badUnit.ok, false);
  assert.equal(badUnit.errors[0].code, 'INPUT_UNIT_UNSUPPORTED');

  const vacGauge = calculateEngineering({
    calculationId: 'VIB.CAVITATION.FLASHING',
    inputs: {
      pressureDropSource: 'VALVE', valveType: 'Globe',
      upstreamPressure: 5.5, downstreamPressure: -0.5, vapourPressure: -0.1,
      pressureUnit: 'barg', atmosphericPressure: 1.01325,
    },
    options: { qualificationMode: 'screening' },
  });
  assert.equal(vacGauge.ok, true);
  assert.equal(vacGauge.outputs.regime, 'FLASHING');
  assert.equal(vacGauge.outputs.lof, 1.0);
});

test('Veridian .eit Line 12 caf_data replays exact caf=0 and delta=370980 Pa', () => {
  const replay = replayVeridianEitCafLine({ rid: BENCHMARK.eitLine12.rid, caf_data: BENCHMARK.eitLine12.caf_data });
  assert.equal(replay.ok, true);
  assert.equal(replay.maxLof, BENCHMARK.eitLine12.caf);
  assert(Math.abs(replay.entries[0].deltaPa - BENCHMARK.eitLine12.expected.deltaPa) < 1e-6);
  assert.equal(replay.entries[0].regime, BENCHMARK.eitLine12.expected.regime);
});
