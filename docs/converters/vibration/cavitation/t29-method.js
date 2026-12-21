// EI AVIFF 2nd Edition Module T2.9 Cavitation and Flashing Assessment (Flowchart T2-9).
import { convertEngineeringUnit } from '../../engineering-calculations/units.js';
import { resolveT29ValveRecoveryFactor } from '../masters/ei-aviff-t29-qualified.js';

export const T29_PRESSURE_DROP_SOURCES = Object.freeze(['VALVE', 'RESTRICTION']);
export const T29_EXTENT_RULE = 'Apply main-line LOF up to two partial or full pipe supports upstream and downstream of the flow discontinuity (excluding spring hangers and constant-load supports).';

function toFiniteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : NaN;
}

function toAbsolutePa(rawValue, unit, atmosphericPa, label) {
  const num = toFiniteNumber(rawValue);
  if (num === null || Number.isNaN(num)) {
    return { ok: false, code: 'T29_INVALID_PRESSURE', message: `${label} must be a finite number.` };
  }
  const uRaw = String(unit || 'bara').trim();
  const uLower = uRaw.toLowerCase();
  const isGauge = uLower === 'barg' || uLower === 'psig' || uLower === 'kpag';
  try {
    if (isGauge) {
      if (!Number.isFinite(atmosphericPa) || atmosphericPa <= 0) {
        return { ok: false, code: 'T29_GAUGE_REQUIRES_ATM_REF', message: `${label} in gauge unit "${uRaw}" requires explicit positive atmospheric reference pressure.` };
      }
      const gaugeBar = uLower === 'kpag'
        ? (num / 100)
        : convertEngineeringUnit(num, 'pressure', uRaw, 'barg', { pressureReference: 'gauge' });
      return { ok: true, pa: (gaugeBar * 1e5) + atmosphericPa, convertedFromGauge: true };
    }
    const absUnit = uLower === 'bar' ? 'bara' : uLower === 'psi' ? 'psia' : uLower === 'kpaa' ? 'kPa' : uRaw;
    return { ok: true, pa: convertEngineeringUnit(num, 'pressure', absUnit, 'Pa'), convertedFromGauge: false };
  } catch (error) {
    return { ok: false, code: 'INPUT_UNIT_UNSUPPORTED', message: `${label}: ${error.message}` };
  }
}

function resolveFlowFactor(input, sourceType) {
  if (sourceType !== 'VALVE') return { ok: true, fl: 1.0, flSource: 'NON_VALVE_DISCONTINUITY' };
  const projectFl = toFiniteNumber(input.projectFL ?? input.fl);
  if (projectFl !== null) {
    if (Number.isNaN(projectFl) || projectFl <= 0 || projectFl > 1.0) {
      return { ok: false, code: 'T29_INVALID_FL', message: 'Explicit projectFL must be within (0, 1.0].' };
    }
    return { ok: true, fl: projectFl, valveType: input.valveType ? String(input.valveType).trim() : 'Custom', flSource: 'PROJECT_EXPLICIT_FL' };
  }
  return resolveT29ValveRecoveryFactor(input.valveType);
}

function resolvePressures(input) {
  const unit = input.pressureUnit || 'bara';
  let atmPa = null;
  if (input.atmosphericPressure !== undefined && input.atmosphericPressure !== '' && input.atmosphericPressure !== null) {
    const atmRes = toAbsolutePa(input.atmosphericPressure, input.atmosphericPressureUnit || 'bara', null, 'atmosphericPressure');
    if (!atmRes.ok) return atmRes;
    atmPa = atmRes.pa;
  }
  const p1 = toAbsolutePa(input.upstreamPressure ?? input.p1, input.upstreamPressureUnit || unit, atmPa, 'upstreamPressure');
  if (!p1.ok) return p1;
  const p2 = toAbsolutePa(input.downstreamPressure ?? input.p2, input.downstreamPressureUnit || unit, atmPa, 'downstreamPressure');
  if (!p2.ok) return p2;
  const pv = toAbsolutePa(input.vapourPressure ?? input.pv, input.vapourPressureUnit || unit, atmPa, 'vapourPressure');
  if (!pv.ok) return pv;
  if (p1.pa <= 0 || p2.pa < 0 || pv.pa <= 0) {
    return { ok: false, code: 'T29_NONPHYSICAL_ABSOLUTE_PRESSURE', message: 'Absolute pressures must satisfy P1 > 0, P2 >= 0, and Pv > 0.' };
  }
  if (p1.pa < p2.pa) {
    return { ok: false, code: 'T29_DOWNSTREAM_EXCEEDS_UPSTREAM', message: 'Downstream pressure P2 cannot exceed upstream pressure P1 for cavitation/flashing drop screening.' };
  }
  return { ok: true, p1Pa: p1.pa, p2Pa: p2.pa, pvPa: pv.pa };
}

