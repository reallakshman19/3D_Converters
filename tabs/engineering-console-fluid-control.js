// R9.2: the fluid and temperature picker on the datasheet bar. The temperature is the point the
// property table is read at; it never fills the calc's own temperature field.
import { esc } from './engineering-calculation-console-sections.js';

const PHASE_LABELS = Object.freeze({ LIQUID: 'Liquids', GAS: 'Gases' });

export function fluidOptions(fluids, saved) {
  return Object.entries(PHASE_LABELS).map(([phase, heading]) => {
    const options = (fluids[phase] ?? []).map((f) => {
      const value = `${phase}|${f.key}`;
      const picked = saved.phase === phase && saved.fluidKey === f.key;
      return `<option value="${esc(value)}"${picked ? ' selected' : ''}>${esc(f.label)}</option>`;
    }).join('');
    return options ? `<optgroup label="${heading}">${options}</optgroup>` : '';
  }).join('');
}

export function readFluidSelection(val) {
  const [phase, fluidKey = ''] = val('fluid').split('|');
  return { phase: phase || 'LIQUID', fluidKey, temperatureC: val('temperatureC').trim() };
}

export function renderFluidControl(sel, state) {
  const saved = state?.catalogSelections?.fluid ?? {};
  const picked = (sel.fluids[saved.phase] ?? []).find((f) => f.key === saved.fluidKey) ?? null;
  const range = picked ? `${picked.tMinC} to ${picked.tMaxC} °C` : '°C';
  return `<div class="engineering-prefill-group" data-catalog-group="fluid">
    <span class="engineering-prefill-label">${esc(sel.label)}</span>
    <div class="engineering-prefill-row">
      <select class="engineering-console-select" data-catalog-param="fluid" aria-label="Fluid"><option value="">Fluid…</option>${fluidOptions(sel.fluids, saved)}</select>
      <input class="engineering-console-input" type="number" step="any" data-catalog-param="temperatureC" aria-label="Fluid temperature in °C" placeholder="${esc(range)}" value="${esc(saved.temperatureC ?? '')}"><span>°C</span>
      <button type="button" class="engineering-console-btn secondary" data-action="apply-catalog" data-catalog-role="fluid">Apply</button>
    </div>
    ${picked ? `<small>${esc(picked.label)}: table covers ${esc(range)}</small>` : ''}
  </div>`;
}
