import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEngineering,
  getEngineeringCalculationDefinition,
  listCatalogSelectors,
  resolveCatalogPrefill,
  unsourcedPrefillKeys,
} from '../converters/engineering-calculations/index.js';
import { lookupEmpiricalWeight } from '../converters/empirical-weight/index.js';
import { renderPrefillBar } from '../tabs/engineering-console-datasheet-bar.js';

const ID = 'ESTIMATION.WEIGHT.EMPIRICAL';

test('R4.3: the weight page offers target, component, rating and size from the model and master', () => {
  const [sel] = listCatalogSelectors(ID);
  assert.equal(sel.key, 'weightComponent');
  assert.ok(sel.weightOptions.types.includes('Blind Flange'));
  assert.ok(sel.weightOptions.ratings.length > 0);
});

test('R4.3: lists follow the earlier picks', () => {
  const [sel] = listCatalogSelectors(ID, { weightComponent: { target: 'RF/RTJ KG', typeDesc: 'Lug type Valve' } });
  assert.deepEqual(sel.weightOptions.ratings.filter((r) => r > 600), [], 'Lug type Valve is modelled for Class 150 to 600 only');
  const bar = renderPrefillBar(getEngineeringCalculationDefinition(ID), { catalogSelections: { weightComponent: { target: 'RF/RTJ KG', typeDesc: 'Lug type Valve' } } });
  assert.match(bar, /data-catalog-group="weightComponent"/u);
  assert.match(bar, /<option value="Lug type Valve" selected>/u);
});

test('R4.3: a master pick fills every input with its source and matches the exact master weight', () => {
  const [sel] = listCatalogSelectors(ID, { weightComponent: { target: 'RF/RTJ KG', typeDesc: 'Blind Flange', rating: 300 } });
  const ns = sel.weightOptions.sizes[0];
  const r = resolveCatalogPrefill(ID, { target: 'RF/RTJ KG', typeDesc: 'Blind Flange', rating: '300', ns: String(ns) });
  assert.equal(r.ok, true, r.message);
  assert.deepEqual(r.values, { target: 'RF/RTJ KG', typeDesc: 'Blind Flange', rating: 300, ns });
  assert.deepEqual(unsourcedPrefillKeys(r), []);
  const out = calculateEngineering({ calculationId: ID, inputs: { ...r.values, approach: 'EXACT' } });
  assert.equal(out.ok, true, JSON.stringify(out.errors));
  assert.equal(out.outputs.weightKg, lookupEmpiricalWeight(r.values).weightKg);
});

test('R4.3: a component, rating or size the model does not cover is refused, not guessed', () => {
  assert.equal(resolveCatalogPrefill(ID, { target: 'RF/RTJ KG', typeDesc: 'Teapot', rating: 150 }).ok, false);
  assert.equal(resolveCatalogPrefill(ID, { target: 'RF/RTJ KG', typeDesc: 'Lug type Valve', rating: 2500 }).ok, false);
  assert.equal(resolveCatalogPrefill(ID, { target: 'RF/RTJ KG', typeDesc: 'Blind Flange', rating: 300, ns: '7' }).ok, false);
});
