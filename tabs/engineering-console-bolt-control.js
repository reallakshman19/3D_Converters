// R9.6: the bolt picker on the datasheet bar: size and thread, then the grade where the calc takes a reference stress.
import { esc } from './engineering-calculation-console-sections.js';

function groupedOptions(groups, picked) {
  return groups.map((g) => {
    const options = g.options.map((o) => `<option value="${esc(o.id)}"${o.id === picked ? ' selected' : ''}>${esc(o.label)}</option>`).join('');
    return `<optgroup label="${esc(g.label)}">${options}</optgroup>`;
  }).join('');
}

const select = (param, label, blank, groups, picked) => `<select class="engineering-console-select" data-catalog-param="${param}" aria-label="${label}"><option value="">${blank}</option>${groupedOptions(groups, picked)}</select>`;

export function renderBoltThreadControl(sel, state) {
  const saved = state?.catalogSelections?.boltThread ?? {};
  return `<div class="engineering-prefill-group" data-catalog-group="boltThread">
    <span class="engineering-prefill-label">${esc(sel.label)}</span>
    <div class="engineering-prefill-row">
      ${select('boltThread', 'Bolt size and thread', 'Size and thread…', sel.groups, saved.boltThread)}
      ${sel.grades ? select('boltGrade', 'Bolt grade (optional)', 'Grade (optional)…', sel.grades, saved.boltGrade) : ''}
      <button type="button" class="engineering-console-btn secondary" data-action="apply-catalog" data-catalog-role="boltThread">Apply</button>
    </div>
  </div>`;
}
