import {
  DEFAULT_PIPE_WALL_MASTER_ROWS,
  PIPE_WALL_MASTER_SIZE_ROWS,
} from '../../pipe-wall-master/index.js';
import {
  B313_MATERIAL_FACTOR_MASTER,
  resolveB313DesignFactors,
} from '../../b313-material-factors/index.js';
import { ANNEX_3D_MATERIAL_CLASSES } from '../pipe/external-pressure-material-curve.js';

export const UG28_MATERIAL_PRESETS = Object.freeze([
  Object.freeze({
    id: 'A333_GR6_180C',
    label: 'LTCS A333 Gr 6 at 180 °C (CRF UG-28 Workbook)',
    materialClass: 'FERRITIC_STEEL',
    elasticModulus: 192805,
    allowableStress: 137.93,
    yieldStress: 209.49,
    tensileStrength: 413.69,
    source: 'external-pressure-ug28-cases.json WB_NPS2_K + A333 Gr 6',
  }),
  Object.freeze({
    id: 'A106_GR_B_20C',
    label: 'Carbon Steel A106 Gr B at 20 °C',
    materialClass: 'FERRITIC_STEEL',
    elasticModulus: 203395,
    allowableStress: 137.9,
    yieldStress: 241.3,
    tensileStrength: 413.7,
    source: 'B31.3 Table A-1 / ASME II-D typical ambient CS values',
  }),
  Object.freeze({
    id: 'SA240_304_150F',
    label: 'Austenitic SS SA-240 304 at 66 °C (150 °F)',
    materialClass: 'AUSTENITIC_STAINLESS_AND_NICKEL_ALLOYS',
    elasticModulus: 195122,
    allowableStress: 137.9,
    yieldStress: 189.6,
    tensileStrength: 517.1,
    source: 'external-pressure-ug28-cases.json PVENG_2010 SA-240 304',
  }),
  Object.freeze({
    id: 'DUPLEX_S31803_100C',
    label: 'Duplex Stainless A790 S31803 at 100 °C',
    materialClass: 'DUPLEX_STAINLESS_STEEL',
    elasticModulus: 199948,
    allowableStress: 213.7,
    yieldStress: 380,
    tensileStrength: 620,
    source: 'B31.3 Duplex family + Annex 3-D Duplex curve parameters',
  }),
]);

export function listPipeSizes() {
  return PIPE_WALL_MASTER_SIZE_ROWS.map((row) => ({
    nps: row.nps,
    dn: row.dn,
    outsideDiameterMm: row.outsideDiameterMm,
    schedules: Object.keys(row.walls),
  }));
}

export function listPipeSchedulesForNps(nps) {
  const npsNum = Number(nps);
  return DEFAULT_PIPE_WALL_MASTER_ROWS
    .filter((row) => Number(row.nps) === npsNum)
    .map((row) => ({
      schedule: row.schedule,
      dimensionStandard: row.dimensionStandard,
      outsideDiameterMm: row.outsideDiameterMm,
      nominalWallMm: row.nominalWallMm,
    }));
}

export function lookupPipeDimensions(nps, schedule) {
  const npsNum = Number(nps);
  const sch = String(schedule ?? '').trim().toUpperCase();
  const match = DEFAULT_PIPE_WALL_MASTER_ROWS.find(
    (row) => Number(row.nps) === npsNum && String(row.schedule).toUpperCase() === sch,
  );
  if (!match) return null;
  const insideDiameterMm = Math.max(0.1, match.outsideDiameterMm - 2 * match.nominalWallMm);
  const flowAreaMm2 = (Math.PI * insideDiameterMm ** 2) / 4;
  return {
    nps: match.nps,
    dn: match.dn,
    schedule: match.schedule,
    dimensionStandard: match.dimensionStandard,
    outsideDiameterMm: match.outsideDiameterMm,
    nominalWallMm: match.nominalWallMm,
    insideDiameterMm,
    flowAreaMm2,
    source: match.sourcePath,
  };
}

export function listB313Materials() {
  const { S, E, W, Y } = B313_MATERIAL_FACTOR_MASTER.factors ?? {};
  const validRec = (r) => r?.status === 'SCREENING' || r?.status === 'BENCHMARK_ONLY' || r?.status === 'VERIFIED' || r?.status === 'PROJECT_APPROVED';
  return (B313_MATERIAL_FACTOR_MASTER.materials ?? []).map((mat) => {
    const id = mat.materialId;
    const routes = [...new Set((E?.records ?? []).filter((r) => r.materialId === id && validRec(r) && r.manufacturingRoute).map((r) => r.manufacturingRoute))];
    const sTemps = new Set((S?.records ?? []).filter((r) => r.materialId === id && validRec(r)).map((r) => Number(r.temperatureC)));
    const eTemps = new Set((E?.records ?? []).filter((r) => r.materialId === id && validRec(r)).map((r) => Number(r.temperatureC)));
    const wTemps = new Set((W?.records ?? []).filter((r) => r.materialId === id && validRec(r)).map((r) => Number(r.temperatureC)));
    const yTemps = new Set((Y?.records ?? []).filter((r) => r.materialId === id && validRec(r)).map((r) => Number(r.temperatureC)));
    const temps = [...sTemps].filter((t) => eTemps.has(t) && wTemps.has(t) && yTemps.has(t)).sort((a, b) => a - b);
    return { materialId: id, spec: mat.spec, grade: mat.grade, family: mat.family, manufacturingRoutes: routes, temperaturesC: temps };
  });
}

export function resolveB313UiPrefill(materialId, temperatureC, manufacturingRoute = 'SEAMLESS') {
  const result = resolveB313DesignFactors({
    materialId,
    designTemperature: Number(temperatureC),
    temperatureUnit: 'C',
    manufacturingRoute: manufacturingRoute || 'SEAMLESS',
    qualificationMode: 'screening',
  });
  if (!result.ok) return result;
  return {
    ok: true,
    materialId: result.material.materialId,
    manufacturingRoute: manufacturingRoute || 'SEAMLESS',
    specGrade: `${result.material.spec} ${result.material.grade}`,
    temperatureC: result.temperatureC,
    allowableStressMPa: Number(result.factors.allowableStressMPa.toFixed(4)),
    qualityFactorE: result.factors.qualityFactorE,
    weldStrengthFactorW: result.factors.weldStrengthReductionW,
    coefficientY: result.factors.coefficientY,
  };
}

export function listUg28MaterialClasses() {
  return Object.entries(ANNEX_3D_MATERIAL_CLASSES).map(([id, props]) => ({
    id,
    limitC: props.limitC,
  }));
}

export function lookupUg28MaterialPreset(id) {
  return UG28_MATERIAL_PRESETS.find((item) => item.id === id) ?? null;
}
