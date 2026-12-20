import {
  EI_D5_SBC_TYPE1_PRESET,
  evaluateSbcType1Candidate,
} from '../converters/vibration/sbc/type1/type1-candidate.js';
import { setSbcWorkspaceScope, setSbcWorkspaceType } from './vibration-integrity-sbc-workspace-model.js?v=20260819-sbc-connection-authoring-1';

export function createSbcType1UiState() {
  return Object.freeze({
    sbcType1Input: Object.freeze({
      fittingKey: '', branchLengthMm: '', valvePressureClass: '', valveConfiguration: '',
      parentSchedule: '', sbcMinDiameterIn: '', locationLof: '', mainlineLof: '',
      mainlineSourceContract: '', mainlineSourceRef: '',
    }),
    sbcType1Result: null,
  });
}

export function handleSbcType1Click(state, event, render, audit) {
  if (event.target.closest('[data-vi-sbc-type1-load-d5]')) {
    const { label, scopeId, ...preset } = EI_D5_SBC_TYPE1_PRESET;
    setSbcWorkspaceType(state, 'TYPE_1');
    setSbcWorkspaceScope(state, scopeId);
    state.sbcType1Input = Object.freeze({ ...preset });
    state.sbcType1Result = null;
    state.error = null;
    audit?.('BENCHMARK_LOADED', { preset: label }, scopeId);
    render();
    return true;
  }
  if (!event.target.closest('[data-vi-sbc-type1-evaluate]')) return false;
  state.sbcType1Result = evaluateSbcType1Candidate(state.sbcType1Input ?? {});
  state.error = null;
  audit?.('SBC_TYPE1_EVALUATED', { status: state.sbcType1Result.status, lof: state.sbcType1Result.lof ?? null }, state.sbcWorkspaceScopeId || null);
  render();
  return true;
}

export function handleSbcType1Change(state, event, render, audit) {
  const fieldKey = event.target.dataset?.viSbcType1Field;
  if (!fieldKey) return false;
  state.sbcType1Input = Object.freeze({ ...(state.sbcType1Input ?? {}), [fieldKey]: event.target.value });
  state.sbcType1Result = null;
  state.error = null;
  audit?.('SBC_CONNECTION_AUTHORING_CHANGED', { action: 'TYPE1_FIELD_CHANGED', fieldKey }, state.sbcWorkspaceScopeId || null);
  render();
  return true;
}
