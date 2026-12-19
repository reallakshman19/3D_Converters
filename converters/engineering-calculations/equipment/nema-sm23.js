// Rotating-equipment nozzle load check in the NEMA SM 23 form (8.4.6.1 individual, 8.4.6.2 combined),
// with two coefficient bases: NEMA SM 23 itself (US customary) and API 617 Annex E (SI, 1.85 x NEMA).
// Self-contained: no imports.

export const NEMA_SM23_METHOD = 'NEMA_SM23_NOZZLE_LOAD_CHECK';
export const API617_METHOD = 'API617_NOZZLE_LOAD_CHECK';

const N_TO_LBF = 1 / 4.4482216152605;
const NM_TO_LBF_FT = 1 / 1.3558179483314004;

// Axes: x along shaft, y vertical, z horizontal across shaft.
export const NOZZLE_LOAD_BASES = Object.freeze({
  NEMA_SM23_USC: Object.freeze({
    method: NEMA_SM23_METHOD,
    sizeField: 'nominalSizeIn',
    diameterUnit: 'in',
    forceScale: N_TO_LBF,
    momentScale: NM_TO_LBF_FT,
    individual: Object.freeze({ force: 3, moment: 1, limit: 500 }),
    combined: Object.freeze({ force: 2, moment: 1, limit: 250 }),
    components: Object.freeze({ forceX: 50, forceY: 125, forceZ: 100, momentX: 250, momentY: 125, momentZ: 125 }),
    individualBreak: Object.freeze({ upTo: 8, offset: 16 }),
    combinedBreak: Object.freeze({ upTo: 9, offset: 18 }),
  }),
  API617_SI: Object.freeze({
    method: API617_METHOD,
    sizeField: 'nominalDiameterMm',
    diameterUnit: 'mm',
    forceScale: 1,
    momentScale: 1,
    individual: Object.freeze({ force: 1, moment: 1.09, limit: 54.1 }),
    combined: Object.freeze({ force: 1, moment: 1.64, limit: 40.4 }),
    components: Object.freeze({ forceX: 16.1, forceY: 40.5, forceZ: 32.4, momentX: 24.6, momentY: 12.3, momentZ: 12.3 }),
    individualBreak: Object.freeze({ upTo: 200, offset: 400 }),
    combinedBreak: Object.freeze({ upTo: 230, offset: 460 }),
  }),
});

export const NEMA_SM23_COMBINED_COMPONENT_COEFFICIENTS = NOZZLE_LOAD_BASES.NEMA_SM23_USC.components;

function fail(field, message) {
  const error = new RangeError(message);
  error.code = 'INPUT_INVALID';
  error.field = field;
  throw error;
}

function finite(value, field) {
  const number = Number(value);
  if (!Number.isFinite(number)) fail(field, `${field} must be finite.`);
  return number;
}

function positive(value, field) {
  const number = finite(value, field);
  if (!(number > 0)) fail(field, `${field} must be greater than zero.`);
  return number;
}

function vector3(value, field) {
  if (!Array.isArray(value) || value.length !== 3) fail(field, `${field} must have three components.`);
  return Object.freeze(value.map((item, index) => finite(item, `${field}[${index}]`)));
}

function magnitude([x, y, z]) {
  return Math.sqrt(x * x + y * y + z * z);
}

function cross([ax, ay, az], [bx, by, bz]) {
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
}

