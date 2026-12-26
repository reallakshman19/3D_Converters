import { getValidationReportCasePreset } from '../converters/engineering-calculations/validation/index.js';
import { renderEngineeringSchematicPanel } from './engineering-schematics/index.js';
import { parseNozzleRowsState, renderNozzleRowsHtml } from './engineering-nozzle-table-editor.js';
import {
  applyCatalogSelectionToState,
  applyStarterSeedToState,
  applyValidationPresetToState,
  getModeGroupsForDefinition,
  inferActiveModesFromValues,
  mutateNozzleDraft,
  reconcileConditionalMethodFields,
  switchExclusiveInputMode,
} from './engineering-console-prefill-state.js';
import {
  downloadValidationCsv,
  downloadValidationReport,
  printValidationReport,
} from './engineering-calculation-validation-controller.js';
import { handleValidationRecordAction, openValidationProjectFile } from './engineering-calculation-validation-records.js';
import { handleChoiceInput } from './engineering-console-choice-field.js';
import { dropPickedLofSource, handleMainLineLofClick } from './engineering-console-main-line-lof-control.js';
import { loadPipingClassMaster } from './engineering-console-piping-class-control.js';
import { readFluidSelection } from './engineering-console-fluid-control.js';
import { handleModulusImportAction } from './engineering-console-modulus-control.js';

// Pickers whose choices survive a redraw of the page.
const REMEMBERED_PICKERS = Object.freeze(['b313Material', 'pipingClass', 'weightComponent', 'fluid', 'boltThread', 'elasticModulus', 'flangeBolting', 'b313Stress2022']);

function readCatalogSelection(role, groupEl) {
  if (!groupEl) return {};
  const val = (p) => groupEl.querySelector(`[data-catalog-param="${p}"]`)?.value ?? '';
  if (role === 'headerPipe') return { role: 'header', nps: val('nps'), schedule: val('schedule') };
  if (role === 'branchPipe') return { role: 'branch', nps: val('nps'), schedule: val('schedule') };
  if (role === 'weightComponent') return { target: val('target'), typeDesc: val('typeDesc'), rating: val('rating'), ns: val('ns') };
  if (role === 'pipingClass') return { pipingClass: val('pipingClass'), nps: val('nps'), role: val('role') || 'header' };
  if (role === 'shellPipe' || role === 'tailpipe') return { nps: val('nps'), schedule: val('schedule') };
  if (role === 'b313Material') return { materialId: val('materialId'), manufacturingRoute: val('manufacturingRoute') || 'SEAMLESS', temperatureC: val('temperatureC'), role: val('role') || 'both' };
  if (role === 'b313Stress2022') return { stressMaterialId: val('stressMaterialId'), stressTemperatureC: val('stressTemperatureC') };
  const rawOpt = val('option');
  if (role === 'ug28Material' || role === 'greFlange' || role === 'nc3658Joint' || role === 'equipLayout') return { presetId: rawOpt };
  if (role === 'orifice') return { orificeLetter: rawOpt };
  if (role === 'fluid') return readFluidSelection(val);
  if (role === 'elasticModulus') return { modulusMaterial: val('modulusMaterial'), modulusTemperatureC: val('modulusTemperatureC').trim() };
  if (role === 'boltThread') return { boltThread: val('boltThread'), boltGrade: val('boltGrade') };
  if (role === 'flangeBolting') return { flangeBolting: val('flangeBolting'), boltThreadSeries: val('boltThreadSeries') };
  if (role === 'ug44Flange') {
    const [pressureClass, nps] = rawOpt.split('|');
    return { pressureClass: Number(pressureClass), nps: Number(nps) };
  }
  return {};
}

export function refreshLiveSchematic(container, definition, state) {
  const host = container?.querySelector('.engineering-datasheet-visual');
  if (!host || !definition) return;
  host.innerHTML = renderEngineeringSchematicPanel(definition, state.draft.values, state.draft.units, state.result);
}

export function hydrateInteractiveDefaults(state, definition, context, validationLoader) {
  if (!definition) return;
  if (validationLoader?.has?.(definition.id)) validationLoader.ensure(definition.id);
  const supplied = context?.calculationId === definition.id && context?.inputs && Object.keys(context.inputs).length > 0;
  if (supplied) {
    state.inputModes = inferActiveModesFromValues(definition, context.inputs);
    return;
  }
  // An empty form stays empty: example values load only when the user presses Load example values.
  state.inputModes = inferActiveModesFromValues(definition, state.draft?.values ?? {});
}

function handleValidationOrBenchmarkClick(actionEl, ctx) {
  const { action, state, definition, container, validationLoader, render } = ctx;
  if (action === 'load-validation-list') {
    validationLoader.ensure(definition.id);
    render();
    return true;
  }
  if (action === 'apply-benchmark-select' || action === 'load-validation-case') {
    const id = action === 'load-validation-case'
      ? actionEl.dataset.loadValidationCase
      : container.querySelector(`[data-benchmark-select="${CSS.escape(definition.id)}"]`)?.value;
    const preset = getValidationReportCasePreset(validationLoader.get(definition.id)?.report, id);
    if (preset && applyValidationPresetToState(state, definition, preset)) {
      if (state.activeView === 'validation') state.activeView = 'results';
      render();
    }
    return true;
  }
  if (action === 'open-validation-project') {
    openValidationProjectFile({
      calculationId: definition.id,
      onPreset: (preset) => { if (applyValidationPresetToState(state, definition, preset)) { state.activeView = 'results'; render(); } },
      onError: (message) => { state.prefillError = message; render(); },
    });
    return true;
  }
  if (action === 'filter-validation') { state.validationFilter = actionEl.dataset.validationFilter || 'ALL'; render(); return true; }
  if (action === 'export-validation-csv') { downloadValidationCsv(validationLoader.get(definition.id)?.report); return true; }
  if (action === 'print-validation-ledger') { printValidationReport(validationLoader.get(definition.id)?.report); return true; }
  if (action === 'export-validation') { downloadValidationReport(validationLoader.get(definition.id)?.report); return true; }
  return handleValidationRecordAction(actionEl, { definition, report: validationLoader.get(definition.id)?.report });
}

