import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  FLUID_CALC_IDS, UNIVERSAL_GAS_CONSTANT, calculateEngineering, getEngineeringCalculationDefinition,
  listCatalogSelectors, listGases, listLiquids, lookupGas, lookupLiquid, resolveCatalogPrefill, unsourcedPrefillKeys,
} from '../converters/engineering-calculations/index.js';
import { EI_GAS_THERMODYNAMIC_ROWS, EI_GAS_VISCOSITY_ROWS } from '../converters/vibration/masters/ei-aviff-appendix-b-data.js';
import { applyCatalogSelectionToState, markFieldUserEntered } from '../tabs/engineering-console-prefill-state.js';
import { createVibrationIntegrityInputTable, updateVibrationIntegrityInputCell } from '../tabs/vibration-integrity-input-model.js';
import { resolveVibrationIntegrityFluidFill, vibrationIntegrityFluidFillSource } from '../tabs/vibration-integrity-fluid-fill.js';
import { renderPrefillBar } from '../tabs/engineering-console-datasheet-bar.js';

const REF = JSON.parse(readFileSync(new URL('./fixtures/fluid-reference-values.json', import.meta.url), 'utf8'));
const FIT = 'VIB.FIV.FLOW_TURBULENCE';
const SURGE = 'VIB.SURGE.MOMENTUM';
const SLUG = 'VIB.SLUG.TIME_HISTORY';
const RELIEF_GAS = 'RELIEF.GAS.REACTION_FORCE';
const RELIEF_LIQUID = 'RELIEF.LIQUID.REACTION_FORCE';
const liquid = (fluidKey, temperatureC) => ({ phase: 'LIQUID', fluidKey, temperatureC });
const gas = (fluidKey, temperatureC) => ({ phase: 'GAS', fluidKey, temperatureC });

