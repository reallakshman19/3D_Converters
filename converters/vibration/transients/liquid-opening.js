// EI AVIFF 2nd Ed. Module T2.8 Flowchart T2-8: Liquid or Multiphase Valve Opening.
import { calculateTransientLimitForce } from './limit-force.js';

export function calculateLiquidValveOpening(input = {}) {
  const lim = calculateTransientLimitForce(input);
  if (!lim.ok) return Object.freeze({ ok: false, errors: [lim] });
  const rho = Number(input.densityKgM3);
  const massFlowKgS = Number(input.massFlowKgS);
  const deltaPPa = Number(input.staticPressureDropPa ?? input.deltaPPa);
  if (!(rho > 0) || !(massFlowKgS > 0) || !(deltaPPa > 0)) {
    return Object.freeze({
      ok: false,
      errors: [{ code: 'T28_INVALID_LIQUID_OPENING_INPUTS', message: 'densityKgM3, massFlowKgS, and staticPressureDropPa must be strictly positive.' }],
    });
  }
  const peakForceKn = (1 / 1.58) * massFlowKgS * Math.sqrt((deltaPPa / 100000) / rho);
  return Object.freeze({
    ok: true,
    methodId: 'VIB.SURGE.MOMENTUM',
    operationCase: 'LIQUID_OPENING',
    branch: 'LIQUID_VALVE_OPENING_MOMENTUM',
    peakForceKn,
    psi: lim.psi,
    theta: lim.theta,
    limitForceKn: lim.limitForceKn,
    lof: peakForceKn / lim.limitForceKn,
    cavitationFlashingAssessmentRequired: true,
    extentOfExcitation: 'Pipework up to two partial or full pipe supports upstream and downstream of valve (excluding spring/constant-load supports); check Section T2.9 Cavitation & Flashing.',
  });
}