function add(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function reduced(diameter, { upTo, offset }) {
  return diameter <= upTo ? diameter : (offset + diameter) / 3;
}

// NEMA SM 23 8.4.6.1: De = NPS up to 8 in, otherwise (16 + NPS) / 3.
export function nemaSm23IndividualEquivalentDiameterIn(nominalSizeIn) {
  return reduced(positive(nominalSizeIn, 'nominalSizeIn'), NOZZLE_LOAD_BASES.NEMA_SM23_USC.individualBreak);
}

// Dc from the total opening area, then the same reduction as De with the combined break point.
export function combinedEquivalentDiameter(sizes, basis = NOZZLE_LOAD_BASES.NEMA_SM23_USC) {
  const areaDiameter = Math.sqrt(sizes.reduce((sum, size) => sum + positive(size, basis.sizeField) ** 2, 0));
  return Object.freeze({
    areaEquivalentDiameter: areaDiameter,
    combinedEquivalentDiameter: reduced(areaDiameter, basis.combinedBreak),
  });
}

function normalizeNozzle(nozzle, index, basis) {
  const label = `nozzles[${index}]`;
  return Object.freeze({
    id: String(nozzle?.id ?? index + 1),
    size: positive(nozzle?.[basis.sizeField], `${label}.${basis.sizeField}`),
    positionM: vector3(nozzle?.positionM, `${label}.positionM`),
    forceN: vector3(nozzle?.forceN, `${label}.forceN`),
    momentNm: vector3(nozzle?.momentNm, `${label}.momentNm`),
  });
}

function individualCheck(nozzle, factor, basis) {
  const equivalentDiameter = reduced(nozzle.size, basis.individualBreak);
  const resultantForce = magnitude(nozzle.forceN) * basis.forceScale;
  const resultantMoment = magnitude(nozzle.momentNm) * basis.momentScale;
  const demand = basis.individual.force * resultantForce + basis.individual.moment * resultantMoment;
  const allowable = factor * basis.individual.limit * equivalentDiameter;
  return Object.freeze({
    id: nozzle.id,
    equivalentDiameter,
    resultantForce,
    resultantMoment,
    demand,
    allowable,
    utilization: demand / allowable,
    pass: demand <= allowable,
  });
}

function combinedLoads(nozzles) {
  return nozzles.reduce((sum, nozzle) => ({
    forceN: add(sum.forceN, nozzle.forceN),
    momentNm: add(add(sum.momentNm, nozzle.momentNm), cross(nozzle.positionM, nozzle.forceN)),
  }), { forceN: [0, 0, 0], momentNm: [0, 0, 0] });
}

function componentChecks(force, moment, dc, factor, basis) {
  const c = basis.components;
  const rows = [
    ['forceX', force[0], c.forceX], ['forceY', force[1], c.forceY], ['forceZ', force[2], c.forceZ],
    ['momentX', moment[0], c.momentX], ['momentY', moment[1], c.momentY], ['momentZ', moment[2], c.momentZ],
  ];
  return Object.freeze(rows.map(([component, value, coefficient]) => {
    const allowable = factor * coefficient * dc;
    return Object.freeze({ component, demand: Math.abs(value), allowable, utilization: Math.abs(value) / allowable });
  }));
}

function combinedCheck(nozzles, factor, basis) {
  const diameters = combinedEquivalentDiameter(nozzles.map((item) => item.size), basis);
  const dc = diameters.combinedEquivalentDiameter;
  const loads = combinedLoads(nozzles);
  const force = loads.forceN.map((value) => value * basis.forceScale);
  const moment = loads.momentNm.map((value) => value * basis.momentScale);
  const resultantDemand = basis.combined.force * magnitude(force) + basis.combined.moment * magnitude(moment);
  const resultantAllowable = factor * basis.combined.limit * dc;
  const components = componentChecks(force, moment, dc, factor, basis);
  const componentUtilization = Math.max(...components.map((item) => item.utilization));
  return Object.freeze({
    ...diameters,
    combinedForceN: Object.freeze(loads.forceN),
    combinedMomentNm: Object.freeze(loads.momentNm),
    resultantForce: magnitude(force),
    resultantMoment: magnitude(moment),
    resultantDemand,
    resultantAllowable,
    resultantUtilization: resultantDemand / resultantAllowable,
    components,
    componentUtilization,
    pass: resultantDemand <= resultantAllowable && componentUtilization <= 1,
  });
}

export function calculateNozzleLoadsOnBasis({ nozzles, allowableFactor, basis } = {}) {
  if (!basis?.individual) fail('basis', 'A nozzle load basis is required.');
  if (!Array.isArray(nozzles) || !nozzles.length) fail('nozzles', 'At least one nozzle is required.');
  const factor = positive(allowableFactor, 'allowableFactor');
  const normalized = nozzles.map((nozzle, index) => normalizeNozzle(nozzle, index, basis));
  if (new Set(normalized.map((item) => item.id)).size !== normalized.length) fail('nozzles', 'Nozzle ids must be unique.');
  const individual = Object.freeze(normalized.map((nozzle) => individualCheck(nozzle, factor, basis)));
  const combined = combinedCheck(normalized, factor, basis);
  const governingIndividual = individual.reduce((best, item) => (item.utilization > best.utilization ? item : best));
  return Object.freeze({
    ok: true,
    method: basis.method,
    diameterUnit: basis.diameterUnit,
    allowableFactor: factor,
    nozzles: normalized,
    individual,
    combined,
    governingIndividualId: governingIndividual.id,
    governingUtilization: Math.max(governingIndividual.utilization, combined.resultantUtilization, combined.componentUtilization),
    pass: individual.every((item) => item.pass) && combined.pass,
  });
}

export function calculateNemaSm23NozzleLoads({ nozzles, allowableIncreaseFactor } = {}) {
  return calculateNozzleLoadsOnBasis({ nozzles, allowableFactor: allowableIncreaseFactor, basis: NOZZLE_LOAD_BASES.NEMA_SM23_USC });
}

export function calculateApi617NozzleLoads({ nozzles, allowableMultiplier } = {}) {
  return calculateNozzleLoadsOnBasis({ nozzles, allowableFactor: allowableMultiplier, basis: NOZZLE_LOAD_BASES.API617_SI });
}
