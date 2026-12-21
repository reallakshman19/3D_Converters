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

function mutateAivTable(deps, kind, table, preserveMaster = false) {
  assertAivTableMutationAllowed(deps.state);
  deps.state.tables[kind] = table;
  if (!preserveMaster) deps.masterDbController.clearResolution();
  markAivTableDrivenInputChanged(deps.state);
  deps.datasetLoader.markBenchmarkModified();
  deps.execution.clearReadiness();
  deps.state.error = null;
  deps.render();
}

function addCanvasItem(deps, action) {
  const kind = action === 'add-source' ? 'sources' : action === 'add-assessment' ? 'assessments' : null;
  if (!kind) return false;
  try {
    assertAivTableMutationAllowed(deps.state);
    const values = readAivUnifiedCanvasTableDraft(deps.container, kind);
    validateAivUnifiedCanvasTableDraft(kind, values);
    deps.state.selectedCanvasKey = kind === 'sources' ? `SOURCE:${values['Source Canonical ID']}:${values['Operating Case']}` : `ASSESSMENT:${values['Assessment Canonical ID']}`;
    mutateAivTable(deps, kind, addAivUnifiedCanvasTableRow(deps.state.tables[kind], values), true);
  } catch (error) { deps.state.error = String(error?.message || error); deps.render(); }
  return true;
}

function handleAivTableClickEvent(deps, event) {
  const canvasAction = event.target.closest('[data-aiv-canvas-table-action]')?.dataset.aivCanvasTableAction;
  if (canvasAction && addCanvasItem(deps, canvasAction)) return true;
  const addKind = event.target.closest('[data-aiv-table-add]')?.dataset.aivTableAdd;
  if (addKind) {
    try { assertAivTableMutationAllowed(deps.state); mutateAivTable(deps, addKind, addAivInputRow(deps.state.tables[addKind]), true); }
    catch (err) { deps.state.error = String(err?.message || err); deps.render(); }
    return true;
  }
  const btn = event.target.closest('[data-aiv-table-delete]');
  if (!btn) return false;
  try {
    assertAivTableMutationAllowed(deps.state);
    const kind = btn.dataset.aivTableDelete, rowIndex = Number(btn.dataset.aivEditRow);
    if (kind === 'relationships' && !confirmAivRelationshipDelete(aivRelationshipIdentityFromTableRow(deps.state.tables.relationships, rowIndex))) return true;
    deps.masterDbController.noteRowDeleted(kind, rowIndex);
    mutateAivTable(deps, kind, deleteAivInputRow(deps.state.tables[kind], rowIndex), true);
  } catch (err) { deps.state.error = String(err?.message || err); deps.render(); }
  return true;
}

export function createAivTableActions(deps) {
  const effectiveRel = () => deps.state.assumptionResolution?.tables?.relationships ?? deps.state.tables.relationships;
  return Object.freeze({
    detachGeneratedTables() {
      try { detachAivGeneratedTables(deps.state); deps.datasetLoader.markBenchmarkModified(); deps.execution.clearReadiness(); deps.state.error = null; }
      catch (err) { deps.state.error = String(err?.message || err); }
      deps.render();
    },
    createCanvasRelationship(input) {
      try {
        assertAivTableMutationAllowed(deps.state);
        if (findAivRelationshipInputRowIndex(effectiveRel(), input) >= 0) throw new Error('AIV_INPUT_RELATIONSHIP_DUPLICATE: Relationship already exists for the selected source, assessment and operating case.');
        mutateAivTable(deps, 'relationships', addAivRelationshipInputRow(deps.state.tables.relationships, input), true); return true;
      } catch (err) { deps.state.error = String(err?.message || err); deps.render(); return false; }
    },
    deleteCanvasRelationship(input) {
      try {
        assertAivTableMutationAllowed(deps.state);
        if (!confirmAivRelationshipDelete(input)) return false;
        const rowIndex = findAivRelationshipInputRowIndex(effectiveRel(), input);
        if (rowIndex < 0) throw new Error('AIV_INPUT_RELATIONSHIP_NOT_FOUND: Selected relationship no longer exists.');
        deps.masterDbController.noteRowDeleted('relationships', rowIndex);
        mutateAivTable(deps, 'relationships', deleteAivInputRow(deps.state.tables.relationships, rowIndex), true); return true;
      } catch (err) { deps.state.error = String(err?.message || err); deps.render(); return false; }
    },
    handleTableClick: (event) => handleAivTableClickEvent(deps, event),
    handleTableChange(event) {
      const kind = event.target.dataset.aivTableCell;
      if (!kind) return false;
      try { assertAivTableMutationAllowed(deps.state); } catch (err) { deps.state.error = String(err?.message || err); deps.render(); return true; }
      deps.state.lastCommittedAivFieldKey = event.target.dataset.aivFieldKey ?? deps.state.lastCommittedAivFieldKey ?? null;
      const rowIndex = Number(event.target.dataset.aivEditRow), colIndex = Number(event.target.dataset.aivEditColumn);
      mutateAivTable(deps, kind, updateAivInputCell(deps.masterDbController.prepareUserEdit(kind, rowIndex, colIndex), rowIndex, colIndex, event.target.value), true);
      return true;
    },
  });
}
