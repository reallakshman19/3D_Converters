import assert from 'node:assert/strict';
import test from 'node:test';
import { buildAivD23ValidationReport } from '../tabs/vibration-aiv-d23-validation.js';
import { renderValidationPanel } from '../tabs/engineering-calculation-validation-view.js';

// Live check, Dec 26 (roadmap R10.13.17): opening the AIV validation report threw while drawing the
// per-basis summary, because the D.2.3 report had no summary.byBasis. The view setting stayed on
// "validation", so every later redraw threw too and the whole calculations page stopped responding.

test('AIV D.2.3 report carries the suite runner summary shape', async () => {
  const report = await buildAivD23ValidationReport();
  assert.equal(report.status, 'PASS');
  assert.equal(report.summary.cases, 4);
  assert.equal(report.summary.failedCases, 0);
  assert.equal(report.summary.byBasis.PUBLISHED.cases, 4);
  assert.equal(report.summary.byBasis.PUBLISHED.passed, 4);
});

test('the validation panel draws the AIV report with its basis line', async () => {
  const report = await buildAivD23ValidationReport();
  const html = renderValidationPanel({ status: 'ready', report }, 'ALL');
  assert.match(html, /4 of 4 cases pass/);
  assert.match(html, /data-validation-report="VIB\.AIV\.ACOUSTIC"/);
});

test('a report without per-basis totals still draws', async () => {
  const report = await buildAivD23ValidationReport();
  const bare = { ...report, summary: { cases: 4, passedCases: 4, failedCases: 0 } };
  assert.doesNotThrow(() => renderValidationPanel({ status: 'ready', report: bare }, 'ALL'));
});
