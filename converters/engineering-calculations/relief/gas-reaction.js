// Gas / vapour relief valve reaction force (API 520 Part II open-discharge equations, US customary form),
// plus the closed-system steady momentum force and the dynamic "pop" force used in the RVCalc workbooks.
// Self-contained: no imports. Inputs and outputs are SI; the API equations are evaluated in their own units.

export const GAS_RELIEF_REACTION_METHOD = 'API520_PART2_OPEN_DISCHARGE_GAS_REACTION';

const LB_PER_KG = 1 / 0.45359237;
const IN2_PER_M2 = 1 / 0.00064516;
const PA_PER_PSI = 6894.757293168361;
const N_PER_LBF = 4.4482216152605;
const UNIVERSAL_GAS_CONSTANT = 8314.462618; // J/(kmol·K)

function fail(field, message) {
  const error = new RangeError(message);
  error.code = 'INPUT_INVALID';
  error.field = field;
  throw error;
}

function positive(value, field) {
  const number = Number(value);
  if (!Number.isFinite(number) || !(number > 0)) fail(field, `${field} must be greater than zero.`);
  return number;
}

function nonNegative(value, field) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) fail(field, `${field} must be zero or more.`);
  return number;
}

// Z is optional: blank means an ideal gas, and the result reports which one was used.
function compressibility(value) {
  if (value === undefined || value === null || value === '') return { compressibilityFactor: 1, compressibilityBasis: 'IDEAL_GAS' };
  return { compressibilityFactor: positive(value, 'compressibilityFactor'), compressibilityBasis: 'ENTERED' };
}

function normalize(input) {
  const k = positive(input.specificHeatRatio, 'specificHeatRatio');
  if (!(k > 1)) fail('specificHeatRatio', 'specificHeatRatio must be greater than 1.');
  return Object.freeze({
    massFlowKgS: positive(input.massFlowKgS, 'massFlowKgS'),
    temperatureK: positive(input.temperatureK, 'temperatureK'),
    specificHeatRatio: k,
    molecularWeight: positive(input.molecularWeight, 'molecularWeight'),
    setPressureGaugePa: nonNegative(input.setPressureGaugePa, 'setPressureGaugePa'),
    atmosphericPressurePa: positive(input.atmosphericPressurePa, 'atmosphericPressurePa'),
    exitAreaM2: positive(input.exitAreaM2, 'exitAreaM2'),
    closedSystemFlowAreaM2: positive(input.closedSystemFlowAreaM2, 'closedSystemFlowAreaM2'),
    dynamicLoadFactor: positive(input.dynamicLoadFactor, 'dynamicLoadFactor'),
    ...compressibility(input.compressibilityFactor),
  });
}

// API 520 Part II: F = (W/366)·√(kT/((k+1)M)) + A·P2, with W lb/h, T °R, A in², P2 psig;
// P2 (psia) = W/(366·A)·√(T/(k(k+1)M)).
function openDischarge(input) {
  const wLbH = input.massFlowKgS * 3600 * LB_PER_KG;
  const tR = input.temperatureK * 1.8;
  const areaIn2 = input.exitAreaM2 * IN2_PER_M2;
  const k = input.specificHeatRatio;
  const m = input.molecularWeight;
  const momentumLbf = (wLbH / 366) * Math.sqrt((k * tR) / ((k + 1) * m));
  const exitPressurePsia = (wLbH / (366 * areaIn2)) * Math.sqrt(tR / (k * (k + 1) * m));
  const exitPressureGaugePa = exitPressurePsia * PA_PER_PSI - input.atmosphericPressurePa;
  const pressureForceN = exitPressureGaugePa > 0 ? exitPressureGaugePa * input.exitAreaM2 : 0;
  return Object.freeze({
    momentumForceN: momentumLbf * N_PER_LBF,
    exitPressureGaugePa,
    pressureForceN,
  });
}

// Steady closed-system momentum force at the flow area, using the set-pressure gas density
// ρ = Ps·M/(Z·R·T): W²·Z·R·T/(M·Ps·A). The open-discharge equations above have no Z term.
function closedSystemForce(input) {
  const setPressureAbsPa = input.setPressureGaugePa + input.atmosphericPressurePa;
  const specificGasConstant = UNIVERSAL_GAS_CONSTANT / input.molecularWeight;
  return input.massFlowKgS ** 2 * input.compressibilityFactor * specificGasConstant * input.temperatureK / (setPressureAbsPa * input.closedSystemFlowAreaM2);
}

export function calculateGasReliefReaction(raw = {}) {
  const input = normalize(raw);
  const open = openDischarge(input);
  const openSystemForceN = open.momentumForceN + open.pressureForceN;
  const closedSystemForceN = closedSystemForce(input);
  const dynamicForceN = input.dynamicLoadFactor * open.momentumForceN;
  const cases = [
    ['OPEN_STEADY', openSystemForceN],
    ['CLOSED_STEADY', closedSystemForceN],
    ['DYNAMIC_POP', dynamicForceN],
  ];
  const governing = cases.reduce((best, item) => (item[1] > best[1] ? item : best));
  return Object.freeze({
    ok: true,
    method: GAS_RELIEF_REACTION_METHOD,
    inputs: input,
    ...open,
    exitPressureBelowAtmosphere: open.exitPressureGaugePa <= 0,
    openSystemForceN,
    closedSystemForceN,
    dynamicForceN,
    governingCase: governing[0],
    governingForceN: governing[1],
  });
}
