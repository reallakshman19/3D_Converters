// Validation suite: surge and momentum changes (VIB.SURGE.MOMENTUM), EI AVIFF 2nd edition T2.8.
// Published: EI Appendix D.2.5 (dry gas relief opening) and D.4.2 (liquid closure, the values EI computes
// correctly). Reference code: the Veridian .eit results for lines 7, 8 and 12 at full precision. Hand: the two
// cases neither source covers (dry gas closure and liquid valve opening).

const out = (key) => (result) => result.outputs[key];
const mid = (key) => (result) => result.intermediates[key];
const SCREENING = Object.freeze({ qualificationMode: 'screening' });
// The runner allows tolerance x max(1, |expected|); this turns an absolute band into that form.
const band = (abs, expected) => abs / Math.max(1, Math.abs(expected));

function d25Case(item) {
  const e = item.expected;
  return {
    id: item.id, label: item.label, basis: 'PUBLISHED', source: 'ei-examples', note: `${item.locator}. ${item.note}`,
    request: { inputs: item.inputs, inputUnits: item.inputUnits, options: SCREENING },
    checks: [
      { label: 'Peak force Fmax', unit: 'kN', expected: e.peakForceKn, actual: out('peakForceKn'), tolerance: band(item.band, e.peakForceKn), note: 'EI prints 2 decimals.' },
      { label: 'Limit force Flim', unit: 'kN', expected: e.limitForceKn, actual: out('limitForceKn'), tolerance: band(item.band, e.limitForceKn) },
      { label: 'LOF = Fmax / Flim', unit: '', expected: e.lof, actual: out('lof'), tolerance: band(item.band, e.lof) },
    ],
  };
}

function d42Case(item) {
  const e = item.expected;
  // EI's printed c is 0.06 % above what its own printed inputs give; 0.1 % covers that and Pmax and Fmax with it.
  const rel = 0.001;
  return {
    id: item.id, label: item.label, basis: 'PUBLISHED', source: 'ei-examples', note: `${item.locator}. ${item.note}`,
    request: { inputs: item.inputs, inputUnits: item.inputUnits, options: SCREENING },
    checks: [
      { label: 'Speed of sound c (wall elasticity included)', unit: 'm/s', expected: e.speedOfSoundMS, actual: out('speedOfSoundMS'), tolerance: rel },
      { label: 'Joukowsky pressure Pmax = rho c v', unit: 'Pa', expected: e.initialPressureSurgePa, actual: mid('initialPressureSurgePa'), tolerance: rel },
      { label: 'Initial force Fmax (before closure time)', unit: 'kN', expected: e.initialForceKn, actual: mid('initialForceKn'), tolerance: rel },
      { label: 'Globe valve factor phi = -2.266 / Tclose - 0.32', unit: '', expected: e.phi, actual: mid('phi'), tolerance: band(0.00005, e.phi) },
      { label: 'Omega = rho v Lup phi / P1', unit: '', expected: e.omega, actual: mid('omega'), tolerance: band(0.00005, e.omega), note: 'EI prints 2 significant figures.' },
      { label: 'Limit force Flim (flexible, theta 0.5)', unit: 'kN', expected: e.limitForceKn, actual: out('limitForceKn'), tolerance: band(0.005, e.limitForceKn) },
    ],
  };
}

function veridianCase(item) {
  return {
    id: item.id, label: item.label, basis: 'ORACLE', source: 'veridian-eit', note: `Veridian stores this LOF at full precision (line ${item.rid}).`,
    request: { inputs: item.inputs, inputUnits: item.inputUnits, options: SCREENING },
    checks: [{ label: 'Surge / momentum LOF', unit: '', expected: item.expectedLof, actual: out('lof'), tolerance: 1e-9 }],
  };
}

