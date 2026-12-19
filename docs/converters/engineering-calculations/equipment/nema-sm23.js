// NEMA SM 23 steam-turbine nozzle load check (8.4.6.1 individual, 8.4.6.2 combined).
// Self-contained: no imports, so API 617 (1.85 x NEMA) and other callers can reuse it as is.

export const NEMA_SM23_METHOD = 'NEMA_SM23_NOZZLE_LOAD_CHECK';

const N_TO_LBF = 1 / 4.4482216152605;
const NM_TO_LBF_FT = 1 / 1.3558179483314004;

// Component limit coefficients on Dc (NEMA axes: x along shaft, y vertical, z horizontal across shaft).
export const NEMA_SM23_COMBINED_COMPONENT_COEFFICIENTS = Object.freeze({
  forceX: 50, forceY: 125, forceZ: 100, momentX: 250, momentY: 125, momentZ: 125,
});

const INDIVIDUAL_COEFFICIENT = 500;
const COMBINED_RESULTANT_COEFFICIENT = 250;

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

// NEMA SM 23 8.4.6.1: De = NPS up to 8 in, otherwise (16 + NPS) / 3.
export function nemaSm23IndividualEquivalentDiameterIn(nominalSizeIn) {
  const nps = positive(nominalSizeIn, 'nominalSizeIn');
  return nps <= 8 ? nps : (16 + nps) / 3;
}

// NEMA SM 23 8.4.6.2: Dc from the total opening area; Dc up to 9 in, otherwise (18 + Dc) / 3.
export function nemaSm23CombinedEquivalentDiameterIn(nominalSizesIn) {
  const areaDiameter = Math.sqrt(nominalSizesIn.reduce((sum, nps) => sum + positive(nps, 'nominalSizeIn') ** 2, 0));
  return Object.freeze({
    areaEquivalentDiameterIn: areaDiameter,
    combinedEquivalentDiameterIn: areaDiameter <= 9 ? areaDiameter : (18 + areaDiameter) / 3,
  });
}

function normalizeNozzle(nozzle, index) {
  const label = `nozzles[${index}]`;
  return Object.freeze({
    id: String(nozzle?.id ?? index + 1),
    nominalSizeIn: positive(nozzle?.nominalSizeIn, `${label}.nominalSizeIn`),
    positionM: vector3(nozzle?.positionM, `${label}.positionM`),
    forceN: vector3(nozzle?.forceN, `${label}.forceN`),
    momentNm: vector3(nozzle?.momentNm, `${label}.momentNm`),
  });
}

function individualCheck(nozzle, factor) {
  const equivalentDiameterIn = nemaSm23IndividualEquivalentDiameterIn(nozzle.nominalSizeIn);
  const resultantForceLbf = magnitude(nozzle.forceN) * N_TO_LBF;
  const resultantMomentLbfFt = magnitude(nozzle.momentNm) * NM_TO_LBF_FT;
  const demand = 3 * resultantForceLbf + resultantMomentLbfFt;
  const allowable = factor * INDIVIDUAL_COEFFICIENT * equivalentDiameterIn;
  return Object.freeze({
    id: nozzle.id,
    equivalentDiameterIn,
    resultantForceLbf,
    resultantMomentLbfFt,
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

function componentChecks(forceLbf, momentLbfFt, dc, factor) {
  const c = NEMA_SM23_COMBINED_COMPONENT_COEFFICIENTS;
  const rows = [
    ['forceX', forceLbf[0], c.forceX], ['forceY', forceLbf[1], c.forceY], ['forceZ', forceLbf[2], c.forceZ],
    ['momentX', momentLbfFt[0], c.momentX], ['momentY', momentLbfFt[1], c.momentY], ['momentZ', momentLbfFt[2], c.momentZ],
  ];
  return Object.freeze(rows.map(([component, value, coefficient]) => {
    const allowable = factor * coefficient * dc;
    return Object.freeze({ component, demand: Math.abs(value), allowable, utilization: Math.abs(value) / allowable });
  }));
}

function combinedCheck(nozzles, factor) {
  const diameters = nemaSm23CombinedEquivalentDiameterIn(nozzles.map((item) => item.nominalSizeIn));
  const dc = diameters.combinedEquivalentDiameterIn;
  const loads = combinedLoads(nozzles);
  const forceLbf = loads.forceN.map((value) => value * N_TO_LBF);
  const momentLbfFt = loads.momentNm.map((value) => value * NM_TO_LBF_FT);
  const resultantDemand = 2 * magnitude(forceLbf) + magnitude(momentLbfFt);
  const resultantAllowable = factor * COMBINED_RESULTANT_COEFFICIENT * dc;
  const components = componentChecks(forceLbf, momentLbfFt, dc, factor);
  const componentUtilization = Math.max(...components.map((item) => item.utilization));
  return Object.freeze({
    ...diameters,
    combinedForceN: Object.freeze(loads.forceN),
    combinedMomentNm: Object.freeze(loads.momentNm),
    resultantForceLbf: magnitude(forceLbf),
    resultantMomentLbfFt: magnitude(momentLbfFt),
    resultantDemand,
    resultantAllowable,
    resultantUtilization: resultantDemand / resultantAllowable,
    components,
    componentUtilization,
    pass: resultantDemand <= resultantAllowable && componentUtilization <= 1,
  });
}

export function calculateNemaSm23NozzleLoads({ nozzles, allowableIncreaseFactor } = {}) {
  if (!Array.isArray(nozzles) || !nozzles.length) fail('nozzles', 'At least one nozzle is required.');
  const factor = positive(allowableIncreaseFactor, 'allowableIncreaseFactor');
  const normalized = nozzles.map(normalizeNozzle);
  if (new Set(normalized.map((item) => item.id)).size !== normalized.length) fail('nozzles', 'Nozzle ids must be unique.');
  const individual = Object.freeze(normalized.map((nozzle) => individualCheck(nozzle, factor)));
  const combined = combinedCheck(normalized, factor);
  const governingIndividual = individual.reduce((best, item) => (item.utilization > best.utilization ? item : best));
  return Object.freeze({
    ok: true,
    method: NEMA_SM23_METHOD,
    allowableIncreaseFactor: factor,
    nozzles: normalized,
    individual,
    combined,
    governingIndividualId: governingIndividual.id,
    governingUtilization: Math.max(governingIndividual.utilization, combined.resultantUtilization, combined.componentUtilization),
    pass: individual.every((item) => item.pass) && combined.pass,
  });
}
