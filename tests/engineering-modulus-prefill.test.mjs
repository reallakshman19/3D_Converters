import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  MODULUS_CALC_IDS, MODULUS_CSV_TEMPLATE, calculateEngineering, getEngineeringCalculationDefinition, listCatalogSelectors,
  listModulusGroups, lookupElasticModulus, parseModulusTable, resolveCatalogPrefill, setImportedModulusTable, unsourcedPrefillKeys,
} from '../converters/engineering-calculations/index.js';
import { applyCatalogSelectionToState } from '../tabs/engineering-console-prefill-state.js';
import { renderPrefillBar } from '../tabs/engineering-console-datasheet-bar.js';
import { MODULUS_STORAGE_KEY, handleModulusImportAction, importModulusText, removeModulusImport, restoreModulusImport } from '../tabs/engineering-console-modulus-control.js';

const REF = JSON.parse(readFileSync(new URL('./fixtures/elastic-modulus-reference-values.json', import.meta.url), 'utf8'));
const SURGE = 'VIB.SURGE.MOMENTUM';
const UG28 = 'PIPE.EXTERNAL_PRESSURE.CHECK';
const pick = (id, modulusMaterial, modulusTemperatureC) => resolveCatalogPrefill(id, { modulusMaterial, modulusTemperatureC });
const freshState = () => ({ draft: { values: {}, units: {} } });
const memoryStorage = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
const MSI_PER_GPA = 0.1450377377;
// Both columns are rounded: half of 0.1 GPa plus half of 0.01 Msi.
const BOTH_ROUNDINGS_MSI = 0.05 * MSI_PER_GPA + 0.005 + 1e-6;

// Made-up numbers. They are not from any standard and only exercise the file reader.
const MADE_UP = [
  'source,Made-up table for a test', 'temperature unit,F', 'modulus unit,Msi',
  'material,-100,70,400', '"Alloy ""X"", bar",31,30,28', 'Alloy Y,,20,18',
].join('\n');

// Two of the 124 rows disagree with themselves in the report; the app keeps the printed GPa value.
// Type 304 at 1550 F prints 17.79 Msi between 18.34 and 17.61: digits swapped, the report's own equation gives 17.97.
// Alloy 800H at 600 F prints 174.6 GPa and 25.31 Msi (174.5 GPa), 0.06 % apart.
const MISPRINTS = Object.freeze({ 'TYPE_304|1550': ['17.79', 123.9], 'ALLOY_800H|600': ['25.31', 174.6] });

test('R9.3 benchmark: every ORNL-5377 row agrees with the report\'s own psi column', () => {
  for (const key of ['CR_MO_2_25', 'TYPE_304', 'TYPE_316', 'ALLOY_800H']) {
    for (const [tF, msi] of REF[key]) {
      const got = lookupElasticModulus(key, Math.round((tF - 32) / 1.8));
      assert.ok(got.ok, `${key} ${tF} F: ${got.message}`);
      const misprint = MISPRINTS[`${key}|${tF}`];
      if (misprint) { assert.deepEqual([msi, got.modulusGPa], misprint); continue; }
      const off = Math.abs(got.modulusGPa * MSI_PER_GPA - Number(msi));
      assert.ok(off <= BOTH_ROUNDINGS_MSI, `${key} at ${tF} F: ${got.modulusGPa} GPa against printed ${msi} Msi`);
    }
  }
});

test('R9.3 benchmark: the static tables follow the report\'s own fitted equation (table 4)', () => {
  // The footnote of table 4 says deg C, but the static coefficients only reproduce tables 6 and 7 with T in deg F.
  // 0.06 GPa: half of the last printed digit of the table plus half of the last digit of X0 (0.01).
  for (const [key, [x0, a, b, c]] of Object.entries(REF.staticEquationF)) {
    for (const [tF] of REF[key]) {
      const d = tF - 75;
      const equation = x0 * (1 + a * d + b * d ** 2 + c * d ** 3);
      const got = lookupElasticModulus(key, Math.round((tF - 32) / 1.8)).modulusGPa;
      assert.ok(Math.abs(got - equation) <= 0.06, `${key} at ${tF} F: ${got} against ${equation}`);
    }
  }
});

