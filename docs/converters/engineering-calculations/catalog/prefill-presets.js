import { listPipeSizes, listB313Materials, lookupPipeDimensions, resolveB313UiPrefill, UG28_MATERIAL_PRESETS, lookupUg28MaterialPreset } from './pipe-catalog.js';
import { B313_PREFILL_CALC_IDS, listB313PrefillSelectors, resolveB313Prefill } from './b313-prefill.js';
import {
  API_526_ORIFICES,
  API_526_ORIFICE_SOURCE,
  GRE_FLANGE_PRESETS,
  NC3658_JOINT_PRESETS,
  listUg44Options,
  lookupApi526Orifice,
  lookupUg44Flange,
  lookupGrePreset,
  lookupNc3658Preset,
} from './flange-relief-catalog.js';
import { getStarterSeedForDefinition } from './starter-seeds.js';
import { flangeBoltingSelector } from './flange-bolting.js';
import { MILL_TOLERANCE_SOURCE, addFieldSources } from './basis-prefill.js';

const UNRECORDED = 'source not recorded in the repository; check against your process data';

const EQUIP_LAYOUT_PRESETS = Object.freeze({
  'EQUIP.API610.NOZZLE_LOADS': Object.freeze([
    { id: 'HORIZ_Y_X', label: 'Horizontal Pump (Vertical Y, Shaft X)', values: { modelVerticalAxis: 'Y', pumpArrangement: 'HORIZONTAL', shaftAxis: 'X', allowableMultiplier: 1.0 } },
    { id: 'HORIZ_Z_X', label: 'Horizontal Pump (Vertical Z, Shaft X)', values: { modelVerticalAxis: 'Z', pumpArrangement: 'HORIZONTAL', shaftAxis: 'X', allowableMultiplier: 1.0 } },
    { id: 'VERT_INLINE_Z', label: 'Vertical In-Line Pump (Vertical Z)', values: { modelVerticalAxis: 'Z', pumpArrangement: 'VERTICAL_INLINE', allowableMultiplier: 1.0 }, clearKeys: ['shaftAxis'] },
  ]),
  'EQUIP.API617.LOAD_CHECK': Object.freeze([
    { id: 'COMP_324', label: 'API 617 Centrifugal Compressor (3.24× limit, Y-vert +X)', values: { modelVerticalAxis: 'Y', equipmentCenterlineAxis: '+X', allowableMultiplier: 3.24 } },
    { id: 'COMP_100', label: 'API 617 Strict 1.0× Limit (Y-vert +X)', values: { modelVerticalAxis: 'Y', equipmentCenterlineAxis: '+X', allowableMultiplier: 1.0 } },
  ]),
  'EQUIP.NEMA_SM23.LOAD_CHECK': Object.freeze([
    { id: 'NEMA_215', label: 'NEMA SM 23 Steam Turbine (21.5× factor, Y-vert +Z)', values: { modelVerticalAxis: 'Y', equipmentCenterlineAxis: '+Z', allowableIncreaseFactor: 21.5 } },
    { id: 'NEMA_100', label: 'NEMA SM 23 Base 1.0× Factor (Y-vert +X)', values: { modelVerticalAxis: 'Y', equipmentCenterlineAxis: '+X', allowableIncreaseFactor: 1.0 } },
  ]),
});

function branchSelectors() {
  const sizes = listPipeSizes().filter((s) => Number(s.nps) >= 0.5 && Number(s.nps) <= 36);
  const mats = listB313Materials();
  return [
    { key: 'headerPipe', label: 'Header Pipe (B36.10M / B36.19M)', fields: ['headerOutsideDiameter', 'headerNominalThickness'], sizes },
    { key: 'branchPipe', label: 'Branch Pipe (B36.10M / B36.19M)', fields: ['branchOutsideDiameter', 'branchNominalThickness'], sizes },
    { key: 'b313Material', label: 'B31.3 Material & Temp (S, E, W, Y)', materials: mats },
  ];
}

