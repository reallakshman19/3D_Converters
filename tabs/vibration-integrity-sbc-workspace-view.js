import { buildSbcWorkspaceProjection } from './vibration-integrity-sbc-workspace-model.js?v=20260819-sbc-connection-authoring-1';
import { renderSbcConnectionAuthoringPanel } from './vibration-integrity-sbc-connection-view.js?v=20260819-sbc-connection-authoring-1';
import { renderSbcScreeningPanel } from './vibration-integrity-sbc-screening-panel.js';
import { renderSbcType3UserInputPanel } from './vibration-integrity-sbc-type3-view.js?v=20260815-sbc-pf05-cache-1';

function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function statusText(type) {
  return type.executionAllowed ? 'SCREENING · EI T3 QUALIFIED' : 'RESERVED · BLOCKED';
}

function typeButton(type) {
  const selected = type.selected ? ' is-active' : '';
  return `<button type="button" class="vi-detail-tab${selected}" data-vi-sbc-workspace-type="${esc(type.typeId)}">
    <strong>${esc(type.typeId.replace('_', ' '))}</strong><small>${esc(statusText(type))}</small>
  </button>`;
}

function list(items, empty = 'None (Reconciled)') {
  if (!items?.length) return `<span class="vi-empty">${esc(empty)}</span>`;
  return `<ul>${items.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>`;
}

function selectedTypePanel(projection) {
  const type = projection.types.find((item) => item.selected);
  if (!type) {
    return `<section class="vi-card vi-empty-state">
      <h3>Explicit SBC type confirmation required</h3>
      <p>Select Type 1, 2, 3 or 4. Automatic type classification is disabled; explicit engineer type selection is mandatory.</p>
    </section>`;
  }
  return `<section class="vi-card">
    <div class="vi-section-head"><div><h3>${esc(type.typeId.replace('_', ' '))} · EI AVIFF T3 qualification status</h3>
      <p>Controlled EI 2nd Ed. vector curves (T3-1..T3-4), tables (T3-1..T3-3), and D.5–D.8 / Veridian .eit parity verified.</p></div>
      <div class="vi-authority"><strong>${esc(type.lifecycleState)}</strong><span>${esc(statusText(type))}</span></div></div>
    ${type.isType3 ? `<div class="vi-banner"><strong>QUALIFIED T3 CURVES + LEGACY USER-DATA CUSTODY</strong><span>Top screening calculator evaluates qualified digitized T3-1..T3-4 curves; legacy manual User Engineering Data custody remains available below.</span></div>` : ''}
    <div class="vi-summary">
      <div class="vi-metric"><small>Published B1</small><strong>${esc(type.publishedBenchmark)}</strong></div>
      <div class="vi-metric"><small>Independent B2</small><strong>${type.independentBenchmarkRequired ? 'VERIFIED' : '—'}</strong></div>
      <div class="vi-metric"><small>Classification</small><strong>${esc(type.classificationStatus)}</strong></div>
      <div class="vi-metric"><small>Kernel module</small><strong>${esc(type.nextImplementationSeam)}</strong></div>
    </div>
    <details><summary><strong>Structural contract fields &amp; engineering notes</strong></summary>
      <div class="vi-detail-grid">
        <div><h4>Required structural fields</h4>${list(type.requiredFields)}</div>
        <div><h4>Open blockers</h4>${list(type.blockedBy)}</div>
      </div>
      <h4>Engineering notes</h4>${list(type.notes)}
    </details>
  </section>`;
}

function mainLinePanel(projection) {
  const requirement = projection.mainLineRequirement;
  return `<section class="vi-card">
    <div class="vi-section-head"><div><h3>Main-line assessment dependency</h3><p>SBC is a T3 continuation. It consumes a qualified EI main-line assessment (or explicit EI T3.1 standalone 1.0); FIT-only is rejected (#429).</p></div></div>
    <div class="vi-summary">
      <div class="vi-metric"><small>Required source contract</small><strong>${esc(requirement.sourceContract)}</strong></div>
      <div class="vi-metric"><small>FIT-only accepted</small><strong>${requirement.fitOnlyAccepted ? 'YES' : 'NO'}</strong></div>
      <div class="vi-metric"><small>Assessment completeness</small><strong>${requirement.assessmentCompletenessRequired ? 'REQUIRED' : 'NOT REQUIRED'}</strong></div>
    </div>
  </section>`;
}

export function renderSbcConnectionWorkspace(state) {
  const projection = buildSbcWorkspaceProjection(state);
  const selected = projection.types.find((item) => item.selected);
  return `<div class="vi-root">
    <header class="vi-header"><div><h2>Small-Bore Connections</h2><p>Connection-centric EI AVIFF 2nd Ed. Module T3 screening workspace across Types 1–4.</p></div>
      <div class="vi-authority"><strong>${esc(projection.lifecycleState)}</strong><span>SCREENING · AUTHORIZED BOUNDED · DESIGN AUTHORITY FALSE</span></div></header>
    <div class="vi-banner"><strong>Bounded Screening Authority.</strong><span>EI AVIFF 2nd Ed. Module T3 (Types 1–4) is qualified for bounded screening. Automatic type inference remains OFF, FIT-only main-line LOF is rejected (#429), and design authority remains false.</span></div>
    <section class="vi-card">
      <div class="vi-import-facts"><span>Calculation: <strong class="vi-mono">${esc(projection.calculationId)}</strong></span><span>Assessment unit: <strong>${esc(projection.assessmentUnitType)}</strong></span><span>Automatic type classification: <strong>OFF</strong></span></div>
      <div class="vi-filterbar"><label>Connection / facility scope<input class="vi-cell-input" data-vi-sbc-workspace-scope value="${esc(projection.scopeId)}" placeholder="Select from facility register or enter exact scope"></label></div>
      <nav class="vi-detail-tabs" aria-label="SBC type selection">${projection.types.map(typeButton).join('')}</nav>
    </section>
    ${mainLinePanel(projection)}
    ${selectedTypePanel(projection)}
    ${selected ? renderSbcScreeningPanel(state, selected.typeId) : ''}
    ${selected ? renderSbcConnectionAuthoringPanel(state, selected.typeId) : ''}
    ${selected?.isType3 ? renderSbcType3UserInputPanel(state) : ''}
  </div>`;
}
