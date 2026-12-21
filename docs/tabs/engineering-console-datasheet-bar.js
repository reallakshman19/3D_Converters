import {
  getStarterSeedForDefinition,
  listCatalogSelectors,
} from '../converters/engineering-calculations/index.js';
import { esc } from './engineering-calculation-console-sections.js';

const CATEGORY_ORDER = Object.freeze(['ALL', 'PIPE', 'RELIEF', 'EQUIP', 'FLANGE', 'VIB', 'HAZARD', 'SUPPORT', 'ESTIMATION']);
const CATEGORY_SHORT = Object.freeze({
  ALL: 'All',
  PIPE: 'Pipe & Pressure',
  RELIEF: 'Relief',
  EQUIP: 'Equipment',
  FLANGE: 'Flanges',
  VIB: 'Vibration',
  HAZARD: 'Hazard / Blast',
  SUPPORT: 'Supports',
  ESTIMATION: 'Estimation',
});

export function renderCategoryFilterBar(families = [], activeCategory = 'ALL') {
  const available = new Map(families.map((f) => [f.id, f.count ?? 0]));
  const totalCount = families.reduce((sum, f) => sum + (f.count ?? 0), 0);
  const ordered = CATEGORY_ORDER.filter((id) => id === 'ALL' || available.has(id));
  for (const f of families) {
    if (!ordered.includes(f.id)) ordered.push(f.id);
  }
  const pills = ordered.map((id) => {
    const count = id === 'ALL' ? totalCount : (available.get(id) ?? 0);
    const active = activeCategory === id ? ' active' : '';
    return `<button type="button" class="engineering-category-pill${active}" data-action="filter-category" data-category-id="${esc(id)}"><span>${esc(CATEGORY_SHORT[id] || id)}</span><small>${count}</small></button>`;
  }).join('');
  return `<div class="engineering-category-bar" role="tablist" aria-label="Filter calculators by discipline">${pills}</div>`;
}

function sizeScheduleControls(roleKey, label, sizes = []) {
  const npsOpts = sizes.map((s) => `<option value="${esc(s.nps)}">NPS ${esc(s.nps)} (DN${s.dn}, ${s.outsideDiameterMm}mm)</option>`).join('');
  const schOpts = ['10', '10S', '40', '40S', 'STD', '80', '80S', 'XS', '160'].map((s) => `<option value="${s}">Sch ${s}</option>`).join('');
  return `<div class="engineering-prefill-group" data-catalog-group="${esc(roleKey)}">
    <span class="engineering-prefill-label">${esc(label)}</span>
    <div class="engineering-prefill-row">
      <select class="engineering-console-select" data-catalog-param="nps" aria-label="${esc(label)} NPS"><option value="">NPS…</option>${npsOpts}</select>
      <select class="engineering-console-select" data-catalog-param="schedule" aria-label="${esc(label)} Schedule">${schOpts}</select>
      <button type="button" class="engineering-console-btn secondary" data-action="apply-catalog" data-catalog-role="${esc(roleKey)}">Apply</button>
    </div>
  </div>`;
}

function materialTempControl(sel) {
  const mats = (sel.materials ?? []).map((m) => `<option value="${esc(m.materialId)}">${esc(m.spec)} ${esc(m.grade)} (${esc(m.family)} · ${esc(m.temperaturesC.join('/'))}°C)</option>`).join('');
  const routes = ['SEAMLESS', 'EFW_100_PERCENT_RT', 'EFW_DOUBLE_BUTT', 'EFW_SINGLE_BUTT'].map((r) => `<option value="${r}">${r}</option>`).join('');
  const temps = [20, 80, 120, 300, 420].map((t) => `<option value="${t}">${t} °C</option>`).join('');
  return `<div class="engineering-prefill-group" data-catalog-group="b313Material">
    <span class="engineering-prefill-label">${esc(sel.label)}</span>
    <div class="engineering-prefill-row">
      <select class="engineering-console-select" data-catalog-param="materialId" aria-label="B31.3 Material">${mats}</select>
      <select class="engineering-console-select" data-catalog-param="manufacturingRoute" aria-label="Manufacturing Route">${routes}</select>
      <select class="engineering-console-select" data-catalog-param="temperatureC" aria-label="Design Temperature">${temps}</select>
      <select class="engineering-console-select" data-catalog-param="role" aria-label="Apply material to"><option value="both">Header &amp; Branch</option><option value="header">Header only</option><option value="branch">Branch only</option></select>
      <button type="button" class="engineering-console-btn secondary" data-action="apply-catalog" data-catalog-role="b313Material">Apply</button>
    </div>
  </div>`;
}