// R10.5: deadleg main line and sidebranch bores from B36.10M / B36.19M (bore = OD - 2t).
function deadlegSelectors() {
  const sizes = listPipeSizes();
  return [
    { key: 'headerPipe', label: 'Main line pipe size (B36.10M / B36.19M); fills the main line bore', fields: ['mainInsideDiameterMm'], sizes },
    { key: 'branchPipe', label: 'Sidebranch pipe size (B36.10M / B36.19M); fills the sidebranch bore', fields: ['branchInsideDiameterMm'], sizes },
  ];
}

function resolveDeadlegBorePrefill({ role, nps, schedule }) {
  const dim = nps && schedule ? lookupPipeDimensions(nps, schedule) : null;
  if (!dim) return { ok: false, message: `Pipe NPS ${nps} Sch ${schedule} not found in B36.10M/B36.19M table.` };
  const key = role === 'branch' ? 'branchInsideDiameterMm' : 'mainInsideDiameterMm';
  const bore = Number((dim.outsideDiameterMm - 2 * dim.nominalWallMm).toFixed(2));
  const values = { [key]: bore };
  return { ok: true, values, inputUnits: { [key]: 'mm' }, fieldSources: sourcesFor(values, `${pipeSource(dim)}; bore = OD - 2 x nominal wall`), metadata: { source: `${dim.dimensionStandard} NPS ${dim.nps} ${dim.schedule}: bore ${bore} mm (OD ${dim.outsideDiameterMm} mm, t ${dim.nominalWallMm} mm)`, disclaimer: 'Nominal wall; a lined or corroded line has a different bore.' } };
}

function externalPressureSelectors() {
  const sizes = listPipeSizes().filter((s) => Number(s.nps) >= 0.5 && Number(s.nps) <= 48);
  return [
    { key: 'shellPipe', label: 'Cylinder / Pipe Size (B36.10M / B36.19M)', sizes },
    { key: 'ug28Material', label: 'UG-28 / Annex 3-D Material Preset', options: UG28_MATERIAL_PRESETS },
  ];
}

function reliefGasSelectors() {
  const tailSizes = listPipeSizes().filter((s) => Number(s.nps) >= 1 && Number(s.nps) <= 24);
  return [
    { key: 'orifice', label: 'API 526 Valve Orifice (Flow Area)', options: API_526_ORIFICES },
    { key: 'tailpipe', label: 'Discharge Tailpipe Size (Exit Area)', sizes: tailSizes },
  ];
}

function reliefLiquidSelectors() {
  return [
    { key: 'orifice', label: 'API 526 Valve Orifice (Selected Area)', options: API_526_ORIFICES },
  ];
}

function flangeSelectors(id) {
  if (id === 'FLANGE.RATED_LOAD.UG44B') return [{ key: 'ug44Flange', label: 'B16.5 / Rev.3 Flange Class & NPS', options: listUg44Options() }];
  if (id === 'FLANGE.GRE.CHECK') return [{ key: 'greFlange', label: 'GRE Flange Size Preset (DN / G)', options: GRE_FLANGE_PRESETS }];
  return [flangeBoltingSelector(), { key: 'nc3658Joint', label: 'ASME B16.5 Joint & B7 Bolting Preset', options: NC3658_JOINT_PRESETS }];
}

export function listCatalogSelectors(calculationId) {
  if (calculationId === 'PIPE.BRANCH.REINFORCEMENT') return branchSelectors();
  if (calculationId === 'PIPE.EXTERNAL_PRESSURE.CHECK') return externalPressureSelectors();
  if (B313_PREFILL_CALC_IDS.includes(calculationId)) return listB313PrefillSelectors(calculationId);
  if (calculationId === 'RELIEF.GAS.REACTION_FORCE') return reliefGasSelectors();
  if (calculationId === 'RELIEF.LIQUID.REACTION_FORCE') return reliefLiquidSelectors();
  if (calculationId.startsWith('FLANGE.')) return flangeSelectors(calculationId);
  if (calculationId === 'VIB.SURGE.MOMENTUM') return [{ key: 'shellPipe', label: 'Pipe Size (B36.10M / B36.19M); also fills the Sch 40 wall of that size', sizes: listPipeSizes() }];
  if (calculationId === 'VIB.FIV.FLOW_TURBULENCE') return [{ key: 'shellPipe', label: 'Pipe Size (B36.10M / B36.19M)', sizes: listPipeSizes() }];
  if (calculationId === 'HAZARD.BLAST.SCREENING') return [{ key: 'shellPipe', label: 'Pipe size (B36.10M / B36.19M); fills the outside diameter', sizes: listPipeSizes() }];
  if (calculationId === 'VIB.DEADLEG.PULSATION') return deadlegSelectors();
  if (calculationId === 'VIB.SLUG.TIME_HISTORY') return [{ key: 'shellPipe', label: 'Base pipe size (B36.10M / B36.19M); fills OD, wall and bore', sizes: listPipeSizes() }];
  if (EQUIP_LAYOUT_PRESETS[calculationId]) return [{ key: 'equipLayout', label: 'Equipment Axis & Factor Preset', options: EQUIP_LAYOUT_PRESETS[calculationId] }];
  return [];
}

