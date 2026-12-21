// Audit F05: when both a velocity and mass-flow data are supplied, the two
// readings must describe the same steady through-flow. A disagreement is a
// contradictory input, not a silent velocity override. The caller may resolve
// it explicitly with flowBasis = VELOCITY | MASS_FLOW; the residual is always
// reported.
import { resolveFitMultiphaseResolutionMode } from './applicability.js';

export const FIT_FLOW_BASES = Object.freeze(['VELOCITY', 'MASS_FLOW']);
export const FIT_FLOW_CONTINUITY_DEFAULT_RELATIVE_TOLERANCE = 0.02;
const ABSOLUTE_FLOOR_MS = 1e-3;

function defined(value) {
  return value !== undefined && value !== null;
}

function ratio(massFlow, density) {
  return defined(massFlow) && defined(density) && density > 0 ? massFlow / density : null;
}

function aggregateMode(input) {
  return input.phase === 'MULTIPHASE'
    && resolveFitMultiphaseResolutionMode(input).mode === 'AGGREGATE_EFFECTIVE';
}

export function fitMassDerivedVolumetricFlow(input) {
  if (input.phase !== 'MULTIPHASE' || aggregateMode(input)) {
    return ratio(input.massFlowKgS, input.densityKgM3);
  }
  const gas = ratio(input.gasMassFlowKgS, input.gasDensityKgM3);
  const liquid = ratio(input.liquidMassFlowKgS, input.liquidDensityKgM3);
  if (gas === null && liquid === null) return null;
  return (gas ?? 0) + (liquid ?? 0);
}

function conflictError(details) {
  return Object.freeze({
    code: 'FIT_FLOW_CONTINUITY_CONFLICT',
    field: 'fluidVelocityMS',
    message: 'Fluid velocity and mass flow / density describe different through-flows; select flowBasis VELOCITY or MASS_FLOW, or correct the inputs.',
    details,
  });
}

function invalidBasisError(flowBasis) {
  return Object.freeze({
    code: 'FIT_FLOW_BASIS_INVALID',
    field: 'flowBasis',
    message: `flowBasis must be one of ${FIT_FLOW_BASES.join(', ')}.`,
    details: { received: flowBasis },
  });
}

function tolerance(input) {
  const value = input.flowContinuityTolerance;
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value : FIT_FLOW_CONTINUITY_DEFAULT_RELATIVE_TOLERANCE;
}

export function evaluateFitFlowContinuity(input, flowAreaM2) {
  const flowBasis = input.flowBasis ?? null;
  if (flowBasis !== null && !FIT_FLOW_BASES.includes(flowBasis)) {
    return Object.freeze({ ok: false, error: invalidBasisError(flowBasis) });
  }
  const volumetric = fitMassDerivedVolumetricFlow(input);
  if (!defined(input.fluidVelocityMS) || volumetric === null) {
    return Object.freeze({ ok: true, state: 'SINGLE_BASIS', selectedBasis: null, residual: null });
  }
  const derivedVelocityMS = volumetric / flowAreaM2;
  const absolute = Math.abs(input.fluidVelocityMS - derivedVelocityMS);
  const scale = Math.max(Math.abs(derivedVelocityMS), Math.abs(input.fluidVelocityMS));
  const relative = scale > 0 ? absolute / scale : 0;
  const relativeTolerance = tolerance(input);
  const residual = Object.freeze({
    suppliedVelocityMS: input.fluidVelocityMS,
    massDerivedVelocityMS: derivedVelocityMS,
    absoluteResidualMS: absolute,
    relativeResidual: relative,
    relativeTolerance,
  });
  if (absolute <= ABSOLUTE_FLOOR_MS || relative <= relativeTolerance) {
    return Object.freeze({ ok: true, state: 'CONSISTENT', selectedBasis: 'VELOCITY', residual });
  }
  if (!flowBasis) return Object.freeze({ ok: false, error: conflictError(residual), residual });
  return Object.freeze({
    ok: true,
    state: 'CONFLICT_USER_SELECTED_BASIS',
    selectedBasis: flowBasis,
    residual,
    warning: Object.freeze({
      code: 'FIT_FLOW_BASIS_CONFLICT_USER_SELECTED',
      message: `Velocity and mass flow disagree; calculated on the user-selected ${flowBasis} basis.`,
      details: residual,
    }),
  });
}
