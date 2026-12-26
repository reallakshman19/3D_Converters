// R10.6: the EI D.2.3 AIV worked example appears in the one-click validation panel. The report is
// built in the browser-safe module the records script also uses, so the panel and the record PDF match.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildValidationReport, hasValidationReport, registerValidationReportBuilder } from '../converters/engineering-calculations/validation/index.js';
import { createValidationReportLoader } from '../tabs/engineering-calculation-validation-controller.js';
import { buildAivD23ValidationReport as fromScripts } from '../scripts/lib/aiv-d23-validation-report.mjs';
import { runAivD23ProductPathValidation } from '../scripts/run-aiv-d23-product-path-validation.mjs';

const AIV = 'VIB.AIV.ACOUSTIC';

test('loading the validation controller registers the AIV report', () => {
  assert.equal(hasValidationReport(AIV), true);
  assert.throws(() => registerValidationReportBuilder('VIB.SURGE.MOMENTUM', () => null), /already has a validation suite/);
});

test('the panel report is the D.2.3 report: 4 published cases, 25 checks, all pass', async () => {
  const report = await buildValidationReport(AIV, { loadFixture: () => { throw new Error('AIV needs no fixture'); }, calculate: () => { throw new Error('AIV runs its own network'); } });
  assert.equal(report.calculationId, AIV);
  assert.equal(report.status, 'PASS');
  const { cases, passedCases, failedCases, checks, passedChecks, byBasis } = report.summary;
  assert.deepEqual({ cases, passedCases, failedCases, checks, passedChecks }, { cases: 4, passedCases: 4, failedCases: 0, checks: 25, passedChecks: 25 });
  // R10.13.17: the same per-basis totals as the suite runner, which the panel draws.
  assert.deepEqual({ cases: byBasis.PUBLISHED.cases, passed: byBasis.PUBLISHED.passed }, { cases: 4, passed: 4 });
  assert.deepEqual(report.cases.map((c) => [c.id, c.basis, c.status]), [
    ['D23_SOURCES', 'PUBLISHED', 'PASS'], ['D23_WELDOLET_01', 'PUBLISHED', 'PASS'],
    ['D23_WELDOLET_01_GEOMETRY', 'PUBLISHED', 'PASS'], ['D23_RELIEF_LINE', 'PUBLISHED', 'PASS'],
  ]);
  assert.deepEqual(report, await fromScripts());
});

test('the D.2.3 product-path receipt passes all 31 checks', () => {
  const receipt = runAivD23ProductPathValidation();
  assert.equal(receipt.status, 'PASS');
  assert.deepEqual(receipt.counts, { checks: 31, passed: 31, failed: 0 });
});

test('the console loader builds the AIV report on demand', async () => {
  let settled;
  const done = new Promise((resolve) => { settled = resolve; });
  const loader = createValidationReportLoader({ calculate: () => null, onSettled: settled, loadFixture: () => null });
  assert.equal(loader.has(AIV), true);
  loader.ensure(AIV);
  await done;
  assert.equal(loader.get(AIV).status, 'ready');
  assert.equal(loader.get(AIV).report.status, 'PASS');
});

test('docs mirrors match', () => {
  for (const p of ['tabs/vibration-aiv-d23-validation.js', 'tabs/engineering-calculation-validation-controller.js', 'tabs/engineering-calculation-console-view.js', 'converters/engineering-calculations/validation/index.js']) {
    assert.deepEqual(readFileSync(new URL('../docs/' + p, import.meta.url)), readFileSync(new URL('../' + p, import.meta.url)), p);
  }
});
