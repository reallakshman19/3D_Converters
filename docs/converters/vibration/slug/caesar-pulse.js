// Analytical CAESAR II SDOF trapezoidal / triangular shock spectrum DLF & impulse calculator.
// Solves undamped SDOF oscillator response u(t)/u_st via exact step/ramp Duhamel piecewise integration.

function evalTrapezoidForceRatio(tS, trS, tfS) {
  if (tS <= 0) return 0;
  if (tS < trS) return tS / trS;
  if (tS <= trS + tfS) return 1;
  const tEnd = 2 * trS + tfS;
  if (tS < tEnd) return (tEnd - tS) / trS;
  return 0;
}

export function computeTrapezoidalPulseDlf({
  rampTimeMs,
  fullLoadTimeMs = 0,
  naturalFrequencyHz,
  dampingRatio = 0,
} = {}) {
  const tr = Number(rampTimeMs) / 1000;
  const tf = Math.max(0, Number(fullLoadTimeMs) / 1000);
  const fn = Number(naturalFrequencyHz);
  const zeta = Number(dampingRatio ?? 0);
  if (!(tr > 0) || !(fn > 0) || !(zeta >= 0 && zeta < 0.5)) {
    return null;
  }
  const td = 2 * tr + tf;
  const tn = 1 / fn;
  const wn = 2 * Math.PI * fn;
  const steps = Math.min(4000, Math.max(400, Math.ceil((td + 1.5 * tn) / (Math.min(tr, tn) / 25))));
  const totalT = td + 1.25 * tn;
  const dt = totalT / steps;
  let u = 0;
  let v = 0;
  let maxAbs = 0;
  for (let i = 0; i < steps; i += 1) {
    const fMid = evalTrapezoidForceRatio((i + 0.5) * dt, tr, tf);
    const a1 = (wn * wn) * fMid - 2 * zeta * wn * v - (wn * wn) * u;
    const uMid = u + 0.5 * dt * v;
    const vMid = v + 0.5 * dt * a1;
    const aMid = (wn * wn) * fMid - 2 * zeta * wn * vMid - (wn * wn) * uMid;
    u += dt * vMid;
    v += dt * aMid;
    const absU = Math.abs(u);
    if (absU > maxAbs) maxAbs = absU;
  }
  const impulseNsPerN = 0.5 * tr + tf + 0.5 * tr;
  return Object.freeze({
    naturalFrequencyHz: fn,
    naturalPeriodMs: tn * 1000,
    pulseDurationMs: td * 1000,
    ratioTdToTn: td / tn,
    dlfMax: maxAbs,
    normalizedImpulseS: impulseNsPerN,
    regime: td / tn < 0.3 ? 'IMPULSIVE' : td / tn <= 2.0 ? 'DYNAMIC_AMPLIFIED' : 'QUASI_STATIC',
  });
}