test('R9.3 HAND: carbon steel from NIST TN 1907 eq. 2.2 worked by hand at 20 and 400 °C', () => {
  assert.equal(lookupElasticModulus('CARBON_STEEL', 20).modulusGPa, 206);
  // dT 380: (380/639)^3.768 = 0.14109, half 0.070545; 380/1650 = 0.230303, half 0.115152; 206 x exp(-0.185697) = 171.09.
  assert.ok(Math.abs(lookupElasticModulus('CARBON_STEEL', 400).modulusGPa - 171.09) < 0.01);
});

test('R9.3: straight line between printed rows, no fill outside the table, no default', () => {
  // Type 304 between 93 C (190.4) and 121 C (188.0): 190.4 - 2.4 x 7/28 = 189.8.
  assert.ok(Math.abs(lookupElasticModulus('TYPE_304', 100).modulusGPa - 189.8) < 1e-9);
  for (const [key, t] of [['TYPE_304', 20], ['TYPE_304', 872], ['CARBON_STEEL', 19], ['CARBON_STEEL', 601], ['CARBON_STEEL', -29]]) {
    const r = pick(UG28, key, t);
    assert.equal(r.ok, false);
    assert.match(r.message, /table covers/);
  }
  for (const blank of ['', ' ', undefined, 'abc']) assert.match(pick(UG28, 'TYPE_304', blank).message, /Enter the metal temperature/);
  assert.match(pick(UG28, '', 100).message, /Pick a material/);
});

test('R9.3: a pick fills one sourced field on each calc and leaves the rest blank', () => {
  assert.deepEqual([...MODULUS_CALC_IDS].sort(), [UG28, 'PIPE.THERMOWELL.STRESS', SURGE]);
  // R10.5: the thermowell stress field is in GPa, so the same pick is written in GPa.
  const tw = pick('PIPE.THERMOWELL.STRESS', 'TYPE_304', 66);
  assert.deepEqual([tw.values, tw.inputUnits], [{ elasticModulusGPa: 192.7 }, { elasticModulusGPa: 'GPa' }]);
  assert.match(tw.fieldSources.elasticModulusGPa, /ORNL-5377.*table 7, static/);
  for (const [id, key] of [[SURGE, 'youngsModulusPa'], [UG28, 'elasticModulus']]) {
    const r = pick(id, 'TYPE_304', 66);
    assert.deepEqual(r.values, { [key]: 192700 });
    assert.equal(r.inputUnits[key], 'MPa');
    assert.deepEqual(unsourcedPrefillKeys(r), []);
    assert.match(r.fieldSources[key], /ORNL-5377.*table 7, static/);
    const state = freshState();
    assert.ok(applyCatalogSelectionToState(state, getEngineeringCalculationDefinition(id), { modulusMaterial: 'TYPE_316', modulusTemperatureC: '100' }));
    assert.deepEqual(Object.keys(state.draft.values), [key]);
    assert.ok(listCatalogSelectors(id).some((s) => s.key === 'elasticModulus'));
    const run = calculateEngineering({ calculationId: id, inputs: state.draft.values, inputUnits: state.draft.units });
    assert.equal(run.ok, false);
    assert.match(JSON.stringify(run.errors), /INPUT_REQUIRED/);
  }
  assert.ok(!listCatalogSelectors('PIPE.B313.THICKNESS').some((s) => s.key === 'elasticModulus'));
});

