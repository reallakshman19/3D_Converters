import {
  canExecuteEngineeringCalculation,
  canResolveEngineeringCalculation,
  isEngineeringCalculationExecutable,
} from './engineering-calculation-console-model.js';
import {
  esc,
  renderBasis,
  renderBatch,
  renderChecks,
  renderEvidence,
  renderInputForm,
  renderResults,
} from './engineering-calculation-console-sections.js';
import { renderVibrationFamilyLanding } from './engineering-calculation-vibration-family.js';
import { renderCategoryFilterBar, renderPrefillBar } from './engineering-console-datasheet-bar.js';
import {
  renderValidationHeaderButton,
  renderValidationIconButton,
  renderValidationPanel,
} from './engineering-calculation-validation-view.js';
import { hasValidationReport } from '../converters/engineering-calculations/validation/index.js';
import { isPuA1Workspace, renderPuA1Workspace } from './engineering-pua1-workspace.js';
import { isClA1Workspace, renderClA1Workspace } from './engineering-cla1-workspace.js';
import { catalogNote, effectiveQualificationMode } from './engineering-console-plain-labels.js';

const FIT_CALCULATION_ID = 'VIB.FIV.FLOW_TURBULENCE';
const AIV_CALCULATION_ID = 'VIB.AIV.ACOUSTIC';
const FIT_PRODUCT_SURFACE = 'VIBRATION_INTEGRITY_TABLE_WORKSPACE';
const AIV_QUALIFICATION_SURFACE = 'VIBRATION_AIV_QUALIFICATION_WORKSPACE';

// R10.15: no status pill beside a calculation; only a blocked entry gets a short note.
function catalogNoteHtml(definition) {
  const note = catalogNote(isEngineeringCalculationExecutable(definition));
  return note ? `<small class="engineering-console-calc-note">${esc(note)}</small>` : '';
}

function isFitWorkspace(definition) {
  return definition.id === FIT_CALCULATION_ID && definition.ui?.productSurface === FIT_PRODUCT_SURFACE;
}

function isAivQualificationWorkspace(definition) {
  return definition.id === AIV_CALCULATION_ID && definition.ui?.productSurface === AIV_QUALIFICATION_SURFACE;
}

function renderCatalog(definitions, families, state) {
  const activeCat = state.selectedCategory || 'ALL';
  const visibleFamilies = families.filter((f) => f.count > 0 && (activeCat === 'ALL' || f.id === activeCat));
  return visibleFamilies.map((family) => {
    const rows = definitions.filter((definition) => definition.family === family.id);
    const expanded = state.selectedFamily === family.id || activeCat === family.id;
    const calculators = expanded ? `<div class="engineering-console-calc-list">${rows.map((definition) => {
      const titleRow = `<div class="engineering-console-calc-title"><strong>${esc(definition.shortName || definition.name)}</strong>${catalogNoteHtml(definition)}</div>`;
      const button = `<button class="engineering-console-calc-btn ${state.selectedId === definition.id ? 'is-active' : ''}" data-calc-id="${esc(definition.id)}">${titleRow}</button>`;
      if (!hasValidationReport(definition.id)) return button;
      const showing = state.selectedId === definition.id && state.activeView === 'validation';
      return `<div class="engineering-console-calc-row">${button}${renderValidationIconButton(definition, showing)}</div>`;
    }).join('')}</div>` : '';
    return `<div class="engineering-console-family"><button class="engineering-console-family-btn ${state.selectedFamily === family.id ? 'is-active' : ''}" data-family-id="${esc(family.id)}"><span>${esc(family.label)}</span><small>${rows.length}</small></button>${calculators}</div>`;
  }).join('');
}

function activeView(definition, state) {
  if (state.activeView === 'checks') return renderChecks(state.result);
  if (state.activeView === 'basis') return renderBasis(definition, state.resolution);
  if (state.activeView === 'evidence') return renderEvidence(state.result);
  if (state.activeView === 'batch') return renderBatch(state, definition);
  if (state.activeView === 'validation') return renderValidationPanel(state.validationEntry, state.validationFilter || 'ALL');
  return renderResults(state.result, state.validation, definition);
}

function renderConsoleActions(definition, state) {
  const toggleBtn = `<button type="button" class="engineering-console-btn secondary" data-action="toggle-sidebar">${state.sidebarCollapsed ? 'Show Catalog' : 'Hide Catalog'}</button>`;
  // R10.15: workspace and status pills removed, and no run-mode choice: each calculation runs in its declared mode.
  if (isClA1Workspace(definition) || isPuA1Workspace(definition) || isFitWorkspace(definition) || isAivQualificationWorkspace(definition)) {
    return `<div class="engineering-console-actions">${toggleBtn}</div>`;
  }
  return `<div class="engineering-console-actions">${toggleBtn}<details class="engineering-console-advanced-opts"><summary>Run Mode &amp; Export</summary><div class="engineering-console-adv-row"><label>Mode <select class="engineering-console-input" data-console-mode><option value="single" ${state.mode === 'single' ? 'selected' : ''}>Single</option><option value="sandbox" ${state.mode === 'sandbox' ? 'selected' : ''}>Sandbox</option></select></label><button type="button" class="engineering-console-btn" data-action="export-package" ${state.result ? '' : 'disabled'}>Export JSON</button></div></details></div>`;
}

