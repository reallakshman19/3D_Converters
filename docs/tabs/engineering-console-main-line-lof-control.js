// R9.7: "Use main-line LOF from FIT or AIV" on the SBC page. Lists the FIT and AIV results of this
// session and fills the main-line LOF only when the user picks one and presses Apply.
import { esc } from './engineering-calculation-console-sections.js';
import { applyPatchToDraft, clearFieldsOnDraft } from './engineering-console-prefill-state.js';
import { findMainLineLofResult, listMainLineLofResults } from './main-line-lof-session.js';

const SBC_ID = 'VIB.SBC.SMALL_BORE';
const LABEL = 'Use main-line LOF from FIT or AIV (run in this session)';
const ENDS = Object.freeze({ main: 'Main line', endI: 'End I main line (Type 4)', both: 'Both ends (Type 4)' });
const END_I_MARK = '; end I: ';
const NEXT_STEP = 'EI T3.1 needs the main-line assessment LOF, the highest of all the main-line mechanisms. This is one mechanism. If it is the highest, set "Main line LOF" to QUALIFIED_ASSESSED yourself.';

const calcName = (row) => (row.calculationId === 'VIB.AIV.ACOUSTIC' ? 'AIV' : 'FIT');
const pad = (n) => String(n).padStart(2, '0');
const lofText = (lof) => String(Number(lof.toFixed(3)));

export function runTimeText(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function mainLineLofLabel(row) {
  const where = [row.line, row.caseId && `case ${row.caseId}`, row.item && row.item !== row.line ? `at ${row.item}` : ''].filter(Boolean).join(', ');
  return `${calcName(row)} LOF ${lofText(row.lof)}: ${where}, run ${runTimeText(row.runAt)}${row.current ? '' : ' (inputs changed since)'}`;
}

export function renderMainLineLofControl(definition, state) {
  if (definition?.id !== SBC_ID) return '';
  const rows = listMainLineLofResults();
  const head = `<span class="engineering-prefill-label">${esc(LABEL)}</span>`;
  if (!rows.length) {
    return `<div class="engineering-prefill-group" data-main-line-lof="empty">${head}<small>No FIT or AIV result yet. Run one on its page, or type the LOF below.</small></div>`;
  }
  const saved = state?.catalogSelections?.mainLineLof ?? {};
  const options = rows.map((row) => `<option value="${esc(row.id)}"${row.id === saved.id ? ' selected' : ''}>${esc(mainLineLofLabel(row))}</option>`).join('');
  const ends = Object.entries(ENDS).map(([key, text]) => `<option value="${key}"${key === saved.end ? ' selected' : ''}>${esc(text)}</option>`).join('');
  return `<div class="engineering-prefill-group" data-main-line-lof="list">${head}<div class="engineering-prefill-row">
      <select class="engineering-console-select" data-main-line-lof-pick aria-label="FIT or AIV result"><option value="">Result…</option>${options}</select>
      <select class="engineering-console-select" data-main-line-lof-end aria-label="Main line to fill">${ends}</select>
      <button type="button" class="engineering-console-btn secondary" data-action="apply-main-line-lof">Apply</button>
    </div></div>`;
}

function sourceRef(current, end, label) {
  if (end === 'both') return label;
  const [main = '', endI = ''] = String(current ?? '').split(END_I_MARK);
  if (end === 'endI') return `${main}${END_I_MARK}${label}`;
  return endI ? `${label}${END_I_MARK}${endI}` : label;
}

export function mainLineLofPatch(row, end, values = {}) {
  const label = mainLineLofLabel(row);
  const keys = { main: ['mainLineLof'], endI: ['endIMainLineLof'], both: ['mainLineLof', 'endIMainLineLof'] }[end];
  return {
    values: { ...Object.fromEntries(keys.map((key) => [key, row.lof])), mainLineSourceRef: sourceRef(values.mainLineSourceRef, end, label) },
    metadata: { source: label, disclaimer: NEXT_STEP },
  };
}

// Typing over a picked LOF drops the picked source text too, so the record never names the wrong run.
export function dropPickedLofSource(field, state, container) {
  if (field !== 'mainLineLof' && field !== 'endIMainLineLof') return;
  if (!state.draft.fieldSources?.mainLineSourceRef) return;
  clearFieldsOnDraft(state.draft, ['mainLineSourceRef']);
  const input = container?.querySelector?.('[data-field="mainLineSourceRef"]');
  if (input) input.value = '';
}

export function handleMainLineLofClick(actionEl, { state, definition, render }) {
  if (actionEl.dataset.action !== 'apply-main-line-lof') return false;
  const group = actionEl.closest('[data-main-line-lof]');
  const id = group?.querySelector('[data-main-line-lof-pick]')?.value ?? '';
  const picked = group?.querySelector('[data-main-line-lof-end]')?.value;
  const end = ENDS[picked] ? picked : 'main';
  const row = findMainLineLofResult(id);
  state.catalogSelections = { ...(state.catalogSelections ?? {}), mainLineLof: { id, end } };
  state.prefillError = row ? null : 'Pick a FIT or AIV result first.';
  if (row) applyPatchToDraft(state, definition, mainLineLofPatch(row, end, state.draft.values));
  render();
  return true;
}
