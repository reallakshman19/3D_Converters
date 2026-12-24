import { getStandardChoices, listQuantityUnits } from '../converters/engineering-calculations/index.js';
import {
  canExecuteEngineeringCalculation,
  engineeringResultLabel,
  isEngineeringCalculationExecutable,
} from './engineering-calculation-console-model.js';
import {
  engineeringConsoleJsonExampleText,
  getEngineeringConsoleJsonGuidance,
} from './engineering-calculation-console-json-guidance.js';
import { renderChoiceField } from './engineering-console-choice-field.js';
import { renderNozzleTableEditor } from './engineering-nozzle-table-editor.js';
import { hasEngineeringSchematic, renderEngineeringSchematicPanel } from './engineering-schematics/index.js';
import { getModeGroupsForDefinition } from './engineering-console-prefill-state.js';
import { renderPlainResult, renderStepBreakdown } from './engineering-console-plain-result.js';
import { buildEngineeringResultViewModel, renderEngineeringAssessmentBanner } from './engineering-calculation-console-assessment.js';

export function esc(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}
export function pretty(value) { try { return JSON.stringify(value ?? null, null, 2); } catch { return String(value); } }
export function definitionState(definition) {
  return definition?.ui?.lifecycleState
    ?? definition?.lifecycle?.state
    ?? definition?.authority?.qualificationState
    ?? definition?.authority?.calculationState
    ?? 'CONCEPT';
}
export function pill(text, kind = '') { return `<span class="engineering-console-pill ${kind}">${esc(text)}</span>`; }
function scalar(value) { return typeof value === 'object' && value !== null ? `<pre class="engineering-console-inline-json">${esc(pretty(value))}</pre>` : esc(value ?? '—'); }

function unitOptionsFor(field, currentUnit) {
  const listed = listQuantityUnits(field.quantity, field.pressureReference ?? null);
  const opts = listed.length ? [...listed] : (field.canonicalUnit ? [field.canonicalUnit] : []);
  if (currentUnit && !opts.includes(currentUnit)) opts.unshift(currentUnit);
  return opts;
}

function renderUnitControl(field, state) {
  if (!field.quantity || field.quantity === 'dimensionless') return '';
  const current = state.draft.units[field.key] ?? field.canonicalUnit ?? '';
  const opts = unitOptionsFor(field, current);
  if (!opts.length) {
    return `<input class="engineering-console-input engineering-console-unit" data-unit="${esc(field.key)}" value="${esc(current)}" aria-label="${esc(field.label || field.key)} unit">`;
  }
  return `<select class="engineering-console-input engineering-console-unit" data-unit="${esc(field.key)}" aria-label="${esc(field.label || field.key)} unit">${opts.map((u) => `<option value="${esc(u)}"${u === current ? ' selected' : ''}>${esc(u)}</option>`).join('')}</select>`;
}

function fieldControl(field, state, definition) {
  const value = state.draft.values[field.key] ?? '';
  const id = `engineering-console-${field.key.replace(/[^a-z0-9_-]/gi, '-')}`;
  if (field.type === 'boolean') {
    const label = field.checkboxLabel || field.label || field.key;
    return `<label class="engineering-console-checkbox" for="${id}"><input id="${id}" type="checkbox" data-field="${esc(field.key)}" ${value === true ? 'checked' : ''}><span>${esc(label)}</span></label>`;
  }
  if (field.type === 'enum') {
    const emptyOpt = field.required === false
      ? `<option value=""${value === '' ? ' selected' : ''}>— Unselected —</option>`
      : (value === '' ? '<option value="" selected disabled>Select…</option>' : '');
    return `<select id="${id}" class="engineering-console-input" data-field="${esc(field.key)}">${emptyOpt}${(field.values || []).map((item) => `<option value="${esc(item)}" ${item === value ? 'selected' : ''}>${esc(item)}</option>`).join('')}</select>`;
  }
  if (field.type === 'object' || field.type === 'array' || field.type === 'table') {
    const example = engineeringConsoleJsonExampleText(definition, field);
    const placeholder = field.placeholder || example || (field.key === 'negativeMillTolerance' ? '{\n  "basis": "percent",\n  "value": 12.5\n}' : '');
    return `<textarea id="${id}" class="engineering-console-input engineering-console-json-editor" data-field="${esc(field.key)}" spellcheck="false" placeholder="${esc(placeholder)}">${esc(value)}</textarea>`;
  }
  const type = ['number', 'integer'].includes(field.type ?? 'number') ? 'number' : 'text';
  return `<input id="${id}" class="engineering-console-input" type="${type}" ${type === 'number' ? 'step="any"' : ''} data-field="${esc(field.key)}" value="${esc(value)}">`;
}

