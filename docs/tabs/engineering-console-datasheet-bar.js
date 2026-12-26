import {
  getStarterSeedForDefinition,
  listCatalogSelectors,
} from '../converters/engineering-calculations/index.js';
import { esc } from './engineering-calculation-console-sections.js';
import { renderMainLineLofControl } from './engineering-console-main-line-lof-control.js';
import { renderPipingClassControl } from './engineering-console-piping-class-control.js';
import { renderFluidControl } from './engineering-console-fluid-control.js';
import { renderBoltThreadControl } from './engineering-console-bolt-control.js';
import { renderFlangeBoltingControl } from './engineering-console-flange-bolting-control.js';
import { ensureModulusImportRestored, renderModulusControl } from './engineering-console-modulus-control.js';
import { renderWeightComponentControl } from './engineering-console-weight-control.js';
import { renderB313StressControl } from './engineering-console-b313-stress-control.js';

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

function resolveB313Selection(mats, saved = {}) {
  const mat = mats.find((m) => m.materialId === saved.materialId) ?? mats[0] ?? {};
  const routes = mat.manufacturingRoutes?.length ? mat.manufacturingRoutes : ['SEAMLESS'];
  const temps = mat.temperaturesC?.length ? mat.temperaturesC : [20, 80, 120, 300];
  const route = routes.includes(saved.manufacturingRoute) ? saved.manufacturingRoute : routes[0];
  const tempNum = Number(saved.temperatureC);
  const temp = temps.includes(tempNum) ? tempNum : (temps.includes(20) ? 20 : temps[0]);
  const role = ['both', 'header', 'branch'].includes(saved.role) ? saved.role : 'both';
  return { mat, routes, temps, route, temp, role };
}

function materialTempControl(sel, state) {
  const list = sel.materials ?? [];
  const picked = resolveB313Selection(list, state?.catalogSelections?.b313Material);
  const mats = list.map((m) => `<option value="${esc(m.materialId)}"${m.materialId === picked.mat.materialId ? ' selected' : ''}>${esc(m.spec)} ${esc(m.grade)} (${esc(m.family)} · ${esc(m.temperaturesC.join('/'))}°C)</option>`).join('');
  const routes = picked.routes.map((r) => `<option value="${esc(r)}"${r === picked.route ? ' selected' : ''}>${esc(r)}</option>`).join('');
  const temps = picked.temps.map((t) => `<option value="${t}"${t === picked.temp ? ' selected' : ''}>${t} °C</option>`).join('');
  const roleOpts = [['both', 'Header & Branch'], ['header', 'Header only'], ['branch', 'Branch only']].map(([v, lbl]) => `<option value="${v}"${v === picked.role ? ' selected' : ''}>${esc(lbl)}</option>`).join('');
  return `<div class="engineering-prefill-group" data-catalog-group="b313Material">
    <span class="engineering-prefill-label">${esc(sel.label)}</span>
    <div class="engineering-prefill-row">
      <select class="engineering-console-select" data-catalog-param="materialId" aria-label="B31.3 Material">${mats}</select>
      <select class="engineering-console-select" data-catalog-param="manufacturingRoute" aria-label="Manufacturing Route">${routes}</select>
      <select class="engineering-console-select" data-catalog-param="temperatureC" aria-label="Design Temperature">${temps}</select>
      ${sel.roleSelect === false ? '' : `<select class="engineering-console-select" data-catalog-param="role" aria-label="Apply material to">${roleOpts}</select>`}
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

function renderSelectorGroup(sel, state) {
  if (sel.key === 'pipingClass') return renderPipingClassControl(sel, state);
  if (sel.key === 'fluid') return renderFluidControl(sel, state);
  if (sel.key === 'elasticModulus') return renderModulusControl(sel, state);
  if (sel.key === 'boltThread') return renderBoltThreadControl(sel, state);
  if (sel.key === 'flangeBolting') return renderFlangeBoltingControl(sel, state);
  if (sel.key === 'weightComponent') return renderWeightComponentControl(sel);
  if (sel.key === 'b313Stress2022') return renderB313StressControl(sel, state);
  if (sel.sizes) return sizeScheduleControls(sel.key, sel.label, sel.sizes);
  if (sel.materials) return materialTempControl(sel, state);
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
  ensureModulusImportRestored();
  const selectors = listCatalogSelectors(definition.id, state?.catalogSelections ?? {});
  const seed = getStarterSeedForDefinition(definition.id);
  if (!selectors.length && !seed && !validationEntry) return '';
  const seedTitle = seed ? `Fill every input with example values from ${seed.metadata?.source ?? 'the benchmark catalog'}. They are not defaults: check each value against your datasheet.` : '';
  const seedBtn = seed ? `<button type="button" class="engineering-console-btn secondary" data-action="apply-starter-seed" title="${esc(seedTitle)}">Load example values</button>` : '';
  const benchHtml = renderBenchmarkPicker(definition.id, validationEntry?.report ?? null);
  const notice = state.prefillError
    ? `<div class="engineering-prefill-banner bad">${esc(state.prefillError)}</div>`
    : state.prefillNotice
      ? `<div class="engineering-prefill-banner ok"><strong>Prefilled:</strong> ${esc(state.prefillNotice.source)} <small>(${esc(state.prefillNotice.disclaimer)})</small></div>`
      : '';
  return `<section class="engineering-prefill-bar" aria-label="Database prefill and benchmark loader">
    <div class="engineering-prefill-top"><strong>Database Prefill &amp; Worked Benchmarks</strong>${seedBtn}</div>
    <div class="engineering-prefill-grid">${benchHtml}${selectors.map((sel) => renderSelectorGroup(sel, state)).join('')}${renderMainLineLofControl(definition, state)}</div>
    ${notice}
  </section>`;
}
