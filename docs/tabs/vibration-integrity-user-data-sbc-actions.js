import { calculateSbcType3FromUserEngineeringData } from '../converters/vibration/sbc/type3-user-data.js?v=20260815-sbc-pf05-cache-1';
import {
  retargetSbcConnectionAuthoringRecord,
  updateSbcConnectionAuthoringEvidenceRef,
  updateSbcConnectionAuthoringValue,
} from './vibration-integrity-sbc-connection-model.js?v=20260819-sbc-connection-authoring-1';
import {
  handleSbcType3Change,
  handleSbcType3Click,
  openSbcType3FacilityScope,
} from './vibration-integrity-sbc-type3-controller.js?v=20260815-sbc-pf05-cache-1';
import { recordSbcType3UserDataTableMutation } from './vibration-integrity-sbc-type3-state.js?v=20260815-sbc-pf05-cache-1';
import {
  setSbcWorkspaceScope,
  setSbcWorkspaceType,
} from './vibration-integrity-sbc-workspace-model.js?v=20260819-sbc-connection-authoring-1';
import {
  handleSbcType1Change,
  handleSbcType1Click,
} from './vibration-integrity-sbc-type1-actions.js';
import {
  handleSbcScreeningChange,
  handleSbcScreeningClick,
} from './vibration-integrity-sbc-screening-actions.js';
import {
  addSbcType3UserEngineeringDataRows,
  updateVibrationUserEngineeringDataCell,
  vibrationUserEngineeringDataResolverRows,
} from './vibration-integrity-user-data-model.js';

const GENERIC_SBC_AUTHORING_TYPES = new Set(['TYPE_1', 'TYPE_2', 'TYPE_4']);

export function updateUserDataTable(state, table, render, audit, details = {}) {
  const before = state.userEngineeringData;
  state.userEngineeringData = table;
  recordSbcType3UserDataTableMutation(state, before, table);
  state.sbcType3Result = null;
  state.sbcScreenResult = null;
  state.error = null;
  audit?.('USER_DATA_CHANGED', details, state.sbcType3ScopeId || null);
  render();
}

function addType3Template(state, hasMass, render, audit) {
  const scopeId = String(state.sbcType3ScopeId ?? '').trim();
  if (!scopeId) {
    state.error = 'Enter an SBC scope / assessment ID before adding Type-3 input rows.';
    render();
    return;
  }
  updateUserDataTable(state, addSbcType3UserEngineeringDataRows(
    state.userEngineeringData, scopeId, hasMass,
  ), render, audit, { action: 'SBC_TYPE3_TEMPLATE_ADDED', hasMass });
}

function evaluateType3(state, render, audit) {
  try {
    state.sbcType3Result = calculateSbcType3FromUserEngineeringData({
      userRows: vibrationUserEngineeringDataResolverRows(state.userEngineeringData),
      scopeId: state.sbcType3ScopeId,
    });
    state.sbcScreenResult = null;
  state.error = null;
    audit?.('SBC_TYPE3_EVALUATED', {
      status: state.sbcType3Result?.status ?? null,
      lof: state.sbcType3Result?.lof ?? null,
      mode: 'LEGACY_EXPLICIT_INTERMEDIATE',
    }, state.sbcType3ScopeId || null);
  } catch (error) {
    state.sbcType3Result = null;
    state.error = String(error?.message || error);
  }
  render();
}

function openSbcWorkspaceFromFacility(state, event, render, audit) {
  const scope = event.target.closest('[data-vi-sbc-facility-scope]')?.dataset.viSbcFacilityScope;
  if (!scope) return false;
  openSbcType3FacilityScope(state, scope, null, audit);
  setSbcWorkspaceScope(state, scope);
  setSbcWorkspaceType(state, 'TYPE_3');
  state.workspaceTab = 'sbc';
  render();
  return true;
}

function handleSbcWorkspaceTypeClick(state, event, render, audit) {
  const typeId = event.target.closest('[data-vi-sbc-workspace-type]')?.dataset.viSbcWorkspaceType;
  if (!typeId) return false;
  setSbcWorkspaceType(state, typeId);
  const scope = String(state.sbcWorkspaceScopeId ?? '').trim();
  if (scope && GENERIC_SBC_AUTHORING_TYPES.has(state.sbcWorkspaceType)) {
    state.sbcConnectionAuthoringStore = retargetSbcConnectionAuthoringRecord(
      state.sbcConnectionAuthoringStore, scope, state.sbcWorkspaceType,
    );
  }
  if (state.sbcWorkspaceType === 'TYPE_3' && scope) {
    openSbcType3FacilityScope(state, scope, null, audit);
    state.workspaceTab = 'sbc';
  }
  state.sbcScreenResult = null;
  state.error = null;
  audit?.('SBC_TYPE_SELECTED', { typeId: state.sbcWorkspaceType }, scope || null);
  render();
  return true;
}

