// Analytical CAESAR II SDOF trapezoidal / triangular shock spectrum DLF & impulse calculator.
// Solves SDOF oscillator response u(t)/u_st via exact closed-form piecewise linear Duhamel integration.

function evalLinearPieceState(u0, v0, f0, slope, tau, wn, zeta, wd) {
  const a = f0 - (2 * zeta * slope) / wn;
  const c1 = u0 - a;
  const c2 = (v0 - slope + zeta * wn * c1) / wd;
  const decay = zeta === 0 ? 1 : Math.exp(-zeta * wn * tau);
  const cos = Math.cos(wd * tau);
  const sin = Math.sin(wd * tau);
  const u = a + slope * tau + decay * (c1 * cos + c2 * sin);
  const vH = decay * ((c2 * wd - zeta * wn * c1) * cos - (c1 * wd + zeta * wn * c2) * sin);
  return { u, v: slope + vH };
}

function sampleWindowMax(u0, v0, f0, slope, start, end, steps, args) {
  let maxAbs = 0;
  for (let i = 0; i <= steps; i += 1) {
    const tau = start + ((end - start) * i) / steps;
    const { u } = evalLinearPieceState(u0, v0, f0, slope, tau, ...args);
    const absU = Math.abs(u);
    if (absU > maxAbs) maxAbs = absU;
  }
  return maxAbs;
}

function scanPiecewiseSegment(state, f0, slope, dT, tn, args) {
  if (!(dT > 0)) return state;
  let maxAbs = Math.max(state.maxAbs, Math.abs(state.u));
  if (dT <= 4 * tn) {
    const steps = Math.max(80, Math.ceil((dT / tn) * 160));
    maxAbs = Math.max(maxAbs, sampleWindowMax(state.u, state.v, f0, slope, 0, dT, steps, args));
  } else {
    const win = 2 * tn;
    maxAbs = Math.max(maxAbs, sampleWindowMax(state.u, state.v, f0, slope, 0, win, 240, args));
    maxAbs = Math.max(maxAbs, sampleWindowMax(state.u, state.v, f0, slope, dT - win, dT, 240, args));
  }
  const end = evalLinearPieceState(state.u, state.v, f0, slope, dT, ...args);
  return { u: end.u, v: end.v, maxAbs: Math.max(maxAbs, Math.abs(end.u)) };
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
  if (!(tr >= 0) || !(tr + tf > 0) || !(fn > 0) || !(zeta >= 0 && zeta < 0.5)) return null;
  const td = 2 * tr + tf;
  const tn = 1 / fn;
  const wn = 2 * Math.PI * fn;
  const wd = wn * Math.sqrt(1 - zeta * zeta);
  const args = [wn, zeta, wd];
  const segments = tr > 0
    ? [[0, 1 / tr, tr], [1, 0, tf], [1, -1 / tr, tr], [0, 0, 1.5 * tn]]
    : [[1, 0, tf], [0, 0, 1.5 * tn]];
  let state = { u: 0, v: 0, maxAbs: 0 };
  for (const [f0, slope, dT] of segments) state = scanPiecewiseSegment(state, f0, slope, dT, tn, args);
  return Object.freeze({
    naturalFrequencyHz: fn,
    naturalPeriodMs: tn * 1000,
    pulseDurationMs: td * 1000,
    ratioTdToTn: td / tn,
    dlfMax: state.maxAbs,
    normalizedImpulseS: tr + tf,
    regime: td / tn < 0.3 ? 'IMPULSIVE' : td / tn <= 2.0 ? 'DYNAMIC_AMPLIFIED' : 'QUASI_STATIC',
  });
}
