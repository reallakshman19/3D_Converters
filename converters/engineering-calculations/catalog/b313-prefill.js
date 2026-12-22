// R4.2: database prefill for the two B31.3 straight-pipe calcs.
// The pipe size comes from the project pipe master and the material factors from the
// governed B31.3 material master. Nothing is filled until the user picks a size or a
// material; pressure, allowances and temperature basis stay the user's inputs.
import { listPipeSizes, listB313Materials, lookupPipeDimensions, resolveB313UiPrefill } from './pipe-catalog.js';
import { MILL_TOLERANCE_SOURCE, addFieldSources } from './basis-prefill.js';

export const B313_PREFILL_CALC_IDS = Object.freeze(['PIPE.B313.THICKNESS', 'PIPE.B313.MATERIAL_DESIGN']);

const pipeSource = (dim) => `${dim.dimensionStandard} size, NPS ${dim.nps} Sch ${dim.schedule}, from the project pipe master ${dim.source ?? ''}`.trim();
const materialSource = (mat) => `ASME B31.3 Table A-1 and 302.3, ${mat.specGrade} (${mat.manufacturingRoute}) at ${mat.temperatureC} °C, from the B31.3 material master`;

export function listB313PrefillSelectors(calculationId) {
  const isThickness = calculationId === 'PIPE.B313.THICKNESS';
  return [
    {
      key: 'shellPipe',
      label: isThickness ? 'Pipe size (B36.10M / B36.19M); fills OD, the provided wall and 12.5 % under-tolerance' : 'Pipe size (B36.10M / B36.19M); fills OD, NPS and 12.5 % under-tolerance',
      sizes: listPipeSizes(),
    },
    {
      key: 'b313Material',
      label: isThickness ? 'B31.3 material & temperature (fills S, E, W, Y)' : 'B31.3 material & temperature (fills material, route and design temperature)',
      materials: listB313Materials(),
      roleSelect: false,
    },
  ];
}

function sizePatch(calculationId, dim) {
  const values = { outsideDiameter: dim.outsideDiameterMm, negativeMillTolerance: { basis: 'percent', value: 12.5 } };
  const inputUnits = { outsideDiameter: 'mm' };
  if (calculationId === 'PIPE.B313.THICKNESS') {
    values.providedNominalThickness = dim.nominalWallMm;
    inputUnits.providedNominalThickness = 'mm';
  } else {
    values.nps = Number(dim.nps);
    values.dimensionStandard = dim.dimensionStandard;
  }
  const fieldSources = addFieldSources({ negativeMillTolerance: MILL_TOLERANCE_SOURCE }, Object.keys(values), pipeSource(dim));
  return { values, inputUnits, fieldSources, note: `${dim.dimensionStandard} NPS ${dim.nps} Sch ${dim.schedule} (OD ${dim.outsideDiameterMm} mm, t ${dim.nominalWallMm} mm)` };
}

function materialPatch(calculationId, mat) {
  const values = calculationId === 'PIPE.B313.THICKNESS'
    ? { allowableStress: mat.allowableStressMPa, qualityFactorE: mat.qualityFactorE, weldStrengthReductionW: mat.weldStrengthFactorW, coefficientY: mat.coefficientY }
    : { materialId: mat.materialId, manufacturingRoute: mat.manufacturingRoute, designTemperature: mat.temperatureC };
  const inputUnits = calculationId === 'PIPE.B313.THICKNESS' ? { allowableStress: 'MPa' } : { designTemperature: 'C' };
  const fieldSources = addFieldSources({}, Object.keys(values), materialSource(mat));
  return { values, inputUnits, fieldSources, note: `${mat.specGrade} (${mat.manufacturingRoute}) at ${mat.temperatureC} °C (S = ${mat.allowableStressMPa} MPa)` };
}

function merge(patches) {
  const out = { values: {}, inputUnits: {}, fieldSources: {} };
  for (const p of patches) {
    Object.assign(out.values, p.values);
    Object.assign(out.inputUnits, p.inputUnits);
    Object.assign(out.fieldSources, p.fieldSources);
  }
  return out;
}

export function resolveB313Prefill(calculationId, { nps, schedule, materialId, temperatureC, manufacturingRoute = 'SEAMLESS' } = {}) {
  const patches = [];
  if (nps && schedule) {
    const dim = lookupPipeDimensions(nps, schedule);
    if (!dim) return { ok: false, message: `Pipe NPS ${nps} Sch ${schedule} not found in the B36.10M/B36.19M table.` };
    patches.push(sizePatch(calculationId, dim));
  }
  if (materialId && temperatureC !== undefined && temperatureC !== '') {
    const mat = resolveB313UiPrefill(materialId, Number(temperatureC), manufacturingRoute);
    if (!mat.ok) return { ok: false, message: mat.message ?? 'Material not found in the B31.3 material master.' };
    patches.push(materialPatch(calculationId, mat));
  }
  if (!patches.length) return { ok: false, message: 'Pick a pipe size or a material first.' };
  const merged = merge(patches);
  return { ok: true, ...merged, clearKeys: [], metadata: { source: patches.map((p) => p.note).join(' · '), disclaimer: 'From the project masters; check against your line list and pipe specification.' } };
}