// Pipe sizes come from the project pipe master (B36.10M / B36.19M sizes as tabulated there), so say so.
const pipeSource = (dim) => `${dim.dimensionStandard} size, NPS ${dim.nps} Sch ${dim.schedule}, from the project pipe master ${dim.source ?? ''}`.trim();
const sourcesFor = (values, source) => addFieldSources({}, Object.keys(values), source);

function resolveBranchPrefill({ role = 'header', nps, schedule, materialId, temperatureC, manufacturingRoute = 'SEAMLESS' }) {
  const values = {};
  const fieldSources = {};
  const inputUnits = {};
  const clearKeys = [];
  const activeModes = {};
  const notes = [];
  if (nps && schedule) {
    const dim = lookupPipeDimensions(nps, schedule);
    if (!dim) return { ok: false, message: `Pipe NPS ${nps} Sch ${schedule} not found in B36.10M/B36.19M table.` };
    const p = role === 'branch' ? 'branch' : 'header';
    values[`${p}OutsideDiameter`] = dim.outsideDiameterMm;
    values[`${p}NominalThickness`] = dim.nominalWallMm;
    values[`${p}MillTolerancePercent`] = 12.5;
    inputUnits[`${p}OutsideDiameter`] = 'mm';
    inputUnits[`${p}NominalThickness`] = 'mm';
    fieldSources[`${p}MillTolerancePercent`] = MILL_TOLERANCE_SOURCE;
    addFieldSources(fieldSources, [`${p}OutsideDiameter`, `${p}NominalThickness`], pipeSource(dim));
    clearKeys.push(`${p}MillToleranceThickness`);
    activeModes.tolBasis = 'PERCENT';
    notes.push(`${dim.dimensionStandard} NPS ${dim.nps} ${dim.schedule} (OD ${dim.outsideDiameterMm} mm, t ${dim.nominalWallMm} mm)`);
  }
  if (materialId && temperatureC !== undefined && temperatureC !== '') {
    const mat = resolveB313UiPrefill(materialId, temperatureC, manufacturingRoute);
    if (!mat.ok) return mat;
    const targets = role === 'both' ? ['header', 'branch'] : [role === 'branch' ? 'branch' : 'header'];
    for (const p of targets) {
      values[`${p}AllowableStress`] = mat.allowableStressMPa;
      values[`${p}QualityFactor`] = mat.qualityFactorE;
      values[`${p}WeldStrengthFactor`] = mat.weldStrengthFactorW;
      values[`${p}CoefficientY`] = mat.coefficientY;
      inputUnits[`${p}AllowableStress`] = 'MPa';
    }
    if (role !== 'branch') {
      values.padAllowableStress = mat.allowableStressMPa;
      inputUnits.padAllowableStress = 'MPa';
    }
    addFieldSources(fieldSources, Object.keys(values), `ASME B31.3 Table A-1 and 302.3, ${mat.specGrade} (${mat.manufacturingRoute}) at ${mat.temperatureC} °C`);
    notes.push(`${mat.specGrade} (${mat.manufacturingRoute}) @ ${mat.temperatureC}°C (S=${mat.allowableStressMPa} MPa, E=${mat.qualityFactorE})`);
  }
  return { ok: true, values, inputUnits, clearKeys, activeModes, fieldSources, metadata: { source: notes.join(' · ') || 'Pipe catalog', disclaimer: 'UI convenience lookup only.' } };
}