test('R9.3: an imported table is offered next to the built-in one and names its own source', () => {
  setImportedModulusTable(parseModulusTable(MADE_UP, 'mine.csv'));
  const [builtIn, mine] = listModulusGroups();
  assert.equal(builtIn.options.length, 5);
  assert.equal(mine.label, 'Imported: Made-up table for a test');
  assert.deepEqual(mine.options.map((o) => o.label), ['Alloy "X", bar', 'Alloy Y']);
  // 21.11 C is 70 F: 30 Msi = 30e6 psi x 6.894757e-6 = 206.843 GPa.
  const r = pick(UG28, 'IMPORT|Alloy "X", bar', (70 - 32) / 1.8);
  assert.equal(r.values.elasticModulus, 206843);
  assert.match(r.fieldSources.elasticModulus, /Made-up table for a test, imported from mine\.csv/);
  assert.match(r.metadata.disclaimer, /you imported/);
  assert.equal(pick(UG28, 'IMPORT|Alloy Y', -50).ok, false, 'an empty first cell is outside that row\'s range');
  assert.ok(pick(UG28, 'IMPORT|Alloy "X", bar', -50).ok);
  setImportedModulusTable(null);
  assert.equal(listModulusGroups().length, 1);
  assert.match(pick(UG28, 'IMPORT|Alloy Y', 50).message, /not in the loaded modulus tables/);
});

test('R9.3: a file with a gap, a wrong unit or a missing header is refused with the reason', () => {
  const swap = (a, b) => parseModulusTable(MADE_UP.replace(a, b), 'x.csv');
  const cases = [
    [swap('source,Made-up table for a test', 'source,'), /"source" row is empty/],
    [swap('unit,F', 'unit,K'), /must be C or F/],
    [swap('modulus unit,Msi\n', ''), /"modulus unit" row must be/],
    [swap('unit,Msi', 'unit,ksi'), /reads as 0\.2137 GPa/],
    [swap('70,400', '400,70'), /must rise/],
    [swap('31,30,28', '31,,28'), /empty cell between/],
    [swap('31,30,28', '31,3O,28'), /"3O" is not a number/],
    [swap('Alloy Y,,20,18', 'Alloy Y,,20'), /at least two values/],
    [swap('Alloy Y,,20,18', 'Alloy, Y,20,19,18'), /more values than temperatures/],
    [swap('Alloy Y,,20,18', ',21,20,18'), /no material name/],
    [swap('Alloy Y', '"Alloy ""X"", bar"'), /listed twice/],
    [parseModulusTable('', 'x.csv'), /No "material" row/],
    [parseModulusTable(MODULUS_CSV_TEMPLATE, 'template.csv'), /"source" row is empty/],
  ];
  for (const [result, message] of cases) { assert.equal(result.ok, false); assert.match(result.message, message); }
});

test('R9.3: the import is kept in the browser, survives a reload, and a bad file leaves it in place', () => {
  const storage = memoryStorage();
  assert.equal(importModulusText(MADE_UP, 'mine.csv', storage), '2 materials imported from mine.csv.');
  setImportedModulusTable(null);
  assert.ok(restoreModulusImport(storage));
  assert.match(importModulusText('nonsense', 'bad.csv', storage), /bad\.csv was not imported/);
  assert.equal(listModulusGroups().length, 2);
  removeModulusImport(storage);
  assert.equal(storage.getItem(MODULUS_STORAGE_KEY), null);
  assert.equal(listModulusGroups().length, 1);
  storage.setItem(MODULUS_STORAGE_KEY, '{broken');
  assert.equal(restoreModulusImport(storage), null);
});

test('R9.3: the picker shows the range, escapes imported names and offers the import buttons', () => {
  const hostile = 'x<img src=x onerror=1>';
  setImportedModulusTable(parseModulusTable(MADE_UP.replace('Alloy Y', hostile).replace('Made-up table for a test', hostile), 'mine.csv'));
  const state = { ...freshState(), modulusImportStatus: hostile, catalogSelections: { elasticModulus: { modulusMaterial: 'TYPE_304', modulusTemperatureC: '66' } } };
  const html = renderPrefillBar(getEngineeringCalculationDefinition(UG28), state);
  setImportedModulusTable(null);
  assert.match(html, /Type 304 stainless: table covers 24 to 871 °C/);
  assert.match(html, /data-catalog-param="modulusTemperatureC"[^>]*value="66"/);
  for (const action of ['import-modulus-table', 'download-modulus-template', 'remove-modulus-table']) assert.ok(html.includes(`data-action="${action}"`), action);
  assert.ok(!html.includes('<img'));
  assert.equal(handleModulusImportAction('calculate', { state, render: () => {} }), false);
});