// R10.13.14: the discipline filter changes the list only, so an open calculation from another discipline stays
// (its typed data is kept); say so plainly instead of leaving an unrelated calc in view without a word.
function filterNote(definition, families, state) {
  const cat = state.selectedCategory || 'ALL';
  if (cat === 'ALL' || definition.family === cat) return '';
  const label = families.find((family) => family.id === cat)?.label || cat;
  return `<div class="engineering-console-banner" data-filter-note>${esc(definition.shortName || definition.name)} is not in ${esc(label)}. It stays open with what you entered; pick a calculation on the left to switch.</div>`;
}

function renderDefinitionBody(definition, state) {
  if (isClA1Workspace(definition)) return renderClA1Workspace();
  if (isPuA1Workspace(definition)) return renderPuA1Workspace();
  if (isFitWorkspace(definition)) {
    return `<section class="engineering-console-card engineering-console-product-card"><div data-fit-workspace-host><div class="tab-loading">Loading Flow-Induced Vibration Screening workspace...</div></div></section>`;
  }
  if (isAivQualificationWorkspace(definition) && state.activeView === 'validation') {
    // R10.6: the D.2.3 validation report opens in place of the workspace; the button brings the workspace back.
    const back = `<button type="button" class="engineering-console-btn secondary" data-calc-id="${esc(definition.id)}">Back to the AIV workspace</button>`;
    return `<section class="engineering-console-card"><div class="engineering-console-actions">${back}</div>${renderValidationPanel(state.validationEntry, state.validationFilter || 'ALL')}</section>`;
  }
  if (isAivQualificationWorkspace(definition)) {
    return `<section class="engineering-console-card engineering-console-product-card"><div data-aiv-qualification-host><div class="tab-loading">Loading Acoustic-Induced Vibration workspace...</div></div></section>`;
  }
  const executable = canExecuteEngineeringCalculation(definition, effectiveQualificationMode(definition));
  const resolvable = canResolveEngineeringCalculation(definition);
  const tabs = [['results', 'Results'], ['checks', 'Checks'], ['basis', 'Basis'], ['evidence', 'Evidence'], ['batch', 'Batch']];
  if (hasValidationReport(definition.id)) tabs.push(['validation', 'Validation']);
  const prefillHtml = renderPrefillBar(definition, state, state.validationEntry);
  return `<section class="engineering-console-card"><div class="engineering-console-actions-bar"><h3>Inputs &amp; Parametric Preview</h3><div class="engineering-console-actions"><button class="engineering-console-btn secondary" data-action="validate" ${resolvable ? '' : 'disabled'}>Validate</button><button class="engineering-console-btn secondary" data-action="resolve" ${resolvable ? '' : 'disabled'}>Resolve</button><button class="engineering-console-btn primary" data-action="calculate" ${executable ? '' : 'disabled'}>Calculate</button></div></div>${prefillHtml}${renderInputForm(definition, state)}</section><nav class="engineering-console-view-tabs" role="tablist" aria-label="Calculation output views">${tabs.map(([id, label]) => `<button role="tab" aria-selected="${state.activeView === id ? 'true' : 'false'}" aria-controls="engineering-console-tabpanel" class="engineering-console-view-btn ${state.activeView === id ? 'is-active' : ''}" data-view="${id}">${label}</button>`).join('')}</nav><section id="engineering-console-tabpanel" role="tabpanel" class="engineering-console-results" aria-live="polite">${activeView(definition, state)}</section>`;
}

function renderFamilyLanding(definitions, families, state) {
  const categoryBar = renderCategoryFilterBar(families, state.selectedCategory || 'ALL');
  return `<div class="engineering-console-root"><header class="engineering-console-header"><div><h2>Engineering Calculations</h2><p>Pick a calculation, fill its inputs and press Calculate. Each result lists the limits that apply to it.</p></div></header>${categoryBar}<div class="engineering-console-layout engineering-console-shell ${state.sidebarCollapsed ? 'is-sidebar-collapsed' : ''}"><aside class="engineering-console-sidebar">${renderCatalog(definitions, families, state)}</aside><main class="engineering-console-main">${renderVibrationFamilyLanding(definitions)}</main></div></div>`;
}

export function renderEngineeringCalculationConsoleHtml({ definitions, families, definition, state }) {
  if (state.familyLanding === 'VIB') return renderFamilyLanding(definitions, families, state);
  const categoryBar = renderCategoryFilterBar(families, state.selectedCategory || 'ALL');
  const shellClass = `engineering-console-layout engineering-console-shell ${state.sidebarCollapsed ? 'is-sidebar-collapsed' : ''}`;
  return `<div class="engineering-console-root"><header class="engineering-console-header"><div><h2>Engineering Calculations</h2><p>Pick a calculation, fill its inputs and press Calculate. Each result lists the limits that apply to it.</p></div>${renderConsoleActions(definition, state)}</header>${categoryBar}<div class="${shellClass}"><aside class="engineering-console-sidebar">${renderCatalog(definitions, families, state)}</aside><main class="engineering-console-main">${filterNote(definition, families, state)}<section class="engineering-console-definition"><div><h3>${esc(definition.name)}</h3><div class="engineering-console-id">${esc(definition.id)}</div></div><div>${hasValidationReport(definition.id) ? renderValidationHeaderButton(definition) : ''}</div></section>${renderDefinitionBody(definition, state)}</main></div></div>`;
}
