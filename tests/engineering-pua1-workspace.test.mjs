import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { PU_A1_WORKSPACE, PU_A1_WORKSPACE_ID, PU_A1_ASSET_URL, includePuA1Workspace, renderPuA1Workspace } from '../tabs/engineering-pua1-workspace.js';
import { listEngineeringCalculations, listEngineeringCalculationFamilies, getEngineeringCalculationDefinition } from '../converters/engineering-calculations/index.js';
import { renderEngineeringCalculationConsoleHtml } from '../tabs/engineering-calculation-console-view.js';

const registry = listEngineeringCalculations();
const families = listEngineeringCalculationFamilies();
const catalog = includePuA1Workspace(registry, families);
test('PU-A1 appears once under support without altering calculation APIs', () => {
  assert.equal(catalog.definitions.filter(d => d.id === PU_A1_WORKSPACE_ID).length,1);
  assert.equal(catalog.families.find(f => f.id === 'SUPPORT').count, families.find(f => f.id === 'SUPPORT').count+1);
  assert.equal(getEngineeringCalculationDefinition(PU_A1_WORKSPACE_ID),null);
  assert.equal(catalog.definitions.length, registry.length+1);
});
test('actual console renders dedicated workspace without generic qualification or calculate actions', () => {
  const html = renderEngineeringCalculationConsoleHtml({ ...catalog, definition: PU_A1_WORKSPACE, state: {selectedFamily:'SUPPORT',selectedId:PU_A1_WORKSPACE_ID} });
  assert.match(html,/data-calc-id="SUPPORT.PU_A1.WORKSPACE"/);
  assert.match(html,/data-pu-a1-workspace/);
  assert.match(html,/sandbox="allow-scripts allow-downloads"/);
  assert.doesNotMatch(html,/data-qualification-mode|data-action="calculate"/);
  assert.match(html,/Open full workspace/);
});
test('byte-identical R10 asset and docs deployment parity', async () => {
  const root = await readFile(new URL(PU_A1_ASSET_URL));
  const docs = await readFile(new URL('../docs/converters/engineering-calculations/supports/pu-a1-r10.html',import.meta.url));
  assert.equal(createHash('sha256').update(root).digest('hex'),'dd3922e0e952369dbd35d06dd939cef7cfcd885795eb5075fbcfdd3f9c51a457');
  assert.deepEqual(root,docs);
  assert.match(root.toString(),/pl-main-tab/);
  assert.match(root.toString(),/rg-main-tab/);
});
test('root and docs integration sources match', async () => {
  for (const path of ['engineering-calculations-tab.js','engineering-calculation-console-view.js','engineering-pua1-workspace.js']) {
    assert.deepEqual(await readFile(new URL('../tabs/'+path,import.meta.url)),await readFile(new URL('../docs/tabs/'+path,import.meta.url)));
  }
  assert.match(renderPuA1Workspace(),/pu-a1-r10.html/);
});

// Each file in the app's start-up chain imports the next one with a ?v= cache key, and the docs mirror is
// byte-identical. Later releases bump keys on individual edges, so the test checks every edge is versioned
// rather than pinning one key across all six files.
const ENGINEERING_IMPORT_CHAIN = Object.freeze([
  ['index.html', 'main-rhbg-fitguard.js'],
  ['main-rhbg-fitguard.js', 'core/app.js'],
  ['core/app.js', 'engineering-tabs-extension.js'],
  ['core/engineering-tabs-extension.js', 'engineering-workspace-tab.js'],
  ['tabs/engineering-workspace-tab.js', 'engineering-calculations-tab.js'],
]);
test('versioned engineering import chain and docs mirror', async () => {
  for (const [path, next] of ENGINEERING_IMPORT_CHAIN) {
    const root = await readFile(new URL('../'+path,import.meta.url),'utf8');
    const docs = await readFile(new URL('../docs/'+path,import.meta.url),'utf8');
    assert.equal(root,docs,`${path} docs mirror differs`);
    const escaped = next.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    assert.match(root,new RegExp(`${escaped}\\?v=[A-Za-z0-9._-]+`),`${path} must import ${next} with a cache key`);
  }
  const leaf = 'tabs/engineering-calculations-tab.js';
  assert.equal(await readFile(new URL('../'+leaf,import.meta.url),'utf8'),await readFile(new URL('../docs/'+leaf,import.meta.url),'utf8'));
  assert.match(await readFile(new URL('../index.html',import.meta.url),'utf8'),/main-rhbg-fitguard\.js\?v=20261214-pua1-r10-1/);
});
