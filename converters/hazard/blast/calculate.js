// Equivalent static overpressure / dynamic drag piping screening engine.
// Supports DNV-RP-D101 Table 3-1 lookup, O/D >= 300 mm vs < 300 mm Crit-2 rules, and CAESAR wind shape factors.

import { convertEngineeringUnit } from '../../engineering-calculations/units.js';
import {
  BLAST_DEFAULT_CD,
  BLAST_DEFAULT_FDLF,
  BLAST_DEFAULT_WIND_REF_KN_M2,
  BLAST_SMALL_OD_THRESHOLD_MM,
  computeTriangularPulseDlfEnvelope,
  computeTriangularSpecificImpulseKpaS,
  interpolateDnvTable31DragBar,
} from './table-d101.js';
import { getBlastSampleDataset } from './sample-sources.js';

export const BLAST_REGIMES = Object.freeze(['DRAG_ONLY', 'OVERPRESSURE_AND_DRAG_CRIT2']);

function toFiniteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : NaN;
}

function convertOptionalUnit(value, quantity, fromUnit, toUnit, fallbackUnit) {
  const num = toFiniteNumber(value);
  if (num === null) return null;
  if (!Number.isFinite(num)) return NaN;
  const sourceUnit = String(fromUnit || fallbackUnit).trim();
  if (sourceUnit === toUnit) return num;
  return convertEngineeringUnit(num, quantity, sourceUnit, toUnit);
}

function normalizeZoneInput(zone, defaults) {
  const pUnit = zone.pressureUnit || defaults.pressureUnit;
  const dUnit = zone.diameterUnit || defaults.diameterUnit;
  const tUnit = zone.timeUnit || defaults.timeUnit;
  return {
    zoneId: String(zone.zoneId ?? zone.zone ?? '').trim() || 'ZONE-1',
    areaName: String(zone.areaName ?? zone.description ?? '').trim() || null,
    overpressureBar: convertOptionalUnit(zone.overpressureBar ?? zone.overpressure, 'pressure', zone.overpressureUnit || pUnit, 'bar', 'bar'),
    dragBar: convertOptionalUnit(zone.dragBar ?? zone.dragPressure, 'pressure', zone.dragUnit || pUnit, 'bar', 'bar'),
    crit1DragBar: convertOptionalUnit(zone.crit1DragBar, 'pressure', zone.dragUnit || pUnit, 'bar', 'bar'),
    criticality: zone.criticality ?? defaults.criticality,
    dragSourceMode: String(zone.dragSourceMode || defaults.dragSourceMode || 'AUTO').trim().toUpperCase(),
    pipeOutsideDiameterMm: convertOptionalUnit(zone.pipeOutsideDiameterMm ?? zone.pipeOdMm ?? defaults.pipeOutsideDiameterMm, 'length', dUnit, 'mm', 'mm'),
    durationS: convertOptionalUnit(zone.durationS ?? defaults.durationS, 'time', tUnit, 's', 's'),
    naturalPeriodS: convertOptionalUnit(zone.naturalPeriodS ?? defaults.naturalPeriodS, 'time', tUnit, 's', 's'),
  };
}

