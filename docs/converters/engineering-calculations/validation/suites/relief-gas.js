// Validation suite: gas/vapour relief valve reaction force (RELIEF.GAS.REACTION_FORCE).
// Cases come from the gas relief workbook fixture (two workbooks, three sheets) plus a closed-form hand case.

import { LBF_N, PSI_PA } from './units.js';

const inLbf = (key) => (result) => result.outputs[key] / LBF_N;
const out = (key) => (result) => result.outputs[key];

function imperialCase(item) {
  const e = item.expected;
  return {
    id: item.id, label: 'RVCalc Imperial sheet (exact API 520 Part II form)', basis: 'WORKBOOK', source: 'rvcalc', note: item.note,
    request: { inputs: item.inputs, inputUnits: item.inputUnits },
    checks: [
      { label: 'F1 momentum force', unit: 'lbf', expected: e.momentumForce, actual: inLbf('momentumForce'), tolerance: 1e-12 },
      { label: 'P2 exit pressure', unit: 'psig', expected: e.exitPressure_psig, actual: (result) => result.outputs.exitPressure / PSI_PA, tolerance: 1e-12 },
      { label: 'F2 pressure force', unit: 'lbf', expected: e.pressureForce, actual: inLbf('pressureForce'), tolerance: 1e-12 },
      { label: 'Open-system force F1 + F2', unit: 'lbf', expected: e.openSystemForce, actual: inLbf('openSystemForce'), tolerance: 1e-12 },
      { label: 'F4 dynamic (DLF × F1)', unit: 'lbf', expected: e.dynamicForce, actual: inLbf('dynamicForce'), tolerance: 1e-12 },
      { label: 'F3 closed-system force', unit: 'lbf', expected: e.closedSystemForce, actual: inLbf('closedSystemForce'), tolerance: 0.001, note: 'Sheet uses R = 1545.3/M and g = 32.2 (0.08 %).' },
      { label: 'Governing case', expected: 'DYNAMIC_POP', actual: out('governingCase') },
    ],
  };
}

function metricCase(item) {
  const e = item.expected;
  return {
    id: item.id, label: 'RVCalc Metric sheet (rounded constants)', basis: 'WORKBOOK', source: 'rvcalc', note: item.note,
    request: { inputs: item.inputs, inputUnits: item.inputUnits },
    checks: [
      { label: 'F1 momentum force', unit: 'N', expected: e.momentumForce, actual: out('momentumForce'), tolerance: 0.004, note: 'Sheet rounds 129.4 to 129 (0.32 %).' },
      { label: 'F4 dynamic (DLF × F1)', unit: 'N', expected: e.dynamicForce, actual: out('dynamicForce'), tolerance: 0.004 },
      { label: 'P2 exit pressure', unit: 'kPag', expected: e.exitPressure_kPag, actual: (result) => result.outputs.exitPressure / 1000, tolerance: 0.002, note: 'Sheet rounds 35.95 to 36 (0.1 %).' },
      { label: 'F2 pressure force (exit below atmosphere)', unit: 'N', expected: 0, actual: out('pressureForce'), tolerance: 0 },
      { label: 'F3 closed-system force', unit: 'N', expected: e.closedSystemForce, actual: out('closedSystemForce'), tolerance: 1e-5 },
    ],
  };
}

function revACase(item) {
  const e = item.expected;
  return {
    id: item.id, label: 'Relief Valve Reaction Force, Gas Flow Rev A', basis: 'WORKBOOK', source: 'gas-flow-rev-a', note: item.note,
    request: { inputs: item.inputs, inputUnits: item.inputUnits },
    checks: [
      { label: 'F1 momentum force', unit: 'lbf', expected: e.momentumForce, actual: inLbf('momentumForce'), tolerance: 1e-12 },
      { label: 'F4 dynamic (DLF × F1)', unit: 'lbf', expected: e.dynamicForce, actual: inLbf('dynamicForce'), tolerance: 1e-12 },
      { label: 'F3 closed-system force', unit: 'lbf', expected: e.closedSystemForce, actual: inLbf('closedSystemForce'), tolerance: 0.002, note: 'Sheet uses R = 1544/M and g = 32.2 (0.17 %).' },
    ],
  };
}

