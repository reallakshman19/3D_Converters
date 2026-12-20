import {
  addVibrationIdentificationAuthoringRow,
  createVibrationIdentificationAuthoringTable,
  deleteVibrationIdentificationAuthoringRow,
  resolveVibrationIdentificationEvidenceForScope,
  updateVibrationIdentificationAuthoringCell,
} from './vibration-integrity-identification-model.js';
import { renderVibrationIdentificationAuthoring } from './vibration-integrity-identification-view.js';
import {
  createVibrationActionCompletionUiState,
  handleVibrationActionCompletionChange,
  handleVibrationActionCompletionClick,
} from './vibration-integrity-action-completion-controller.js';
import {
  createMechanicalFacilityUiState,
  handleMechanicalFacilityChange,
  handleMechanicalFacilityClick,
} from './vibration-integrity-mechanical-controller.js';
import { renderVibrationIntegrityActivity } from './vibration-integrity-activity-view.js';
import { renderMechanicalFacilityPanel } from './vibration-integrity-mechanical-view.js';
import { createSbcConnectionAuthoringUiState } from './vibration-integrity-sbc-connection-model.js?v=20260819-sbc-connection-authoring-1';
import { createSbcScreeningUiState } from './vibration-integrity-sbc-screening-actions.js';
import { createSbcType1UiState } from './vibration-integrity-sbc-type1-actions.js';
import { createSbcType3UiState } from './vibration-integrity-sbc-type3-state.js?v=20260815-sbc-pf05-cache-1';
import { createSbcWorkspaceUiState } from './vibration-integrity-sbc-workspace-model.js?v=20260819-sbc-connection-authoring-1';
import { renderSbcConnectionWorkspace } from './vibration-integrity-sbc-workspace-view.js?v=20260819-sbc-connection-authoring-1';
import { VIBRATION_INTEGRITY_UI_CONTRACT } from './vibration-integrity-ui-contract.js?v=20260819-sbc-connection-authoring-1';
import {
  addSbcT3UserEngineeringDataRows,
  addVibrationUserEngineeringDataRow,
  createVibrationUserEngineeringDataTable,
  deleteVibrationUserEngineeringDataRow,
  updateVibrationUserEngineeringDataCell,
} from './vibration-integrity-user-data-model.js';
import {
  handleSbcUserDataChange,
  handleSbcUserDataClick,
  updateUserDataTable,
} from './vibration-integrity-user-data-sbc-actions.js?v=20260819-sbc-connection-authoring-1';
import { renderVibrationUserEngineeringData } from './vibration-integrity-user-data-view.js';
import { renderVibrationIntegrityHtml } from './vibration-integrity-view.js?v=20260815-sbc-pf05-cache-1';

function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function tabButton(tab, active) {
  return `<button type="button" class="vi-detail-tab${active === tab.id ? ' is-active' : ''}" data-vi-workspace-tab="${tab.id}">${tab.label}</button>`;
}

function workspaceTabs(active) {
  return `<nav class="vi-detail-tabs" aria-label="Vibration Integrity workspace tabs">
    ${VIBRATION_INTEGRITY_UI_CONTRACT.workspaceTabs.map((tab) => tabButton(tab, active)).join('')}
  </nav>`;
}

function injectWorkspaceTabs(html, tabs) {
  const marker = '</header>';
  const index = html.indexOf(marker);
  if (index < 0) return `${tabs}${html}`;
  const insertion = index + marker.length;
  return `${html.slice(0, insertion)}${tabs}${html.slice(insertion)}`;
}

function userDataPage(state) {
  return `<div class="vi-root">
    <header class="vi-header"><div><h2>Vibration Integrity</h2><p>Project-specific engineering data for vibration mechanisms when governed master data is unavailable.</p></div><div class="vi-authority"><strong>PROJECT INPUT</strong><span>NOT MASTER / SCREENING / DESIGN AUTHORITY</span></div></header>
    ${workspaceTabs('user-data')}
    ${state.error ? `<div class="vi-banner bad"><strong>Unable to update user engineering data.</strong><span>${esc(state.error)}</span></div>` : ''}
    ${renderVibrationUserEngineeringData(state)}
  </div>`;
}