// One unit of the last stored digit: the reference and the table are each rounded to `digits` significant
// figures (half a unit apiece), and the temperatures sit on table points, so nothing else enters.
const lastDigit = (value, digits) => 10 ** (Math.floor(Math.log10(Math.abs(value))) + 1 - digits);
const within = (actual, expected, tolerance, what) => assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual} against ${expected} ± ${tolerance}`);
const freshState = () => ({ draft: { values: {}, units: {} } });

test('R9.2 benchmark: water and steam match an independent IAPWS-95 implementation to its stored digits', () => {
  for (const r of REF.waterLiquid) {
    const got = lookupLiquid('WATER', r.temperatureC);
    within(got.densityKgM3, r.densityKgM3, lastDigit(r.densityKgM3, 6), `water density at ${r.temperatureC}`);
    within(got.speedOfSoundMS, r.speedOfSoundMS, lastDigit(r.speedOfSoundMS, 6), `water sound speed at ${r.temperatureC}`);
    within(got.viscosityPaS, r.viscosityPaS, lastDigit(r.viscosityPaS, 5), `water viscosity at ${r.temperatureC}`);
  }
  for (const r of REF.steam) {
    const got = lookupGas('STEAM', r.temperatureC);
    within(got.k, r.k, lastDigit(r.k, 5), `steam k at ${r.temperatureC}`);
    within(got.viscosityPaS, r.viscosityPaS, lastDigit(r.viscosityPaS, 5), `steam viscosity at ${r.temperatureC}`);
  }
});

test('R9.2 cross-check: every liquid density is within 1 % of Perry\'s Handbook over its table range', () => {
  const covered = new Set(REF.perryLiquidDensity.map((p) => p.fluid));
  assert.deepEqual(listLiquids().map((l) => l.key).filter((key) => !covered.has(key)), ['WATER']);
  for (const p of REF.perryLiquidDensity) {
    const row = listLiquids().find((l) => l.key === p.fluid);
    const top = Math.min(row.tMaxC, 0.85 * p.C3 - 273.15);
    for (let t = row.tMinC; t <= top; t += 5) {
      const perry = (p.C1 / p.C2 ** (1 + (1 - (t + 273.15) / p.C3) ** p.C4)) * p.molarMass / 1000;
      within(lookupLiquid(p.fluid, t).densityKgM3, perry, 0.01 * perry, `${p.fluid} at ${t} °C`);
    }
  }
});

test('R9.2 cross-check: VDI Heat Atlas densities agree within 1 %, except four fluids where VDI and Perry differ', () => {
  // VDI and Perry disagree with each other by 1 to 3 % for these; the table follows Perry (test above).
  const sourcesDisagree = ['N_DECANE', 'ETHYLBENZENE', 'O_XYLENE', 'M_XYLENE'];
  for (const r of REF.vdiLiquidDensity) {
    const band = sourcesDisagree.includes(r.fluid) ? 0.03 : 0.01;
    within(lookupLiquid(r.fluid, r.temperatureC).densityKgM3, r.densityKgM3, band * r.densityKgM3, `${r.fluid} at ${r.temperatureC} °C`);
  }
});

test('R9.2 cross-check: cp/cv at 25 °C is the CRC ideal-gas value or up to 1.5 % above it (real gas at 1 atm)', () => {
  for (const [key, cp] of Object.entries(REF.crcIdealGasCp)) {
    const ideal = (c) => c / (c - UNIVERSAL_GAS_CONSTANT.valueJPerKmolK / 1000);
    const { k } = lookupGas(key, 25);
    assert.ok(k >= ideal(cp + 0.05) && k <= ideal(cp - 0.05) * 1.015, `${key}: ${k} against ${ideal(cp)}`);
  }
});

test('R9.2 cross-check: molecular weight, k and gas viscosity agree with EI AVIFF Appendix B', () => {
  const keyOf = { STEAM_WATER_VAPOR: 'STEAM', METHANE_SG_0_55: 'METHANE' };
  const known = new Set(listGases().map((g) => g.key));
  const inTable = (row) => known.has(keyOf[row.gasKey] ?? row.gasKey);
  for (const r of EI_GAS_THERMODYNAMIC_ROWS.filter(inTable)) {
    const got = lookupGas(keyOf[r.gasKey] ?? r.gasKey, r.gasKey === 'STEAM_WATER_VAPOR' ? 110 : r.referenceTemperatureC);
    within(got.molecularWeight, r.molecularWeightKgPerKmol, r.gasKey === 'HYDROGEN' ? 0.0005 : 0.011, `${r.gasKey} MW`);
    within(got.k, r.gamma, 0.011, `${r.gasKey} k`);
  }
  // EI's own rows run low above 50 °C (up to 10 % for helium at 450 °C), so only 0 and 50 °C are compared.
  for (const r of EI_GAS_VISCOSITY_ROWS.filter(inTable)) {
    for (const p of r.points.filter((x) => x.temperatureC === 0 || x.temperatureC === 50)) {
      within(lookupGas(keyOf[r.gasKey] ?? r.gasKey, p.temperatureC).viscosityPaS, p.dynamicViscosityPaS, 0.02 * p.dynamicViscosityPaS, `${r.gasKey} at ${p.temperatureC} °C`);
    }
  }
});

test('R9.2: a blank fluid, a blank temperature or a temperature outside the table is refused, never extrapolated', () => {
  assert.equal(lookupLiquid('', 20).code, 'FLUID_REQUIRED');
  assert.equal(lookupLiquid('CRUDE', 20).code, 'FLUID_REQUIRED');
  for (const blank of ['', ' ', null, undefined, 'warm']) assert.equal(lookupLiquid('WATER', blank).code, 'FLUID_TEMPERATURE_REQUIRED');
  for (const row of listLiquids()) {
    assert.equal(lookupLiquid(row.key, row.tMinC).ok && lookupLiquid(row.key, row.tMaxC).ok, true, row.key);
    assert.equal(lookupLiquid(row.key, row.tMinC - 0.1).code, 'FLUID_TEMPERATURE_OUT_OF_TABLE', row.key);
    assert.equal(lookupLiquid(row.key, row.tMaxC + 0.1).code, 'FLUID_TEMPERATURE_OUT_OF_TABLE', row.key);
  }
  for (const row of listGases()) assert.equal(lookupGas(row.key, row.tMaxC + 0.1).ok, false, row.key);
});

test('R9.2: the withheld liquid viscosities and the gases with no correlation return null, not a number', () => {
  for (const key of ['N_PENTANE', 'ISOPENTANE', 'PROPYLENE']) assert.equal(lookupLiquid(key, 0).viscosityPaS, null, key);
  const refused = resolveCatalogPrefill(FIT, gas('SULFUR_DIOXIDE', 25));
  assert.equal(refused.ok, false);
  assert.match(refused.message, /no viscosity correlation/u);
});

test('R9.2: each calc offers the fluid picker and fills only its fluid properties, each with a named source', () => {
  const cases = [
    [FIT, liquid('WATER', 20), ['density']],
    [FIT, gas('METHANE', 20), ['gasDynamicViscosity']],
    [SURGE, liquid('WATER', 20), ['bulkModulusPa', 'densityKgM3']],
    [SURGE, gas('METHANE', 20), ['gamma', 'gasConstantJPerKmolK', 'molecularWeightKgPerKmol']],
    [SLUG, liquid('N_HEXANE', 40), ['densityKgM3', 'slugDensityKgM3']],
    [RELIEF_GAS, gas('NITROGEN', 25), ['molecularWeight', 'specificHeatRatio']],
    [RELIEF_LIQUID, liquid('TOLUENE', 60), ['density']],
    ['VIB.DEADLEG.PULSATION', gas('METHANE', 20), ['dynamicViscosityPaS']],
    ['PIPE.THERMOWELL.STRESS', liquid('WATER', 20), ['fluidDensityKgM3', 'fluidViscosityPaS']],
    ['PIPE.THERMOWELL.STRESS', gas('METHANE', 20), ['fluidViscosityPaS']],
  ];
  assert.deepEqual([...new Set(cases.map((c) => c[0]))].sort(), [...FLUID_CALC_IDS].sort());
  for (const [id, pick, keys] of cases) {
    const inputKeys = getEngineeringCalculationDefinition(id).inputs.map((f) => f.key);
    assert.ok(listCatalogSelectors(id).some((sel) => sel.key === 'fluid'), id);
    const r = resolveCatalogPrefill(id, pick);
    assert.equal(r.ok, true, r.message);
    assert.deepEqual(Object.keys(r.values).sort(), keys, id);
    assert.ok(keys.every((key) => inputKeys.includes(key)), id);
    assert.deepEqual(unsourcedPrefillKeys(r), [], id);
    for (const key of keys) assert.match(r.fieldSources[key], /CoolProp 8\.1\.0|CODATA 2018/u, `${id} ${key}`);
  }
  assert.equal(resolveCatalogPrefill(RELIEF_LIQUID, gas('NITROGEN', 25)).ok, false);
});

test('R9.2: surge bulk modulus is density x sound speed squared, in MPa, and says it is isentropic', () => {
  const r = resolveCatalogPrefill(SURGE, liquid('WATER', 20));
  assert.equal(r.inputUnits.bulkModulusPa, 'MPa');
  within(r.values.bulkModulusPa, 998.207 * 1482.35 ** 2 / 1e6, 0.1, 'water K at 20 °C');
  assert.match(r.fieldSources.bulkModulusPa, /Isentropic bulk modulus/u);
});

test('R9.2: a gas pick clears the last liquid pick, keeps typed values, and leaves temperature fields alone', () => {
  const definition = getEngineeringCalculationDefinition(SURGE);
  const state = freshState();
  applyCatalogSelectionToState(state, definition, liquid('WATER', 20));
  assert.equal(state.draft.values.densityKgM3, '998.21');
  state.draft.values.bulkModulusPa = '1500';
  markFieldUserEntered(state.draft, 'bulkModulusPa');
  applyCatalogSelectionToState(state, definition, gas('METHANE', 20));
  assert.equal(state.draft.values.densityKgM3, '');
  assert.equal(state.draft.values.bulkModulusPa, '1500');
  assert.equal(state.draft.values.upstreamTemperatureK, undefined);
  assert.equal(state.draft.values.gasConstantJPerKmolK, '8314.462618');
});

const operatingTable = (phase) => createVibrationIntegrityInputTable('operating', [['L-1', 'NORMAL', 'Normal', phase, '12', 'kg/s',
  '1.1', 'lb/ft3', '26', 'bara', 'absolute', '20', 'C', '0.01', 'cP', '', '', 'HMB', 'R3', 'REC-1']]);

test('R9.2: the FIT workspace writes a liquid pick to the case density and a gas pick to its viscosity only', () => {
  const wet = resolveVibrationIntegrityFluidFill(operatingTable('LIQUID'), 0, liquid('WATER', 20));
  assert.equal(wet.ok, true, wet.message);
  assert.deepEqual(wet.table.rows[0].slice(6, 8), ['998.21', 'kg/m3']);
  assert.deepEqual(wet.table.rows[0].slice(11, 15), ['20', 'C', '0.01', 'cP'], 'case temperature and viscosity untouched');
  const dry = resolveVibrationIntegrityFluidFill(operatingTable('GAS'), 0, gas('NITROGEN', 0));
  assert.equal(dry.table.rows[0][14], 'Pa*s');
  within(Number(dry.table.rows[0][13]), 1.66e-5, 0.005e-5, 'nitrogen at 0 °C against EI Appendix B, printed to 3 figures');
  assert.deepEqual(dry.table.rows[0].slice(6, 8), ['1.1', 'lb/ft3'], 'gas density stays the user\'s');
});

test('R9.2: the FIT workspace refuses a pick that does not match the case phase', () => {
  const refused = (phase, pick) => resolveVibrationIntegrityFluidFill(operatingTable(phase), 0, pick);
  assert.match(refused('GAS', liquid('WATER', 20)).message, /case is GAS/u);
  assert.match(refused('MULTIPHASE', liquid('WATER', 20)).message, /mixture/u);
  assert.match(refused('', liquid('WATER', 20)).message, /Set the case phase/u);
  assert.match(resolveVibrationIntegrityFluidFill(operatingTable('GAS'), -1, gas('AIR', 20)).message, /operating case/u);
});

test('R9.2: the FIT workspace drops the named source once the user types over the value', () => {
  const fill = resolveVibrationIntegrityFluidFill(operatingTable('LIQUID'), 0, liquid('WATER', 20));
  const rowId = fill.table.rowIds[0];
  const state = { tables: { operating: fill.table }, fluidFill: { sources: { [`${rowId}|density`]: fill } } };
  assert.match(vibrationIntegrityFluidFillSource(state, rowId, 'density'), /CoolProp 8\.1\.0, Water/u);
  state.tables.operating = updateVibrationIntegrityInputCell(fill.table, 0, 6, '990');
  assert.equal(vibrationIntegrityFluidFillSource(state, rowId, 'density'), null);
});

test('R9.2 HAND: a picked nitrogen relief runs to the hand F1, and a blank property still returns INPUT_REQUIRED', () => {
  const record = JSON.parse(readFileSync(new URL('../ValidationRecords/EngineeringCalculations/RELIEF.GAS.REACTION_FORCE/GAS_FLOW_REV_A.project.json', import.meta.url), 'utf8'));
  const { specificHeatRatio, molecularWeight, ...typed } = record.request.inputs;
  assert.ok(specificHeatRatio && molecularWeight);
  const blank = calculateEngineering({ calculationId: RELIEF_GAS, inputs: typed, inputUnits: record.request.inputUnits });
  assert.equal(blank.ok, false);
  assert.match(JSON.stringify(blank.errors), /INPUT_REQUIRED/u);
  const pick = resolveCatalogPrefill(RELIEF_GAS, gas('NITROGEN', 17.4));
  const run = calculateEngineering({ calculationId: RELIEF_GAS, inputs: { ...typed, ...pick.values }, inputUnits: { ...record.request.inputUnits, ...pick.inputUnits } });
  assert.equal(run.ok, true, JSON.stringify(run.errors));
  // API 520 Part II open discharge, exit pressure at atmosphere: F = W/366 sqrt(k T / ((k + 1) M)), by hand
  // with the picked k and M. This checks that the pick reaches the calc; k and M are checked above.
  const { massFlowRate: w, reliefTemperature: t } = typed;
  const { specificHeatRatio: k, molecularWeight: m } = pick.values;
  const hand = (w / 366) * Math.sqrt((k * t) / ((k + 1) * m));
  within(run.outputs.momentumForce / 4.4482216152605, hand, 1e-6 * hand, 'F1, lbf');
});

test('R9.2: the bar lists liquids and gases with the table range, and the temperature box starts empty', () => {
  const definition = getEngineeringCalculationDefinition(SURGE);
  const html = renderPrefillBar(definition, {});
  assert.match(html, /<optgroup label="Liquids">/u);
  assert.match(html, /<optgroup label="Gases">/u);
  assert.match(html, /data-catalog-param="temperatureC"[^>]*value=""/u);
  const picked = renderPrefillBar(definition, { catalogSelections: { fluid: gas('METHANE', '20') } });
  assert.match(picked, /value="GAS\|METHANE" selected/u);
  assert.match(picked, /table covers/u);
  assert.doesNotMatch(renderPrefillBar(getEngineeringCalculationDefinition(RELIEF_GAS), {}), /<optgroup label="Liquids">/u);
});

test('R9.2 cross-check: NIST WebBook gas viscosity within 1 %, water within 0.1 %, molecular weight to 0.001', () => {
  for (const r of REF.nistGasViscosity) within(lookupGas(r.fluid, r.temperatureC).viscosityPaS, r.viscosityPaS, 0.01 * r.viscosityPaS, `${r.fluid} viscosity at ${r.temperatureC}`);
  for (const r of REF.nistWaterLiquid) {
    const got = lookupLiquid('WATER', r.temperatureC);
    for (const key of ['densityKgM3', 'speedOfSoundMS', 'viscosityPaS']) within(got[key], r[key], 0.001 * r[key], `water ${key} at ${r.temperatureC}`);
  }
  for (const r of REF.nistMolecularWeight) within(lookupGas(r.fluid, 150).molecularWeight, r.molecularWeight, 0.001, `${r.fluid} molecular weight`);
});
