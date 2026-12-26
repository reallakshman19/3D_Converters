import test from 'node:test';
import assert from 'node:assert/strict';
import { renderAivReadinessPanelHtml } from '../tabs/vibration-aiv-readiness-view.js';
import { assertAivRequiredInputsEntered } from '../tabs/vibration-aiv-execution.js';

const STATES = [
  ['READY_FOR_QUALIFICATION', 'Ready'],
  ['NOT_READY', 'Not ready'],
  ['METHOD_GAP', 'No method'],
  ['NOT_APPLICABLE', 'Not applicable'],
];

function row(status, i) {
  return { rowKey: `r${i}`, sourceTag: `SRC-${i}`, assessmentTag: `AP-${i}`, caseId: 'C1', status, applicabilityDisposition: 'APPLICABLE', missing: [], invalid: [], methodGaps: [], warnings: [] };
}

const COUNTS = { rows: 4, readyForQualification: 1, methodGap: 1, notReady: 1, notApplicable: 1 };
const envelope = (rows) => ({ readiness: { rows, counts: COUNTS } });

function statusCells(html) {
  return [...html.matchAll(/<span class="aivq-status [a-z]+">([^<]*)<\/span>/g)].map((m) => m[1]);
}

test('readiness table shows plain words for each readiness state', () => {
  const rows = STATES.map(([status], i) => row(status, i));
  const html = renderAivReadinessPanelHtml({ readinessEnvelope: envelope(rows) });
  assert.deepEqual(statusCells(html), STATES.map(([, word]) => word));
});

test('stored state names do not show in the readiness status cells', () => {
  const rows = STATES.map(([status], i) => row(status, i));
  const cells = statusCells(renderAivReadinessPanelHtml({ readinessEnvelope: envelope(rows) }));
  for (const [status] of STATES) assert.ok(!cells.includes(status), `${status} shown raw`);
});

test('an unknown state is shown as stored rather than hidden', () => {
  const html = renderAivReadinessPanelHtml({ readinessEnvelope: envelope([row('SOMETHING_NEW', 9)]) });
  assert.deepEqual(statusCells(html), ['SOMETHING_NEW']);
});

test('summary cards use the same words as the table', () => {
  const html = renderAivReadinessPanelHtml({ readinessEnvelope: envelope([row('METHOD_GAP', 1)]) });
  const labels = [...html.matchAll(/<div><small>([^<]*)<\/small>/g)].map((m) => m[1]);
  assert.deepEqual(labels, ['Relationships', 'Ready', 'No method', 'Not ready', 'Not applicable']);
});

test('blank-cell message names the cell and offers no picker the tables lack', () => {
  const resolution = { requiredInputs: [{ tableKind: 'assessments', rowIndex: 0, column: 'mainOdMm' }] };
  assert.throws(() => assertAivRequiredInputsEntered(resolution), (error) => {
    assert.equal(error.code, 'AIV_REQUIRED_INPUT_BLANK');
    assert.match(error.message, /Still blank: Assessments row 1 mainOdMm\./);
    assert.doesNotMatch(error.message, /schedule|pick/i);
    return true;
  });
});

test('readiness-clear banner uses plain words, not stored state names', () => {
  const html = renderAivReadinessPanelHtml({ readinessEnvelope: envelope([row('READY_FOR_QUALIFICATION', 1)]) });
  const banner = html.match(/<strong>Readiness clear<\/strong><span>([^<]*)<\/span>/)?.[1] ?? '';
  assert.ok(banner.length > 0);
  assert.doesNotMatch(banner, /NOT_READY|METHOD_GAP/);
});
