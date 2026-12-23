import { aivRelationshipIdentityFromTableRow, confirmAivRelationshipDelete } from './vibration-aiv-delete-safeguard.js';
import {
  addAivInputRow,
  addAivRelationshipInputRow,
  deleteAivInputRow,
  findAivRelationshipInputRowIndex,
  updateAivInputCell,
} from './vibration-aiv-input-model.js';
import {
  assertAivTableMutationAllowed,
  detachAivGeneratedTables,
  markAivTableDrivenInputChanged,
} from './vibration-aiv-mode-transition.js?v=20260816-aiv-526-editor-3';
import {
  addAivUnifiedCanvasTableRow,
  readAivUnifiedCanvasTableDraft,
  validateAivUnifiedCanvasTableDraft,
} from './vibration-aiv-unified-canvas-table-author.js';

export function createAivTableActions({
  container,
  state,
  render,
  execution,
  datasetLoader,
  masterDbController,
}) {
  function tableMutationAllowed() {
    try {
      assertAivTableMutationAllowed(state);
      return true;
    } catch (error) {
      state.error = String(error?.message || error);
      render();
      return false;
    }
  }

  function applyTableMutation(kind, table, preserveMasterResolution = false) {
    assertAivTableMutationAllowed(state);
    state.tables[kind] = table;
    if (!preserveMasterResolution) masterDbController.clearResolution();
    markAivTableDrivenInputChanged(state);
    datasetLoader.markBenchmarkModified();
    execution.clearReadiness();
    state.error = null;
    render();
  }

  function detachGeneratedTables() {
    try {
      detachAivGeneratedTables(state);
      datasetLoader.markBenchmarkModified();
      execution.clearReadiness();
      state.error = null;
    } catch (error) {
      state.error = String(error?.message || error);
    }
    render();
  }

  function effectiveRelationshipTable() {
    return state.assumptionResolution?.tables?.relationships ?? state.tables.relationships;
  }

  function createCanvasRelationship(input) {
    try {
      assertAivTableMutationAllowed(state);
      if (findAivRelationshipInputRowIndex(effectiveRelationshipTable(), input) >= 0) {
        throw new Error('AIV_INPUT_RELATIONSHIP_DUPLICATE: Relationship already exists for the selected source, assessment and operating case.');
      }
      applyTableMutation('relationships', addAivRelationshipInputRow(state.tables.relationships, input), true);
      return true;
    } catch (error) {
      state.error = String(error?.message || error);
      render();
      return false;
    }
  }

  function deleteCanvasRelationship(input) {
    try {
      assertAivTableMutationAllowed(state);
      if (!confirmAivRelationshipDelete(input)) return false;
      const rowIndex = findAivRelationshipInputRowIndex(effectiveRelationshipTable(), input);
      if (rowIndex < 0) throw new Error('AIV_INPUT_RELATIONSHIP_NOT_FOUND: Selected relationship no longer exists.');
      masterDbController.noteRowDeleted('relationships', rowIndex);
      applyTableMutation('relationships', deleteAivInputRow(state.tables.relationships, rowIndex), true);
      return true;
    } catch (error) {
      state.error = String(error?.message || error);
      render();
      return false;
    }
  }

  function createTableCanvasItem(action) {
    const kind = action === 'add-source' ? 'sources' : action === 'add-assessment' ? 'assessments' : null;
    if (!kind || !tableMutationAllowed()) return Boolean(kind);
    try {
      const values = readAivUnifiedCanvasTableDraft(container, kind);
      validateAivUnifiedCanvasTableDraft(kind, values);
      state.selectedCanvasKey = kind === 'sources'
        ? `SOURCE:${values['Source Canonical ID']}:${values['Operating Case']}`
        : `ASSESSMENT:${values['Assessment Canonical ID']}`;
      applyTableMutation(kind, addAivUnifiedCanvasTableRow(state.tables[kind], values), true);
    } catch (error) {
      state.error = String(error?.message || error);
      render();
    }
    return true;
  }

  function handleTableClick(event) {
    const canvasAction = event.target.closest('[data-aiv-canvas-table-action]')?.dataset.aivCanvasTableAction;
    if (canvasAction && createTableCanvasItem(canvasAction)) return true;
    const addKind = event.target.closest('[data-aiv-table-add]')?.dataset.aivTableAdd;
    if (addKind) {
      if (!tableMutationAllowed()) return true;
      applyTableMutation(addKind, addAivInputRow(state.tables[addKind]), true);
      return true;
    }
    const button = event.target.closest('[data-aiv-table-delete]');
    if (!button) return false;
    if (!tableMutationAllowed()) return true;
    const kind = button.dataset.aivTableDelete;
    const rowIndex = Number(button.dataset.aivEditRow);
    if (kind === 'relationships' && !confirmAivRelationshipDelete(aivRelationshipIdentityFromTableRow(state.tables.relationships, rowIndex))) return true;
    masterDbController.noteRowDeleted(kind, rowIndex);
    applyTableMutation(kind, deleteAivInputRow(state.tables[kind], rowIndex), true);
    return true;
  }

  function handleTableChange(event) {
    const kind = event.target.dataset.aivTableCell;
    if (!kind) return false;
    if (!tableMutationAllowed()) return true;
    state.lastCommittedAivFieldKey = event.target.dataset.aivFieldKey ?? state.lastCommittedAivFieldKey ?? null;
    const rowIndex = Number(event.target.dataset.aivEditRow);
    const columnIndex = Number(event.target.dataset.aivEditColumn);
    const baseTable = masterDbController.prepareUserEdit(kind, rowIndex, columnIndex);
    applyTableMutation(kind, updateAivInputCell(baseTable, rowIndex, columnIndex, event.target.value), true);
    return true;
  }

  return Object.freeze({ detachGeneratedTables, createCanvasRelationship, deleteCanvasRelationship, handleTableClick, handleTableChange });
}
