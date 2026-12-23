// Common EI AVIFF 2nd Ed. Module T2.8 pipe limit-force (Flim) & support-factor calculation.
import { TRANSIENT_SUPPORT_FACTOR } from './dry-gas-opening.js';

export { TRANSIENT_SUPPORT_FACTOR };

export function normalizeSupportKey(supportStiffness) {
  const key = String(supportStiffness ?? '').trim().toUpperCase().replaceAll(/[\s-]+/gu, '_');
  return Object.hasOwn(TRANSIENT_SUPPORT_FACTOR, key) ? key : null;
}

export function calculateTransientLimitForce({
  outsideDiameterMm,
  wallThicknessMm,
  insideDiameterMm,
  schedule40ThicknessMm,
  supportStiffness,
} = {}) {
  const dext = Number(outsideDiameterMm);
  const t = Number(wallThicknessMm);
  const tSch40 = Number(schedule40ThicknessMm);
  const dint = insideDiameterMm !== undefined && insideDiameterMm !== null && insideDiameterMm !== ''
    ? Number(insideDiameterMm)
    : (dext - 2 * t);
  if (!(dext > 0) || !(t > 0) || !(tSch40 > 0) || !(dint > 0)) {
    return { ok: false, code: 'T28_INVALID_GEOMETRY', message: 'Pipe Dext, wall thickness T, Schedule 40 thickness, and Dint must be strictly positive.' };
  }
  const supportKey = normalizeSupportKey(supportStiffness);
  if (!supportKey) {
    return { ok: false, code: 'T28_INVALID_SUPPORT_STIFFNESS', message: 'Support stiffness must be STIFF, MEDIUM_STIFF, MEDIUM, or FLEXIBLE.' };
  }
  const theta = TRANSIENT_SUPPORT_FACTOR[supportKey];
  const psi = t / tSch40;
  const poly = 16.8 * (psi ** 3) - 1.81 * (psi ** 2) + 525 * psi + 25.3;
  const limitForceKn = (poly * dext * theta * Math.PI * (dint ** 2)) / 4e9;
  return Object.freeze({ ok: true, insideDiameterMm: dint, psi, theta, supportStiffness: supportKey, limitForceKn });
}
