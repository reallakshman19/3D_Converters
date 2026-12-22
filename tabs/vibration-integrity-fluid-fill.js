// R9.2: fluid picker of the FIT workspace. A pick writes the sourced property into the operating case's
// own Source Data cells: density for a LIQUID case, gas viscosity for a GAS case. It never writes the
// case temperature, and a MULTIPHASE case keeps the mixture values the user enters.
import { listCatalogSelectors, resolveCatalogPrefill } from '../converters/engineering-calculations/index.js';
import { fluidOptions, readFluidSelection } from './engineering-console-fluid-control.js';
import { esc } from './engineering-calculation-console-sections.js';
import { updateVibrationIntegrityInputCell } from './vibration-integrity-input-model.js';

const FIT_ID = 'VIB.FIV.FLOW_TURBULENCE';
const COLUMN = Object.freeze({ line: 0, caseId: 1, phase: 3 });
const TARGETS = Object.freeze({
  density: Object.freeze({ value: 6, unit: 7 }),
  gasDynamicViscosity: Object.freeze({ value: 13, unit: 14 }),
});

const rowPhase = (row) => String(row?.[COLUMN.phase] ?? '').trim().toUpperCase();

function phaseProblem(phase, picked) {
  if (phase === 'MULTIPHASE') return 'This case is MULTIPHASE. Enter the mixture density and viscosity yourself.';
  if (phase !== 'LIQUID' && phase !== 'GAS') return 'Set the case phase to LIQUID or GAS first.';
  return phase === picked ? null : `This case is ${phase}. Pick a ${phase.toLowerCase()}.`;
}

// Unit first, then value: a unit edit converts the value already in the cell, the picked value replaces it.
function writeQuantity(table, rowIndex, target, value, unit) {
  const withUnit = updateVibrationIntegrityInputCell(table, rowIndex, target.unit, unit);
  return updateVibrationIntegrityInputCell(withUnit, rowIndex, target.value, String(value));
}

export function resolveVibrationIntegrityFluidFill(table, rowIndex, selection) {
  const row = table?.rows?.[rowIndex];
  if (!row) return { ok: false, message: 'Pick the operating case to fill.' };
  if (!selection.fluidKey) return { ok: false, message: 'Pick a fluid first.' };
  const problem = phaseProblem(rowPhase(row), selection.phase);
  if (problem) return { ok: false, message: problem };
  const found = resolveCatalogPrefill(FIT_ID, selection);
  if (!found.ok) return found;
  const [key] = Object.keys(found.values);
  const [value, unit] = [found.values[key], found.inputUnits[key]];
  return {
    ok: true, key, value: String(value), unit, source: found.fieldSources[key], note: found.metadata.disclaimer,
    table: writeQuantity(table, rowIndex, TARGETS[key], value, unit),
  };
}

// A refused pick only shows its message: the tables and the last result stay as they are.
// The named source shows only while the cells still hold the picked value and unit.
export function vibrationIntegrityFluidFillSource(state, rowId, key) {
  const fill = state.fluidFill?.sources?.[`${rowId}|${key}`];
  const table = state.tables?.operating;
  const row = fill ? table?.rows?.[table.rowIds.indexOf(rowId)] : null;
  if (!row) return null;
  const same = row[TARGETS[key].value] === fill.value && row[TARGETS[key].unit] === fill.unit;
  return same ? fill.source : null;
}

export function handleVibrationIntegrityFluidFillClick(event, state, applyTableMutation) {
  const group = event.target.closest('[data-vi-fluid-apply]')?.closest('[data-vi-fluid-fill]');
  if (!group) return false;
  const val = (name) => group.querySelector(`[data-vi-fluid="${name}"]`)?.value ?? '';
  const selection = readFluidSelection(val);
  const table = state.tables.operating;
  const rowId = val('row');
  const rowIndex = table.rowIds.indexOf(rowId);
  const result = resolveVibrationIntegrityFluidFill(table, rowIndex, selection);
  if (!result.ok) {
    group.querySelector('[data-vi-fluid-message]').textContent = result.message;
    return true;
  }
  const { key, value, unit, source, note } = result;
  const sources = { ...(state.fluidFill?.sources ?? {}), [`${rowId}|${key}`]: { value, unit, source } };
  state.fluidFill = { selection: { ...selection, rowId }, sources, note };
  applyTableMutation('operating', result.table, 'INPUT_EDITED', { picker: 'FLUID_TABLE', field: key, value, unit, source });
  return true;
}

function caseOptions(table, savedRowId) {
  return table.rows.map((row, index) => {
    const id = table.rowIds[index];
    const label = [row[COLUMN.line], row[COLUMN.caseId], rowPhase(row) || 'no phase'].filter(Boolean).join(' · ');
    return `<option value="${esc(id)}"${id === savedRowId ? ' selected' : ''}>${esc(label)}</option>`;
  }).join('');
}

export function renderVibrationIntegrityFluidFill(state) {
  const table = state.tables?.operating;
  if (!table?.rows?.length) return '';
  const { selection = {}, note = null } = state.fluidFill ?? {};
  const { fluids } = listCatalogSelectors(FIT_ID).find((selector) => selector.key === 'fluid');
  return `<div class="vi-fluid-fill" data-vi-fluid-fill>
    <strong>Fluid properties from the sourced table</strong>
    <div class="vi-benchmark-controls">
      <label>Operating case<select data-vi-fluid="row"><option value="">Case…</option>${caseOptions(table, selection.rowId)}</select></label>
      <label>Fluid<select data-vi-fluid="fluid"><option value="">Fluid…</option>${fluidOptions(fluids, selection)}</select></label>
      <label>Read at, °C<input class="vi-cell-input" type="number" step="any" data-vi-fluid="temperatureC" value="${esc(selection.temperatureC ?? '')}"></label>
      <button type="button" class="vi-btn" data-vi-fluid-apply>Apply</button>
    </div>
    <small>Fills density for a liquid case, or viscosity for a gas case. Gas density needs your line pressure, so it stays yours.</small>
    <small data-vi-fluid-message role="status">${esc(note ?? '')}</small>
  </div>`;
}
