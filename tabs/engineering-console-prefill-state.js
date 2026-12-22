import {
  getStarterSeedForDefinition,
  resolveCatalogPrefill,
} from '../converters/engineering-calculations/index.js';
import {
  addNozzleRow,
  parseNozzleRowsState,
  removeNozzleRow,
  updateNozzleCell,
} from './engineering-nozzle-table-editor.js';
import { invalidateEngineeringConsoleExecution } from './engineering-calculation-console-model.js';

export const EXCLUSIVE_MODE_GROUPS = Object.freeze({
  'FLANGE.RATED_LOAD.UG44B': Object.freeze({
    groupKey: 'loadEntry',
    label: 'Load Entry Mode',
    defaultMode: 'RESOLVED',
    modes: Object.freeze({
      RESOLVED: { label: 'Resolved Bending & Axial', fields: ['bendingMoment', 'openingAxialForce'] },
      COMPONENTS: { label: '3D Flange-Face Components', fields: ['flangeAxis', 'forceX', 'forceY', 'forceZ', 'momentX', 'momentY', 'momentZ'] },
    }),
  }),
  'FLANGE.LEAKAGE.CHECK': Object.freeze([
    {
      groupKey: 'boltEntry',
      label: 'Bolting Area Input',
      defaultMode: 'COUNT_TIMES_AREA',
      modes: Object.freeze({
        COUNT_TIMES_AREA: { label: 'Bolt Count × Root Area', fields: ['boltCount', 'boltRootArea'] },
        TOTAL_AREA: { label: 'Total Bolt Root Area Ab', fields: ['totalBoltRootArea'] },
      }),
    },
    {
      groupKey: 'loadEntry',
      label: 'Moment Input Mode',
      defaultMode: 'RESOLVED',
      modes: Object.freeze({
        RESOLVED: { label: 'Resolved Bending & Torsion', fields: ['bendingMoment', 'torsionalMoment'] },
        COMPONENTS: { label: '3D Moment Components', fields: ['flangeAxis', 'momentX', 'momentY', 'momentZ'] },
      }),
    },
  ]),
  'PIPE.BRANCH.REINFORCEMENT': Object.freeze({
    groupKey: 'tolBasis',
    label: 'Mill Tolerance Entry',
    defaultMode: 'PERCENT',
    modes: Object.freeze({
      PERCENT: { label: 'Percent (%)', fields: ['headerMillTolerancePercent', 'branchMillTolerancePercent', 'padMillTolerancePercent'] },
      ABSOLUTE: { label: 'Thickness (mm)', fields: ['headerMillToleranceThickness', 'branchMillToleranceThickness', 'padMillToleranceThickness'] },
    }),
  }),
  'PIPE.EXTERNAL_PRESSURE.CHECK': Object.freeze({
    groupKey: 'tolBasis',
    label: 'Mill Tolerance Entry',
    defaultMode: 'PERCENT',
    modes: Object.freeze({
      PERCENT: { label: 'Percent (%)', fields: ['millTolerancePercent'] },
      ABSOLUTE: { label: 'Thickness (mm)', fields: ['millToleranceThickness'] },
    }),
  }),
});

export function getModeGroupsForDefinition(definitionOrId) {
  const id = typeof definitionOrId === 'string' ? definitionOrId : definitionOrId?.id;
  const spec = EXCLUSIVE_MODE_GROUPS[id];
  if (!spec) return [];
  return Array.isArray(spec) ? spec : [spec];
}

export function clearFieldsOnDraft(draft, keys = []) {
  for (const k of keys) {
    draft.values[k] = '';
    if (draft.fieldSources) delete draft.fieldSources[k];
  }
}

// R4.1: a value the user types is theirs, so the field drops its catalog source.
export function markFieldUserEntered(draft, key) {
  if (draft?.fieldSources) delete draft.fieldSources[key];
}

// A new pick replaces the whole earlier pick from the same picker, so a gas pick does not leave the last
// liquid's density behind. Values the user typed carry no picker id and stay.
function staleFromSamePicker(draft, { pickerId, pickerKeys = [], values = {} }) {
  if (!pickerId) return [];
  return pickerKeys.filter((key) => !(key in values) && draft.fieldSources?.[key]?.picker === pickerId);
}

function recordFieldSources(draft, values, patch) {
  draft.fieldSources ??= {};
  const fallback = patch.metadata?.source ?? '';
  for (const key of Object.keys(values)) {
    const source = patch.fieldSources?.[key] ?? fallback;
    if (source) draft.fieldSources[key] = { source, basis: patch.metadata?.source ?? '', ...(patch.pickerId ? { picker: patch.pickerId } : {}) };
  }
}

