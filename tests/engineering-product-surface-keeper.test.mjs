import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  PRODUCT_HOST_SELECTOR,
  keepableProduct,
  recordMountedProduct,
  releaseProduct,
  restoreProduct,
} from '../tabs/engineering-product-surface-keeper.js';

// Browser check, Dec 26 (roadmap R10.13a): switching the discipline filter on the AIV
// page rebuilt the console and remounted the AIV workspace, wiping every entered value.

function fakeContainer(placeholder) {
  return { querySelector: (selector) => (selector === PRODUCT_HOST_SELECTOR ? placeholder : null) };
}

function fakePlaceholder() {
  const calls = [];
  return { calls, replaceWith: (node) => calls.push(node) };
}

test('a mounted workspace is kept while the same calculation stays selected', () => {
  let destroyed = 0;
  const host = { name: 'aiv-host' };
  const ctx = { definition: { id: 'VIB.AIV.ACOUSTIC' } };
  recordMountedProduct(ctx, 'VIB.AIV.ACOUSTIC', host, () => { destroyed += 1; });
  const kept = keepableProduct(ctx, { familyLanding: null });
  assert.equal(kept.host, host);
  const placeholder = fakePlaceholder();
  assert.equal(restoreProduct(fakeContainer(placeholder), kept), true);
  assert.deepEqual(placeholder.calls, [host], 'the old host, with its typed data, replaces the new placeholder');
  assert.equal(destroyed, 0);
});

test('the workspace stays detached while the AIV validation report hides it', () => {
  const host = { name: 'aiv-host' };
  const ctx = { definition: { id: 'VIB.AIV.ACOUSTIC' } };
  recordMountedProduct(ctx, 'VIB.AIV.ACOUSTIC', host, () => {});
  assert.equal(restoreProduct(fakeContainer(null), keepableProduct(ctx, {})), false);
  assert.equal(keepableProduct(ctx, {}).host, host, 'still kept for when the workspace view returns');
});

test('opening another calculation or the family landing releases the workspace', () => {
  let destroyed = 0;
  const ctx = { definition: { id: 'VIB.AIV.ACOUSTIC' } };
  recordMountedProduct(ctx, 'VIB.AIV.ACOUSTIC', {}, () => { destroyed += 1; });
  assert.equal(keepableProduct(ctx, { familyLanding: 'VIB' }), null);
  ctx.definition = { id: 'PIPE.B313.THICKNESS' };
  assert.equal(keepableProduct(ctx, {}), null);
  releaseProduct(ctx);
  assert.equal(destroyed, 1);
  assert.equal(ctx.mountedProduct, null);
  assert.equal(ctx.productDestroy, null);
});

test('the console render keeps the workspace instead of destroying it on every render', () => {
  const source = fs.readFileSync(new URL('../tabs/engineering-calculations-tab.js', import.meta.url), 'utf8');
  const render = source.slice(source.indexOf('ctx.render = () => {'), source.indexOf('ctx.resetForDefinition'));
  assert.match(render, /const kept = keepableProduct\(ctx, state\);/u);
  assert.match(render, /if \(!kept\) releaseProduct\(ctx\);/u);
  assert.match(render, /if \(kept\) \{ restoreProduct\(container, kept\); pushHandoffs\(ctx, state\); \}\s*else mountProductSurface/u);
  assert.doesNotMatch(render, /ctx\.productDestroy\?\.\(\)/u, 'render must not destroy a kept workspace');
  assert.equal(source.includes('recordMountedProduct(ctx, definition.id, host, module.renderAivQualificationWorkspace('), true);
  assert.equal(source.includes('recordMountedProduct(ctx, definition.id, host, module.renderVibrationIntegrityTab('), true);
});

// PR 567 review (26 Dec 2026): AIV reads the facility scenario handoff after mounting (run custody and the
// FACILITY LINKED banner), so a kept workspace must take a changed handoff without losing typed data.
const { applyAivFacilityHandoff } = await import('../tabs/vibration-aiv-facility-handoff-update.js');
const { pushHandoffs, consoleHandoffs } = await import('../tabs/engineering-product-surface-keeper.js');

function aivState() {
  return {
    facilityScenarioHandoff: { datasetId: 'D1', facilityRunId: 'RUN-1' },
    facilityScenarioHandoffStatus: 'CURRENT',
    facilityScenarioHandoffErrorCode: null,
    facilityLinkIntent: true,
    sourceRows: [{ massFlow: '53482' }], assessmentRows: [{ mainOd: '610' }],
    readinessEnvelope: { rows: 1 }, screeningResult: { lof: 0.29 },
  };
}

