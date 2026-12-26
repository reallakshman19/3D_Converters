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
  assert.match(render, /if \(kept\) restoreProduct\(container, kept\);\s*else mountProductSurface/u);
  assert.doesNotMatch(render, /ctx\.productDestroy\?\.\(\)/u, 'render must not destroy a kept workspace');
  assert.equal(source.includes('recordMountedProduct(ctx, definition.id, host, module.renderAivQualificationWorkspace('), true);
  assert.equal(source.includes('recordMountedProduct(ctx, definition.id, host, module.renderVibrationIntegrityTab('), true);
});
