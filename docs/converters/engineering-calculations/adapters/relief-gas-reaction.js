import { ENGINEERING_CALCULATION_CONTRACT_VERSION } from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import { calculateGasReliefReaction } from '../relief/gas-reaction.js';

export const RELIEF_GAS_REACTION_ENGINEERING_CALCULATION_ID = 'RELIEF.GAS.REACTION_FORCE';

const AUTHORITY = Object.freeze({
  calculationState: 'BENCHMARK_ONLY',
  qualificationState: 'BENCHMARK_ONLY',
  codeCompliance: false,
});

const APPLICABILITY = Object.freeze({
  description: 'Reaction force at a gas or vapour relief valve discharge: open-system steady force (API 520 Part II momentum + exit pressure), closed-system steady momentum force, and dynamic "pop" force.',
  limitations: Object.freeze([
    'Benchmark-only: reproduces the RVCalc (Imperial and Metric) and Gas Flow Rev A workbooks; the API 520 Part II text itself is not in the controlled package, so this is not Code or design authority.',
    'Vapour or gas discharge only; not for two-phase or liquid flow.',
    'Use the rated (actual) relieving flow for one valve; in multi-valve systems divide the total by the number of valves relieving.',
    'Set pressure is used without overpressure accumulation, as in the workbooks (adding it lowers the closed-system force).',
    'Exit pressure below atmospheric gives zero pressure force.',
    'Dynamic force = dynamic load factor × momentum force, as in the workbooks; the factor is entered by the user.',
    'The force acts along the discharge pipe axis at the exit; elbow and support loads in the discharge piping are not evaluated.',
  ]),
});

function number(key, label, quantity, canonicalUnit, extra = {}) {
  return { key, label, type: 'number', required: true, quantity, canonicalUnit, ...extra };
}

const INPUTS = Object.freeze([
  number('massFlowRate', 'Relieving mass flow rate (one valve)', 'mass_flow', 'kg/s', { minExclusive: 0 }),
  number('reliefTemperature', 'Relieving temperature', 'temperature', 'K', { minExclusive: 0 }),
  number('specificHeatRatio', 'Ratio of specific heats k (Cp/Cv)', 'dimensionless', null, { minExclusive: 1 }),
  number('molecularWeight', 'Molecular weight', 'dimensionless', null, { minExclusive: 0 }),
  number('setPressure', 'Set pressure (gauge)', 'pressure', 'Pa', { pressureReference: 'gauge', min: 0 }),
  number('atmosphericPressure', 'Atmospheric pressure (absolute)', 'pressure', 'Pa', {
    pressureReference: 'absolute', minExclusive: 0, help: 'Standard atmosphere is 101.325 kPa (14.7 psia).',
  }),
  number('dischargeExitArea', 'Discharge pipe exit flow area', 'area', 'm2', { minExclusive: 0 }),
  number('closedSystemFlowArea', 'Flow area for closed-system force', 'area', 'm2', {
    minExclusive: 0, help: 'RVCalc uses the valve orifice area (API letter); the Gas Flow Rev A sheet uses the valve inlet flow area.',
  }),
  number('dynamicLoadFactor', 'Dynamic load factor for the pop force', 'dimensionless', null, {
    minExclusive: 0, help: 'The workbooks use 2.0. Enter the value from your project basis or a dynamic analysis.',
  }),
]);

function forceOutput(key, label) {
  return { key, label, type: 'number', quantity: 'force', canonicalUnit: 'N' };
}

const OUTPUTS = Object.freeze([
  forceOutput('momentumForce', 'Momentum force F1'),
  { key: 'exitPressure', label: 'Exit static pressure (gauge)', type: 'number', quantity: 'pressure', canonicalUnit: 'Pa' },
  forceOutput('pressureForce', 'Exit pressure force F2'),
  forceOutput('openSystemForce', 'Open system steady force F1 + F2'),
  forceOutput('closedSystemForce', 'Closed system steady force F3'),
  forceOutput('dynamicForce', 'Dynamic pop force F4'),
  { key: 'governingCase', label: 'Largest force case', type: 'string' },
  forceOutput('governingForce', 'Largest force'),
]);

function kernelInputs(input) {
  return {
    massFlowKgS: input.massFlowRate,
    temperatureK: input.reliefTemperature,
    specificHeatRatio: input.specificHeatRatio,
    molecularWeight: input.molecularWeight,
    setPressureGaugePa: input.setPressure,
    atmosphericPressurePa: input.atmosphericPressure,
    exitAreaM2: input.dischargeExitArea,
    closedSystemFlowAreaM2: input.closedSystemFlowArea,
    dynamicLoadFactor: input.dynamicLoadFactor,
  };
}

function warnings(result) {
  return result.exitPressureBelowAtmosphere
    ? [{ code: 'EXIT_PRESSURE_BELOW_ATMOSPHERE', message: 'Calculated exit pressure is at or below atmospheric, so the pressure force F2 is zero.' }]
    : [];
}

function calculate(input) {
  const result = calculateGasReliefReaction(kernelInputs(input));
  return {
    ok: true,
    outputs: {
      momentumForce: result.momentumForceN,
      exitPressure: result.exitPressureGaugePa,
      pressureForce: result.pressureForceN,
      openSystemForce: result.openSystemForceN,
      closedSystemForce: result.closedSystemForceN,
      dynamicForce: result.dynamicForceN,
      governingCase: result.governingCase,
      governingForce: result.governingForceN,
    },
    intermediates: { exitPressureBelowAtmosphere: result.exitPressureBelowAtmosphere },
    checks: [],
    assessment: null,
    warnings: warnings(result),
    qualification: composeEngineeringQualification({
      method: 'BENCHMARK_ONLY',
      data: 'BENCHMARK_ONLY',
      designAuthority: false,
      reasons: ['RVCALC_AND_GAS_FLOW_WORKBOOKS_REPRODUCED', 'API520_PART2_TEXT_NOT_IN_CONTROLLED_PACKAGE', 'NOT_DESIGN_AUTHORITY'],
    }),
    provenance: {
      domainApi: 'relief/gas-reaction:calculateGasReliefReaction',
      validationBasis: 'RVCALC_IMPERIAL_METRIC_AND_GAS_FLOW_REV_A',
    },
    evidence: { domainResult: result, authorityBoundary: 'BENCHMARK_ONLY_NOT_CODE_OR_DESIGN_AUTHORITY' },
  };
}

function definition() {
  return {
    contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
    id: RELIEF_GAS_REACTION_ENGINEERING_CALCULATION_ID,
    family: 'RELIEF',
    name: 'Gas / Vapour Relief Valve Reaction Force',
    shortName: 'Gas Relief Reaction',
    methodRevision: 'api520-part2-gas-reaction-benchmark-v1',
    purpose: 'Calculate the reaction force at a gas or vapour relief valve discharge for open, closed and dynamic pop conditions.',
    authority: AUTHORITY,
    applicability: APPLICABILITY,
    inputs: INPUTS,
    outputs: OUTPUTS,
    calculate,
  };
}

export function createReliefGasReactionEngineeringCalculationDefinition() {
  return definition();
}

export const RELIEF_GAS_REACTION_ENGINEERING_CALCULATION_DEFINITION = definition();
