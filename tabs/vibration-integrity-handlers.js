import { createVibrationFitDataBlockerCsvTemplate } from '../converters/vibration/tabular/fit-data-blockers.js';
import {
  revertVibrationIntegrityInputCell,
  revertVibrationIntegrityInputRow,
  revertVibrationIntegrityInputTable,
} from './vibration-integrity-input-model.js';
import { downloadVibrationIntegrityText } from './vibration-integrity-dom.js';
import {
  handleVibrationActionVerificationChange,
  handleVibrationActionVerificationClick,
} from './vibration-integrity-action-verification-controller.js';
import {
  handleVibrationUserDataChange,
  handleVibrationUserDataClick,
} from './vibration-integrity-user-data-shell.js?v=20260819-sbc-connection-authoring-1';
import {
  collectIntegrityLifecycleRefs,
  handleIntegrityCellEdit,
  handleIntegritySecondaryTableClicks,
  handleIntegrityTemplateDownload,
  runIntegrityBenchmarkLoad,
  runIntegrityFileLoad,
} from './vibration-integrity-actions.js?v=20260821-m14-verification-authoring-1';

function handleTableRevertClick(event, state, applyTableMutation) {
  const tbl = event.target.closest('[data-vi-table-revert]')?.dataset.viTableRevert;
  if (tbl) { applyTableMutation(tbl, revertVibrationIntegrityInputTable(state.tables[tbl]), 'INPUT_REVERTED', { level: 'table' }); return true; }
  const cell = event.target.closest('[data-vi-cell-revert]');
  if (cell) { const k = cell.dataset.viCellRevert; applyTableMutation(k, revertVibrationIntegrityInputCell(state.tables[k], Number(cell.dataset.viEditRow), Number(cell.dataset.viEditColumn)), 'INPUT_REVERTED', { level: 'cell' }); return true; }
  const row = event.target.closest('[data-vi-row-revert]');
  if (row) { const k = row.dataset.viRowRevert; applyTableMutation(k, revertVibrationIntegrityInputRow(state.tables[k], Number(row.dataset.viEditRow)), 'INPUT_REVERTED', { level: 'row' }); return true; }
  return handleIntegritySecondaryTableClicks(event, state, applyTableMutation);
}

export function handleIntegrityTabClick(ctx, event, dispatchUiAction = null) {
  const { state, render, recordAudit, applyTableMutation, publishLifecycleIfChanged } = ctx;
  const beforeLifecycle = collectIntegrityLifecycleRefs(state);
  if (handleVibrationActionVerificationClick(state, event, render)) return publishLifecycleIfChanged(beforeLifecycle);
  if (handleVibrationUserDataClick(state, event, render, recordAudit)) return publishLifecycleIfChanged(beforeLifecycle);
  if (handleTableRevertClick(event, state, applyTableMutation)) return;
  const srcTarget = event.target.closest('[data-vi-source-target]')?.dataset.viSourceTarget;
  if (srcTarget) { event.preventDefault(); ctx.openSourceTarget(srcTarget); return; }
  const inputTab = event.target.closest('[data-vi-input-tab]')?.dataset.viInputTab;
  if (inputTab) { state.inputTab = inputTab; render(); return; }
  const row = event.target.closest('[data-vi-row]');
  if (row) { state.selectedRowKey = row.dataset.viRow; state.detailTab = 'summary'; ctx.applyPresentationChange(); return; }
  const detail = event.target.closest('[data-vi-detail]');
  if (detail) { state.detailTab = detail.dataset.viDetail; render(); return; }
  const action = event.target.closest('[data-vi-action]')?.dataset.viAction;
  if (dispatchUiAction?.(ctx, action)) return;
  const map = {
    'load-benchmark': () => runIntegrityBenchmarkLoad({ state, workflowId: ctx.workflowId, discardCalculatedState: ctx.discardCalculatedState, recordAudit, render }),
    preflight: ctx.checkReadiness, run: ctx.runScreening, export: ctx.exportRegister,
    'export-evidence': ctx.exportRunEvidence, 'export-audit': ctx.exportAudit,
    'data-blocker-template': () => downloadVibrationIntegrityText(createVibrationFitDataBlockerCsvTemplate(), 'vibration-fit-data-blockers-v1.csv'),
  };
  if (map[action]) map[action]();
  handleIntegrityTemplateDownload(action);
}

export function handleIntegrityTabChange(ctx, event) {
  const { state, render, recordAudit, applyTableMutation } = ctx;
  if (handleVibrationActionVerificationChange(state, event, render)) return;
  if (handleVibrationUserDataChange(state, event, render, recordAudit)) return;
  const fileTarget = event.target.dataset.viFile;
  if (fileTarget) { const file = event.target.files?.[0]; if (file) runIntegrityFileLoad({ state, target: fileTarget, file, workflowId: ctx.workflowId, syncBenchmarkModified: ctx.syncBenchmarkModified, staleCalculatedState: ctx.staleCalculatedState, recordAudit, render }); return; }
  if (event.target.matches('[data-vi-benchmark-select]')) { state.benchmark.selectedId = event.target.value; render(); return; }
  if (event.target.matches('[data-vi-limited]')) {
    const before = ctx.workflowId(); state.allowLimitedExchange = event.target.checked;
    const transitioned = ctx.staleCalculatedState();
    recordAudit('INPUT_EDITED', { option: 'allowLimitedExchange', value: event.target.checked }, null, before);
    ctx.recordStale(transitioned, before, 'INPUT_EDITED'); render(); return;
  }
  if (handleIntegrityCellEdit(event, state, applyTableMutation)) return;
  const filter = event.target.dataset.viFilter;
  if (filter) { state.filters[filter] = event.target.value; ctx.applyPresentationChange(); return; }
  const sort = event.target.dataset.viSort;
  if (sort) { state.sort[sort] = event.target.value; ctx.applyPresentationChange(); }
}
