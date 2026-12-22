import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ACTIVE_ENGINEERING_CALCULATION_DEFINITIONS } from '../converters/engineering-calculations/default-registry.js';
import { calculateEngineering, getEngineeringCalculationDefinition } from '../converters/engineering-calculations/index.js';
import { VIBRATION_BENCHMARK_REGISTRY, evaluateVibrationBenchmarkRegistry } from '../converters/vibration/benchmark-registry.js';
import { T26_GASES, calculateT26DeadlegPulsation as t26 } from '../converters/vibration/deadleg/calculate-t26.js';
import { calculateDeadlegStandard } from '../converters/vibration/deadleg/method.js';
import { renderDeadlegSvg } from '../tabs/engineering-schematics/deadleg-schematic.js';

const ID = 'VIB.DEADLEG.PULSATION';
const FIXTURE = JSON.parse(fs.readFileSync(new URL('./fixtures/deadleg-t26-benchmark-cases.json', import.meta.url), 'utf8'));
const LINE = Object.freeze({
  fluidPhase: 'GAS', sidebranchGeometry: 'SINGLE_LINE_TO_CLOSED_END', mainInsideDiameterMm: 200, branchInsideDiameterMm: 100, branchLengthM: 1,
  gasDensityKgM3: 20, flowBasis: 'VELOCITY', meanVelocityMs: 40, dynamicViscosityPaS: 2e-5, soundSpeedBasis: 'ENTERED', speedOfSoundMs: 400,
});
const run = (inputs, { options = { qualificationMode: 'screening' }, inputUnits = {} } = {}) => calculateEngineering({ calculationId: ID, inputs, inputUnits, options });
const without = (...keys) => Object.fromEntries(Object.entries(LINE).filter(([key]) => !keys.includes(key)));
const codeOf = (input) => t26(input).errors?.[0].code;

test('deadleg pulsation is a registered screening calc without defaults, and runs only in an explicit mode', () => {
  const definition = getEngineeringCalculationDefinition(ID);
  assert.equal(definition.authority.designAuthority, false);
  for (const field of definition.inputs) assert.equal('default' in field || 'engineeringDefault' in field, false, field.key);
  assert.equal(run(LINE, { options: {} }).errors[0].code, 'ENGINEERING_METHOD_NOT_QUALIFIED');
  assert.equal(run({}).errors[0].code, 'INPUT_REQUIRED');
});

test('every value the method reads is refused as INPUT_REQUIRED when blank', () => {
  assert.equal(run(LINE).ok, true);
  for (const key of Object.keys(LINE)) {
    const result = run(without(key));
    assert.equal(result.ok, false, key);
    assert.equal(result.errors[0].code, 'INPUT_REQUIRED', key);
  }
  const gasData = { ...without('speedOfSoundMs'), soundSpeedBasis: 'FROM_GAS_DATA_EI_B8', gas: 'METHANE', specificHeatRatio: 1.3, gasTemperatureK: 300 };
  assert.equal(t26(gasData).ok, true);
  for (const key of ['gas', 'specificHeatRatio', 'gasTemperatureK']) assert.match(codeOf({ ...gasData, [key]: undefined }), /_REQUIRED$/u, key);
  assert.equal(codeOf({ ...gasData, gas: 'OTHER' }), 'T26_VALUE_REQUIRED');
});

test('the critical diameter decides first: just below it only the flow data is needed, at it the frequencies are', () => {
  // d = 1000 (400 / (pi rho v2))^0.5 for rho v2 = 20 x 40^2 = 32000 Pa, worked outside the app: 63.0783130505 mm.
  const gate = without('branchLengthM', 'dynamicViscosityPaS', 'soundSpeedBasis', 'speedOfSoundMs');
  const below = t26({ ...gate, branchInsideDiameterMm: 63.078 });
  assert.equal(below.lof, 0.2);
  assert.ok(Math.abs(below.criticalBranchDiameterMm - 63.0783130505) < 1e-9);
  assert.equal(codeOf({ ...gate, branchInsideDiameterMm: 63.079 }), 'T26_VALUE_REQUIRED');
  assert.equal(t26({ ...LINE, branchInsideDiameterMm: below.criticalBranchDiameterMm }).diameterGatePassed, true);
});

test('LOF turns from 0.29 to 1.0 where Fv reaches Fs', () => {
  const { excitationHz, speedOfSoundMs } = t26(LINE);
  const matching = (0.206 * speedOfSoundMs) / excitationHz;
  assert.equal(t26({ ...LINE, branchLengthM: matching * 1.000001 }).lof, 1);
  assert.equal(t26({ ...LINE, branchLengthM: matching * 0.999999 }).lof, 0.29);
});

test('the calc and the older benchmark kernel agree on the EI example, sidebranch by sidebranch', () => {
  for (const item of FIXTURE.published.slice(0, 3)) {
    const res = t26(item.inputs);
    const older = calculateDeadlegStandard({
      rhoV2Pa: res.rhoV2Pa, densityKgM3: item.inputs.gasDensityKgM3, velocityMS: item.inputs.meanVelocityMs, mainInsideDiameterMm: item.inputs.mainInsideDiameterMm,
      branchInsideDiameterMm: item.inputs.branchInsideDiameterMm, branchLengthM: item.inputs.branchLengthM, dynamicViscosityPaS: item.inputs.dynamicViscosityPaS, speedOfSoundMS: res.speedOfSoundMs,
    });
    assert.ok(Math.abs(older.frequencyRatio - res.frequencyRatio) < 1e-12, item.id);
    assert.equal(older.lof, res.lof, item.id);
  }
});

