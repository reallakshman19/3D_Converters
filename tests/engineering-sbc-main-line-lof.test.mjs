import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test, { beforeEach } from 'node:test';
import { calculateEngineering, getEngineeringCalculationDefinition } from '../converters/engineering-calculations/index.js';
import { buildEngineeringConsoleRequest, createEngineeringConsoleDraft } from '../tabs/engineering-calculation-console-model.js';
import { handleEnhancedConsoleClick, handleEnhancedConsoleInput } from '../tabs/engineering-console-actions.js';
import { renderPrefillBar } from '../tabs/engineering-console-datasheet-bar.js';
import { mainLineLofLabel, mainLineLofPatch, renderMainLineLofControl } from '../tabs/engineering-console-main-line-lof-control.js';
import { applyPatchToDraft } from '../tabs/engineering-console-prefill-state.js';
import { plainResultText } from '../tabs/engineering-console-plain-result.js';
import { clearMainLineLofResults, findMainLineLofResult, listMainLineLofResults, noteAivLofNotCurrent, noteAivLofRun, noteFitLofEvent } from '../tabs/main-line-lof-session.js';

const SBC = getEngineeringCalculationDefinition('VIB.SBC.SMALL_BORE');
const AT = new Date(2026, 11, 22, 8, 5);
const fitState = (lof, resultState = 'CURRENT_RESULT') => ({
  resultState,
  envelope: { workflow: { register: { rows: [
    { line: 'L-100', caseId: 'NORMAL', canonicalId: 'L-100', governingReferenceLof: lof },
    { line: 'L-101', caseId: 'NORMAL', canonicalId: 'L-101', governingReferenceLof: null },
  ] } } },
});
const aivResult = (...lofs) => ({ ok: true, outputs: { assessmentResults: lofs.map((lof, i) => ({ line: 'Relief', caseId: 'BLOWDOWN', assessmentCanonicalId: `WELD-${i + 1}`, lof })) } });
const newState = () => ({ draft: createEngineeringConsoleDraft(SBC), editorErrors: [], inputModes: {} });

function applyClick(state, id, end = 'main') {
  const values = { '[data-main-line-lof-pick]': id, '[data-main-line-lof-end]': end };
  const actionEl = { dataset: { action: 'apply-main-line-lof' }, closest: () => ({ querySelector: (q) => ({ value: values[q] }) }) };
  return handleEnhancedConsoleClick(actionEl, { state, definition: SBC, render() {} });
}

beforeEach(clearMainLineLofResults);

test('R9.7: the control shows on the SBC page only, and says so when nothing was run', () => {
  assert.equal(renderMainLineLofControl({ id: 'VIB.SLUG.FORCE' }, {}), '');
  assert.match(renderPrefillBar(SBC, newState(), {}), /Use main-line LOF from FIT or AIV/u);
  assert.match(renderMainLineLofControl(SBC, {}), /No FIT or AIV result yet/u);
  assert.doesNotMatch(renderMainLineLofControl(SBC, {}), /<button/u);
});

test('R9.7: FIT and AIV runs are listed with calc, line, case and time, and rows without a LOF are left out', () => {
  noteFitLofEvent(fitState(0.41), 'FIT_RUN_COMPLETED', AT);
  noteAivLofRun(aivResult(0.29, 0.7), AT);
  assert.deepEqual(listMainLineLofResults().map(mainLineLofLabel), [
    'AIV LOF 0.7: Relief, case BLOWDOWN, at WELD-2, run 2026-12-22 08:05',
    'FIT LOF 0.41: L-100, case NORMAL, run 2026-12-22 08:05',
    'AIV LOF 0.29: Relief, case BLOWDOWN, at WELD-1, run 2026-12-22 08:05',
  ]);
});

test('R9.7: a rerun replaces its own row, and edited inputs mark the row', () => {
  noteFitLofEvent(fitState(0.41), 'FIT_RUN_COMPLETED', AT);
  noteFitLofEvent(fitState(0.52), 'FIT_RUN_COMPLETED', AT);
  assert.deepEqual(listMainLineLofResults().map((row) => row.lof), [0.52]);
  noteFitLofEvent({}, 'READINESS_COMPLETED');
  assert.equal(listMainLineLofResults()[0].current, true);
  noteFitLofEvent({}, 'RESULT_STALE');
  assert.match(renderMainLineLofControl(SBC, {}), /inputs changed since/u);
  noteAivLofRun(aivResult(0.29), AT);
  noteAivLofNotCurrent();
  assert.ok(listMainLineLofResults().every((row) => row.current === false));
});

// The FIT page module needs the browser build of xlsx, so its one-line hook is checked in the source here
// and run for real in the browser check.
test('R9.7: every FIT audit event reaches the session list', async () => {
  const source = await readFile(new URL('../tabs/vibration-integrity-actions.js', import.meta.url), 'utf8');
  assert.match(source, /function appendIntegrityAudit[\s\S]*?noteFitLofEvent\(state, eventType\);\n\}/u);
});

test('R9.7: nothing is filled until the user picks a result and presses Apply', () => {
  noteAivLofRun(aivResult(0.29), AT);
  const state = newState();
  renderPrefillBar(SBC, state, {});
  assert.equal(state.draft.values.mainLineLof, '');
  applyClick(state, '');
  assert.equal(state.draft.values.mainLineLof, '');
  assert.match(state.prefillError, /Pick a FIT or AIV result first/u);
  applyClick(state, listMainLineLofResults()[0].id);
  assert.equal(state.draft.values.mainLineLof, '0.29');
  assert.equal(state.draft.values.endIMainLineLof, '');
  assert.match(state.draft.values.mainLineSourceRef, /^AIV LOF 0\.29: Relief, case BLOWDOWN, at WELD-1, run 2026-12-22 08:05$/u);
  assert.match(state.draft.fieldSources.mainLineLof.source, /AIV LOF 0\.29/u);
});

