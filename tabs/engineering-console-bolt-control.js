// R9.6: the bolt size and thread picker on the datasheet bar, one list grouped by thread series.
import { esc } from './engineering-calculation-console-sections.js';

export function renderBoltThreadControl(sel, state) {
  const picked = state?.catalogSelections?.boltThread?.boltThread ?? '';
  const groups = sel.groups.map((g) => {
    const options = g.options.map((o) => `<option value="${esc(o.id)}"${o.id === picked ? ' selected' : ''}>${esc(o.label)}</option>`).join('');
    return `<optgroup label="${esc(g.label)}">${options}</optgroup>`;
  }).join('');
  return `<div class="engineering-prefill-group" data-catalog-group="boltThread">
    <span class="engineering-prefill-label">${esc(sel.label)}</span>
    <div class="engineering-prefill-row">
      <select class="engineering-console-select" data-catalog-param="boltThread" aria-label="Bolt size and thread"><option value="">Size and thread…</option>${groups}</select>
      <button type="button" class="engineering-console-btn secondary" data-action="apply-catalog" data-catalog-role="boltThread">Apply</button>
    </div>
  </div>`;
}
