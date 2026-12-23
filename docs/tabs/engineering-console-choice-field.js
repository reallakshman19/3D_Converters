// R9.4: a dropdown of standard values in front of a typed field. "Other" opens the typed field.
// The typed control stays the only source of the draft value, so requests are built as before.
import { getStandardChoices } from '../converters/engineering-calculations/index.js';
import { invalidateEngineeringConsoleExecution } from './engineering-calculation-console-model.js';
import { clearFieldsOnDraft } from './engineering-console-prefill-state.js';

const esc = (value) => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const isBlank = (value) => value === undefined || value === null || value === '';
const domId = (key) => `engineering-console-${key.replace(/[^a-z0-9_-]/gi, '-')}`;
const otherFlag = (key) => `choice:${key}`;

function sameObject(raw, wanted) {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const keys = Object.keys(wanted);
    return Object.keys(parsed ?? {}).length === keys.length && keys.every((key) => parsed[key] === wanted[key]);
  } catch { return false; }
}

function matches(raw, wanted) {
  if (typeof wanted === 'object') return sameObject(raw, wanted);
  return typeof wanted === 'number' ? Number(raw) === wanted : String(raw).trim() === wanted;
}

export function selectedChoice(spec, raw, otherOpen = false) {
  if (isBlank(raw)) return otherOpen ? 'other' : '';
  const index = spec.options.findIndex((item) => matches(raw, item.value));
  return index < 0 ? 'other' : String(index);
}

export function renderChoiceField(field, state, definition, typedHtml) {
  const spec = getStandardChoices(definition?.id, field.key);
  if (!spec) return typedHtml;
  const picked = selectedChoice(spec, state.draft.values[field.key], state.catalogSelections?.[otherFlag(field.key)]);
  const row = (value, label) => `<option value="${value}"${value === picked ? ' selected' : ''}>${esc(label)}</option>`;
  const listed = spec.options.map((item, index) => row(String(index), item.label)).join('');
  const other = spec.other || picked === 'other' ? row('other', 'Other (type it)') : '';
  return `<div class="engineering-console-choice"><select id="${domId(field.key)}-choice" class="engineering-console-input" data-choice-for="${esc(field.key)}" aria-label="${esc(field.label || field.key)}">${row('', 'Select…')}${listed}${other}</select><div data-choice-typed="${esc(field.key)}"${picked === 'other' ? '' : ' hidden'}>${typedHtml}</div></div>`;
}

export function handleChoiceInput(target, { state, definition, container, eventType, render }) {
  const key = target.dataset.choiceFor;
  const spec = getStandardChoices(definition?.id, key);
  if (eventType !== 'change' || !spec) return true;
  const item = spec.options[target.value === '' ? -1 : Number(target.value)];
  clearFieldsOnDraft(state.draft, [key]);
  state.catalogSelections = { ...(state.catalogSelections ?? {}), [otherFlag(key)]: target.value === 'other' };
  if (item) {
    state.draft.values[key] = typeof item.value === 'object' ? JSON.stringify(item.value, null, 2) : String(item.value);
    state.draft.fieldSources = { ...(state.draft.fieldSources ?? {}), [key]: { source: spec.source, basis: spec.source } };
  }
  state.editorErrors = (state.editorErrors ?? []).filter((error) => error.field !== key);
  invalidateEngineeringConsoleExecution(state);
  render?.();
  container?.querySelector?.(`#${domId(key)}${target.value === 'other' ? '' : '-choice'}`)?.focus?.();
  return true;
}