export function handleEnhancedConsoleClick(actionEl, { state, definition, container, validationLoader, render }) {
  const action = actionEl.dataset.action;
  if (action === 'filter-category') {
    const cat = actionEl.dataset.categoryId || 'ALL';
    state.selectedCategory = cat;
    if (cat !== 'ALL') state.selectedFamily = cat;
    render();
    return true;
  }
  if (action === 'toggle-sidebar') { state.sidebarCollapsed = !state.sidebarCollapsed; render(); return true; }
  if (action === 'load-piping-classes') {
    state.pipingClassStatus = 'Loading…';
    render();
    loadPipingClassMaster().then((r) => { state.pipingClassStatus = r.ok ? null : r.message; render(); });
    return true;
  }
  if (handleModulusImportAction(action, { state, render })) return true;
  if (handleMainLineLofClick(actionEl, { state, definition, render })) return true;
  if (action === 'apply-starter-seed') { applyStarterSeedToState(state, definition); render(); return true; }
  if (action === 'apply-catalog') {
    const groupEl = actionEl.closest('[data-catalog-group]');
    const role = actionEl.dataset.catalogRole;
    const sel = readCatalogSelection(role, groupEl);
    if (REMEMBERED_PICKERS.includes(role)) state.catalogSelections = { ...(state.catalogSelections ?? {}), [role]: sel };
    applyCatalogSelectionToState(state, definition, sel);
    render();
    return true;
  }
  if (action === 'switch-input-mode') {
    switchExclusiveInputMode(state, definition, actionEl.dataset.modeGroup, actionEl.dataset.modeValue);
    render();
    return true;
  }
  if (action === 'add-nozzle' || action === 'remove-nozzle') {
    mutateNozzleDraft(state, definition, action, { rowIndex: Number(actionEl.dataset.nozzleRow) });
    render();
    return true;
  }
  return handleValidationOrBenchmarkClick(actionEl, { action, state, definition, container, validationLoader, render });
}

function syncNozzleJsonLiveDom(container, definition, rawValue) {
  const editor = container?.querySelector('[data-nozzle-editor]');
  if (!editor) return false;
  const parsed = parseNozzleRowsState(rawValue);
  const countEl = editor.querySelector('[data-nozzle-count]');
  const addBtn = editor.querySelector('[data-action="add-nozzle"]');
  const errEl = editor.querySelector('[data-nozzle-json-err]');
  const tbody = editor.querySelector('tbody');
  if (countEl) countEl.textContent = `Nozzle Load Schedule (${parsed.ok ? parsed.rows.length : 'JSON error'} nozzle${parsed.rows.length === 1 ? '' : 's'})`;
  if (addBtn) addBtn.disabled = !parsed.ok;
  if (errEl) {
    errEl.hidden = parsed.ok;
    errEl.textContent = parsed.ok ? '' : `Invalid JSON (${parsed.error}) — table editing disabled to preserve your JSON until fixed below.`;
  }
  if (tbody) tbody.innerHTML = parsed.ok ? renderNozzleRowsHtml(definition, parsed.rows) : '';
  return true;
}

function handleCatalogParamInput(target, { state, eventType, render }) {
  const groupEl = target?.closest?.(REMEMBERED_PICKERS.map((key) => `[data-catalog-group="${key}"]`).join(', '));
  if (!groupEl) return false;
  const role = groupEl.dataset.catalogGroup;
  if (eventType === 'change') {
    state.catalogSelections = { ...(state.catalogSelections ?? {}), [role]: readCatalogSelection(role, groupEl) };
    if (['materialId', 'pipingClass', 'target', 'typeDesc', 'rating', 'fluid', 'modulusMaterial', 'stressMaterialId'].includes(target.dataset.catalogParam)) render?.();
  }
  return true;
}

export function handleEnhancedConsoleInput(target, { state, definition, container, eventType, render }) {
  if (target?.dataset?.choiceFor) return handleChoiceInput(target, { state, definition, container, eventType, render });
  if (target?.dataset?.catalogParam) return handleCatalogParamInput(target, { state, eventType, render });
  if (target?.conditionalField === 'nozzles') {
    syncNozzleJsonLiveDom(container, definition, target.value);
    return false;
  }
  if (target?.conditionalField) {
    dropPickedLofSource(target.conditionalField, state, container);
    return reconcileConditionalMethodFields(state, definition, target.conditionalField) ? 'rerender' : false;
  }
  if (target?.dataset?.nozzleRow === undefined) return false;
  mutateNozzleDraft(state, definition, 'edit-nozzle', {
    rowIndex: Number(target.dataset.nozzleRow),
    cellKey: target.dataset.nozzleCell,
    value: target.value,
  });
  const textarea = container?.querySelector('textarea[data-field="nozzles"]');
  if (textarea) textarea.value = state.draft.values.nozzles;
  refreshLiveSchematic(container, definition, state);
  return true;
}

export { applyStarterSeedToState, getModeGroupsForDefinition };
