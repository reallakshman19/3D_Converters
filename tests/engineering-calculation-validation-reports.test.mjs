import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  calculateEngineering,
  getEngineeringCalculationDefinition,
  listEngineeringCalculations,
} from '../converters/engineering-calculations/index.js';
import {
  VALIDATION_BASIS_LABELS,
  VALIDATION_SUITES,
  buildValidationReport,
  hasValidationReport,
} from '../converters/engineering-calculations/validation/index.js';
import { compareCheck, withinTolerance } from '../converters/engineering-calculations/validation/runner.js';
import { renderValidationPanel } from '../tabs/engineering-calculation-validation-view.js';
import { renderEngineeringCalculationConsoleHtml } from '../tabs/engineering-calculation-console-view.js';
import { createEngineeringConsoleDraft } from '../tabs/engineering-calculation-console-model.js';

const loadFixture = async (fileName) => JSON.parse(readFileSync(new URL(`./fixtures/${fileName}`, import.meta.url), 'utf8'));
const build = (calculationId) => buildValidationReport(calculationId, { loadFixture, calculate: calculateEngineering });

const EXPECTED_CASES = Object.freeze({
  'FLANGE.GRE.CHECK': 11,
  'FLANGE.RATED_LOAD.UG44B': 86,
  'EQUIP.NEMA_SM23.LOAD_CHECK': 22,
  'EQUIP.API617.LOAD_CHECK': 15,
  'EQUIP.API610.NOZZLE_LOADS': 31,
  'RELIEF.GAS.REACTION_FORCE': 5,
  'RELIEF.LIQUID.REACTION_FORCE': 3,
  'PIPE.BRANCH.REINFORCEMENT': 27,
  'PIPE.EXTERNAL_PRESSURE.CHECK': 57,
  'FLANGE.LEAKAGE.CHECK': 13,
  'VIB.FIV.FLOW_TURBULENCE': 18,
  'VIB.SURGE.MOMENTUM': 8,
  'VIB.SBC.SMALL_BORE': 11,
  'VIB.SLUG.TIME_HISTORY': 11,
  'HAZARD.BLAST.SCREENING': 14,
  'VIB.CAVITATION.FLASHING': 22,
  'VIB.MECHANICAL.EXCITATION': 18,
  'VIB.DEADLEG.PULSATION': 21,
  'PIPE.THERMOWELL.SCOPE': 15,
  'PIPE.THERMOWELL.STRESS': 9,
  'PIPE.B313.THICKNESS': 8,
  'PIPE.B313.MATERIAL_DESIGN': 10,
  'BOLT.PRELOAD_TORQUE.SHORT_FORM': 6,
  'BOLT.TORQUE.DETAILED_FRICTION': 12,
  'BOLT.STRENGTH.INSTALLATION_AXIAL_TORSION': 6,
  'PIPE.B313.CH9.STRAIGHT_PRESSURE': 8,
  'PIPE.B313.CH9.STRAIGHT_PRESSURE_REVIEW': 8,
  'PIPE.B313.CH9.WALL_STATE': 5,
  'PIPE.B313.CH9.WALL_STATE_REVIEW': 5,
  'PIPE.B313.CH9.FATIGUE_USER_CALCULATED': 3,
  'PIPE.B313.CH9.FATIGUE_USER_REVIEW': 3,
});

test('each finished calc listed has exactly one registered, runnable validation suite', () => {
  assert.deepEqual(VALIDATION_SUITES.map((suite) => suite.calculationId).sort(), Object.keys(EXPECTED_CASES).sort());
  const available = new Set(listEngineeringCalculations({ availableOnly: true }).map((item) => item.id));
  for (const suite of VALIDATION_SUITES) {
    assert.ok(getEngineeringCalculationDefinition(suite.calculationId), suite.calculationId);
    assert.ok(available.has(suite.calculationId), `${suite.calculationId} must be runnable`);
    assert.ok(suite.sources.length > 0 && suite.scope.covered.length > 0 && suite.scope.outOfScope.length > 0, suite.calculationId);
  }
  assert.equal(hasValidationReport('ESTIMATION.WEIGHT.EMPIRICAL'), false);
});

for (const suite of VALIDATION_SUITES) {
  test(`${suite.calculationId}: every benchmark case passes through the central engine`, async () => {
    const report = await build(suite.calculationId);
    const failing = report.cases.filter((item) => item.status !== 'PASS')
      .map((item) => `${item.id}: ${item.error ?? JSON.stringify(item.rows.filter((row) => !row.pass))}`);
    assert.deepEqual(failing, []);
    assert.equal(report.status, 'PASS');
    assert.equal(report.summary.cases, EXPECTED_CASES[suite.calculationId]);
    const sourceIds = new Set(report.sources.map((source) => source.id));
    for (const item of report.cases) {
      assert.ok(sourceIds.has(item.sourceId), `${item.id} names an unknown source`);
      assert.ok(VALIDATION_BASIS_LABELS[item.basis], `${item.id} basis`);
      assert.ok(item.rows.length > 0, `${item.id} has no checks`);
    }
    assert.ok(report.cases.some((item) => item.basis !== 'HAND' && item.basis !== 'ORACLE'), 'needs an independent benchmark');
  });
}

