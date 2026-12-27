import {
  DEFAULT_PIPE_WALL_MASTER_ROWS,
  PIPE_WALL_MASTER_SIZE_ROWS,
} from '../../pipe-wall-master/index.js';
import {
  B313_MATERIAL_FACTOR_MASTER,
  resolveB313DesignFactors,
} from '../../b313-material-factors/index.js';
import { ownerSewyRiderFor } from '../../b313-material-factors/owner-basis-rider.js';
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

// R9.9: the pipe master's OD(mm) column is rounded to whole mm (NPS 6 reads 168). Its OD(in)
// column holds the B36.10 inch values, so the exact OD is that value x 25.4. One inch value is
// wrong: NPS 2 reads 1.9 in (the NPS 1-1/2 value), so it is corrected to the published 2.375 in.
const OD_INCH_CORRECTIONS = Object.freeze({
  2: { inches: 2.375, source: 'ASME B36.10 OD 2.375 in, as printed in NRC ADAMS ML12090A666 (https://www.nrc.gov/docs/ML1209/ML12090A666.pdf); the pipe master inch column reads 1.9' },
});
const exactOdCache = new Map();

export function exactOutsideDiameter(nps) {
  const key = String(Number(nps));
  if (exactOdCache.has(key)) return exactOdCache.get(key);
  const size = PIPE_WALL_MASTER_SIZE_ROWS.find((row) => row.nps === key);
  if (!size) return null;
  const fix = OD_INCH_CORRECTIONS[key];
  const inches = fix ? fix.inches : size.outsideDiameterInSource;
  const mm = Number((inches * 25.4).toFixed(3));
  // The inch and whole-mm columns must agree to the mm rounding; if not, keep the mm value and say so.
  const agrees = Math.abs(mm - size.outsideDiameterMm) <= 0.5;
  const result = agrees
    ? { mm, source: fix ? fix.source : `pipe master OD(in) ${inches} in x 25.4` }
    : { mm: size.outsideDiameterMm, source: `pipe master OD(mm) column (its inch column disagrees: ${inches} in)` };
  exactOdCache.set(key, result);
  return result;
}

export function listPipeSizes() {
  return PIPE_WALL_MASTER_SIZE_ROWS.map((row) => ({
    nps: row.nps,
    dn: row.dn,
    outsideDiameterMm: exactOutsideDiameter(row.nps).mm,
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
      outsideDiameterMm: exactOutsideDiameter(row.nps).mm,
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
  const od = exactOutsideDiameter(match.nps);
  const insideDiameterMm = Math.max(0.1, od.mm - 2 * match.nominalWallMm);
  const flowAreaMm2 = (Math.PI * insideDiameterMm ** 2) / 4;
  return {
    nps: match.nps,
    dn: match.dn,
    schedule: match.schedule,
    dimensionStandard: match.dimensionStandard,
    outsideDiameterMm: od.mm,
    nominalWallMm: match.nominalWallMm,
    insideDiameterMm,
    flowAreaMm2,
    source: `${match.sourcePath} (OD: ${od.source})`,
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
    rider: ownerSewyRiderFor(result.factorSources),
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
