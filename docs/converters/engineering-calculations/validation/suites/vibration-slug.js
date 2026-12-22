// Validation suite: slug loads (VIB.SLUG.TIME_HISTORY).
// Reference workbooks: the Slugflow time history master Rev A (long and short slug, 7 bends) and the ITHACA slug
// loads workbook (one elbow), as transcribed into PR 494; each value was re-derived by hand on 22 Dec 2026.
// Hand: closed-form single-degree-of-freedom response to a ramped load (Biggs, Introduction to Structural
// Dynamics, 1964: DLF = 1 + |sin(pi tr/T)| / (pi tr/T)), a 180 deg return bend, and four refusals.

const out = (key) => (result) => result.outputs[key];
const bend = (i, key) => (result) => result.intermediates.bends[i][key];
const SCREENING = Object.freeze({ qualificationMode: 'screening' });
// The runner allows tolerance x max(1, |expected|); this turns an absolute band into that form.
const band = (abs, expected) => abs / Math.max(1, Math.abs(expected));
const HALF = 0.5;

function bendChecks(e, i) {
  const n = `bend ${e.bendNo}`;
  return [
    { label: `Force W, ${n}`, unit: 'N', expected: e.wDisplayed, actual: bend(i, 'totalForceN'), tolerance: band(HALF, e.wDisplayed), note: 'Shown as a whole number.' },
    { label: `Component 1, ${n}`, unit: 'N', expected: e.comp1ForceN, actual: bend(i, 'comp1ForceN'), tolerance: 1e-9 },
    { label: `Component 2, ${n}`, unit: 'N', expected: e.comp2ForceN, actual: bend(i, 'comp2ForceN'), tolerance: 1e-9 },
    { label: `Load starts tn1, ${n}`, unit: 'ms', expected: e.tn1Ms, actual: bend(i, 'tn1Ms'), tolerance: band(HALF, e.tn1Ms) },
    { label: `Load ends tn4, ${n}`, unit: 'ms', expected: e.tn4Ms, actual: bend(i, 'tn4Ms'), tolerance: band(HALF, e.tn4Ms) },
  ];
}

function workbookCase(item) {
  const first = item.expected[0];
  return {
    id: item.id, label: item.label, basis: 'ORACLE', source: 'slugflow-reva', note: `Sheet "${item.sheet}". Times and W are shown as whole numbers, so they get half a unit.`,
    request: { inputs: item.inputs, inputUnits: item.inputUnits, options: SCREENING },
    checks: [
      { label: 'Ramp time, bend 1 (arc / v)', unit: 'ms', expected: first.rampTimeMs, actual: bend(0, 'rampTimeMs'), tolerance: band(HALF, first.rampTimeMs) },
      { label: 'Full-load time, bend 1 (L / v - ramp)', unit: 'ms', expected: first.fullLoadTimeMs, actual: bend(0, 'fullLoadTimeMs'), tolerance: band(HALF, first.fullLoadTimeMs) },
      ...item.expected.flatMap(bendChecks),
    ],
  };
}

function ithacaCase(item) {
  const e = item.expected;
  // The workbook uses pi = 3.142 (0.013 % high) and prints 2 decimals: 0.02 kN covers both.
  return {
    id: item.id, label: item.label, basis: 'ORACLE', source: 'ithaca', note: item.note,
    request: { inputs: item.inputs, inputUnits: item.inputUnits, options: SCREENING },
    checks: [
      { label: 'Ka = 2 DLF sin^2(theta/2)', unit: '', expected: e.ka, actual: (r) => r.intermediates.ka, tolerance: 1e-9 },
      { label: 'Kp = 2 DLF sin(theta/2) cos(theta/2)', unit: '', expected: e.kp, actual: (r) => r.intermediates.kp, tolerance: 1e-9 },
      { label: 'Fx = rho A v^2 Ka', unit: 'kN', expected: e.fxKn, actual: out('fxKn'), tolerance: band(0.02, e.fxKn) },
      { label: 'Fy = rho A v^2 Kp', unit: 'kN', expected: e.fyKn, actual: out('fyKn'), tolerance: band(0.02, e.fyKn) },
    ],
  };
}

// One 90 deg bend on 8" Sch 40 at 86.9 m/s: ramp time tr = (pi/2) 305 mm / 86.9 m/s. A long slug gives a long plateau,
// so the peak is the ramped-step value. fn is set so that tr is a chosen fraction of the natural period T.
const TR_MS = (Math.PI / 2) * 305 / 86.9;
const oneBend = { mode: 'TRAVELING_WAVE_THA', initialSlugVelocityMS: 86.9, baseOutsideDiameterMm: 219.1, baseWallThicknessMm: 8.18, slugDensityKgM3: 33.3, slugLengthM: 100, bends: [{ outsideDiameterMm: 219.1, wallThicknessMm: 8.18, bendRadiusMm: 305, bendAngleDeg: 90 }] };
const rampDlf = (x) => 1 + Math.abs(Math.sin(Math.PI * x)) / (Math.PI * x);