function identificationPage(state) {
  return `<div class="vi-root">
    <header class="vi-header"><div><h2>Vibration Integrity</h2><p>Explicit, provenance-bearing mechanism-identification evidence bound to exact facility scopes.</p></div><div class="vi-authority"><strong>EXPLICIT IDENTIFICATION EVIDENCE</strong><span>NOT SOURCE / SCREENING / DESIGN AUTHORITY</span></div></header>
    ${workspaceTabs('identification')}
    ${state.error ? `<div class="vi-banner bad"><strong>Unable to update mechanism identification evidence.</strong><span>${esc(state.error)}</span></div>` : ''}
    ${renderVibrationIdentificationAuthoring(state)}
  </div>`;
}

function mechanicalPage(state) {
  return `<div class="vi-root">
    <header class="vi-header"><div><h2>Vibration Integrity</h2><p>Facility-scoped Mechanical Excitation assessment using the governed EI AVIFF T2.3 candidate master.</p></div><div class="vi-authority"><strong>CANDIDATE MASTER</strong><span>NOT SCREENING / DESIGN AUTHORITY</span></div></header>
    ${workspaceTabs('mechanical')}
    ${state.error ? `<div class="vi-banner bad"><strong>Unable to evaluate Mechanical T2.3 candidate.</strong><span>${esc(state.error)}</span></div>` : ''}
    ${renderMechanicalFacilityPanel(state)}
  </div>`;
}

function activityPage(state) {
  return `<div class="vi-root">
    <header class="vi-header"><div><h2>Vibration Integrity</h2><p>Assessment workflow, action history and non-authoritative product audit evidence.</p></div><div class="vi-authority"><strong>ACTIVITY LOG</strong><span>OBSERVATIONAL · ENGINEERING AUTHORITY NONE</span></div></header>
    ${workspaceTabs('activity')}
    ${state.error ? `<div class="vi-banner bad"><strong>Current workspace issue.</strong><span>${esc(state.error)}</span></div>` : ''}
    ${renderVibrationIntegrityActivity(state)}
  </div>`;
}

function sbcPage(state) {
  return injectWorkspaceTabs(renderSbcConnectionWorkspace(state), workspaceTabs('sbc'));
}

export function createVibrationUserDataUiState() {
  return {
    ...createVibrationActionCompletionUiState(),
    ...createMechanicalFacilityUiState(),
    ...createSbcScreeningUiState(),
    ...createSbcType1UiState(),
    ...createSbcType3UiState(),
    ...createSbcWorkspaceUiState(),
    ...createSbcConnectionAuthoringUiState(),
    workspaceTab: 'screening',
    userEngineeringData: createVibrationUserEngineeringDataTable(),
    mechanismIdentificationAuthoring: createVibrationIdentificationAuthoringTable(),
  };
}

function rowWithIdentificationEvidence(state, row) {
  const evidence = resolveVibrationIdentificationEvidenceForScope(
    state.mechanismIdentificationAuthoring,
    { line: row.line, caseId: row.caseId ?? null, canonicalId: row.canonicalId },
  );
  return Object.freeze({
    ...row,
    mechanismIdentifications: evidence.status === 'READY' ? evidence.records : Object.freeze([]),
    mechanismIdentificationEvidenceStatus: evidence.status,
    mechanismIdentificationEvidenceErrors: evidence.errors,
  });
}

function screeningRenderState(state) {
  if (!state.workspace?.rows) return state;
  return {
    ...state,
    workspace: {
      ...state.workspace,
      rows: Object.freeze(state.workspace.rows.map((row) => rowWithIdentificationEvidence(state, row))),
    },
  };
}

export function renderVibrationIntegrityWithUserData(state) {
  if (state.workspaceTab === 'identification') return identificationPage(state);
  if (state.workspaceTab === 'mechanical') return mechanicalPage(state);
  if (state.workspaceTab === 'sbc') return sbcPage(state);
  if (state.workspaceTab === 'user-data') return userDataPage(state);
  if (state.workspaceTab === 'activity') return activityPage(state);
  return injectWorkspaceTabs(renderVibrationIntegrityHtml(screeningRenderState(state)), workspaceTabs('screening'));
}