function blockedDefinitionMessage(definition) {
  const lifecycle = definition?.ui?.lifecycleState ?? definition?.lifecycle?.state;
  if (definition?.ui?.blockedReason) return definition.ui.blockedReason;
  if (lifecycle) return `${lifecycle} — engineering execution is not available in the current capability lifecycle state.`;
  return `No authorized numerical kernel is registered.${definition.qualificationIssue ? ` Qualification issue #${definition.qualificationIssue}.` : ''}`;
}

function externalCalculatorLinks(definition) {
  const ext = definition?.ui?.externalCalculator;
  if (!ext?.url) return '';
  const source = ext.sourceUrl ? ` <a class="engineering-console-external-source" href="${esc(ext.sourceUrl)}" target="_blank" rel="noopener noreferrer">Method and validation</a>` : '';
  return ` <a class="engineering-console-external-link" href="${esc(ext.url)}" target="_blank" rel="noopener noreferrer">Open ${esc(ext.name)}</a>${source}`;
}

function renderModeSwitcher(definition, state) {
  const groups = getModeGroupsForDefinition(definition);
  if (!groups.length) return '';
  const activeModes = state.inputModes ?? {};
  const html = groups.map((g) => {
    const active = activeModes[g.groupKey] ?? g.defaultMode;
    const btns = Object.entries(g.modes).map(([val, cfg]) => `<button type="button" class="engineering-mode-btn${active === val ? ' active' : ''}" data-action="switch-input-mode" data-mode-group="${esc(g.groupKey)}" data-mode-value="${esc(val)}">${esc(cfg.label)}</button>`).join('');
    return `<div class="engineering-mode-group"><strong>${esc(g.label)}:</strong>${btns}</div>`;
  }).join('');
  return `<div class="engineering-mode-switcher" role="group" aria-label="Exclusive input mode">${html}</div>`;
}

function inactiveFieldSet(definition, state) {
  const inactive = new Set();
  const activeModes = state.inputModes ?? {};
  for (const g of getModeGroupsForDefinition(definition)) {
    const active = activeModes[g.groupKey] ?? g.defaultMode;
    for (const [m, cfg] of Object.entries(g.modes)) {
      if (m !== active) cfg.fields.forEach((f) => inactive.add(f));
    }
  }
  if (definition?.id === 'PIPE.EXTERNAL_PRESSURE.CHECK') {
    const v = state.draft?.values ?? {};
    if (v.factorAMethod && v.factorAMethod !== 'ENTERED_FIG_G') inactive.add('factorA');
    if (v.factorBMethod && v.factorBMethod !== 'ENTERED_MATERIAL_CHART') inactive.add('factorB');
    if (v.factorBMethod && v.factorBMethod !== 'DIV2_ANNEX_3D_TANGENT_MODULUS') {
      inactive.add('materialClass');
      inactive.add('tensileStrength');
    }
  }
  return inactive;
}

function renderFieldBlock(field, state, definition, inactiveSet) {
  const errors = state.editorErrors.filter((item) => item.field === field.key);
  if (field.key === 'nozzles' && field.type === 'array') {
    return `<div class="engineering-console-field engineering-console-field-full ${errors.length ? 'has-error' : ''}">${renderNozzleTableEditor(definition, state.draft.values[field.key], errors[0]?.message ?? '')}</div>`;
  }
  const id = `engineering-console-${field.key.replace(/[^a-z0-9_-]/gi, '-')}`;
  const isInactive = inactiveSet.has(field.key);
  const guidance = getEngineeringConsoleJsonGuidance(definition, field);
  const helpText = field.help || guidance?.help || '';
  const helpHtml = helpText ? `<small class="engineering-console-field-help">${esc(helpText)}</small>` : '';
  const meta = field.engineeringDefault !== undefined
    ? `Default: ${esc(String(field.engineeringDefault))}`
    : isInactive
      ? 'Inactive under selected mode'
      : (field.required === false ? 'Optional' : '');
  const metaHtml = meta ? `<div class="engineering-console-field-meta">${meta}${field.quantity ? ` · ${esc(field.quantity)}` : ''}</div>` : '';
  const filled = state.draft.fieldSources?.[field.key];
  const sourceHtml = filled ? `<div class="engineering-console-field-source" data-field-source="${esc(field.key)}">Filled from: ${esc(filled.source)}. ${getStandardChoices(definition?.id, field.key) ? 'Pick again to change it.' : 'Type over it to use your own value.'}</div>` : '';
  return `<div class="engineering-console-field ${errors.length ? 'has-error' : ''} ${isInactive ? 'is-inactive-mode' : ''}"><label for="${id}">${esc(field.label || field.key)}${field.required ? ' *' : ''}</label>${helpHtml}<div class="engineering-console-control-row">${renderChoiceField(field, state, definition, fieldControl(field, state, definition))}${renderUnitControl(field, state)}</div>${metaHtml}${sourceHtml}${errors.map((item) => `<div class="engineering-console-field-error">${esc(item.message)}</div>`).join('')}</div>`;
}