function resolveExternalPressurePrefill({ nps, schedule, presetId }) {
  const values = {};
  const fieldSources = {};
  const inputUnits = {};
  const clearKeys = [];
  const activeModes = {};
  const notes = [];
  if (nps && schedule) {
    const dim = lookupPipeDimensions(nps, schedule);
    if (!dim) return { ok: false, message: `Pipe NPS ${nps} Sch ${schedule} not found.` };
    values.outsideDiameter = dim.outsideDiameterMm;
    values.nominalThickness = dim.nominalWallMm;
    values.millTolerancePercent = 12.5;
    inputUnits.outsideDiameter = 'mm';
    inputUnits.nominalThickness = 'mm';
    fieldSources.millTolerancePercent = MILL_TOLERANCE_SOURCE;
    addFieldSources(fieldSources, ['outsideDiameter', 'nominalThickness'], pipeSource(dim));
    clearKeys.push('millToleranceThickness');
    activeModes.tolBasis = 'PERCENT';
    notes.push(`${dim.dimensionStandard} NPS ${dim.nps} ${dim.schedule}`);
  }
  if (presetId) {
    const mat = lookupUg28MaterialPreset(presetId);
    if (!mat) return { ok: false, message: `Unknown UG-28 material preset: ${presetId}` };
    Object.assign(values, {
      factorBMethod: 'DIV2_ANNEX_3D_TANGENT_MODULUS',
      materialClass: mat.materialClass,
      elasticModulus: mat.elasticModulus,
      allowableStress: mat.allowableStress,
      yieldStress: mat.yieldStress,
      tensileStrength: mat.tensileStrength,
    });
    clearKeys.push('factorB');
    Object.assign(inputUnits, { elasticModulus: 'MPa', allowableStress: 'MPa', yieldStress: 'MPa', tensileStrength: 'MPa' });
    addFieldSources(fieldSources, ['factorBMethod', 'materialClass', 'elasticModulus', 'allowableStress', 'yieldStress', 'tensileStrength'], `${mat.label}: ${mat.source ?? UNRECORDED}`);
    notes.push(mat.label);
  }
  return { ok: true, values, inputUnits, clearKeys, activeModes, fieldSources, metadata: { source: notes.join(' · ') || 'UG-28 catalog', disclaimer: 'UI convenience lookup only.' } };
}

function resolveReliefPrefill(id, { orificeLetter, nps, schedule }) {
  const values = {};
  const fieldSources = {};
  const inputUnits = {};
  const notes = [];
  if (orificeLetter) {
    const orf = lookupApi526Orifice(orificeLetter);
    if (!orf) return { ok: false, message: `Unknown API 526 orifice ${orificeLetter}` };
    const areaKey = id === 'RELIEF.GAS.REACTION_FORCE' ? 'closedSystemFlowArea' : 'selectedOrificeArea';
    values[areaKey] = orf.areaIn2;
    inputUnits[areaKey] = 'in2';
    fieldSources[areaKey] = `API 526 effective orifice area, letter ${orf.letter} (${API_526_ORIFICE_SOURCE.document}; ${API_526_ORIFICE_SOURCE.url})`;
    notes.push(`API 526 Orifice ${orf.letter} (${orf.areaIn2} in²)`);
  }
  if (nps && schedule && id === 'RELIEF.GAS.REACTION_FORCE') {
    const dim = lookupPipeDimensions(nps, schedule);
    if (dim) {
      values.dischargeExitArea = Number(dim.flowAreaMm2.toFixed(2));
      inputUnits.dischargeExitArea = 'mm2';
      fieldSources.dischargeExitArea = `${pipeSource(dim)} flow area`;
      notes.push(`Exit tailpipe NPS ${dim.nps} ${dim.schedule} (ID ${dim.insideDiameterMm.toFixed(1)} mm)`);
    }
  }
  return { ok: true, values, inputUnits, fieldSources, metadata: { source: notes.join(' · ') || 'API 526 catalog', disclaimer: 'UI convenience lookup only.' } };
}

