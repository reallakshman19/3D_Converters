// R4.2: the flange bolting picker on the NC-3658.3 page: class, NPS and series in one list, then the bolt thread
// series, which sets the root area. Both are required; the filled values stay open to edit.
import { esc } from './engineering-calculation-console-sections.js';

function groupedOptions(groups, picked) {
  return groups.map((g) => {
    const options = g.options.map((o) => `<option value="${esc(o.id)}"${o.id === picked ? ' selected' : ''}>${esc(o.label)}</option>`).join('');
    return `<optgroup label="${esc(g.label)}">${options}</optgroup>`;
  }).join('');
}

function threadOptions(threads, picked) {
  return threads.map((t) => `<option value="${esc(t.id)}"${t.id === picked ? ' selected' : ''}>${esc(t.label)}</option>`).join('');
}

export function renderFlangeBoltingControl(sel, state) {
  const saved = state?.catalogSelections?.flangeBolting ?? {};
  return `<div class="engineering-prefill-group" data-catalog-group="flangeBolting">
    <span class="engineering-prefill-label">${esc(sel.label)}</span>
    <div class="engineering-prefill-row">
      <select class="engineering-console-select" data-catalog-param="flangeBolting" aria-label="Flange class and NPS"><option value="">Class and NPS…</option>${groupedOptions(sel.groups, saved.flangeBolting)}</select>
      <select class="engineering-console-select" data-catalog-param="boltThreadSeries" aria-label="Bolt thread series"><option value="">Bolt thread…</option>${threadOptions(sel.threads, saved.boltThreadSeries)}</select>
      <button type="button" class="engineering-console-btn secondary" data-action="apply-catalog" data-catalog-role="flangeBolting">Apply</button>
    </div>
  </div>`;
}
