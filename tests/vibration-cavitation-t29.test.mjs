import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { calculateEngineering, getEngineeringCalculationDefinition } from '../converters/engineering-calculations/index.js';
import { PENDING_ENGINEERING_CALCULATION_DEFINITIONS } from '../converters/engineering-calculations/pending-definitions.js';
import {
  PV_LIQUID_KEYS, T29_VALVE_TYPES, calculateT29CavitationFlashing, eiTypicalFl, listPvLiquids, lookupLiquidVapourPressure,
} from '../converters/vibration/cavitation/index.js';
import { LIQUID_PV_SOURCE, LIQUID_PV_TABLE } from '../converters/vibration/cavitation/liquid-vapour-pressure-data.js';
import { renderCavitationSvg } from '../tabs/engineering-schematics/cavitation-schematic.js';

const ID = 'VIB.CAVITATION.FLASHING';
const BAR = 1e5;
const GLOBE = Object.freeze({
  discontinuityType: 'VALVE', valveType: 'GLOBE', vapourPressureBasis: 'ENTERED',
  upstreamPressurePa: 10 * BAR, downstreamPressurePa: 6 * BAR, vapourPressurePa: 0.5 * BAR,
});
const codeOf = (change) => calculateT29CavitationFlashing({ ...GLOBE, ...change }).errors?.[0].code;
const run = (inputs, options = { qualificationMode: 'screening' }) => calculateEngineering({ calculationId: ID, inputs, options });

test('cavitation is a registered screening calc, out of pending, and runs only in an explicit mode', () => {
  assert.equal(PENDING_ENGINEERING_CALCULATION_DEFINITIONS.some((item) => item.id === ID), false);
  assert.equal(getEngineeringCalculationDefinition(ID).authority.designAuthority, false);
  assert.equal(run(GLOBE, {}).errors[0].code, 'ENGINEERING_METHOD_NOT_QUALIFIED');
  assert.equal(run(GLOBE).qualification.designAuthority, false);
});

test('no input carries a default and every blank that matters is refused as INPUT_REQUIRED', () => {
  for (const field of getEngineeringCalculationDefinition(ID).inputs) {
    assert.equal('default' in field, false, field.key);
    assert.equal('engineeringDefault' in field, false, field.key);
  }
  for (const key of Object.keys(GLOBE)) {
    const input = { ...GLOBE };
    delete input[key];
    const result = run(input);
    assert.equal(result.ok, false, key);
    assert.equal(result.errors[0].code, 'INPUT_REQUIRED', key);
  }
  const liquid = { ...GLOBE, vapourPressureBasis: 'LIQUID_TABLE' };
  assert.equal(calculateT29CavitationFlashing(liquid).errors[0].code, 'T29_LIQUID_REQUIRED');
  assert.equal(calculateT29CavitationFlashing({ ...liquid, liquid: 'WATER' }).errors[0].code, 'T29_TEMPERATURE_REQUIRED');
});

test('FL comes from EI p. 69 for its four valve types only; OTHER needs a datasheet FL, which also overrides EI', () => {
  assert.deepEqual(T29_VALVE_TYPES.map(eiTypicalFl), [0.6, 0.62, 0.9, 0.6, null]);
  assert.equal(codeOf({ valveType: 'OTHER' }), 'T29_FL_REQUIRED');
  assert.equal(codeOf({ valveType: 'PLUG' }), 'T29_VALVE_TYPE_REQUIRED');
  assert.equal(codeOf({ liquidPressureRecoveryFactor: 0 }), 'T29_FL_INVALID');
  const override = calculateT29CavitationFlashing({ ...GLOBE, liquidPressureRecoveryFactor: 0.8 });
  assert.equal(override.fl, 0.8);
  assert.match(override.flSource, /ENTERED/u);
});

test('LOF steps at the printed limits: one pascal either side of the threshold and of Pv', () => {
  const orifice = { discontinuityType: 'RESTRICTION', vapourPressureBasis: 'ENTERED', upstreamPressurePa: 800000, vapourPressurePa: 200000 };
  const lof = (p2) => calculateT29CavitationFlashing({ ...orifice, downstreamPressurePa: p2 }).lof;
  assert.deepEqual([lof(200001), lof(200000), lof(199999)], [0, 0.7, 1]);
  // Globe: P1 - delta = 1000000 - 0.81 x (1000000 - 48000) = 228880 Pa.
  const globe = (p2) => calculateT29CavitationFlashing({ ...GLOBE, downstreamPressurePa: p2 }).lof;
  assert.deepEqual([globe(228881), globe(228880), globe(50000), globe(49999)], [0, 0.7, 0.7, 1]);
});