function resolveFlangePrefill(id, sel) {
  if (id === 'FLANGE.RATED_LOAD.UG44B') {
    const f = lookupUg44Flange(sel.pressureClass, sel.nps);
    if (!f) return { ok: false, message: `Class #${sel.pressureClass} NPS ${sel.nps} not in UG-44 Rev.3 table.` };
    const values = { ratedPressure: f.ratedPressure, gasketReactionDiameter: f.gasketReactionDiameter, momentFactor: f.momentFactor };
    return { ok: true, values, inputUnits: f.units, fieldSources: sourcesFor(values, `UG-44(b) workbook Rev.3, class ${f.pressureClass} NPS ${f.nps} (tests/fixtures/flange-ug44-workbook-rows.json)`), metadata: { source: `B16.5 / Rev.3 #${f.pressureClass} NPS ${f.nps}`, disclaimer: 'Workbook-derived lookup; verify project rating.' } };
  }
  if (id === 'FLANGE.GRE.CHECK') {
    const p = lookupGrePreset(sel.presetId);
    if (!p) return { ok: false, message: `Unknown GRE preset ${sel.presetId}` };
    const { id: _id, label, ...rest } = p;
    const values = { ...rest, meanGasketDiameter: Number((rest.meanGasketDiameter * 1000).toFixed(1)), flangeRating: rest.flangeRating / 1e5 };
    return { ok: true, values, inputUnits: { meanGasketDiameter: 'mm', flangeRating: 'barg' }, fieldSources: sourcesFor(values, `GRE workbook preset: ${label}`), metadata: { source: label, disclaimer: 'GRE workbook reference preset.' } };
  }
  const j = lookupNc3658Preset(sel.presetId);
  if (!j) return { ok: false, message: `Unknown NC-3658.3 preset ${sel.presetId}` };
  const { id: _id, label, ...values } = j;
  return { ok: true, values, fieldSources: sourcesFor(values, `NC-3658.3 benchmark joint preset: ${label}`), inputUnits: { boltCircleDiameter: 'mm', boltRootArea: 'mm2', flangeYieldStrength: 'MPa', boltingAllowableAt38C: 'MPa', ratedPressure: 'MPa' }, activeModes: { boltEntry: 'COUNT_TIMES_AREA' }, clearKeys: ['totalBoltRootArea'], metadata: { source: label, disclaimer: 'NC-3658.3 reference preset.' } };
}

// FIT (R4.3): the pipe size fills OD and wall; flow, density and span stay the user's.
function resolveFitPipePrefill({ nps, schedule }) {
  const dim = nps && schedule ? lookupPipeDimensions(nps, schedule) : null;
  if (!dim) return { ok: false, message: `Pipe NPS ${nps} Sch ${schedule} not found in B36.10M/B36.19M table.` };
  const values = { outsideDiameter: dim.outsideDiameterMm, wallThickness: dim.nominalWallMm };
  const source = pipeSource(dim);
  return { ok: true, values, inputUnits: { outsideDiameter: 'mm', wallThickness: 'mm' }, fieldSources: sourcesFor(values, source), metadata: { source, disclaimer: 'Nominal wall; FIT uses it as entered.' } };
}

