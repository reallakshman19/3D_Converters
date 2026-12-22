// Single-elbow slug momentum reaction (momentum balance on a bend; ITHACA slug loads workbook form).
// Fx = DLF rho A v^2 (1 - cos theta), Fy = DLF rho A v^2 sin theta, written with half angles as the workbook does.
// The dynamic load factor is an engineering input: no default.
function buildElbowMomentumResult(rho, d, v, thetaDeg, dlf) {
  const areaM2 = (Math.PI / 4) * (d ** 2);
  const halfRad = ((thetaDeg / 2) * Math.PI) / 180;
  const sinHalf = Math.sin(halfRad);
  const cosHalf = Math.cos(halfRad);
  const ka = 2 * dlf * sinHalf * sinHalf;
  const kp = 2 * dlf * sinHalf * cosHalf;
  const momentumFactor = (rho / 1000) * areaM2 * (v ** 2);
  const fxKn = momentumFactor * ka;
  const fyKn = momentumFactor * kp;
  return Object.freeze({
    ok: true,
    method: 'SINGLE_ELBOW_MOMENTUM',
    areaM2,
    elbowAngleDeg: thetaDeg,
    dynamicFactor: dlf,
    ka,
    kp,
    fxKn,
    fyKn,
    resultantKn: Math.hypot(fxKn, fyKn),
  });
}

export function calculateSingleElbowSlugLoad({
  densityKgM3, insideDiameterM, velocityMS, elbowAngleDeg, dynamicFactor,
} = {}) {
  const rho = Number(densityKgM3);
  const d = Number(insideDiameterM);
  const v = Number(velocityMS);
  const thetaDeg = Number(elbowAngleDeg);
  const dlf = dynamicFactor === null || dynamicFactor === undefined || dynamicFactor === '' ? NaN : Number(dynamicFactor);
  if (!(rho > 0) || !(d > 0) || !(v > 0) || !(thetaDeg > 0 && thetaDeg <= 180) || !(dlf > 0)) {
    return Object.freeze({
      ok: false,
      errors: [{ code: 'SLUG_INVALID_ELBOW_INPUT', message: 'rho, insideDiameterM, velocityMS, elbowAngleDeg (0..180], and dynamicFactor must be strictly positive.' }],
    });
  }
  return buildElbowMomentumResult(rho, d, v, thetaDeg, dlf);
}