test('impossible pressures are refused, including P1 below Pv', () => {
  assert.equal(codeOf({ downstreamPressurePa: 11 * BAR }), 'T29_P2_ABOVE_P1');
  assert.equal(codeOf({ downstreamPressurePa: -1 }), 'T29_NONPHYSICAL_PRESSURE');
  assert.equal(codeOf({ vapourPressurePa: 0 }), 'T29_NONPHYSICAL_PRESSURE');
  // 0.96 Pv < P1 < Pv leaves delta positive, which would otherwise score this boiling line LOF 0.
  assert.equal(codeOf({ upstreamPressurePa: 98000, downstreamPressurePa: 98000, vapourPressurePa: 100000 }), 'T29_P1_AT_OR_BELOW_PV');
});

test('LOF 0 with P2 below Pv follows EI but warns, and a typed Pv that is not used is reported', () => {
  const near = run({ ...GLOBE, upstreamPressurePa: 110000, downstreamPressurePa: 99000, vapourPressurePa: 100000 });
  assert.equal(near.outputs.lof, 0);
  assert.ok(near.warnings.some((w) => w.code === 'P2_BELOW_PV_AT_LOF_ZERO'));
  assert.equal(near.checks[0].status, 'INDETERMINATE');
  assert.equal(run(GLOBE).checks[0].status, 'PASS');
  const typed = run({ ...GLOBE, vapourPressureBasis: 'LIQUID_TABLE', liquid: 'WATER', upstreamTemperatureC: 80 });
  assert.ok(typed.warnings.some((w) => w.code === 'ENTERED_PV_NOT_USED'));
});

test('EI B.5: Pv not known scores LOF 1 without pressures and triggers the small-bore assessment', () => {
  const result = run({ discontinuityType: 'VALVE', vapourPressureBasis: 'NOT_KNOWN_EI_B5' });
  assert.equal(result.outputs.lof, 1);
  assert.equal(result.outputs.regime, 'PV_NOT_KNOWN_EI_B5');
  assert.equal(result.outputs.sbcAssessmentTriggered, true);
});

test('the Pv table names its source and equation of state, rises with temperature and never extrapolates', () => {
  assert.match(LIQUID_PV_SOURCE.library, /^CoolProp \d/u);
  assert.equal(PV_LIQUID_KEYS.length, 23);
  for (const row of LIQUID_PV_TABLE) {
    assert.ok(row.eos.length > 0, row.key);
    assert.equal(row.pvKpa.length, row.tMaxC - row.tMinC + 1, row.key);
    assert.ok(row.pvKpa.every((v, i) => Number.isFinite(v) && v > 0 && (i === 0 || v > row.pvKpa[i - 1])), row.key);
  }
  for (const { key, tMinC, tMaxC } of listPvLiquids()) {
    assert.equal(lookupLiquidVapourPressure(key, tMinC).ok, true, key);
    assert.equal(lookupLiquidVapourPressure(key, tMaxC).ok, true, key);
    assert.equal(lookupLiquidVapourPressure(key, tMaxC + 0.1).code, 'T29_TEMPERATURE_OUT_OF_TABLE', key);
    assert.equal(lookupLiquidVapourPressure(key, tMinC - 0.1).code, 'T29_TEMPERATURE_OUT_OF_TABLE', key);
  }
});

test('the schematic draws the same outcome as the calc, in the typed units, with print-safe shapes', () => {
  const units = { upstreamPressurePa: 'bara', downstreamPressurePa: 'bara', vapourPressurePa: 'bara' };
  const svg = renderCavitationSvg({ ...GLOBE, upstreamPressurePa: 10, downstreamPressurePa: 1.5, vapourPressurePa: 0.5 }, units);
  assert.match(svg, /LOF 0\.7, cavitation/u);
  assert.match(svg, /P1 - delta 2\.29 bara/u);
  assert.match(renderCavitationSvg({}, {}), /Incomplete/u);
  assert.match(renderCavitationSvg(GLOBE, { upstreamPressurePa: 'barg' }), /Incomplete/u);
  const drawn = [...svg.slice(svg.indexOf('</defs>')).matchAll(/<([a-z]+)\b/gu)].map((m) => m[1]);
  assert.deepEqual([...new Set(drawn)].filter((name) => !['rect', 'line', 'circle', 'polygon', 'text'].includes(name)), []);
});

test('cavitation modules stay small, use named exports and match their docs mirrors', () => {
  const files = [
    ...['calculate-t29', 'index', 'liquid-vapour-pressure', 'liquid-vapour-pressure-data', 't29-valve-fl'].map((n) => `converters/vibration/cavitation/${n}.js`),
    'converters/engineering-calculations/adapters/vibration-cavitation.js',
    'converters/engineering-calculations/validation/suites/vibration-cavitation.js',
    'tabs/engineering-schematics/cavitation-schematic.js',
  ];
  for (const rel of files) {
    const src = fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
    assert.equal(fs.readFileSync(new URL(`../docs/${rel}`, import.meta.url), 'utf8'), src, rel);
    assert.ok(src.split('\n').length < 300, rel);
    assert.equal(/export\s+default/u.test(src), false, rel);
  }
});