function handCases() {
  // Liquid opening (EI T2-8): Fmax = W sqrt(dP[bar] / rho) / 1.58; 4" STD (D/t equal to Sch 40), medium support.
  const fmax = (10 * Math.sqrt(4 / 1000)) / 1.58;
  const dint = 114.3 - 2 * 6.0198;
  const flim = ((16.8 - 1.81 + 525 + 25.3) * 114.3 * 1 * Math.PI * dint ** 2) / 4e9;
  return [
    {
      id: 'HAND_LIQUID_OPENING', label: 'Hand case: liquid valve opening, 10 kg/s across 4 bar', basis: 'HAND', source: 'hand-closed-form',
      request: { inputs: { operationCase: 'LIQUID_OPENING', densityKgM3: 1000, massFlowKgS: 10, staticPressureDropPa: 4e5, outsideDiameterMm: 114.3, wallThicknessMm: 6.0198, schedule40ThicknessMm: 6.0198, supportStiffness: 'MEDIUM' }, options: SCREENING },
      checks: [
        { label: 'Fmax = W sqrt(dP/rho) / 1.58', unit: 'kN', expected: fmax, actual: out('peakForceKn'), tolerance: 1e-12 },
        { label: 'Flim (psi 1, theta 1)', unit: 'kN', expected: flim, actual: out('limitForceKn'), tolerance: 1e-12 },
        { label: 'LOF', unit: '', expected: fmax / flim, actual: out('lof'), tolerance: 1e-12 },
      ],
    },
    {
      id: 'HAND_DRY_GAS_CLOSURE', label: 'Hand case: dry gas valve closure (EI T2.8.1: LOF 0)', basis: 'HAND', source: 'hand-closed-form',
      request: { inputs: { operationCase: 'DRY_GAS_CLOSURE' }, options: SCREENING },
      checks: [{ label: 'LOF', unit: '', expected: 0, actual: out('lof'), tolerance: 0 }],
    },
  ];
}

export const VIBRATION_SURGE_VALIDATION_SUITE = Object.freeze({
  calculationId: 'VIB.SURGE.MOMENTUM',
  title: 'Surge and momentum changes (EI AVIFF T2.8)',
  summary: 'Fmax, Flim and LOF for dry gas opening and liquid closure against the EI worked examples and the Veridian results, with hand cases for liquid opening and gas closure.',
  fixtures: Object.freeze({ bench: 'surge-t28-benchmark-cases.json' }),
  sources: Object.freeze([
    { id: 'ei-examples', label: 'EI AVIFF Guidelines 2nd edition, Appendix D.2.5 and D.4.2', detail: 'Owner-supplied worked examples PDF, reallakshman19/Common at 1b31aeb9.', url: 'https://github.com/reallakshman19/Common/tree/1b31aeb9c63bd075465ad696bb8c19cba471cfb6' },
    { id: 'veridian-eit', label: 'Energy-Institute-AVIFF---Worked-Examples.eit (Veridian)', detail: 'Line results at full precision, git blob aaf3afe2.', url: 'https://github.com/reallakshman19/Common/tree/1b31aeb9c63bd075465ad696bb8c19cba471cfb6' },
    { id: 'hand-closed-form', label: 'Closed-form hand cases', detail: 'EI T2-8 liquid opening and T2.8.1 gas closure, computed in the suite file.' },
  ]),
  scope: Object.freeze({
    covered: ['Dry gas rapid opening (T2-6)', 'Liquid closure (T2-7): wave speed, Joukowsky pressure, valve factor, Omega, Flim, closure-time LOF', 'Liquid opening (T2-8)', 'Dry gas closure (LOF 0)'],
    outOfScope: [
      'EI D.4.2 prints Psurge 54084 Pa, Fmax 2.75 kN and LOF 0.70. That Psurge equals P1 x sqrt(|Omega|), not the T2-7 expression, which gives 4500 Pa, 0.23 kN and LOF 0.06 (as Veridian). Those three rows are not compared.',
      'KS-PR-CAL-0090 cases from PR 494 wait until their values are read back from the workbook itself.',
      'Detailed surge analysis (Lup over 100 m or Ptotal over design pressure returns LOF 1 and is out of this screening).',
    ],
  }),
  toleranceNote: 'EI values: half a unit of the printed decimal; c, Pmax and the initial Fmax 0.1 % (EI\'s c is 0.06 % above its own inputs). Veridian: 1e-9. Hand: 1e-12.',
  buildCases: (fixtures) => [
    ...fixtures.bench.published.filter((item) => item.inputs.operationCase === 'DRY_GAS_OPENING').map(d25Case),
    ...fixtures.bench.published.filter((item) => item.inputs.operationCase === 'LIQUID_CLOSURE').map(d42Case),
    ...fixtures.bench.veridian.map(veridianCase),
    ...handCases(),
  ],
});
