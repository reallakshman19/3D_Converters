// Validation suite: thermowell frequency and stress checks (PIPE.THERMOWELL.STRESS) in the PTC 19.3 TW form.
// PUBLISHED: ASME's own worked example "Proper Design of a Thermowell in Power Piping" (to PTC 19.3 TW-2010), run in SI
// from the example's US-unit inputs and compared in the example's printed units. HAND cases change one input from
// that example to drive each check to its other outcomes; their expected values are worked here from the formulas.

const SCREENING = Object.freeze({ qualificationMode: 'screening' });
const PUB = 0.003; // the example prints 4 significant figures
const IN = 25.4, PSI = 6894.757293168361, LB_FT3 = 16.01846337396, LB_IN3 = 27679.904710203, LB_FT_S = 1.4881639435695537, FT = 0.3048;
const psi = (mpa) => (mpa == null ? null : mpa * 1e6 / PSI);

// ASME example inputs converted to SI with the exact factors above.
export const ASME_EXAMPLE_INPUTS = Object.freeze({
  rootDiameterMm: 1.5 * IN, tipDiameterMm: 1.0 * IN, boreDiameterMm: 0.26 * IN, unsupportedLengthMm: 4.06 * IN,
  fluidDensityKgM3: 0.499 * LB_FT3, fluidViscosityPaS: 1.149e-5 * LB_FT_S, velocityMS: 295 * FT, pressureMPa: 235 * PSI / 1e6,
  elasticModulusGPa: 27.5e6 * PSI / 1e9, referenceModulusGPa: 29.3e6 * PSI / 1e9, allowableStressMPa: 19800 * PSI / 1e6,
  fatigueLimitMPa: 3000 * PSI / 1e6, environmentFactor: 1, materialDensityKgM3: 0.284 * LB_IN3, dampingRatio: 0.0005,
  strouhalNumber: 0.22, steadyDragCoefficient: 1.4, cyclicDragCoefficient: 0.1, liftCoefficient: 1,
  hf: 1.352, haFluid: 0.9995, haSensor: 0.9922, hc: 0.7746, gsp: 29.05, kt: 2.2,
  shankPressureRatingMPa: 9389 * PSI / 1e6, tipPressureRatingMPa: 79630 * PSI / 1e6,
});

const out = (k) => (r) => r.outputs[k];
const status = (id) => (r) => r.checks.find((c) => c.id === id)?.status;
const c = (label, unit, expected, actual, tolerance = PUB) => ({ label, unit, expected, actual, tolerance });
const req = (inputs) => ({ inputs, inputUnits: {}, options: SCREENING });
const exact = (label, expected, actual) => ({ label, unit: '', expected, actual });