test('Veridian line 7 disagrees with EI: the app follows the printed 0.29 and the case is not a benchmark', () => {
  const { inputs, inputUnits, expected, veridianLof } = FIXTURE.veridianDisagreement;
  const result = run(inputs, { inputUnits });
  assert.equal(result.outputs.lof, 0.29);
  assert.equal(expected.lof, 0.29);
  assert.equal(veridianLof, 1);
  assert.equal(result.outputs.frequencyRatio.toFixed(2), '0.94');
  assert.equal(FIXTURE.veridian.some((item) => item.id === FIXTURE.veridianDisagreement.id), false);
});

test('bores that are nearly equal keep the printed result and are flagged only when doubling S would change the LOF', () => {
  const near = FIXTURE.hand.find((item) => item.id === 'HAND_BORES_NEARLY_EQUAL').inputs;
  const flagged = run(near);
  assert.equal(flagged.outputs.lof, 0.29);
  assert.ok(flagged.warnings.some((item) => item.code === 'BORES_NEARLY_EQUAL'));
  assert.equal(flagged.checks.find((item) => item.id === 'T26_EQUAL_BORE_RULE').status, 'INDETERMINATE');
  assert.equal(t26({ ...near, branchLengthM: 0.5 }).equalBoreFlag, null);
  assert.equal(t26({ ...near, branchInsideDiameterMm: 200 }).strouhalRule, 'EQUAL_BORES_2_S1');
  const inches = run({ ...near, branchInsideDiameterMm: 8, mainInsideDiameterMm: 203.2 }, { inputUnits: { branchInsideDiameterMm: 'in', mainInsideDiameterMm: 'mm' } });
  assert.equal(inches.intermediates.strouhalRule, 'EQUAL_BORES_2_S1');
  const highRe = FIXTURE.hand.find((item) => item.id === 'HAND_HIGH_RE_EQUAL_BORES').inputs;
  assert.equal(t26(highRe).equalBoreFlag, 'EQUAL_BORES_ABOVE_RE_LIMIT');
});

test('only gas in a single closed line is scored, and impossible flow is refused', () => {
  for (const fluidPhase of ['LIQUID', 'MULTIPHASE']) assert.equal(codeOf({ ...LINE, fluidPhase }), 'T26_NOT_GAS_OUTSIDE_APPLICABILITY');
  assert.equal(codeOf({ ...LINE, sidebranchGeometry: 'BRANCHED_OR_COMPLEX' }), 'T26_GEOMETRY_OUTSIDE_APPLICABILITY');
  assert.equal(codeOf({ ...LINE, meanVelocityMs: 400.1 }), 'T26_VELOCITY_ABOVE_SOUND_SPEED');
  assert.equal(codeOf({ ...LINE, branchLengthM: -1 }), 'T26_VALUE_INVALID');
  const larger = (branchInsideDiameterMm) => run({ ...LINE, branchInsideDiameterMm }).warnings.some((item) => item.code === 'SIDEBRANCH_LARGER_THAN_MAIN');
  assert.equal(larger(250), true);
  assert.equal(larger(200.01), false);
});

test('molecular weights are the five printed in EI B.4, and an entered value overrides them', () => {
  const at = (gas, molecularWeight) => t26({ ...without('speedOfSoundMs'), soundSpeedBasis: 'FROM_GAS_DATA_EI_B8', gas, molecularWeight, specificHeatRatio: 1.3, gasTemperatureK: 400 }).molecularWeight;
  assert.deepEqual(T26_GASES.filter((gas) => gas !== 'OTHER').map((gas) => at(gas)), [29.0, 70.9, 16.0, 19.5, 18.0]);
  assert.equal(at('NATURAL_GAS_TYPICAL', 18.2), 18.2);
});

test('the benchmark families name every benchmark case and the registry stays READY', () => {
  const mechanism = VIBRATION_BENCHMARK_REGISTRY.mechanisms.find((item) => item.mechanismId === 'deadlegPulsation');
  const known = [...FIXTURE.published, ...FIXTURE.veridian, ...FIXTURE.hand].map((item) => item.id);
  assert.deepEqual(mechanism.families.flatMap((item) => item.caseIds).sort(), known.sort());
  const result = evaluateVibrationBenchmarkRegistry({ activeCapabilityIds: ACTIVE_ENGINEERING_CALCULATION_DEFINITIONS.map((item) => item.id) });
  assert.equal(result.state, 'READY');
  assert.equal(result.mechanisms.find((item) => item.mechanismId === 'deadlegPulsation').state, 'READY');
});

test('the drawing covers every path in any unit, and shows no LOF until the inputs are complete', () => {
  assert.match(renderDeadlegSvg({}), /awaiting inputs/u);
  for (const item of [...FIXTURE.published, ...FIXTURE.hand]) {
    const svg = renderDeadlegSvg(item.inputs, item.inputUnits ?? {});
    assert.match(svg, new RegExp(`LOF ${item.expected.lof}<`, 'u'), item.id);
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/u, item.id);
  }
});

test('docs mirrors match and the new files stay small', () => {
  for (const rel of [
    'converters/vibration/deadleg/calculate-t26.js', 'converters/vibration/deadleg/method.js', 'converters/engineering-calculations/adapters/vibration-deadleg.js',
    'converters/engineering-calculations/validation/suites/vibration-deadleg.js', 'converters/engineering-calculations/validation/analysis-formatter.js',
    'tabs/engineering-schematics/deadleg-schematic.js', 'converters/vibration/benchmark-families-t2-coverage.js',
  ]) {
    const src = fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
    assert.equal(fs.readFileSync(new URL(`../docs/${rel}`, import.meta.url), 'utf8'), src, rel);
    assert.ok(src.split('\n').length < 300, rel);
  }
});