export function renderInputForm(definition, state) {
  if (!isEngineeringCalculationExecutable(definition)) {
    return `<div class="engineering-console-banner bad"><strong>Execution blocked.</strong> ${esc(blockedDefinitionMessage(definition))}${externalCalculatorLinks(definition)}</div>`;
  }
  const authorityBanner = definition?.ui?.warning ? `<div class="engineering-console-banner warn"><strong>Authority restriction.</strong> ${esc(definition.ui.warning)}</div>` : '';
  const inactiveSet = inactiveFieldSet(definition, state);
  const nozzleField = hasEngineeringSchematic(definition.id) ? (definition.inputs || []).find((f) => f.key === 'nozzles') : null;
  const mainInputs = nozzleField ? (definition.inputs || []).filter((f) => f.key !== 'nozzles') : (definition.inputs || []);
  const fieldsHtml = mainInputs.map((f) => renderFieldBlock(f, state, definition, inactiveSet)).join('');
  const formHtml = `${renderModeSwitcher(definition, state)}<div class="engineering-console-form-grid">${fieldsHtml}</div>`;
  if (!hasEngineeringSchematic(definition.id)) return `${authorityBanner}${formHtml}`;
  const schematicHtml = renderEngineeringSchematicPanel(definition, state.draft?.values ?? {}, state.draft?.units ?? {}, state.result);
  const nozzleHtml = nozzleField ? `<div class="engineering-datasheet-nozzle-row">${renderFieldBlock(nozzleField, state, definition, inactiveSet)}</div>` : '';
  return `${authorityBanner}<div class="engineering-datasheet-grid" data-calc-datasheet="${esc(definition.id)}"><div class="engineering-datasheet-fields">${formHtml}</div><div class="engineering-datasheet-visual">${schematicHtml}</div>${nozzleHtml}</div>`;
}

export function renderResults(result, validation, definition = null) {
  const validationBanner = validation ? `<div class="engineering-console-banner ${validation.ok ? '' : 'bad'}">Validation: ${validation.ok ? 'PASS' : 'BLOCKED'} · ${(validation.errors || []).length} errors · ${(validation.warnings || []).length} warnings</div>` : '';
  if (!result) return `${validationBanner}<div class="engineering-console-empty">No calculation result yet.</div>`;
  const rows = Object.entries(result.outputs || {});
  const outputDefs = new Map((definition?.outputs || []).map((row) => [row.key, row]));
  const view = buildEngineeringResultViewModel(definition, result);
  return `${validationBanner}${renderPlainResult(definition?.id, result)}${renderEngineeringAssessmentBanner(view)}<div class="engineering-console-metrics"><div class="engineering-console-card"><small>Assessment outcome</small><strong>${esc(engineeringResultLabel(result))}</strong></div>${view.assessment.disposition ? `<div class="engineering-console-card"><small>Disposition</small><strong>${esc(view.assessment.disposition)}</strong></div>` : ''}<div class="engineering-console-card"><small>Qualification</small><strong>${esc(result.qualification?.effective ?? '—')}</strong></div><div class="engineering-console-card"><small>Design authority</small><strong>${result.qualification?.designAuthority === true ? 'YES' : 'NO'}</strong></div><div class="engineering-console-card"><small>Code compliance</small><strong>${result.assessment?.codeCompliance === true ? 'YES' : 'NO'}</strong></div><div class="engineering-console-card"><small>Governing eligible</small><strong>${result.assessment?.governingEligible === true ? 'YES' : 'NO'}</strong></div><div class="engineering-console-card"><small>Execution</small><strong>${esc(view.execution.status)}</strong></div><div class="engineering-console-card"><small>Execution ID</small><strong>${esc(result.execution?.executionId ?? '—')}</strong></div></div>${(result.errors || []).map((error) => `<div class="engineering-console-banner bad">${esc(error.code)} — ${esc(error.message)}</div>`).join('')}${(result.warnings || []).map((warning) => `<div class="engineering-console-banner warn">${esc(warning.message || warning.code || warning)}</div>`).join('')}${rows.length ? `<div class="engineering-console-table-wrap"><table class="engineering-console-table"><thead><tr><th>Output</th><th>Value</th><th>Unit</th><th>Key</th></tr></thead><tbody>${rows.map(([key, value]) => {
    const def = outputDefs.get(key);
    return `<tr><td><strong>${esc(def?.label || key)}</strong></td><td>${scalar(value)}</td><td>${esc(def?.canonicalUnit || '—')}</td><td class="engineering-console-id">${esc(key)}</td></tr>`;
  }).join('')}</tbody></table></div>` : '<div class="engineering-console-empty">No authoritative outputs returned.</div>'}${renderStepBreakdown(definition?.id, result)}`;
}