function publishedCase() {
  return {
    id: 'PUB_ASME_PTC193_EXAMPLE', label: 'ASME worked example: tapered welded well in a steam header, 295 ft/s', basis: 'PUBLISHED', source: 'asme-example',
    note: 'Every value the example prints, compared in its own units. The in-line resonance stress fails the fatigue limit, but the example finds the well fit because the design velocity stays below resonance.',
    request: req(ASME_EXAMPLE_INPUTS),
    checks: [
      c('Approximate natural frequency fa (6-5-1)', 'Hz', 2095, out('naturalFrequencyApproxHz')),
      c('Natural frequency fn (6-5-6)', 'Hz', 2809, out('naturalFrequencyIdealHz')),
      c('Mounted natural frequency fc (6-6-1)', 'Hz', 2176, out('naturalFrequencyMountedHz')),
      c('Shedding frequency fs (6-4-1)', 'Hz', 778.8, out('sheddingFrequencyHz')),
      c('Reynolds number (6-4-3)', '', 1.068e6, out('reynoldsNumber')),
      c('In-line resonance velocity (6-8-3)', 'ft/s', 412.0, (r) => r.outputs.inLineResonanceVelocityMS / FT),
      c('Lift magnification FM (6-9-1)', '', 1.147, out('liftMagnification')),
      c('Drag magnification F\'M (6-9-2)', '', 2.052, out('dragMagnification')),
      c('Tangential pressure stress St', 'psi', 249.6, (r) => psi(r.outputs.tangentialStressMPa)),
      c('Axial pressure stress Sa', 'psi', 242.3, (r) => psi(r.outputs.axialPressureStressMPa)),
      c('Steady drag stress SD (6-10-4)', 'psi', 190.6, (r) => psi(r.outputs.steadyDragStressMPa)),
      c('Maximum steady stress SD + Sa', 'psi', 432.9, (r) => psi(r.outputs.maximumSteadyStressMPa)),
      c('Von Mises stress (6-12-2)', 'psi', 191.0, (r) => psi(r.outputs.vonMisesStressMPa)),
      c('Cyclic drag stress S\'d', 'psi', 27.93, (r) => psi(r.outputs.cyclicDragStressMPa)),
      c('Lift stress Sl', 'psi', 156.1, (r) => psi(r.outputs.liftStressMPa)),
      c('Peak oscillating stress (6-12-3)', 'psi', 348.9, (r) => psi(r.outputs.peakOscillatingStressMPa)),
      c('Temperature factor FT (6-12-6)', '', 0.9386, out('temperatureFactor')),
      c('Fatigue stress limit FT FE Sf (6-12-5)', 'psi', 2816, (r) => psi(r.outputs.fatigueStressLimitMPa)),
      c('Peak stress at in-line resonance, F\'M = 1000', 'psi', 58430, (r) => psi(r.outputs.inLineResonanceStressMPa)),
      exact('Frequency limit fs < 0.4 fc', 'PASS', status('FREQUENCY_LIMIT')),
      exact('Steady stress check', 'PASS', status('STEADY_STRESS')),
      exact('Dynamic stress check', 'PASS', status('DYNAMIC_STRESS')),
      exact('Pressure check (governing rating 9,389 psi)', 'PASS', status('PRESSURE')),
      exact('Verdict: fit for service', 'PASS', (r) => r.assessment.outcome),
    ],
  };
}

const base = ASME_EXAMPLE_INPUTS;
const hand = (id, label, inputs, checks, note) => ({ id, label, basis: 'HAND', source: 'asme-example', note, request: req(inputs), checks });

function handCases() {
  const fcHz = 2175.728009791887; // fc of the example inputs (fa from 6-5-1 times the entered factors)
  const vFreq = 0.45 * fcHz * (base.tipDiameterMm / 1e3) / base.strouhalNumber; // fs = 0.45 fc
  const vRes = 0.6 * fcHz * (base.tipDiameterMm / 1e3) / base.strouhalNumber; // 2 fs = 1.2 fc, above in-line resonance
  return [
    hand('HAND_ABOVE_04_FC', 'Velocity raised so fs = 0.45 fc', { ...base, velocityMS: vFreq },
      [c('Frequency ratio fs / fc', '', 0.45, out('frequencyRatio'), 1e-9), exact('Frequency limit', 'INDETERMINATE', status('FREQUENCY_LIMIT')), exact('Verdict', 'INDETERMINATE', (r) => r.assessment.outcome)],
      'Above 0.4 fc the higher bands need the Scruton-number rules, so the check is indeterminate, not a pass or a fail.'),
    hand('HAND_THROUGH_RESONANCE', 'Velocity raised so 2 fs = 1.2 fc', { ...base, velocityMS: vRes },
      [exact('Dynamic stress', 'INDETERMINATE', status('DYNAMIC_STRESS')), exact('In-line resonance pass-through', 'FAIL', status('IN_LINE_RESONANCE')), exact('Verdict', 'INDETERMINATE', (r) => r.assessment.outcome)],
      'Above in-line resonance F\'M is undefined. The well passes through resonance, where the peak stress is 58,430 psi against the 2,816 psi fatigue limit, a fail.'),
    hand('HAND_STEADY_FAIL', 'Allowable stress S cut to 100 psi', { ...base, allowableStressMPa: 100 * PSI / 1e6 },
      [c('Steady stress limit 1.5 S', 'psi', 150, (r) => psi(r.outputs.steadyStressLimitMPa)), exact('Steady stress check (191.0 psi > 150 psi)', 'FAIL', status('STEADY_STRESS')), exact('Verdict', 'FAIL', (r) => r.assessment.outcome)]),
    hand('HAND_FATIGUE_FAIL', 'Fatigue limit Sf cut to 300 psi', { ...base, fatigueLimitMPa: 300 * PSI / 1e6 },
      [c('Fatigue stress limit 0.9386 x 300', 'psi', 0.9385665529010239 * 300, (r) => psi(r.outputs.fatigueStressLimitMPa)), exact('Dynamic stress check (348.9 psi > 281.6 psi)', 'FAIL', status('DYNAMIC_STRESS')), exact('Verdict', 'FAIL', (r) => r.assessment.outcome)]),
    hand('HAND_PRESSURE_FAIL', 'Shank rating cut to 200 psi, below the 235 psi operating pressure', { ...base, shankPressureRatingMPa: 200 * PSI / 1e6 },
      [exact('Pressure check', 'FAIL', status('PRESSURE')), exact('Verdict', 'FAIL', (r) => r.assessment.outcome)]),
  ];
}

