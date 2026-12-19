// Liquid relief valve reaction force: Bernoulli discharge velocity across the valve and momentum force,
// as in the ITHACA Liquid Relief and AMEC Liquid Flow Rev A workbooks. Self-contained: no imports. SI in and out.
//
//   G = Gr · A / Ar                 actual (rated) flow through the selected orifice
//   v = √(2 · (Ps − PD) / ρ)       incompressible Bernoulli, valve inlet at rest, no losses
//   R = G · v                       steady momentum reaction force (equals ρ · Aj · v² for the jet)
//   R_dyn = DLF · R                 dynamic load factor entered by the user
//   components at angle θ from horizontal: R·cosθ and R·sinθ (both workbooks use 45°, 0.707)

export const LIQUID_RELIEF_REACTION_METHOD = 'BERNOULLI_MOMENTUM_LIQUID_RELIEF_REACTION';

function fail(field, message) {
  const error = new RangeError(message);
  error.code = 'INPUT_INVALID';
  error.field = field;
  throw error;
}

function finite(value, field) {
  const number = Number(value);
  if (!Number.isFinite(number)) fail(field, `${field} must be a finite number.`);
  return number;
}

function positive(value, field) {
  const number = finite(value, field);
  if (!(number > 0)) fail(field, `${field} must be greater than zero.`);
  return number;
}

function nonNegative(value, field) {
  const number = finite(value, field);
  if (number < 0) fail(field, `${field} must be zero or more.`);
  return number;
}

function normalize(input) {
  const inletPressureAbsPa = positive(input.inletPressureAbsPa, 'inletPressureAbsPa');
  const dischargePressureAbsPa = nonNegative(input.dischargePressureAbsPa, 'dischargePressureAbsPa');
  if (!(inletPressureAbsPa > dischargePressureAbsPa)) {
    fail('dischargePressureAbsPa', 'dischargePressureAbsPa must be lower than inletPressureAbsPa.');
  }
  const componentAngleDeg = finite(input.componentAngleDeg, 'componentAngleDeg');
  if (componentAngleDeg < 0 || componentAngleDeg > 90) fail('componentAngleDeg', 'componentAngleDeg must be between 0 and 90 degrees.');
  return Object.freeze({
    requiredMassFlowKgS: positive(input.requiredMassFlowKgS, 'requiredMassFlowKgS'),
    requiredOrificeAreaM2: positive(input.requiredOrificeAreaM2, 'requiredOrificeAreaM2'),
    selectedOrificeAreaM2: positive(input.selectedOrificeAreaM2, 'selectedOrificeAreaM2'),
    inletPressureAbsPa,
    dischargePressureAbsPa,
    densityKgM3: positive(input.densityKgM3, 'densityKgM3'),
    dynamicLoadFactor: positive(input.dynamicLoadFactor, 'dynamicLoadFactor'),
    componentAngleDeg,
  });
}

export function calculateLiquidReliefReaction(raw = {}) {
  const input = normalize(raw);
  const actualMassFlowKgS = input.requiredMassFlowKgS * input.selectedOrificeAreaM2 / input.requiredOrificeAreaM2;
  const pressureDropPa = input.inletPressureAbsPa - input.dischargePressureAbsPa;
  const dischargeVelocityMS = Math.sqrt(2 * pressureDropPa / input.densityKgM3);
  const steadyForceN = actualMassFlowKgS * dischargeVelocityMS;
  const dynamicForceN = input.dynamicLoadFactor * steadyForceN;
  const angle = input.componentAngleDeg * Math.PI / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return Object.freeze({
    ok: true,
    method: LIQUID_RELIEF_REACTION_METHOD,
    inputs: input,
    actualMassFlowKgS,
    pressureDropPa,
    dischargeVelocityMS,
    jetAreaM2: actualMassFlowKgS / (input.densityKgM3 * dischargeVelocityMS),
    steadyForceN,
    dynamicForceN,
    steadyHorizontalForceN: steadyForceN * cos,
    steadyVerticalForceN: steadyForceN * sin,
    dynamicHorizontalForceN: dynamicForceN * cos,
    dynamicVerticalForceN: dynamicForceN * sin,
  });
}