function resolveZoneDrag(z, regime) {
  if (Number.isNaN(z.overpressureBar) || Number.isNaN(z.dragBar) || Number.isNaN(z.crit1DragBar)) {
    return { ok: false, code: 'BLAST_INVALID_PRESSURE_NUMBER', message: `Zone ${z.zoneId}: pressure values must be finite numbers.` };
  }
  if ((z.overpressureBar !== null && z.overpressureBar < 0) || (z.dragBar !== null && z.dragBar < 0) || (z.crit1DragBar !== null && z.crit1DragBar < 0)) {
    return { ok: false, code: 'BLAST_NEGATIVE_PRESSURE', message: `Zone ${z.zoneId}: pressure cannot be negative.` };
  }
  if (z.overpressureBar === null && z.dragBar === null && z.crit1DragBar === null) {
    return { ok: true, excluded: true, dragBar: null, dragSource: 'EXCLUDED_ZERO_PRESSURE' };
  }
  if (z.dragBar !== null) return { ok: true, excluded: false, dragBar: z.dragBar, dragSource: 'EXPLICIT_DRAG' };
  if (z.criticality === 2 && z.crit1DragBar !== null) {
    return { ok: true, excluded: false, dragBar: z.crit1DragBar / 3, dragSource: 'CRITICALITY_1_DIV_3' };
  }
  if (z.overpressureBar !== null && z.overpressureBar >= 0) {
    if (regime === 'OVERPRESSURE_AND_DRAG_CRIT2' && z.dragSourceMode !== 'DNV_TABLE_3_1') {
      return { ok: true, excluded: false, dragBar: z.overpressureBar / 3, dragSource: 'OVERPRESSURE_DIV_3_FALLBACK' };
    }
    const lookup = interpolateDnvTable31DragBar(z.overpressureBar);
    if (!lookup.ok) return { ok: false, code: lookup.code, message: `Zone ${z.zoneId}: ${lookup.message}` };
    return { ok: true, excluded: false, dragBar: lookup.dynamicDragBar, dragSource: 'DNV_RP_D101_TABLE_3_1' };
  }
  return { ok: false, code: 'BLAST_MISSING_ZONE_PRESSURE', message: `Zone ${z.zoneId}: supply drag pressure or overpressure.` };
}

function buildZoneMetrics(z, dragRes, params, regime) {
  const { fdlf, cd, windRefKnM2 } = params;
  const dragBar = dragRes.dragBar;
  const overBar = z.overpressureBar ?? 0;
  const odMm = z.pipeOutsideDiameterMm;
  const isSmallPipe = Number.isFinite(odMm) && odMm > 0 && odMm < BLAST_SMALL_OD_THRESHOLD_MM;

  if (regime === 'OVERPRESSURE_AND_DRAG_CRIT2') {
    const pGe300 = (overBar + dragBar) * fdlf * 100;
    const pLt300 = dragBar * fdlf * 100;
    const cwGe300 = (cd * pGe300) / windRefKnM2;
    const cwLt300 = cwGe300 > 0 ? cwGe300 * (pLt300 / pGe300) : 0;
    const activePequiv = isSmallPipe ? pLt300 : pGe300;
    const activeCw = isSmallPipe ? cwLt300 : cwGe300;
    return {
      activeBranch: isSmallPipe ? 'OD_LT_300MM' : 'OD_GE_300MM',
      equivalentWindPressureKnM2: activePequiv,
      windShapeFactorCw: activeCw,
      pequivGe300KnM2: pGe300,
      pequivLt300KnM2: pLt300,
      windShapeFactorCwGe300: cwGe300,
      windShapeFactorCwLt300: cwLt300,
    };
  }
  const pEquiv = dragBar * fdlf * 100;
  return {
    activeBranch: 'DRAG_ONLY',
    equivalentWindPressureKnM2: pEquiv,
    windShapeFactorCw: (cd * pEquiv) / windRefKnM2,
    pequivGe300KnM2: pEquiv,
    pequivLt300KnM2: pEquiv,
    windShapeFactorCwGe300: (cd * pEquiv) / windRefKnM2,
    windShapeFactorCwLt300: (cd * pEquiv) / windRefKnM2,
  };
}

function resolveZoneRegime(requestedRegime, zone) {
  if (requestedRegime !== null && requestedRegime !== undefined && String(requestedRegime).trim() !== '') {
    const clean = String(requestedRegime).trim().toUpperCase();
    if (!BLAST_REGIMES.includes(clean)) {
      return { ok: false, code: 'BLAST_INVALID_REGIME', message: `Unsupported blast regime "${requestedRegime}". Must be one of ${BLAST_REGIMES.join(', ')}.` };
    }
    return { ok: true, regime: clean };
  }
  return { ok: true, regime: zone.overpressureBar !== null && zone.dragBar !== null ? 'OVERPRESSURE_AND_DRAG_CRIT2' : 'DRAG_ONLY' };
}