const refusal = (id, label, inputs, code) => ({ id, label, basis: 'REFUSAL', source: 'asme-example', expectFailure: { code }, request: req(inputs) });
function refusalCases() {
  const { hf, fatigueLimitMPa, ...noFactor } = base;
  return [
    refusal('REFUSE_NO_HF', 'Refusal: Hf left blank (no default)', { ...noFactor, fatigueLimitMPa }, 'INPUT_REQUIRED'),
    refusal('REFUSE_NO_FATIGUE_LIMIT', 'Refusal: fatigue limit Sf left blank (no default)', { ...noFactor, hf }, 'INPUT_REQUIRED'),
    refusal('REFUSE_BORE_NOT_SMALLER', 'Refusal: bore not smaller than the tip', { ...base, boreDiameterMm: base.tipDiameterMm }, 'INPUT_INVALID'),
  ];
}

export const PIPE_THERMOWELL_STRESS_VALIDATION_SUITE = Object.freeze({
  calculationId: 'PIPE.THERMOWELL.STRESS',
  title: 'Thermowell frequency and stress checks (PTC 19.3 TW form)',
  summary: 'ASME\'s own published worked example reproduced value by value, hand cases that drive each check to its other outcomes, and refusals for blank standard factors.',
  fixtures: Object.freeze({}),
  sources: Object.freeze([
    { id: 'asme-example', label: 'ASME, PTC 19.3 TW example problem "Proper Design of a Thermowell in Power Piping"', detail: 'Inputs, equation numbers and every intermediate result, to ASME PTC 19.3 TW-2010; Sf from Table 6-12.3-1 (Class A, welded).', url: 'https://Asme.org/wwwasmeorg/media/ResourceFiles/AboutASME/PTC-19-3-TW-Example_Problem.pdf' },
  ]),
  scope: Object.freeze({
    covered: ['Natural frequency fa, fn, fc with the entered factors', 'Shedding frequency, Reynolds number, in-line resonance velocity and magnification', 'Pressure, steady drag and von Mises stresses', 'Cyclic stresses, peak oscillating stress and fatigue limit', 'Pressure rating check', 'Refusals for blank standard factors'],
    outOfScope: [
      'Hf, Ha,f, Ha,s, Hc, GSP, Kt, the fatigue table and the shank and tip pressure ratings: they are in ASME PTC 19.3 TW, which the app does not hold, so they are user inputs with no defaults.',
      'The frequency bands above 0.4 fc, which need the standard\'s Scruton-number rules; the check is indeterminate there.',
      'The example follows the 2010 edition; check the 2016 edition\'s factors before use.',
    ],
  }),
  toleranceNote: 'Published values compared at 0.3 % relative (the example prints 4 significant figures); statuses compared exactly.',
  buildCases: () => [publishedCase(), ...handCases(), ...refusalCases()],
});