function genericOptionControl(sel) {
  const opts = (sel.options ?? []).map((o) => {
    if (o.letter) return `<option value="${esc(o.letter)}">Orifice ${o.letter} (${o.areaIn2} in² / ${o.areaMm2} mm²)</option>`;
    if (o.pressureClass) return `<option value="${o.pressureClass}|${o.nps}">#${o.pressureClass} NPS ${o.nps} (G=${o.gasketMm}mm, Fm=${o.fm})</option>`;
    return `<option value="${esc(o.id)}">${esc(o.label)}</option>`;
  }).join('');
  return `<div class="engineering-prefill-group" data-catalog-group="${esc(sel.key)}">
    <span class="engineering-prefill-label">${esc(sel.label)}</span>
    <div class="engineering-prefill-row">
      <select class="engineering-console-select" data-catalog-param="option" aria-label="${esc(sel.label)}"><option value="">Choose…</option>${opts}</select>
      <button type="button" class="engineering-console-btn secondary" data-action="apply-catalog" data-catalog-role="${esc(sel.key)}">Apply</button>
    </div>
  </div>`;
}

function renderSelectorGroup(sel) {
  if (sel.sizes) return sizeScheduleControls(sel.key, sel.label, sel.sizes);
  if (sel.materials) return materialTempControl(sel);
  return genericOptionControl(sel);
}

function renderBenchmarkPicker(definitionId, validationReport) {
  const cases = (validationReport?.cases ?? []).filter((c) => c.loadable);
  if (!cases.length) {
    return `<div class="engineering-prefill-group"><span class="engineering-prefill-label">Benchmark Cases</span><button type="button" class="engineering-console-btn secondary" data-action="load-validation-list" data-validation-calc-id="${esc(definitionId)}">Load Benchmark Cases</button></div>`;
  }
  const opts = cases.map((c) => `<option value="${esc(c.id)}">${esc(c.label)}</option>`).join('');
  return `<div class="engineering-prefill-group" data-benchmark-picker="true">
    <span class="engineering-prefill-label">Worked / Benchmark Case (${cases.length})</span>
    <div class="engineering-prefill-row">
      <select class="engineering-console-select" data-benchmark-select="${esc(definitionId)}" aria-label="Select benchmark case"><option value="">Choose verified benchmark…</option>${opts}</select>
      <button type="button" class="engineering-console-btn primary" data-action="apply-benchmark-select">Load Benchmark</button>
    </div>
  </div>`;
}

export function renderPrefillBar(definition, state, validationEntry = null) {
  const selectors = listCatalogSelectors(definition.id);
  const seed = getStarterSeedForDefinition(definition.id);
  if (!selectors.length && !seed && !validationEntry) return '';
  const seedBtn = seed ? `<button type="button" class="engineering-console-btn secondary" data-action="apply-starter-seed" title="Reset inputs to catalog starter values">Reset Starter Defaults</button>` : '';
  const benchHtml = renderBenchmarkPicker(definition.id, validationEntry?.report ?? null);
  const notice = state.prefillError
    ? `<div class="engineering-prefill-banner bad">${esc(state.prefillError)}</div>`
    : state.prefillNotice
      ? `<div class="engineering-prefill-banner ok"><strong>Prefilled:</strong> ${esc(state.prefillNotice.source)} <small>(${esc(state.prefillNotice.disclaimer)})</small></div>`
      : '';
  return `<section class="engineering-prefill-bar" aria-label="Database prefill and benchmark loader">
    <div class="engineering-prefill-top"><strong>Database Prefill &amp; Worked Benchmarks</strong>${seedBtn}</div>
    <div class="engineering-prefill-grid">${benchHtml}${selectors.map(renderSelectorGroup).join('')}</div>
    ${notice}
  </section>`;
}
