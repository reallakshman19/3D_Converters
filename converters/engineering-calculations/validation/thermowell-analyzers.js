// Step breakdowns for the thermowell scope and stress calcs. Every value is read from the result. The formatter
// passes in its own { step, fmtVal }, so this file does not import it back.

function thermowellAnalysis({ step }, o = {}, i = {}) {
  const verdict = i.inScope ? 'inside the PTC 19.3 TW-2016 scope' : `${o.outsideScopeCount ?? 0} limit(s) outside the scope`;
  return [
    step('Minimum wall', '(B - d) / 2, at least 3 mm', o.wallMm, 'mm'),
    step('Aspect ratio', 'L / B, at least 2', o.aspectRatio, ''),
    step(i.shankType === 'STEPPED' ? 'Step ratio' : 'Taper ratio', i.shankType === 'STEPPED' ? 'B / A: 0.5 to 0.8 at B 12.7, 0.583 to 0.875 at B 22.2' : 'B / A, 0.58 to 1', o.taperRatio, ''),
    step('Bore ratio', 'd / B (tapered and straight: 0.16 to 0.71)', o.boreRatio, ''),
    ...(i.shankType === 'STEPPED' ? [step('Step length ratio', 'Ls / L, 0 to 0.6', o.stepLengthRatio, '')] : []),
    step('Scope', 'WIKA IN 00.15 p. 8 (PTC 19.3 TW-2016 Tables 4-1-1, 4-2-1); stress and frequency checks not run', verdict, ''),
  ];
}

function thermowellStressAnalysis({ step, fmtVal }, o = {}, i = {}) {
  return [
    step('Approximate natural frequency', 'fa = (1.875^2 / 2 pi) sqrt(E I / (m L^4)), Da = (A + B) / 2', o.naturalFrequencyApproxHz, 'Hz'),
    step('Mounted natural frequency', 'fc = Hc x Hf x Ha,f x Ha,s x fa (factors entered)', o.naturalFrequencyMountedHz, 'Hz'),
    step('Shedding frequency', 'fs = Ns V / B', o.sheddingFrequencyHz, 'Hz'),
    step('Frequency ratio', 'fs / fc, below 0.4 to pass', o.frequencyRatio, ''),
    step('Steady stress', 'Von Mises of pressure stresses and SD = GSP C_D q, against 1.5 S', `${fmtVal(o.vonMisesStressMPa)} / ${fmtVal(o.steadyStressLimitMPa)}`, 'MPa'),
    step('Peak oscillating stress', 'Kt sqrt(S\'d^2 + Sl^2), against FT FE Sf', `${fmtVal(o.peakOscillatingStressMPa)} / ${fmtVal(o.fatigueStressLimitMPa)}`, 'MPa'),
    step('Verdict', 'Frequency, steady, dynamic and pressure checks', i.verdict ?? '', ''),
  ];
}

export function thermowellAnalyzers(tools) {
  return {
    'PIPE.THERMOWELL.SCOPE': (o, i) => thermowellAnalysis(tools, o, i),
    'PIPE.THERMOWELL.STRESS': (o, i) => thermowellStressAnalysis(tools, o, i),
  };
}