function handleSbcConnectionAuthoringChange(state, event, render, audit) {
  const valuePath = event.target.dataset.viSbcConnectionField;
  const evidencePath = event.target.dataset.viSbcConnectionEvidence;
  if (!valuePath && !evidencePath) return false;
  const selectedType = state.sbcWorkspaceType;
  const scope = String(state.sbcWorkspaceScopeId ?? '').trim();
  if (!scope || !GENERIC_SBC_AUTHORING_TYPES.has(selectedType)) {
    state.error = 'Generic SBC connection authoring requires an exact scope and explicit Type 1, Type 2 or Type 4 selection.';
    render();
    return true;
  }
  try {
    if (valuePath) {
      state.sbcConnectionAuthoringStore = updateSbcConnectionAuthoringValue(
        state.sbcConnectionAuthoringStore, scope, selectedType, valuePath, event.target.value,
      );
      audit?.('SBC_CONNECTION_AUTHORING_CHANGED', { action: 'VALUE_CHANGED', path: valuePath, typeId: selectedType }, scope);
    } else {
      state.sbcConnectionAuthoringStore = updateSbcConnectionAuthoringEvidenceRef(
        state.sbcConnectionAuthoringStore, scope, selectedType, evidencePath, event.target.value,
      );
      audit?.('SBC_CONNECTION_AUTHORING_CHANGED', { action: 'EVIDENCE_REF_CHANGED', path: evidencePath, typeId: selectedType }, scope);
    }
    state.sbcScreenResult = null;
  state.error = null;
  } catch (error) {
    state.error = String(error?.message || error);
  }
  render();
  return true;
}

export function handleSbcUserDataClick(state, event, render, audit) {
  if (openSbcWorkspaceFromFacility(state, event, render, audit)) return true;
  if (handleSbcWorkspaceTypeClick(state, event, render, audit)) return true;
  if (handleSbcScreeningClick(state, event, render, audit)) return true;
  if (handleSbcType1Click(state, event, render, audit)) return true;
  if (handleSbcType3Click(state, event, render, audit)) return true;
  const type3Template = event.target.closest('[data-vi-sbc-type3-template]')?.dataset.viSbcType3Template;
  if (type3Template) {
    addType3Template(state, type3Template === 'mass', render, audit);
    return true;
  }
  if (!event.target.closest('[data-vi-sbc-type3-evaluate]')) return false;
  evaluateType3(state, render, audit);
  return true;
}

function handleSbcCurveCellChange(state, event, render, audit) {
  const columnKey = event.target.dataset?.viSbcCurveCell;
  if (!columnKey) return false;
  const rowIndex = Number(event.target.dataset?.viSbcCurveRow);
  try {
    updateUserDataTable(
      state,
      updateVibrationUserEngineeringDataCell(state.userEngineeringData, rowIndex, columnKey, event.target.value),
      render,
      audit,
      { action: 'SBC_CURVE_EVIDENCE_EDITED', rowIndex, columnKey },
    );
  } catch (error) {
    state.error = String(error?.message || error);
    render();
  }
  return true;
}

export function handleSbcUserDataChange(state, event, render, audit) {
  if (handleSbcCurveCellChange(state, event, render, audit)) return true;
  if (handleSbcScreeningChange(state, event, render, audit)) return true;
  if (handleSbcType1Change(state, event, render, audit)) return true;
  if (event.target.matches('[data-vi-sbc-workspace-scope]')) {
    const scope = setSbcWorkspaceScope(state, event.target.value);
    if (state.sbcWorkspaceType === 'TYPE_3' && scope) {
      openSbcType3FacilityScope(state, scope, null, audit);
      state.workspaceTab = 'sbc';
    }
    state.sbcScreenResult = null;
  state.error = null;
    audit?.('SBC_SCOPE_CHANGED', {}, scope || null);
    render();
    return true;
  }
  if (handleSbcConnectionAuthoringChange(state, event, render, audit)) return true;
  if (event.target.matches('[data-vi-sbc-type3-scope]')) setSbcWorkspaceScope(state, event.target.value);
  return handleSbcType3Change(state, event, render, audit);
}
