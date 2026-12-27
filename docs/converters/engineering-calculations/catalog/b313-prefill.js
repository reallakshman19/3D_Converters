// R4.2: database prefill for the two B31.3 straight-pipe calcs.
// The pipe size comes from the project pipe master and the material factors from the
// governed B31.3 material master. Nothing is filled until the user picks a size or a
// material; pressure, allowances and temperature basis stay the user's inputs.
import { listPipeSizes, listB313Materials, lookupPipeDimensions, resolveB313UiPrefill } from './pipe-catalog.js';
import { MILL_TOLERANCE_SOURCE, addFieldSources } from './basis-prefill.js';
import { listB3132022StressMaterials, lookupB3132022AllowableStress } from '../../b313-material-factors/b313-2022-allowable-stress.js';
import { B313_OWNER_SEWY_RIDER_SHORT } from '../../b313-material-factors/owner-basis-rider.js';

export const B313_PREFILL_CALC_IDS = Object.freeze(['PIPE.B313.THICKNESS', 'PIPE.B313.MATERIAL_DESIGN']);

const pipeSource = (dim) => `${dim.dimensionStandard} size, NPS ${dim.nps} Sch ${dim.schedule}, from the project pipe master ${dim.source ?? ''}`.trim();
// R10.18: values from the owner's 2016/2018 table name that basis, not the Code tables.
const materialSource = (mat) => (mat.rider
  ? `${mat.specGrade} (${mat.manufacturingRoute}) at ${mat.temperatureC} °C, from the B31.3 material master: ${B313_OWNER_SEWY_RIDER_SHORT}`
  : `ASME B31.3 Table A-1 and 302.3, ${mat.specGrade} (${mat.manufacturingRoute}) at ${mat.temperatureC} °C, from the B31.3 material master`);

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
    ...(isThickness ? [{
      key: 'b313Stress2022',
      label: 'ASME B31.3-2022 Table A-1M allowable stress (fills S only; E, W and Y stay yours to enter)',
      stressMaterials: listB3132022StressMaterials(),
    }] : []),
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
  const note = `${mat.specGrade} (${mat.manufacturingRoute}) at ${mat.temperatureC} °C (S = ${mat.allowableStressMPa} MPa)`;
  return { values, inputUnits, fieldSources, note, rider: mat.rider || '' };
}

// S alone, from a printed 2022 column. E, W and Y are not in that table, so they are left as they are.
function stressPatch(calculationId, stressMaterialId, stressTemperatureC) {
  if (calculationId !== 'PIPE.B313.THICKNESS') return { ok: false, message: 'The 2022 stress table fills the thickness calc only.' };
  const hit = lookupB3132022AllowableStress(stressMaterialId, stressTemperatureC);
  if (!hit.ok) return hit;
  const values = { allowableStress: hit.allowableStressMPa };
  const fieldSources = { allowableStress: `${hit.source}; ${hit.basis}` };
  const cautions = hit.notes.filter(Boolean).join(' ');
  const note = `${hit.label} at ${hit.columnLabel}: S = ${hit.allowableStressMPa} MPa (B31.3-2022). E, W and Y not filled.${cautions ? ` ${cautions}` : ''}`;
  return { ok: true, values, inputUnits: { allowableStress: 'MPa' }, fieldSources, note };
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

export function resolveB313Prefill(calculationId, { nps, schedule, materialId, temperatureC, manufacturingRoute = 'SEAMLESS', stressMaterialId, stressTemperatureC } = {}) {
  const patches = [];
  if (stressMaterialId) {
    const stress = stressPatch(calculationId, stressMaterialId, stressTemperatureC);
    if (!stress.ok) return { ok: false, message: stress.message };
    patches.push(stress);
  }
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
  const base = stressMaterialId ? 'From ASME B31.3-2022 Table A-1M; enter E, W and Y for the same material and temperature.' : 'From the project masters; check against your line list and pipe specification.';
  const rider = patches.map((p) => p.rider).find(Boolean);
  return { ok: true, ...merged, clearKeys: [], metadata: { source: patches.map((p) => p.note).join(' · '), disclaimer: rider ? `${base} ${rider}` : base, ...(rider ? { rider } : {}) } };
}
