// Audit F12 (rest): a stale AIV screening result stays exportable as a labelled historical package.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  aivScreeningPackageCurrency,
  buildAivScreeningPackageInputFromState,
  hasAivScreeningPackageState,
} from '../tabs/vibration-aiv-screening-package-state.js';
import { buildAivScreeningExportPackage } from '../converters/vibration/aiv/aiv-screening-export.js';

const envelope = Object.freeze({ sources: [], assessments: [], sourceAssessments: [], exchange: null });
const result = Object.freeze({
  schema: 'AivCalculatorResult.v1', qualificationMode: 'screening', stageOrder: [], implementedStageCount: 0,
  sourceResults: [], authority: { screeningAuthority: 'SCREENING' },
});
const run = (inputRevision, screeningRevision) => ({
  screeningResult: { ok: true, evidence: { domainResult: result } },
  readinessEnvelope: envelope,
  inputRevision,
  screeningState: { inputRevision: screeningRevision },
});

test('no screening run means nothing to export', () => {
  assert.equal(hasAivScreeningPackageState({}), false);
  assert.equal(aivScreeningPackageCurrency({}), null);
  assert.equal(buildAivScreeningPackageInputFromState({}), null);
});

test('a current run exports as CURRENT_RESULT; an edit after the run exports as STALE_RESULT', () => {
  const current = run(3, 3);
  assert.equal(hasAivScreeningPackageState(current), true);
  assert.equal(aivScreeningPackageCurrency(current), 'CURRENT_RESULT');
  assert.equal(buildAivScreeningPackageInputFromState(current).resultCurrency, 'CURRENT_RESULT');
  const edited = run(4, 3);
  assert.equal(hasAivScreeningPackageState(edited), true);
  assert.equal(aivScreeningPackageCurrency(edited), 'STALE_RESULT');
  assert.equal(buildAivScreeningPackageInputFromState(edited).resultCurrency, 'STALE_RESULT');
});

test('the export package labels a stale result as historical and keeps design authority false', () => {
  const stale = buildAivScreeningExportPackage({ result, resultCurrency: 'STALE_RESULT' });
  assert.equal(stale.resultCurrency, 'STALE_RESULT');
  assert.equal(stale.historicalExport, true);
  assert.equal(stale.designAuthority, false);
  const current = buildAivScreeningExportPackage({ result });
  assert.equal(current.resultCurrency, 'CURRENT_RESULT');
  assert.equal(current.historicalExport, false);
});

test('canvas and JSON exports stay enabled for stale runs; the EI .eit export still needs a current run', () => {
  const controller = readFileSync(new URL('../tabs/vibration-aiv-canvas-export-controller.js', import.meta.url), 'utf8');
  assert.match(controller, /button\.disabled = !currency;/u);
  assert.match(controller, /aiv-canvas-screening-package-STALE\.json/u);
  const execution = readFileSync(new URL('../tabs/vibration-aiv-execution.js', import.meta.url), 'utf8');
  assert.match(execution, /buildScreeningPackage\(\{ allowStale: true \}\)/u);
  assert.match(execution, /if \(!allowStale && !isAivLineageCurrent\(state, 'screening'\)\) return null;/u);
});