function zoneDefaults(params) {
  return {
    pressureUnit: params.pressureUnit || 'bar', diameterUnit: params.diameterUnit || 'mm',
    timeUnit: params.timeUnit || 's', criticality: params.criticality ?? 1,
    dragSourceMode: params.dragSourceMode || 'AUTO', pipeOutsideDiameterMm: params.pipeOutsideDiameterMm ?? null,
    durationS: params.durationS ?? null, naturalPeriodS: params.naturalPeriodS ?? null,
  };
}

function excludedZoneResult(z, regime, dragRes) {
  return Object.freeze({
    ok: true, zoneId: z.zoneId, areaName: z.areaName, status: 'NOT_REQUIRED_ZERO_BLAST', regime,
    dragSource: dragRes.dragSource, overpressureBar: null, dragBar: null,
    equivalentWindPressureKnM2: 0, windShapeFactorCw: 0, distributedLineLoadKnPerM: null,
    specificImpulseKpaS: null, pulseEnvelope: null,
  });
}

export function calculateBlastZone(rawZone = {}, params = {}) {
  let z;
  try { z = normalizeZoneInput(rawZone, zoneDefaults(params)); } catch (error) {
    return { ok: false, code: 'INPUT_UNIT_UNSUPPORTED', message: error.message };
  }
  const regimeRes = resolveZoneRegime(params.regime, z);
  if (!regimeRes.ok) return regimeRes;
  const dragRes = resolveZoneDrag(z, regimeRes.regime);
  if (!dragRes.ok) return dragRes;
  if (dragRes.excluded) return excludedZoneResult(z, regimeRes.regime, dragRes);
  const metrics = buildZoneMetrics(z, dragRes, params, regimeRes.regime);
  const odM = Number.isFinite(z.pipeOutsideDiameterMm) && z.pipeOutsideDiameterMm > 0 ? z.pipeOutsideDiameterMm / 1000 : null;
  const pulsePeakBar = (z.overpressureBar && z.overpressureBar > 0) ? z.overpressureBar : dragRes.dragBar;
  return Object.freeze({
    ok: true, zoneId: z.zoneId, areaName: z.areaName, status: 'SCREENED', regime: regimeRes.regime,
    dragSource: dragRes.dragSource, overpressureBar: z.overpressureBar, dragBar: dragRes.dragBar,
    durationS: z.durationS, pipeOutsideDiameterMm: z.pipeOutsideDiameterMm, ...metrics,
    distributedLineLoadKnPerM: odM !== null ? metrics.equivalentWindPressureKnM2 * params.cd * odM : null,
    specificImpulseKpaS: computeTriangularSpecificImpulseKpaS(pulsePeakBar, z.durationS),
    pulseEnvelope: computeTriangularPulseDlfEnvelope(z.durationS, z.naturalPeriodS),
  });
}

function buildGlobalParams(input = {}) {
  const fdlf = toFiniteNumber(input.fdlf) ?? BLAST_DEFAULT_FDLF;
  const cd = toFiniteNumber(input.dragCoefficient ?? input.cd) ?? BLAST_DEFAULT_CD;
  let windRefKnM2;
  try {
    windRefKnM2 = convertOptionalUnit(
      input.referenceWindPressureKnM2 ?? input.windReferencePressure ?? BLAST_DEFAULT_WIND_REF_KN_M2,
      'pressure',
      input.windPressureUnit || 'kPa',
      'kPa',
      'kPa',
    );
  } catch (error) {
    return { ok: false, code: 'INPUT_UNIT_UNSUPPORTED', message: error.message };
  }
  if (!(fdlf > 0) || !(cd > 0) || !(windRefKnM2 > 0)) {
    return { ok: false, code: 'BLAST_INVALID_METHOD_PARAMETER', message: 'FDLF, drag coefficient CD, and reference wind pressure must be strictly positive.' };
  }
  return {
    ok: true,
    params: {
      fdlf,
      cd,
      windRefKnM2,
      regime: input.regime || null,
      criticality: input.criticality ?? 1,
      dragSourceMode: input.dragSourceMode || 'AUTO',
      pressureUnit: input.pressureUnit || 'bar',
      diameterUnit: input.diameterUnit || 'mm',
      timeUnit: input.timeUnit || 's',
      pipeOutsideDiameterMm: input.pipeOutsideDiameterMm ?? input.pipeOdMm ?? null,
      durationS: input.durationS ?? null,
      naturalPeriodS: input.naturalPeriodS ?? null,
    },
  };
}

