import { ENGINEERING_CALCULATION_CONTRACT_VERSION } from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import { calculateLiquidReliefReaction } from '../relief/liquid-reaction.js';

export const RELIEF_LIQUID_REACTION_ENGINEERING_CALCULATION_ID = 'RELIEF.LIQUID.REACTION_FORCE';

const AUTHORITY = Object.freeze({
  calculationState: 'BENCHMARK_ONLY',
  qualificationState: 'BENCHMARK_ONLY',
  codeCompliance: false,
});

const APPLICABILITY = Object.freeze({
  description: 'Reaction force at a liquid relief valve discharge: Bernoulli discharge velocity across the valve, steady momentum force, dynamic force and its horizontal and vertical components.',
  limitations: Object.freeze([
    'Benchmark-only: reproduces the ITHACA Liquid Relief and AMEC Liquid Flow Rev A workbooks. API 520 Part II gives no liquid reaction force equation, so this is a workbook method, not Code or design authority.',
    'Non-flashing, incompressible liquid only; not for gas, vapour, flashing or two-phase flow.',
    'Velocity from Bernoulli with the liquid at rest at the valve inlet and no friction losses, which overstates velocity and force.',
    'No exit pressure force is added; the discharge is taken at the entered discharge pressure.',
    'Use the flow for one valve; in multi-valve systems divide the total by the number of valves relieving. Flow is scaled by selected orifice area / required orifice area.',
    'Dynamic force = dynamic load factor × steady force; the factor is entered by the user.',
    'Components use the entered angle from horizontal; elbow and support loads in the discharge piping are not evaluated.',
  ]),
});

function number(key, label, quantity, canonicalUnit, extra = {}) {
  return { key, label, type: 'number', required: true, quantity, canonicalUnit, ...extra };
}

const INPUTS = Object.freeze([
  number('requiredMassFlowRate', 'Required relieving mass flow rate (one valve)', 'mass_flow', 'kg/s', { minExclusive: 0 }),
  number('requiredOrificeArea', 'Required orifice area (Ar)', 'area', 'm2', {
    minExclusive: 0, help: 'Enter the selected area here too if the flow above is already the rated flow of the selected orifice.',
  }),
  number('selectedOrificeArea', 'Selected (actual) orifice area (A)', 'area', 'm2', {
    minExclusive: 0, help: 'API 526 letter areas, e.g. F = 0.307 in², N = 4.34 in² (as listed in both workbooks).',
  }),
  number('inletPressure', 'Valve inlet pressure (absolute)', 'pressure', 'Pa', {
    pressureReference: 'absolute', minExclusive: 0, help: 'Set pressure, absolute. Rev A uses set pressure (abs); ITHACA uses gauge pressure difference + 1 bar.',
  }),
  number('dischargePressure', 'Discharge line pressure (absolute)', 'pressure', 'Pa', {
    pressureReference: 'absolute', min: 0, help: 'Both workbooks use 0 (a conservative lower bound). Atmospheric is 101.325 kPa.',
  }),
  number('density', 'Liquid density', 'density', 'kg/m3', { minExclusive: 0 }),
  number('dynamicLoadFactor', 'Dynamic load factor', 'dimensionless', null, {
    minExclusive: 0, help: 'Both workbooks use 2.0 (Rev A note 4: justify any lower value). Enter the value from your project basis.',
  }),
  number('componentAngle', 'Angle of reaction force from horizontal', 'dimensionless', null, {
    min: 0, max: 90, help: 'Degrees. Both workbooks resolve the force at 45° (factor 0.707).',
  }),
]);

function out(key, label, quantity = 'force', canonicalUnit = 'N') {
  return { key, label, type: 'number', quantity, canonicalUnit };
}