function dlfCase(id, fraction) {
  const fnHz = fraction / (TR_MS / 1000);
  return {
    id, label: `Hand case: ramped step, tr = ${fraction} T (Biggs closed form)`, basis: 'HAND', source: 'hand-closed-form',
    request: { inputs: { ...oneBend, naturalFrequencyHz: fnHz, dampingRatio: 0 }, options: SCREENING },
    checks: [{ label: 'DLF = 1 + |sin(pi tr/T)| / (pi tr/T)', unit: '', expected: rampDlf(fraction), actual: out('dlfMax'), tolerance: 1e-4, note: 'The response is sampled; 1e-4 covers the sampling.' }],
  };
}

function refusal(id, label, inputs, code) {
  return { id, label, basis: 'REFUSAL', source: 'hand-closed-form', request: { inputs, options: SCREENING }, expectFailure: { code } };
}

function handCases() {
  const area = (Math.PI / 4) * 0.2 ** 2;
  const elbow = { mode: 'SINGLE_ELBOW_MOMENTUM', densityKgM3: 1000, insideDiameterMm: 200, velocityMS: 5, elbowAngleDeg: 180, dynamicFactor: 1 };
  const twoBends = { ...oneBend, bends: [oneBend.bends[0], { ...oneBend.bends[0] }] };
  const elbowNoDlf = { ...elbow };
  delete elbowNoDlf.dynamicFactor;
  return [
    dlfCase('HAND_DLF_TR_EQUALS_T', 1),
    dlfCase('HAND_DLF_TR_HALF_T', 0.5),
    dlfCase('HAND_DLF_TR_QUARTER_T', 0.25),
    {
      id: 'HAND_RETURN_BEND_180', label: 'Hand case: 180 deg return bend, DLF 1 (F = 2 rho A v^2 along the inlet)', basis: 'HAND', source: 'hand-closed-form',
      request: { inputs: elbow, options: SCREENING },
      checks: [
        { label: 'Fx = 2 rho A v^2', unit: 'kN', expected: (2 * 1000 * area * 25) / 1000, actual: out('fxKn'), tolerance: 1e-12 },
        { label: 'Fy = 0', unit: 'kN', expected: 0, actual: out('fyKn'), tolerance: 1e-12 },
      ],
    },
    refusal('REFUSE_NO_DLF', 'Refusal: elbow without a dynamic load factor', elbowNoDlf, 'INPUT_REQUIRED'),
    refusal('REFUSE_FN_WITHOUT_DAMPING', 'Refusal: natural frequency without a damping ratio', { ...oneBend, naturalFrequencyHz: 14 }, 'INPUT_REQUIRED'),
    refusal('REFUSE_NO_TAN_TO_TAN', 'Refusal: second bend without its tangent-to-tangent length', twoBends, 'INPUT_REQUIRED'),
    refusal('REFUSE_NO_METHOD', 'Refusal: no method chosen', {}, 'INPUT_REQUIRED'),
  ];
}

export const VIBRATION_SLUG_VALIDATION_SUITE = Object.freeze({
  calculationId: 'VIB.SLUG.TIME_HISTORY',
  title: 'Slug loads at bends',
  summary: 'Bend forces and load timing for a travelling slug against the Slugflow Rev A workbook, a single elbow against the ITHACA workbook, and the dynamic load factor against the closed-form ramp response.',
  fixtures: Object.freeze({ bench: 'slug-benchmark-cases.json' }),
  sources: Object.freeze([
    { id: 'slugflow-reva', label: 'Slugflow Time History master, Rev A (workbook)', detail: 'Values as transcribed into PR 494 (Benchmarks/VibrationSlug/slug-tha-benchmarks-v1.json); workbook not in the repo; re-derived by hand.' },
    { id: 'ithaca', label: 'ITHACA slug loads workbook', detail: 'Values as transcribed into PR 494; workbook not in the repo; re-derived by hand.' },
    { id: 'hand-closed-form', label: 'Closed-form hand cases', detail: 'Biggs (1964) ramped-step DLF, momentum on a 180 deg bend, and refusals, computed in the suite file.' },
  ]),
  scope: Object.freeze({
    covered: ['Bend force 2 rho A v^2 sin(theta/2) and its two components', 'Ramp, plateau and start/end times along 7 bends', 'Short slug (plateau shorter than the ramp)', 'Single elbow Fx, Fy', 'Dynamic load factor for a ramped load', 'Refusals for missing engineering inputs'],
    outOfScope: [
      'Slug length, density and velocity: these come from a multiphase flow study, not from this calc.',
      'Stresses: the force table goes into the piping time-history model.',
      'The workbook files themselves: values were transcribed in PR 494 and checked by hand here.',
    ],
  }),
  toleranceNote: 'Workbook: half a unit where it shows whole numbers, 1e-9 for the 6-decimal components, 0.02 kN for ITHACA (pi 3.142 and 2 decimals). DLF: 1e-4 (sampled response). Hand forces: 1e-12.',
  buildCases: (fixtures) => [
    ...fixtures.bench.workbook.map(workbookCase),
    ithacaCase(fixtures.bench.ithacaElbow),
    ...handCases(),
  ],
});
