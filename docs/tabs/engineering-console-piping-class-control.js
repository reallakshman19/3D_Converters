// R9.1: the piping class picker on the datasheet bar. The master loads on the first click,
// then the user picks a class and a size from dropdowns.
import { PIPING_CLASS_MASTER_URLS, setPipingClassRows } from '../converters/engineering-calculations/index.js';
import { esc } from './engineering-calculation-console-sections.js';

export async function loadPipingClassMaster(fetchImpl = globalThis.fetch) {
  let lastError = 'no address tried';
  for (const url of PIPING_CLASS_MASTER_URLS) {
    try {
      const res = await fetchImpl(url);
      if (!res.ok) { lastError = `${url}: HTTP ${res.status}`; continue; }
      const count = setPipingClassRows(await res.json());
      if (count > 0) return { ok: true, count, url };
      lastError = `${url}: no usable rows`;
    } catch (error) {
      lastError = `${url}: ${error.message}`;
    }
  }
  return { ok: false, message: `Could not load the piping class master (${lastError}).` };
}

function classOptions(classes, pickedId) {
  return classes.map((c) => `<option value="${esc(c.id)}"${c.id === pickedId ? ' selected' : ''}>${esc(c.id)} · ${esc(c.material)} · Class ${esc(c.rating)} · CA ${esc(c.corrosionMm)} mm</option>`).join('');
}

function roleSelect(sel, saved) {
  if (!sel.roleSelect) return '';
  const opts = [['header', 'Header'], ['branch', 'Branch']].map(([v, l]) => `<option value="${v}"${saved.role === v ? ' selected' : ''}>${l}</option>`).join('');
  return `<select class="engineering-console-select" data-catalog-param="role" aria-label="Fill header or branch">${opts}</select>`;
}

export function renderPipingClassControl(sel, state) {
  const head = `<span class="engineering-prefill-label">${esc(sel.label)}</span>`;
  if (!sel.pipingClasses) {
    const status = state?.pipingClassStatus ? `<small>${esc(state.pipingClassStatus)}</small>` : '';
    return `<div class="engineering-prefill-group" data-catalog-group="pipingClass">${head}<div class="engineering-prefill-row"><button type="button" class="engineering-console-btn secondary" data-action="load-piping-classes">Load piping classes</button>${status}</div></div>`;
  }
  const saved = state?.catalogSelections?.pipingClass ?? {};
  const picked = sel.pipingClasses.find((c) => c.id === saved.pipingClass) ?? null;
  const sizes = (picked?.sizes ?? []).map((n) => `<option value="${esc(n)}"${n === saved.nps ? ' selected' : ''}>NPS ${esc(n)}</option>`).join('');
  return `<div class="engineering-prefill-group" data-catalog-group="pipingClass">${head}
    <div class="engineering-prefill-row">
      <select class="engineering-console-select" data-catalog-param="pipingClass" aria-label="Piping class"><option value="">Class…</option>${classOptions(sel.pipingClasses, picked?.id)}</select>
      <select class="engineering-console-select" data-catalog-param="nps" aria-label="Size in this class"${picked ? '' : ' disabled'}><option value="">NPS…</option>${sizes}</select>
      ${roleSelect(sel, saved)}
      <button type="button" class="engineering-console-btn secondary" data-action="apply-catalog" data-catalog-role="pipingClass"${picked ? '' : ' disabled'}>Apply</button>
    </div>
  </div>`;
}