test('R9.7: a pick never claims to be the qualified main-line assessment', () => {
  noteFitLofEvent(fitState(0.41), 'FIT_RUN_COMPLETED', AT);
  const state = newState();
  applyClick(state, listMainLineLofResults()[0].id);
  assert.equal(state.draft.values.mainLineStatus, '');
  assert.match(state.prefillNotice.disclaimer, /highest of all the main-line mechanisms/u);
  const inputs = { mainLineStatus: 'FIT_LOF_ONLY', mainLineLof: 0.41, sbcType: 'TYPE_1' };
  assert.equal(calculateEngineering({ calculationId: SBC.id, inputs, options: { qualificationMode: 'screening' } }).ok, false);
});

test('R9.7: Type 4 can take a different result at each end, and the source names both', () => {
  noteFitLofEvent(fitState(0.41), 'FIT_RUN_COMPLETED', AT);
  noteAivLofRun(aivResult(0.29), AT);
  const [fit, aiv] = listMainLineLofResults();
  const state = newState();
  applyClick(state, fit.id, 'main');
  applyClick(state, aiv.id, 'endI');
  assert.equal(state.draft.values.mainLineLof, '0.41');
  assert.equal(state.draft.values.endIMainLineLof, '0.29');
  assert.match(state.draft.values.mainLineSourceRef, /^FIT LOF 0\.41.*; end I: AIV LOF 0\.29/u);
  applyClick(state, aiv.id, 'main');
  assert.match(state.draft.values.mainLineSourceRef, /^AIV LOF 0\.29.*; end I: AIV LOF 0\.29/u);
  const both = mainLineLofPatch(findMainLineLofResult(fit.id), 'both');
  assert.deepEqual([both.values.mainLineLof, both.values.endIMainLineLof], [0.41, 0.41]);
});

test('R9.7: typing over a picked LOF clears the picked source, but never a typed one', () => {
  noteAivLofRun(aivResult(0.29), AT);
  const state = newState();
  applyClick(state, listMainLineLofResults()[0].id);
  handleEnhancedConsoleInput({ conditionalField: 'mainLineLof', value: '0.5' }, { state, definition: SBC, container: null });
  assert.equal(state.draft.values.mainLineSourceRef, '');
  state.draft.values.mainLineSourceRef = 'Report 12';
  handleEnhancedConsoleInput({ conditionalField: 'mainLineLof', value: '0.6' }, { state, definition: SBC, container: null });
  assert.equal(state.draft.values.mainLineSourceRef, 'Report 12');
});

test('R9.7: a picked LOF runs the same SBC calc as the typed one', () => {
  noteAivLofRun(aivResult(0.4), AT);
  const state = newState();
  applyPatchToDraft(state, SBC, { values: { sbcType: 'TYPE_1', fittingKey: 'SOCKOLET', valvePressureClass: '1500', valveConfiguration: 'ONE_VALVE_OR_INTEGRAL_DBB', branchLengthMm: 150, parentSchedule: '80', sbcMinDiameterIn: '0.75', locationKey: 'TEE', mainLineStatus: 'QUALIFIED_ASSESSED' } });
  applyClick(state, listMainLineLofResults()[0].id);
  const lof = () => {
    const built = buildEngineeringConsoleRequest(SBC, state.draft, { qualificationMode: 'screening' });
    assert.equal(built.ok, true, JSON.stringify(built.errors));
    const result = calculateEngineering(built.request);
    assert.equal(result.ok, true, JSON.stringify(result.errors));
    return result.outputs.sbcLof;
  };
  const picked = lof();
  assert.match(plainResultText(SBC.id, { ok: true, outputs: { sbcLof: picked, actionBand: 'LOF_0_4_TO_LT_0_7' } }), /^The small-bore connection has an LOF of [\d.]+, from 0\.4 up to 0\.7/u);
  state.draft.values.mainLineLof = '0.4';
  state.draft.values.mainLineSourceRef = 'typed';
  assert.equal(lof(), picked);
});

test('R9.7: line and case names are escaped in the list', () => {
  noteAivLofRun({ outputs: { assessmentResults: [{ line: '<img src=x>', caseId: '"', assessmentCanonicalId: 'W', lof: 0.1 }] } }, AT);
  assert.doesNotMatch(renderMainLineLofControl(SBC, {}), /<img/u);
});

test('R10.15: there is no run-mode picker; each calculation runs in its declared mode', async () => {
  // Replaces the R9.7 picker check: the owner asked (Dec 26) for no mode to set before Calculate works.
  const source = await readFile(new URL('../tabs/engineering-calculations-tab.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /data-qualification-mode/u);
  assert.match(source, /state\.qualificationMode = effectiveQualificationMode\(next\)/u);
});

test('R9.7: the SBC result line covers every EI action band', () => {
  for (const [lof, actionBand, words] of [[0.3, 'LOF_LT_0_4', /below 0\.4/u], [0.5, 'LOF_0_4_TO_LT_0_7', /up to 0\.7/u], [0.9, 'LOF_GE_0_7', /0\.7 or more/u]]) {
    assert.match(plainResultText(SBC.id, { ok: true, outputs: { sbcLof: lof, actionBand } }), words);
  }
});