const OUTPUTS = Object.freeze([
  out('actualMassFlowRate', 'Actual mass flow G = Gr × A / Ar', 'mass_flow', 'kg/s'),
  out('pressureDrop', 'Pressure drop across valve', 'pressure', 'Pa'),
  out('dischargeVelocity', 'Discharge velocity √(2ΔP/ρ)', 'velocity', 'm/s'),
  out('steadyForce', 'Steady reaction force R = G·v'),
  out('dynamicForce', 'Dynamic reaction force DLF × R'),
  out('steadyHorizontalForce', 'Steady horizontal component'),
  out('steadyVerticalForce', 'Steady vertical component'),
  out('dynamicHorizontalForce', 'Dynamic horizontal component'),
  out('dynamicVerticalForce', 'Dynamic vertical component'),
]);

function kernelInputs(input) {
  return {
    requiredMassFlowKgS: input.requiredMassFlowRate,
    requiredOrificeAreaM2: input.requiredOrificeArea,
    selectedOrificeAreaM2: input.selectedOrificeArea,
    inletPressureAbsPa: input.inletPressure,
    dischargePressureAbsPa: input.dischargePressure,
    densityKgM3: input.density,
    dynamicLoadFactor: input.dynamicLoadFactor,
    componentAngleDeg: input.componentAngle,
  };
}

function warnings(result) {
  const list = [];
  if (result.inputs.selectedOrificeAreaM2 < result.inputs.requiredOrificeAreaM2) {
    list.push({ code: 'SELECTED_ORIFICE_SMALLER_THAN_REQUIRED', message: 'Selected orifice area is smaller than the required area, so the scaled flow is below the required flow.' });
  }
  return list;
}

function calculate(input) {
  const result = calculateLiquidReliefReaction(kernelInputs(input));
  return {
    ok: true,
    outputs: {
      actualMassFlowRate: result.actualMassFlowKgS,
      pressureDrop: result.pressureDropPa,
      dischargeVelocity: result.dischargeVelocityMS,
      steadyForce: result.steadyForceN,
      dynamicForce: result.dynamicForceN,
      steadyHorizontalForce: result.steadyHorizontalForceN,
      steadyVerticalForce: result.steadyVerticalForceN,
      dynamicHorizontalForce: result.dynamicHorizontalForceN,
      dynamicVerticalForce: result.dynamicVerticalForceN,
    },
    intermediates: { jetArea: result.jetAreaM2 },
    checks: [],
    assessment: null,
    warnings: warnings(result),
    qualification: composeEngineeringQualification({
      method: 'BENCHMARK_ONLY',
      data: 'BENCHMARK_ONLY',
      designAuthority: false,
      reasons: ['ITHACA_AND_LIQUID_FLOW_REV_A_WORKBOOKS_REPRODUCED', 'NO_API520_LIQUID_REACTION_EQUATION', 'NOT_DESIGN_AUTHORITY'],
    }),
    provenance: {
      domainApi: 'relief/liquid-reaction:calculateLiquidReliefReaction',
      validationBasis: 'ITHACA_LIQUID_RELIEF_AND_LIQUID_FLOW_REV_A',
    },
    evidence: { domainResult: result, authorityBoundary: 'BENCHMARK_ONLY_NOT_CODE_OR_DESIGN_AUTHORITY' },
  };
}

function definition() {
  return {
    contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
    id: RELIEF_LIQUID_REACTION_ENGINEERING_CALCULATION_ID,
    family: 'RELIEF',
    name: 'Liquid Relief Valve Reaction Force',
    shortName: 'Liquid Relief Reaction',
    methodRevision: 'bernoulli-momentum-liquid-reaction-benchmark-v1',
    purpose: 'Calculate the steady and dynamic reaction force, with horizontal and vertical components, at a liquid relief valve discharge.',
    authority: AUTHORITY,
    applicability: APPLICABILITY,
    inputs: INPUTS,
    outputs: OUTPUTS,
    calculate,
  };
}

export function createReliefLiquidReactionEngineeringCalculationDefinition() {
  return definition();
}

export const RELIEF_LIQUID_REACTION_ENGINEERING_CALCULATION_DEFINITION = definition();
