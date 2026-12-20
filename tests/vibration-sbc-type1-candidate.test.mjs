import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EI_D5_SBC_TYPE1_PRESET,
  SBC_TYPE1_D5_CANDIDATE_METHOD_ID,
  evaluateSbcType1Candidate,
} from '../converters/vibration/sbc/type1/type1-candidate.js';
import { renderSbcConnectionWorkspace } from '../tabs/vibration-integrity-sbc-workspace-view.js';
import { handleSbcUserDataChange, handleSbcUserDataClick } from '../tabs/vibration-integrity-user-data-sbc-actions.js';
import { createVibrationUserDataUiState } from '../tabs/vibration-integrity-user-data-shell.js';

function fakeEvent(target) {
  return { target: { ...target, closest: (selector) => (target.match === selector ? target : null), matches: (selector) => target.match === selector } };
}

test('EI D.5 pressure tapping Type-1 preset reproduces 0.66 geometry, modifier, and candidate LOF', () => {
  const res = evaluateSbcType1Candidate(EI_D5_SBC_TYPE1_PRESET);
  assert.equal(res.ok, true);
  assert.equal(res.methodId, SBC_TYPE1_D5_CANDIDATE_METHOD_ID);
  assert.equal(res.status, 'CALCULATED_TYPE1_CANDIDATE');
  assert.deepEqual(res.scores.map((s) => s.score), [0.9, 0.7, 0.5, 0.5, 0.7]);
  assert(Math.abs(res.geometryLof - 0.66) < 1e-12);
  assert.equal(res.locationLof, 1);
  assert(Math.abs(res.sbcModifier - 0.66) < 1e-12);
  assert(Math.abs(res.mainline.adjustedLof - 1.42) < 1e-12);
  assert(Math.abs(res.lof - 0.66) < 1e-12);
  assert.equal(res.authority.screeningAuthority, 'NOT_AUTHORIZED');
  assert.equal(res.authority.designAuthority, false);
});

test('Type-1 rejects FIT_ONLY main-line contract and missing explicit Location LOF', () => {
  const fitOnly = evaluateSbcType1Candidate({ ...EI_D5_SBC_TYPE1_PRESET, mainlineSourceContract: 'FIT_ONLY' });
  assert.equal(fitOnly.ok, false);
  assert(fitOnly.problems.some((p) => p.reason === 'QUALIFIED_EI_MAIN_LINE_ASSESSMENT_REQUIRED_FIT_ONLY_FORBIDDEN'));

  const missingLoc = evaluateSbcType1Candidate({ ...EI_D5_SBC_TYPE1_PRESET, locationLof: '' });
  assert.equal(missingLoc.ok, false);
  assert(missingLoc.problems.some((p) => p.reason === 'SBC_T1_EXPLICIT_LOCATION_LOF_REQUIRED'));
});

test('SBC TYPE_1 workspace loads D.5 preset and evaluates 0.6600 bounded screening LOF via UI actions', () => {
  const state = createVibrationUserDataUiState();
  state.sbcWorkspaceType = 'TYPE_1';
  const audits = [];
  const audit = (type, detail, scope) => audits.push({ type, detail, scope });
  let renders = 0;
  handleSbcUserDataClick(state, fakeEvent({ match: '[data-vi-sbc-load-preset]', dataset: { viSbcLoadPreset: 'D5' } }), () => { renders += 1; }, audit);
  assert.equal(state.sbcWorkspaceScopeId, 'EI-D5-SBC-PRESSURE-TAPPING');
  handleSbcUserDataClick(state, fakeEvent({ match: '[data-vi-sbc-screen-evaluate]' }), () => { renders += 1; }, audit);
  assert.equal(renders, 2);
  const html = renderSbcConnectionWorkspace(state);
  assert.match(html, /SCREENING · AUTHORIZED BOUNDED/u);
  assert.match(html, /0\.6600/u);
  handleSbcUserDataChange(state, fakeEvent({ match: '[data-vi-sbc-screen-field]', dataset: { viSbcScreenField: 'mainLineLof' }, value: '0.5' }), () => { renders += 1; }, audit);
  assert.equal(state.sbcScreenResult, null);
  assert.equal(audits.some((a) => a.type === 'SBC_SCREENING_EVALUATED'), true);
});