test('the comparison rule matches the calc tests and catches a wrong value', () => {
  assert.equal(withinTolerance(100.0004, 100, 1e-5), true);
  assert.equal(withinTolerance(100.01, 100, 1e-5), false);
  const result = { outputs: { x: 2 } };
  assert.equal(compareCheck({ label: 'x', expected: 2.5, actual: (r) => r.outputs.x, tolerance: 1e-3 }, result).pass, false);
  assert.equal(compareCheck({ label: 'x', expected: 'A', actual: () => 'B' }, result).pass, false);
  assert.equal(compareCheck({ label: 'x', expected: 1, actual: () => { throw new Error('missing'); } }, result).pass, false);
});

test('a broken calculation makes the report fail instead of passing silently', async () => {
  const wrong = (request) => {
    const result = calculateEngineering(request);
    return result.ok ? { ...result, outputs: { ...result.outputs, momentumForce: result.outputs.momentumForce * 1.01 } } : result;
  };
  const report = await buildValidationReport('RELIEF.GAS.REACTION_FORCE', { loadFixture, calculate: wrong });
  assert.equal(report.status, 'FAIL');
  assert.ok(report.summary.failedCases >= 3);
});

test('report panel shows expected, computed, deviation, tolerance, sources and scope', async () => {
  const report = await build('EQUIP.API610.NOZZLE_LOADS');
  const html = renderValidationPanel({ status: 'ready', report });
  for (const text of ['Expected', 'Computed', 'Deviation', 'Tolerance', 'Sources', 'Out of scope', 'Annex F', 'midstreamcalculator.com', 'data-action="export-validation"']) {
    assert.ok(html.includes(text), text);
  }
  assert.equal((html.match(/data-validation-case=/g) || []).length, 31);
  assert.match(renderValidationPanel({ status: 'loading' }), /Running the benchmark cases/);
  assert.match(renderValidationPanel({ status: 'error', error: 'HTTP 404' }), /HTTP 404/);
});

test('catalog shows a validation icon beside each calc that has a report, and a Validation view', () => {
  const definitions = listEngineeringCalculations();
  const families = [...new Set(definitions.map((item) => item.family))].map((id) => ({ id, label: id, count: 1 }));
  const definition = getEngineeringCalculationDefinition('RELIEF.GAS.REACTION_FORCE');
  const state = {
    selectedFamily: 'RELIEF', selectedId: definition.id, familyLanding: null, activeView: 'validation',
    draft: createEngineeringConsoleDraft(definition, {}), mode: 'single', qualificationMode: 'strict',
    editorErrors: [], validation: null, resolution: null, result: null, batchText: '[]', validationEntry: { status: 'loading' },
  };
  const html = renderEngineeringCalculationConsoleHtml({ definitions, families, definition, state });
  assert.ok(html.includes('data-validation-calc-id="RELIEF.GAS.REACTION_FORCE"'));
  assert.ok(html.includes('data-validation-calc-id="RELIEF.LIQUID.REACTION_FORCE"'));
  assert.ok(html.includes('data-view="validation"'));
  assert.ok(html.includes('Running the benchmark cases'));
});

test('docs mirror carries the validation runtime, console wiring and the benchmark fixtures', () => {
  const suiteFiles = ['units', 'api610', 'api617', 'branch-reinforcement', 'external-pressure', 'flange-gre', 'flange-ug44', 'nema-sm23', 'relief-gas', 'relief-liquid', 'flange-leakage-nc3658'];
  const files = [
    'converters/engineering-calculations/validation/index.js',
    'converters/engineering-calculations/validation/runner.js',
    ...suiteFiles.map((name) => `converters/engineering-calculations/validation/suites/${name}.js`),
    'tabs/engineering-calculation-validation-view.js',
    'tabs/engineering-calculation-validation-controller.js',
    'tabs/engineering-calculation-console-view.js',
    'tabs/engineering-calculations-tab.js',
    'tabs/engineering-calculations.css',
    ...VALIDATION_SUITES.flatMap((suite) => Object.values(suite.fixtures).map((name) => `tests/fixtures/${name}`)),
  ];
  for (const file of files) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    const mirror = readFileSync(new URL(`../docs/${file}`, import.meta.url), 'utf8');
    assert.equal(mirror, source, `docs/${file} differs from ${file}`);
  }
});