export function renderChecks(result) {
  const checks = result?.checks || [];
  if (!checks.length) return '<div class="engineering-console-empty">No qualified assessment checks returned by the calculator.</div>';
  return `<div class="engineering-console-table-wrap"><table class="engineering-console-table"><thead><tr><th>Check</th><th>Actual</th><th>Allowable</th><th>Utilization</th><th>Status</th><th>Authority</th></tr></thead><tbody>${checks.map((check) => {
    const isPass = check.status === 'PASS' || check.satisfied === true;
    const isFail = check.status === 'FAIL' || check.satisfied === false;
    const statusLabel = check.status || (check.satisfied !== undefined ? (check.satisfied ? 'PASS' : 'FAIL') : '—');
    const authorityLabel = check.authority ?? (check.designAuthority !== undefined ? (check.designAuthority ? 'DESIGN' : 'REFERENCE_ONLY') : '—');
    return `<tr><td>${esc(check.label || check.id)}</td><td>${scalar(check.actual)}</td><td>${scalar(check.allowable)}</td><td>${scalar(check.utilization)}</td><td>${pill(statusLabel, isPass ? 'ok' : isFail ? 'bad' : '')}</td><td>${esc(authorityLabel)}</td></tr>`;
  }).join('')}</tbody></table></div>`;
}

export function renderBasis(definition, resolution) {
  const lifecycle = definition?.ui?.lifecycleState ?? definition?.lifecycle?.state ?? '—';
  const methodState = definition?.authority?.qualificationState ?? definition?.authority?.calculationState ?? 'CONCEPT';
  return `<div class="engineering-console-metrics"><div class="engineering-console-card"><small>Calculation ID</small><strong>${esc(definition.id)}</strong></div><div class="engineering-console-card"><small>Method revision</small><strong>${esc(definition.methodRevision)}</strong></div><div class="engineering-console-card"><small>Lifecycle</small><strong>${esc(lifecycle)}</strong></div><div class="engineering-console-card"><small>Method state</small><strong>${esc(methodState)}</strong></div><div class="engineering-console-card"><small>Qualification issue</small><strong>${esc(definition.qualificationIssue ?? '—')}</strong></div></div><div class="engineering-console-card"><h3>Purpose</h3><p>${esc(definition.purpose || '')}</p></div><div class="engineering-console-card"><h3>Applicability</h3><p>${esc(definition.applicability?.description || 'Not declared.')}</p><ul>${(definition.applicability?.limitations || []).map((item) => `<li>${esc(item)}</li>`).join('')}</ul></div>${resolution ? `<div class="engineering-console-card"><h3>Latest resolved inputs</h3><pre class="engineering-console-json">${esc(pretty(resolution))}</pre></div>` : ''}`;
}

export function renderEvidence(result) {
  if (!result) return '<div class="engineering-console-empty">Run a calculation to inspect qualification, provenance and evidence.</div>';
  return `<div class="engineering-console-preview-grid"><div class="engineering-console-card"><h3>Qualification</h3><pre class="engineering-console-json">${esc(pretty(result.qualification))}</pre></div><div class="engineering-console-card"><h3>Provenance</h3><pre class="engineering-console-json">${esc(pretty(result.provenance))}</pre></div></div><div class="engineering-console-card"><h3>Evidence</h3><pre class="engineering-console-json">${esc(pretty(result.evidence))}</pre></div>`;
}

export function renderBatch(state, definition) {
  const batch = state.batchResult;
  const executable = canExecuteEngineeringCalculation(definition, state.qualificationMode);
  const banner = executable ? 'Batch uses the central batch API; every item follows the same registered single-calculation path.' : 'Current calculator is not executable in the selected qualification mode and cannot be added to batch.';
  return `<div class="engineering-console-banner ${executable ? '' : 'warn'}">${esc(banner)}</div><textarea class="engineering-console-input engineering-console-batch-editor" data-batch-editor spellcheck="false">${esc(state.batchText)}</textarea><div class="engineering-console-actions"><button class="engineering-console-btn" data-action="add-current-batch" ${executable ? '' : 'disabled'}>Add current request</button><button class="engineering-console-btn primary" data-action="run-batch">Run Batch</button></div>${state.batchError ? `<div class="engineering-console-banner bad">${esc(state.batchError)}</div>` : ''}${batch ? `<div class="engineering-console-metrics"><div class="engineering-console-card"><small>Total</small><strong>${batch.total}</strong></div><div class="engineering-console-card"><small>Succeeded</small><strong>${batch.succeeded}</strong></div><div class="engineering-console-card"><small>Failed</small><strong>${batch.failed}</strong></div></div><pre class="engineering-console-json">${esc(pretty(batch))}</pre>` : ''}`;
}
