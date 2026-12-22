// Validation suite: deadleg pulsation (VIB.DEADLEG.PULSATION), EI AVIFF 2nd Ed. T2.6.
// Published: EI Appendix D.2.2, every printed step for three sidebranches. Reference code: the Veridian .eit results
// for two of them. Hand cases cover the flowchart paths the example does not reach.

const out = (key) => (result) => result.outputs[key];
const SCREENING = Object.freeze({ qualificationMode: 'screening' });
const HAND_TOLERANCE = 1e-10;
const EXACT = 1e-12;

const LABELS = Object.freeze({
  criticalBranchDiameterMm: ['Critical sidebranch diameter', 'mm'],
  velocityMs: ['Main line velocity', 'm/s'],
  reynolds: ['Reynolds number', ''],
  speedOfSoundMs: ['Sound speed', 'm/s'],
  strouhal: ['Strouhal number S', ''],
  excitationHz: ['Excitation frequency Fv', 'Hz'],
  naturalHz: ['Acoustic natural frequency Fs', 'Hz'],
  frequencyRatio: ['Fv / Fs', ''],
  lof: ['Deadleg pulsation LOF', ''],
});

function checksFor(item) {
  return Object.entries(item.expected).map(([key, expected]) => {
    const [label, unit] = LABELS[key];
    return { label, unit, expected, actual: out(key), tolerance: key === 'lof' ? EXACT : item.tolerance?.[key] ?? HAND_TOLERANCE };
  });
}

const fixtureCase = (item, basis, source) => ({
  id: item.id, label: item.label, basis, source, note: item.locator ?? item.working,
  request: { inputs: item.inputs, inputUnits: item.inputUnits ?? {}, options: SCREENING },
  checks: checksFor(item),
});

const COMPLETE = Object.freeze({
  fluidPhase: 'GAS', sidebranchGeometry: 'SINGLE_LINE_TO_CLOSED_END', mainInsideDiameterMm: 300, branchInsideDiameterMm: 150, branchLengthM: 2,
  gasDensityKgM3: 50, flowBasis: 'VELOCITY', meanVelocityMs: 30, dynamicViscosityPaS: 2e-5, soundSpeedBasis: 'ENTERED', speedOfSoundMs: 400,
});
const without = (key) => Object.fromEntries(Object.entries(COMPLETE).filter(([name]) => name !== key));
const refusal = (id, label, inputs, code) => ({
  id, label, basis: 'REFUSAL', source: 'ei-t26', expectFailure: { code }, request: { inputs, inputUnits: {}, options: SCREENING },
});

function refusalCases() {
  return [
    refusal('REFUSE_NO_PHASE', 'Refusal: fluid phase left blank', without('fluidPhase'), 'INPUT_REQUIRED'),
    refusal('REFUSE_LIQUID', 'Refusal: liquid line, T2.6 covers gas only', { ...COMPLETE, fluidPhase: 'LIQUID' }, 'INPUT_OUTSIDE_APPLICABILITY'),
    refusal('REFUSE_DIVIDED_SIDEBRANCH', 'Refusal: the sidebranch divides', { ...COMPLETE, sidebranchGeometry: 'BRANCHED_OR_COMPLEX' }, 'INPUT_OUTSIDE_APPLICABILITY'),
    refusal('REFUSE_NO_LENGTH', 'Refusal: bore above the critical diameter, length left blank', without('branchLengthM'), 'INPUT_REQUIRED'),
    refusal('REFUSE_NO_VISCOSITY', 'Refusal: bore above the critical diameter, viscosity left blank', without('dynamicViscosityPaS'), 'INPUT_REQUIRED'),
    refusal('REFUSE_NO_SOUND_SPEED', 'Refusal: sound speed left blank', without('speedOfSoundMs'), 'INPUT_REQUIRED'),
    refusal('REFUSE_ABOVE_SOUND_SPEED', 'Refusal: velocity above the sound speed', { ...COMPLETE, meanVelocityMs: 401 }, 'INPUT_INVALID'),
  ];
}

function buildCases(fixtures) {
  const { published, veridian, hand } = fixtures.bench;
  return [
    ...published.map((item) => fixtureCase(item, 'PUBLISHED', 'ei-d22')),
    ...veridian.map((item) => fixtureCase(item, 'ORACLE', 'veridian-eit')),
    ...hand.map((item) => fixtureCase(item, 'HAND', 'ei-t26')),
    ...refusalCases(),
  ];
}

export const VIBRATION_DEADLEG_VALIDATION_SUITE = Object.freeze({
  calculationId: 'VIB.DEADLEG.PULSATION',
  title: 'Deadleg pulsation (EI AVIFF T2.6)',
  summary: 'EI example D.2.2 step by step for its three deadlegs, the Veridian LOF for two of them, and hand cases for the other flowchart paths. Veridian disagrees with EI on the third deadleg; see the scope.',
  fixtures: Object.freeze({ bench: 'deadleg-t26-benchmark-cases.json' }),
  sources: Object.freeze([
    { id: 'ei-d22', label: 'EI AVIFF Guidelines 2nd Ed. (2008), Appendix D.2.2, printed pp. 180 to 183', detail: 'Published example with every intermediate value.' },
    { id: 'veridian-eit', label: 'Energy-Institute-AVIFF---Worked-Examples.eit (Veridian)', detail: 'fip and fip_data of lines 4 and 8, git blob aaf3afe2. LOF only, and the same EI example plant as D.2.2.', url: 'https://github.com/reallakshman19/Common/tree/1b31aeb9c63bd075465ad696bb8c19cba471cfb6' },
    { id: 'ei-t26', label: 'EI AVIFF Guidelines 2nd Ed. (2008), T2.6 and Flowchart T2-4, printed pp. 57 and 58', detail: 'Method source. Hand cases are worked from it outside the app.' },
  ]),
  scope: Object.freeze({
    covered: ['Critical diameter, Reynolds number, Strouhal number, both frequencies, their ratio and the LOF', 'All three Strouhal paths of Flowchart T2-4, with the 1.6e7 switch met exactly', 'All three LOF values: 0.2, 0.29 and 1.0', 'Sound speed typed or from the gas data (EI B.8.1); flow as velocity or mass flow', 'Refusals for blank inputs, liquid lines, divided sidebranches and velocity above the sound speed'],
    outOfScope: [
      'Known disagreement: for the PSV bypass upstream (line 7) Veridian stores LOF 1.00, while EI prints Fv/Fs 0.94 and LOF 0.29. The app gives 0.29. The file does not show how 1.00 was reached, so this line is not used as a benchmark.',
      'No published example reaches Re above 1.6e7; that path is HAND only.',
      'Sidebranches that divide, the advanced assessment (dynamic stress) and structural response.',
      'The operating range: each run is one flow, pressure, temperature and gas.',
    ],
  }),
  toleranceNote: 'Published values: half a unit in the last printed digit, with 0.14 % on Fv and 0.001 on S for sidebranch 2, whose inputs EI prints to two or three figures. Hand cases: 1e-10. LOF: exact.',
  buildCases,
});
