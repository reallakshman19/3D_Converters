// R4.3: dependent dropdowns for the empirical weight page (target, component, rating, size).
// Changing the target, component or rating re-renders the bar so the later lists follow.
import { esc } from './engineering-calculation-console-sections.js';

function select(param, label, items, picked, fmt = (v) => v) {
  const opts = items.map((v) => `<option value="${esc(v)}"${String(v) === String(picked) ? ' selected' : ''}>${esc(fmt(v))}</option>`).join('');
  return `<select class="engineering-console-select" data-catalog-param="${param}" aria-label="${esc(label)}">${opts}</select>`;
}

export function renderWeightComponentControl(sel) {
  const o = sel.weightOptions;
  const sizes = o.sizes.length
    ? select('ns', 'Nominal size', o.sizes, o.selected.ns, (v) => `NPS ${v}`)
    : '<small>No master sizes: type the nominal size</small>';
  return `<div class="engineering-prefill-group" data-catalog-group="weightComponent">
    <span class="engineering-prefill-label">${esc(sel.label)}</span>
    <div class="engineering-prefill-row">
      ${select('target', 'Weight target', o.targets, o.selected.target)}
      ${select('typeDesc', 'Component type', o.types, o.selected.typeDesc)}
      ${select('rating', 'Rating class', o.ratings, o.selected.rating, (v) => `Class ${v}`)}
      ${sizes}
      <button type="button" class="engineering-console-btn secondary" data-action="apply-catalog" data-catalog-role="weightComponent">Apply</button>
    </div>
  </div>`;
}
