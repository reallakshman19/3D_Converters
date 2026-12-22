// Unified dispatcher for EI AVIFF 2nd Ed. Module T2.8 Surge & Momentum Changes.
import { calculateDryGasRapidOpening } from './dry-gas-opening.js';
import { calculateLiquidValveClosure } from './liquid-closure.js';
import { calculateLiquidValveOpening } from './liquid-opening.js';
import { normalizeSupportKey } from './limit-force.js';

export const T28_OPERATION_CASES = Object.freeze([
  'DRY_GAS_CLOSURE',
  'DRY_GAS_OPENING',
  'LIQUID_CLOSURE',
  'LIQUID_OPENING',
]);

function runDryGasOpening(input) {
  const supportKey = normalizeSupportKey(input.supportStiffness);
  if (!supportKey) {
    return Object.freeze({ ok: false, errors: [{ code: 'T28_INVALID_SUPPORT_STIFFNESS', message: 'Support stiffness must be STIFF, MEDIUM_STIFF, MEDIUM, or FLEXIBLE.' }] });
  }
  try {
    const insideDiameterMm = input.insideDiameterMm !== undefined && input.insideDiameterMm !== null && input.insideDiameterMm !== ''
      ? Number(input.insideDiameterMm)
      : Number(input.outsideDiameterMm) - 2 * Number(input.wallThicknessMm);
    const res = calculateDryGasRapidOpening({
      massFlowKgS: Number(input.massFlowKgS),
      gamma: Number(input.gamma),
      gasConstantJPerKmolK: input.gasConstantJPerKmolK !== undefined ? Number(input.gasConstantJPerKmolK) : 8314,
      upstreamTemperatureK: Number(input.upstreamTemperatureK),
      molecularWeightKgPerKmol: Number(input.molecularWeightKgPerKmol),
      outsideDiameterMm: Number(input.outsideDiameterMm),
      insideDiameterMm,
      wallThicknessMm: Number(input.wallThicknessMm),
      schedule40ThicknessMm: Number(input.schedule40ThicknessMm),
      supportStiffness: supportKey,
    });
    return Object.freeze({
      ok: true,
      methodId: 'VIB.SURGE.MOMENTUM',
      operationCase: 'DRY_GAS_OPENING',
      branch: 'DRY_GAS_RAPID_OPENING_MOMENTUM',
      peakForceKn: res.peakForceKn,
      psi: res.psi,
      theta: res.supportFactor,
      limitForceKn: res.limitForceKn,
      lof: res.lof,
      sbcAssessmentTriggered: res.lof >= 0.3,
      extentOfExcitation: 'Pipework up to two partial or full pipe supports upstream and downstream of valve (excluding spring/constant-load supports).',
    });
  } catch (error) {
    return Object.freeze({ ok: false, errors: [{ code: 'T28_DRY_GAS_INPUT_ERROR', message: error.message }] });
  }
}

export function calculateT28SurgeMomentum(input = {}) {
  const op = String(input.operationCase || '').trim().toUpperCase();
  if (!T28_OPERATION_CASES.includes(op)) {
    return Object.freeze({ ok: false, errors: [{ code: 'T28_INVALID_OPERATION_CASE', message: `operationCase must be one of ${T28_OPERATION_CASES.join(', ')}.` }] });
  }
  if (op === 'DRY_GAS_CLOSURE') {
    return Object.freeze({
      ok: true,
      methodId: 'VIB.SURGE.MOMENTUM',
      operationCase: op,
      branch: 'DRY_GAS_CLOSURE_NEGLIGIBLE',
      peakForceKn: 0,
      limitForceKn: null,
      lof: 0.0,
      sbcAssessmentTriggered: false,
      extentOfExcitation: 'Dry gas closure pressure surge compressed within gas phase; LOF = 0.0 per EI T2.8.1 p.63.',
    });
  }
  if (op === 'DRY_GAS_OPENING') return runDryGasOpening(input);
  const res = op === 'LIQUID_CLOSURE' ? calculateLiquidValveClosure(input) : calculateLiquidValveOpening(input);
  if (!res.ok) return res;
  return Object.freeze({ ...res, sbcAssessmentTriggered: res.lof >= 0.3 });
}