// Surge (R3.1): the pipe size fills Dext and T, and T_sch40 from the Sch 40 row of the same size for psi.
function resolveSurgePipePrefill({ nps, schedule }) {
  const dim = nps && schedule ? lookupPipeDimensions(nps, schedule) : null;
  if (!dim) return { ok: false, message: `Pipe NPS ${nps} Sch ${schedule} not found in B36.10M/B36.19M table.` };
  const sch40 = lookupPipeDimensions(nps, '40') ?? lookupPipeDimensions(nps, 'STD');
  const values = { outsideDiameterMm: dim.outsideDiameterMm, wallThicknessMm: dim.nominalWallMm };
  const fieldSources = sourcesFor(values, pipeSource(dim));
  if (sch40) {
    values.schedule40ThicknessMm = sch40.nominalWallMm;
    fieldSources.schedule40ThicknessMm = pipeSource(sch40);
  }
  return { ok: true, values, inputUnits: { outsideDiameterMm: 'mm', wallThicknessMm: 'mm', ...(sch40 ? { schedule40ThicknessMm: 'mm' } : {}) }, fieldSources, metadata: { source: pipeSource(dim), disclaimer: sch40 ? 'Nominal walls.' : 'No Sch 40 row for this size: enter T_sch40.' } };
}
const pickKeys = (r, map) => (!r.ok ? r : { ...r, values: Object.fromEntries(Object.entries(map).map(([a, b]) => [b, r.values[a]])), inputUnits: Object.fromEntries(Object.values(map).map((b) => [b, 'mm'])), fieldSources: Object.fromEntries(Object.entries(map).map(([a, b]) => [b, r.fieldSources[a]])), metadata: { ...r.metadata, disclaimer: 'Outside diameter from the pipe master.' } });
function resolveSlugPipePrefill({ nps, schedule }) {
  const dim = nps && schedule ? lookupPipeDimensions(nps, schedule) : null;
  if (!dim) return { ok: false, message: `Pipe NPS ${nps} Sch ${schedule} not found in B36.10M/B36.19M table.` };
  const values = { baseOutsideDiameterMm: dim.outsideDiameterMm, baseWallThicknessMm: dim.nominalWallMm, insideDiameterMm: dim.outsideDiameterMm - 2 * dim.nominalWallMm };
  return { ok: true, values, inputUnits: { baseOutsideDiameterMm: 'mm', baseWallThicknessMm: 'mm', insideDiameterMm: 'mm' }, fieldSources: sourcesFor(values, pipeSource(dim)), metadata: { source: pipeSource(dim), disclaimer: 'Nominal wall; bore = OD - 2 x wall. Bends in the bend table keep their own sizes.' } };
}

export function resolveCatalogPrefill(calculationId, selection = {}) {
  if (selection.starterSeed) return getStarterSeedForDefinition(calculationId) ?? { ok: false, message: 'No starter seed defined.' };
  if (calculationId === 'PIPE.BRANCH.REINFORCEMENT') return resolveBranchPrefill(selection);
  if (calculationId === 'PIPE.EXTERNAL_PRESSURE.CHECK') return resolveExternalPressurePrefill(selection);
  if (B313_PREFILL_CALC_IDS.includes(calculationId)) return resolveB313Prefill(calculationId, selection);
  if (calculationId === 'RELIEF.GAS.REACTION_FORCE' || calculationId === 'RELIEF.LIQUID.REACTION_FORCE') return resolveReliefPrefill(calculationId, selection);
  if (calculationId.startsWith('FLANGE.')) return resolveFlangePrefill(calculationId, selection);
  if (calculationId === 'VIB.FIV.FLOW_TURBULENCE') return resolveFitPipePrefill(selection);
  if (calculationId === 'VIB.SURGE.MOMENTUM') return resolveSurgePipePrefill(selection);
  if (calculationId === 'VIB.SLUG.TIME_HISTORY') return resolveSlugPipePrefill(selection);
  if (calculationId === 'VIB.DEADLEG.PULSATION') return resolveDeadlegBorePrefill(selection);
  if (calculationId === 'HAZARD.BLAST.SCREENING') return pickKeys(resolveSlugPipePrefill(selection), { baseOutsideDiameterMm: 'pipeOutsideDiameterMm' });
  const equipList = EQUIP_LAYOUT_PRESETS[calculationId];
  if (equipList) {
    const match = equipList.find((x) => x.id === selection.presetId);
    return match
      ? { ok: true, values: { ...match.values }, inputUnits: {}, clearKeys: match.clearKeys ?? [], fieldSources: sourcesFor(match.values, `Equipment preset you picked: ${match.label}`), metadata: { source: match.label, disclaimer: 'Equipment orientation preset.' } }
      : { ok: false, message: `Unknown layout preset ${selection.presetId}` };
  }
  return { ok: false, message: `No catalog selector available for ${calculationId}` };
}
