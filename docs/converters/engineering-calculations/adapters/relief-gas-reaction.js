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
    'The closed-system force uses the gas density at set pressure and relieving temperature. Enter Z for a real gas or a mixture; blank uses Z = 1 (ideal gas), as the workbooks do. The open-system and pop forces follow the API equations, which have no Z.',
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
  number('compressibilityFactor', 'Compressibility factor Z (closed-system force)', 'dimensionless', null, {
    required: false, minExclusive: 0, help: 'Z of the gas or mixture at set pressure and relieving temperature, from your process data. Blank uses Z = 1 (ideal gas) and the result says so.',
  }),
  { key: 'compressibilitySource', label: 'Where Z comes from', type: 'string', required: false, help: 'For example the process simulation or datasheet, with its number and revision.' },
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
    compressibilityFactor: input.compressibilityFactor,
  };
}

function compressibilityWarning(result, source) {
  if (result.inputs.compressibilityBasis === 'IDEAL_GAS') {
    return [{ code: 'IDEAL_GAS_Z_1_USED', message: 'Z was left blank, so the closed-system force F3 uses an ideal gas (Z = 1). F3 changes in direct proportion to Z, so a Z above 1 gives a higher force.' }];
  }
  return source?.trim() ? [] : [{ code: 'COMPRESSIBILITY_SOURCE_NOT_STATED', message: 'Z was typed without its source. Fill in "Where Z comes from" so the record shows it.' }];
}

function warnings(result, source) {
  const exit = result.exitPressureBelowAtmosphere
    ? [{ code: 'EXIT_PRESSURE_BELOW_ATMOSPHERE', message: 'Calculated exit pressure is at or below atmospheric, so the pressure force F2 is zero.' }]
    : [];
  return [...exit, ...compressibilityWarning(result, source)];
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
    intermediates: {
      exitPressureBelowAtmosphere: result.exitPressureBelowAtmosphere,
      compressibilityFactor: result.inputs.compressibilityFactor,
      compressibilityBasis: result.inputs.compressibilityBasis,
    },
    checks: [],
    assessment: null,
    warnings: warnings(result, input.compressibilitySource),
    qualification: composeEngineeringQualification({
      method: 'BENCHMARK_ONLY',
      data: 'BENCHMARK_ONLY',
      designAuthority: false,
      reasons: ['RVCALC_AND_GAS_FLOW_WORKBOOKS_REPRODUCED', 'API520_PART2_TEXT_NOT_IN_CONTROLLED_PACKAGE', 'NOT_DESIGN_AUTHORITY'],
    }),
    provenance: {
      domainApi: 'relief/gas-reaction:calculateGasReliefReaction',
      ...(result.inputs.compressibilityBasis === 'ENTERED' ? { compressibilitySource: input.compressibilitySource?.trim() || null } : {}),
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
    methodRevision: 'api520-part2-gas-reaction-benchmark-v2',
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