export function applyPatchToDraft(state, definition, patch = {}) {
  if (!state?.draft) return;
  const { values = {}, inputUnits = {}, activeModes = {}, clearKeys = [], metadata = null } = patch;
  clearFieldsOnDraft(state.draft, [...clearKeys, ...staleFromSamePicker(state.draft, patch)]);
  for (const [k, v] of Object.entries(values)) {
    state.draft.values[k] = Array.isArray(v) ? JSON.stringify(v, null, 2) : (v === null || v === undefined ? '' : String(v));
  }
  for (const [k, u] of Object.entries(inputUnits)) {
    if (u) state.draft.units[k] = u;
  }
  recordFieldSources(state.draft, values, patch);
  state.inputModes ??= {};
  Object.assign(state.inputModes, activeModes);
  state.prefillNotice = metadata;
  state.editorErrors = [];
  invalidateEngineeringConsoleExecution(state, definition);
}

export function switchExclusiveInputMode(state, definition, groupKey, nextMode) {
  const groups = getModeGroupsForDefinition(definition);
  const group = groups.find((g) => g.groupKey === groupKey);
  if (!group || !group.modes[nextMode]) return false;
  state.inputModes ??= {};
  state.inputModes[groupKey] = nextMode;
  for (const [modeName, cfg] of Object.entries(group.modes)) {
    if (modeName !== nextMode) clearFieldsOnDraft(state.draft, cfg.fields);
  }
  state.editorErrors = [];
  invalidateEngineeringConsoleExecution(state, definition);
  return true;
}

export function inferActiveModesFromValues(definition, values = {}) {
  const result = {};
  for (const group of getModeGroupsForDefinition(definition)) {
    let picked = group.defaultMode;
    for (const [modeName, cfg] of Object.entries(group.modes)) {
      const hasAny = cfg.fields.some((f) => values[f] !== undefined && values[f] !== null && values[f] !== '');
      if (hasAny && modeName !== group.defaultMode) {
        picked = modeName;
        break;
      }
    }
    result[group.groupKey] = picked;
  }
  return result;
}

export function applyStarterSeedToState(state, definition) {
  const seed = getStarterSeedForDefinition(definition);
  if (!seed) return false;
  applyPatchToDraft(state, definition, seed);
  state.seededIds ??= new Set();
  state.seededIds.add(definition.id);
  return true;
}

export function applyCatalogSelectionToState(state, definition, selection) {
  const res = resolveCatalogPrefill(definition.id, selection);
  if (!res?.ok) {
    state.prefillError = res?.message || 'Catalog lookup did not match.';
    return false;
  }
  state.prefillError = null;
  applyPatchToDraft(state, definition, res);
  return true;
}

export function applyValidationPresetToState(state, definition, preset) {
  if (!preset?.inputs) return false;
  const clearKeys = definition.inputs.map((f) => f.key);
  const activeModes = inferActiveModesFromValues(definition, preset.inputs);
  state.prefillError = null;
  applyPatchToDraft(state, definition, {
    values: preset.inputs,
    inputUnits: preset.inputUnits ?? {},
    activeModes,
    clearKeys,
    metadata: { source: `Benchmark: ${preset.label || preset.caseId}`, disclaimer: 'Loaded from verified validation suite with native units.' },
  });
  return true;
}

export function reconcileConditionalMethodFields(state, definition, changedField) {
  if (definition?.id !== 'PIPE.EXTERNAL_PRESSURE.CHECK' || !state?.draft?.values) return false;
  const v = state.draft.values;
  if (changedField === 'factorAMethod' && v.factorAMethod !== 'ENTERED_FIG_G') {
    clearFieldsOnDraft(state.draft, ['factorA']);
    return true;
  }
  if (changedField === 'factorBMethod') {
    const clear = [];
    if (v.factorBMethod !== 'ENTERED_MATERIAL_CHART') clear.push('factorB');
    if (v.factorBMethod !== 'DIV2_ANNEX_3D_TANGENT_MODULUS') clear.push('materialClass', 'tensileStrength');
    if (clear.length) {
      clearFieldsOnDraft(state.draft, clear);
      return true;
    }
  }
  return false;
}

export function mutateNozzleDraft(state, definition, action, payload = {}) {
  const current = state.draft.values.nozzles;
  if (!parseNozzleRowsState(current).ok) return false;
  let nextRows;
  if (action === 'add-nozzle') nextRows = addNozzleRow(definition.id, current);
  else if (action === 'remove-nozzle') nextRows = removeNozzleRow(current, payload.rowIndex);
  else if (action === 'edit-nozzle') nextRows = updateNozzleCell(current, payload.rowIndex, payload.cellKey, payload.value);
  else return false;
  state.draft.values.nozzles = JSON.stringify(nextRows, null, 2);
  invalidateEngineeringConsoleExecution(state, definition);
  return true;
}