function classifyFlowchartT29(p1Pa, p2Pa, pvPa, fl, sourceType) {
  const deltaPa = sourceType === 'VALVE' ? (fl * fl * (p1Pa - 0.96 * pvPa)) : (p1Pa - pvPa);
  if (!(deltaPa > 0)) {
    return {
      ok: false,
      code: 'T29_UPSTREAM_BELOW_VAPOUR_THRESHOLD',
      message: 'Critical pressure-drop capacity delta <= 0 (upstream pressure already at or below flashing inception threshold).',
    };
  }
  const dpPa = p1Pa - p2Pa;
  const ratio = dpPa / deltaPa;
  const criterionReached = ratio >= 1 - 1e-12;
  if (!criterionReached) {
    return {
      ok: true, regime: 'NO_CAVITATION_OR_FLASHING', lof: 0.0, deltaPa, dpPa, ratio,
      flowchartPath: '(P1 - P2) / delta < 1 -> LOF = 0.0',
    };
  }
  if (p2Pa >= pvPa * (1 - 1e-12)) {
    return {
      ok: true, regime: 'CAVITATION', lof: 0.7, deltaPa, dpPa, ratio,
      flowchartPath: '(P1 - P2) / delta >= 1 -> P2 >= Pv -> Cavitation (LOF = 0.7)',
    };
  }
  return {
    ok: true, regime: 'FLASHING', lof: 1.0, deltaPa, dpPa, ratio,
    flowchartPath: '(P1 - P2) / delta >= 1 -> P2 < Pv -> Flashing (LOF = 1.0)',
  };
}

export function calculateT29CavitationFlashing(input = {}) {
  const sourceType = String(input.pressureDropSource || 'VALVE').trim().toUpperCase();
  if (!T29_PRESSURE_DROP_SOURCES.includes(sourceType)) {
    return Object.freeze({ ok: false, errors: [{ code: 'T29_INVALID_SOURCE', message: 'pressureDropSource must be VALVE or RESTRICTION.' }] });
  }
  const pRes = resolvePressures(input);
  if (!pRes.ok) return Object.freeze({ ok: false, errors: [pRes] });
  const flRes = resolveFlowFactor(input, sourceType);
  if (!flRes.ok) return Object.freeze({ ok: false, errors: [flRes] });

  const cls = classifyFlowchartT29(pRes.p1Pa, pRes.p2Pa, pRes.pvPa, flRes.fl, sourceType);
  if (!cls.ok) return Object.freeze({ ok: false, errors: [cls] });

  return Object.freeze({
    ok: true,
    methodId: 'VIB.CAVITATION.FLASHING',
    methodRevision: 'ei-aviff2-t29-v1',
    pressureDropSource: sourceType,
    valveType: flRes.valveType ?? null,
    fl: flRes.fl,
    flSource: flRes.flSource ?? flRes.source,
    upstreamPressurePa: pRes.p1Pa,
    downstreamPressurePa: pRes.p2Pa,
    vapourPressurePa: pRes.pvPa,
    deltaPa: cls.deltaPa,
    pressureDropPa: cls.dpPa,
    pressureDropRatio: cls.ratio,
    regime: cls.regime,
    lof: cls.lof,
    sbcAssessmentTriggered: cls.lof >= 0.3,
    flowchartPath: cls.flowchartPath,
    extentOfExcitation: T29_EXTENT_RULE,
  });
}

export function replayVeridianEitCafLine(eitLine = {}) {
  const entries = Array.isArray(eitLine.caf_data) ? eitLine.caf_data : JSON.parse(eitLine.caf_data || '[]');
  const results = entries.map((item) => ({
    itag: item.itag || null,
    ...calculateT29CavitationFlashing({
      pressureDropSource: 'VALVE',
      valveType: item.itype,
      upstreamPressure: item.usp,
      downstreamPressure: item.dsp,
      vapourPressure: item.lvp,
      pressureUnit: 'bara',
    }),
  }));
  const maxLof = results.reduce((max, row) => Math.max(max, row.lof ?? 0), 0);
  return Object.freeze({ ok: results.every((r) => r.ok), entries: Object.freeze(results), maxLof });
}
