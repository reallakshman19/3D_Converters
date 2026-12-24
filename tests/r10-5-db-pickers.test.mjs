// R10.5: database pickers on the deadleg and thermowell stress pages. Values come from the
// sourced pipe master, fluid table and elastic modulus table; nothing is filled without a source.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getEngineeringCalculationDefinition, listCatalogSelectors, resolveCatalogPrefill } from '../converters/engineering-calculations/index.js';
import { renderPrefillBar } from '../tabs/engineering-console-datasheet-bar.js';

const DL = 'VIB.DEADLEG.PULSATION';
const TW = 'PIPE.THERMOWELL.STRESS';

test('deadleg offers main line, sidebranch and gas pickers; thermowell stress offers fluid and modulus', () => {
  assert.deepEqual(listCatalogSelectors(DL).map((s) => s.key), ['headerPipe', 'branchPipe', 'fluid']);
  assert.deepEqual(listCatalogSelectors(TW).map((s) => s.key), ['fluid', 'elasticModulus']);
  for (const id of [DL, TW]) {
    const html = renderPrefillBar(getEngineeringCalculationDefinition(id), { draft: { values: {}, units: {} } });
    for (const s of listCatalogSelectors(id)) assert.ok(html.includes(`data-catalog-group="${s.key}"`), `${id} ${s.key}`);
  }
});

test('deadleg bores are OD minus twice the nominal wall from the pipe master', () => {
  const main = resolveCatalogPrefill(DL, { role: 'header', nps: '8', schedule: '40' });
  assert.equal(main.ok, true);
  assert.deepEqual(main.values, { mainInsideDiameterMm: 202.72 });
  assert.match(main.fieldSources.mainInsideDiameterMm, /NPS 8 Sch 40.*bore = OD - 2 x nominal wall/);
  const branch = resolveCatalogPrefill(DL, { role: 'branch', nps: '2', schedule: '80' });
  assert.deepEqual(branch.values, { branchInsideDiameterMm: 49.25 });
  assert.equal(resolveCatalogPrefill(DL, { role: 'header', nps: '8', schedule: 'NOPE' }).ok, false);
});

test('deadleg takes only gas viscosity from the fluid table', () => {
  const gas = resolveCatalogPrefill(DL, { fluidKey: 'AIR', phase: 'GAS', temperatureC: 20 });
  assert.deepEqual(Object.keys(gas.values), ['dynamicViscosityPaS']);
  assert.ok(Math.abs(gas.values.dynamicViscosityPaS - 1.8206e-5) < 1e-9);
  assert.match(gas.metadata.disclaimer, /Gas density needs your line pressure/);
  assert.equal(resolveCatalogPrefill(DL, { fluidKey: 'WATER', phase: 'LIQUID', temperatureC: 20 }).ok, false);
});

test('thermowell stress fills liquid density and viscosity, gas viscosity only, and modulus in GPa', () => {
  const liq = resolveCatalogPrefill(TW, { fluidKey: 'WATER', phase: 'LIQUID', temperatureC: 20 });
  assert.deepEqual(liq.values, { fluidDensityKgM3: 998.21, fluidViscosityPaS: 0.0010016 });
  const gas = resolveCatalogPrefill(TW, { fluidKey: 'AIR', phase: 'GAS', temperatureC: 20 });
  assert.deepEqual(Object.keys(gas.values), ['fluidViscosityPaS']);
  const e = resolveCatalogPrefill(TW, { modulusMaterial: 'TYPE_304', modulusTemperatureC: '200' });
  assert.deepEqual([e.values, e.inputUnits], [{ elasticModulusGPa: 181.156 }, { elasticModulusGPa: 'GPa' }]);
  assert.match(e.fieldSources.elasticModulusGPa, /ORNL-5377/);
  // The surge picker still writes MPa into its Pa field, as before.
  assert.deepEqual(resolveCatalogPrefill('VIB.SURGE.MOMENTUM', { modulusMaterial: 'TYPE_304', modulusTemperatureC: '200' }).values, { youngsModulusPa: 181156 });
});

test('docs mirrors match', () => {
  for (const f of ['fluid-prefill.js', 'modulus-prefill.js', 'prefill-presets.js']) {
    const p = 'converters/engineering-calculations/catalog/' + f;
    assert.deepEqual(readFileSync(new URL('../docs/' + p, import.meta.url)), readFileSync(new URL('../' + p, import.meta.url)), p);
  }
});