function handCase() {
  // Air-like gas: M = 28.97, T = 300 K, 2 kg/s through 0.001 m² at 10 bara.
  const density = 1e6 / ((8314.462618 / 28.97) * 300);
  const velocity = 2 / (density * 0.001);
  return {
    id: 'GAS_HAND_RHO_V2_A', label: 'Hand case: closed-system force = ρ v² A', basis: 'HAND', source: 'hand-closed-form',
    request: {
      inputs: {
        massFlowRate: 2, reliefTemperature: 300, specificHeatRatio: 1.4, molecularWeight: 28.97,
        setPressure: 1e6 - 101325, atmosphericPressure: 101325, dischargeExitArea: 0.01, closedSystemFlowArea: 0.001, dynamicLoadFactor: 1.5,
      },
    },
    checks: [
      { label: 'F3 = ρ v² A', unit: 'N', expected: density * velocity ** 2 * 0.001, actual: out('closedSystemForce'), tolerance: 1e-12 },
    ],
  };
}

function realGasCase() {
  // Same case with Z = 0.85: the density rises by 1/Z, so F3 = ρ v² A falls to Z times the ideal-gas force.
  const ideal = handCase();
  const density = 1e6 / (0.85 * (8314.462618 / 28.97) * 300);
  const velocity = 2 / (density * 0.001);
  return {
    id: 'GAS_HAND_REAL_GAS_Z', label: 'Hand case: typed Z = 0.85 in the closed-system force', basis: 'HAND', source: 'hand-closed-form',
    request: { inputs: { ...ideal.request.inputs, compressibilityFactor: 0.85, compressibilitySource: 'Hand case' } },
    checks: [
      { label: 'F3 = ρ v² A with ρ = Ps·M/(Z·R·T)', unit: 'N', expected: density * velocity ** 2 * 0.001, actual: out('closedSystemForce'), tolerance: 1e-12 },
      { label: 'Z is marked as typed in', unit: '', expected: 'ENTERED', actual: (result) => result.intermediates.compressibilityBasis },
    ],
  };
}

const BUILDERS = Object.freeze({ RVCALC_IMPERIAL: imperialCase, RVCALC_METRIC: metricCase, GAS_FLOW_REV_A: revACase });

export const RELIEF_GAS_VALIDATION_SUITE = Object.freeze({
  calculationId: 'RELIEF.GAS.REACTION_FORCE',
  title: 'Gas / vapour relief reaction force (API 520 Part II)',
  summary: 'Open-system momentum and pressure thrust, dynamic pop force and closed-system force, compared with two relief workbooks (three sheets).',
  fixtures: Object.freeze({ workbook: 'gas-relief-reaction-workbook-cases.json' }),
  sources: Object.freeze([
    { id: 'rvcalc', label: 'RVCalc -Metric.xlsx, Imperial and Metric sheets', detail: 'CRF-4-1, Extended calc2 (byte-identical to RVCalc - Revised.xlsx).' },
    { id: 'gas-flow-rev-a', label: 'Relief Valve Reaction Force Gas Flow Calculation Rev A.xls', detail: 'CRF-4-1, Enhanced stress report/extended calc, sheet RVALVE.' },
    { id: 'hand-closed-form', label: 'Closed-form hand case', detail: 'Gas density at set pressure and relieving temperature (ideal, or with a typed Z), F3 = ρ v² A.' },
  ]),
  scope: Object.freeze({
    covered: ['F1 momentum, P2 exit pressure, F2 pressure thrust (open system)', 'F4 = DLF × F1 (user-entered DLF, no default)', 'F3 closed-system force, with an ideal gas or a typed Z'],
    outOfScope: ['Gas Flow Rev A sheet’s own F2 (a different method, not compared)', 'Two-phase or liquid flow (liquid has its own calc)', 'Discharge piping and support design'],
  }),
  toleranceNote: 'Exact API 520 forms: 1e-12. Sheet-rounded constants: 0.1 % to 0.4 % as noted on each row.',
  buildCases: (fixtures) => [
    ...fixtures.workbook.cases.filter((item) => BUILDERS[item.id]).map((item) => BUILDERS[item.id](item)),
    handCase(),
    realGasCase(),
  ],
});