test('a changed facility handoff reaches the kept AIV workspace and keeps typed data', () => {
  const state = aivState();
  let cleared = 0;
  const next = { facilityScenarioHandoff: { datasetId: 'D1', facilityRunId: 'RUN-2' }, facilityScenarioHandoffStatus: 'CURRENT', facilityScenarioHandoffErrorCode: null };
  assert.equal(applyAivFacilityHandoff(state, next, { clearReadiness: () => { cleared += 1; } }), true);
  assert.equal(state.facilityScenarioHandoff.facilityRunId, 'RUN-2', 'the banner and the next run use the new facility run');
  assert.equal(state.facilityLinkIntent, true);
  assert.equal(cleared, 1, 'readiness and results checked against the old link are cleared');
  assert.deepEqual(state.sourceRows, [{ massFlow: '53482' }]);
  assert.deepEqual(state.assessmentRows, [{ mainOd: '610' }]);
});

test('a cleared facility handoff makes the kept AIV workspace standalone and keeps typed data', () => {
  const state = aivState();
  let cleared = 0;
  assert.equal(applyAivFacilityHandoff(state, {}, { clearReadiness: () => { cleared += 1; } }), true);
  assert.equal(state.facilityScenarioHandoff, null);
  assert.equal(state.facilityScenarioHandoffStatus, null);
  assert.equal(state.facilityLinkIntent, false, 'no FACILITY LINKED banner and no facility custody on the next run');
  assert.equal(cleared, 1);
  assert.deepEqual(state.sourceRows, [{ massFlow: '53482' }]);
});

test('an unchanged handoff leaves readiness and results alone', () => {
  const state = aivState();
  let cleared = 0;
  const same = { facilityScenarioHandoff: state.facilityScenarioHandoff, facilityScenarioHandoffStatus: 'CURRENT', facilityScenarioHandoffErrorCode: null };
  assert.equal(applyAivFacilityHandoff(state, same, { clearReadiness: () => { cleared += 1; } }), false);
  assert.equal(cleared, 0);
  assert.deepEqual(state.screeningResult, { lof: 0.29 });
});

test('an equal handoff in a new object leaves readiness and results alone (compared by content)', () => {
  const state = aivState();
  let cleared = 0;
  const copy = JSON.parse(JSON.stringify(state.facilityScenarioHandoff));
  assert.notEqual(copy, state.facilityScenarioHandoff);
  const next = { facilityScenarioHandoff: copy, facilityScenarioHandoffStatus: 'CURRENT', facilityScenarioHandoffErrorCode: null };
  assert.equal(applyAivFacilityHandoff(state, next, { clearReadiness: () => { cleared += 1; } }), false);
  assert.equal(cleared, 0);
  assert.deepEqual(state.screeningResult, { lof: 0.29 });
});

test('the console pushes its current handoffs into a kept workspace that takes them', () => {
  const seen = [];
  const destroy = () => {};
  destroy.updateHandoffs = (h) => seen.push(h);
  const ctx = { definition: { id: 'VIB.AIV.ACOUSTIC' } };
  recordMountedProduct(ctx, 'VIB.AIV.ACOUSTIC', {}, destroy);
  const state = { facilityScenarioHandoff: { facilityRunId: 'RUN-3' }, facilityScenarioHandoffStatus: 'CURRENT', facilityScenarioHandoffErrorCode: null };
  assert.equal(pushHandoffs(ctx, state), true);
  assert.deepEqual(seen, [consoleHandoffs(state)]);
  recordMountedProduct(ctx, 'VIB.FIV.FLOW_TURBULENCE', {}, () => {});
  assert.equal(pushHandoffs(ctx, state), false, 'FIT takes its project handoffs as events on its host instead');
});

test('render and the roadmap facility handler push handoffs; AIV exposes the hook', () => {
  const source = fs.readFileSync(new URL('../tabs/engineering-calculations-tab.js', import.meta.url), 'utf8');
  assert.match(source, /if \(kept\) \{ restoreProduct\(container, kept\); pushHandoffs\(ctx, state\); \}/u);
  const onFacility = source.slice(source.indexOf('onFacility: (e) => {'), source.indexOf('onProject: (e) => {'));
  assert.match(onFacility, /pushHandoffs\(ctx, state\);/u);
  assert.match(source, /dispatchHandoff\(container, VIBRATION_PROJECT_EVIDENCE_HANDOFF_EVENT/u, 'FIT project handoffs still go to its host as events');
  const aiv = fs.readFileSync(new URL('../tabs/vibration-aiv-qualification-tab.js', import.meta.url), 'utf8');
  assert.match(aiv, /destroy\.updateHandoffs = \(handoffs\) => \{\s*if \(applyAivFacilityHandoff\(state, handoffs, \{ clearReadiness: execution\.clearReadiness \}\)\) render\(\);/u);
});