function resolveZoneList(input = {}) {
  const sampleId = input.sampleDatasetId ? String(input.sampleDatasetId).trim() : '';
  if (sampleId) {
    const sample = getBlastSampleDataset(sampleId);
    if (!sample) return { ok: false, code: 'BLAST_UNKNOWN_SAMPLE_DATASET', message: `Unknown sample dataset "${sampleId}".` };
    return { ok: true, zones: sample.zones, sample };
  }
  if (Array.isArray(input.zones) && input.zones.length > 0) {
    return { ok: true, zones: input.zones, sample: null };
  }
  const hasScalar = input.overpressureBar !== undefined || input.overpressure !== undefined || input.dragBar !== undefined || input.dragPressure !== undefined;
  if (hasScalar) return { ok: true, zones: [input], sample: null };
  return {
    ok: false,
    code: 'BLAST_PROJECT_PRESSURES_REQUIRED',
    message: 'Project pressure-wave zone pressures are required (supply zone pressures or load an explicit non-project sample dataset).',
  };
}

function buildScreeningSuccess(results, screened, params, sample) {
  const lineLoads = screened.map((row) => row.distributedLineLoadKnPerM).filter((v) => v !== null && Number.isFinite(v));
  const maxDistributedLineLoadKnPerM = lineLoads.length > 0 ? Math.max(...lineLoads) : null;
  const governing = screened.reduce((best, cur) => (cur.windShapeFactorCw > best.windShapeFactorCw ? cur : best), screened[0]);
  return Object.freeze({
    ok: true, dataQualification: sample ? 'BENCHMARK_OR_SAMPLE_ONLY' : 'PROJECT_SUPPLIED_DATA', projectTruth: !sample,
    sampleDataset: sample ? { id: sample.id, label: sample.label, citation: sample.citation } : null,
    warnings: sample ? ['SAMPLE_DATASET_NOT_FOR_PROJECT_DESIGN'] : [],
    parameters: Object.freeze({ fdlf: params.fdlf, dragCoefficient: params.cd, referenceWindPressureKnM2: params.windRefKnM2 }),
    zones: Object.freeze(results),
    summary: Object.freeze({
      zoneCount: results.length, screenedZoneCount: screened.length, excludedZoneCount: results.length - screened.length,
      governingZoneId: governing.zoneId, maxEquivalentWindPressureKnM2: governing.equivalentWindPressureKnM2,
      maxWindShapeFactorCw: governing.windShapeFactorCw, maxDistributedLineLoadKnPerM,
    }),
  });
}

export function calculateBlastScreening(rawInput = {}) {
  const paramRes = buildGlobalParams(rawInput);
  if (!paramRes.ok) return { ok: false, errors: [paramRes] };
  const zoneSource = resolveZoneList(rawInput);
  if (!zoneSource.ok) return { ok: false, errors: [zoneSource] };
  const params = { ...paramRes.params, regime: paramRes.params.regime || zoneSource.sample?.defaultRegime || null };
  const results = []; const errors = [];
  for (const rawZone of zoneSource.zones) {
    const res = calculateBlastZone(rawZone, params);
    if (!res.ok) errors.push(res); else results.push(res);
  }
  if (errors.length > 0) return { ok: false, errors };
  const screened = results.filter((row) => row.status === 'SCREENED');
  if (screened.length === 0) return { ok: false, errors: [{ code: 'BLAST_NO_NONZERO_ZONES', message: 'At least one zone must define finite non-null blast pressures.' }] };
  return buildScreeningSuccess(results, screened, params, zoneSource.sample);
}