function updateIdentificationTable(state, table, render, audit, details = {}) {
  state.mechanismIdentificationAuthoring = table;
  state.error = null;
  audit?.('MECHANISM_IDENTIFICATION_CHANGED', details, null);
  render();
}

function handleIdentificationClick(state, event, render, audit) {
  if (event.target.closest('[data-vi-identification-add]')) {
    updateIdentificationTable(
      state,
      addVibrationIdentificationAuthoringRow(state.mechanismIdentificationAuthoring),
      render, audit, { action: 'ROW_ADDED' },
    );
    return true;
  }
  const deleteButton = event.target.closest('[data-vi-identification-delete]');
  if (!deleteButton) return false;
  const row = Number(deleteButton.dataset.viIdentificationDelete);
  updateIdentificationTable(
    state,
    deleteVibrationIdentificationAuthoringRow(state.mechanismIdentificationAuthoring, row),
    render, audit, { action: 'ROW_DELETED', row },
  );
  return true;
}

export function handleVibrationUserDataClick(state, event, render, audit) {
  if (handleVibrationActionCompletionClick(state, event, render, audit)) return true;
  if (handleMechanicalFacilityClick(state, event, render, audit)) return true;
  if (handleSbcUserDataClick(state, event, render, audit)) return true;
  if (handleIdentificationClick(state, event, render, audit)) return true;
  const tab = event.target.closest('[data-vi-workspace-tab]')?.dataset.viWorkspaceTab;
  if (tab) {
    const known = VIBRATION_INTEGRITY_UI_CONTRACT.workspaceTabs.some((item) => item.id === tab);
    state.workspaceTab = known ? tab : 'screening';
    audit?.('WORKSPACE_TAB_OPENED', { tab: state.workspaceTab }, null);
    render();
    return true;
  }
  if (event.target.closest('[data-vi-user-data-add-sbc]')) {
    updateUserDataTable(state, addSbcT3UserEngineeringDataRows(state.userEngineeringData), render, audit, { action: 'SBC_ROWS_ADDED' });
    return true;
  }
  if (event.target.closest('[data-vi-user-data-add]')) {
    updateUserDataTable(state, addVibrationUserEngineeringDataRow(state.userEngineeringData), render, audit, { action: 'ROW_ADDED' });
    return true;
  }
  const deleteButton = event.target.closest('[data-vi-user-data-delete]');
  if (!deleteButton) return false;
  updateUserDataTable(state, deleteVibrationUserEngineeringDataRow(
    state.userEngineeringData,
    Number(deleteButton.dataset.viUserDataDelete),
  ), render, audit, { action: 'ROW_DELETED', row: Number(deleteButton.dataset.viUserDataDelete) });
  return true;
}

export function handleVibrationUserDataChange(state, event, render, audit) {
  if (handleVibrationActionCompletionChange(state, event, render)) return true;
  if (handleMechanicalFacilityChange(state, event, render, audit)) return true;
  if (handleSbcUserDataChange(state, event, render, audit)) return true;
  const identificationField = event.target.dataset.viIdentificationCell;
  if (identificationField) {
    const row = Number(event.target.dataset.viIdentificationRow);
    updateIdentificationTable(
      state,
      updateVibrationIdentificationAuthoringCell(
        state.mechanismIdentificationAuthoring, row, identificationField, event.target.value,
      ),
      render, audit, { action: 'CELL_CHANGED', row, field: identificationField },
    );
    return true;
  }
  const columnKey = event.target.dataset.viUserDataCell;
  if (!columnKey) return false;
  updateUserDataTable(state, updateVibrationUserEngineeringDataCell(
    state.userEngineeringData,
    Number(event.target.dataset.viUserDataRow),
    columnKey,
    event.target.value,
  ), render, audit, { action: 'CELL_CHANGED', columnKey });
  return true;
}
