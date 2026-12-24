// Validation suites: ASME B31.3 Chapter IX (high pressure), 2025 edition as the governing edition.
// Straight pipe pressure (benchmark and production review), wall state (benchmark and production review) and the
// user-calculated KD-3 fatigue intake (and its review). HAND cases worked outside the app, plus REFUSAL cases.
// No published example is used: the one found (ASME PVP2025-154710) is to the VIII-3 2023 edition, and nothing
// available here shows that its clauses are unchanged in 2025, so it is left out.

const out = (key) => (result) => result.outputs[key];
const num = (label, unit, expected, key, tolerance = 1e-12, note = '') => ({ label, unit, expected, actual: out(key), tolerance, note });
const flag = (label, expected, key) => ({ label, unit: '', expected, actual: out(key) });
const BENCHMARK = Object.freeze({ qualificationMode: 'benchmark' });
const hand = (id, label, inputs, checks, note = '') => ({ id, label, basis: 'HAND', source: 'hand', note, request: { inputs }, checks });
const refusal = (id, label, inputs, code, note = '') => ({ id, label, basis: 'REFUSAL', source: 'hand', expectFailure: { code, note }, request: { inputs } });
const withMode = (options) => (testCase) => (options ? { ...testCase, request: { ...testCase.request, options } } : testCase);
const without = (inputs, key) => Object.fromEntries(Object.entries(inputs).filter(([name]) => name !== key));

// --- Straight pipe: t = (D - 2co)/2 (1 - e^(-P/S)); tm = t + ci + co; T = tm / (1 - tol); rating P' = S ln((D - 2co)/(D - 2(Tmin - ci))).
const SP = Object.freeze({ outsideDiameter: 168.3, designPressure: 100, allowableStress: 300, internalAllowance: 1.5, externalAllowance: 0.5, minusTolerancePct: 12.5 });
const SP_T = (167.3 / 2) * (1 - Math.exp(-1 / 3)); // 23.71215587...
const SP_TM = SP_T + 2;
const SP_NOM = SP_TM / 0.875;
const rating = (minimumWall) => 300 * Math.log(167.3 / (168.3 - 2 * (minimumWall - 1.5)));

function straightPressureCases() {
  return [
    hand('HAND_SP_REQUIRED', '6 in pipe at 100 MPa: required wall with allowances and 12.5 % tolerance', { ...SP }, [
      num('Pressure-design thickness t = 83.65 (1 - e^-1/3)', 'mm', SP_T, 'pressureDesignThicknessMm'),
      num('Required minimum wall t + 1.5 + 0.5', 'mm', SP_TM, 'requiredMinimumThicknessMm'),
      num('Required nominal wall tm / 0.875', 'mm', SP_NOM, 'requiredNominalThicknessMm'),
    ]),
    hand('HAND_SP_NO_ALLOWANCE', 'No allowances, no tolerance: t = D/2 (1 - e^(-P/S))', { outsideDiameter: 100, designPressure: 50, allowableStress: 200, internalAllowance: 0, externalAllowance: 0, minusTolerancePct: 0 }, [
      num('t = 50 (1 - e^-0.25)', 'mm', 50 * (1 - Math.exp(-0.25)), 'pressureDesignThicknessMm'),
      num('Required nominal wall = t', 'mm', 50 * (1 - Math.exp(-0.25)), 'requiredNominalThicknessMm'),
    ]),
    hand('HAND_SP_PROVIDED_PASS', 'Same pipe, 40 mm nominal wall provided', { ...SP, providedNominalThickness: 40 }, [
      num('Thinnest as made 40 x 0.875', 'mm', 35, 'minimumAsManufacturedThicknessMm'),
      num('Effective net wall 35 - 2', 'mm', 33, 'effectiveNetWallMm'),
      num('Rating 300 ln(167.3 / 101.3)', 'MPa', rating(35), 'pressureRatingMpa'),
      num('Wall margin 35 - tm', 'mm', 35 - SP_TM, 'minimumWallMarginMm'),
      flag('Static check', true, 'staticPass'),
    ]),
    hand('HAND_SP_PROVIDED_FAIL', 'Same pipe, 29 mm nominal wall provided', { ...SP, providedNominalThickness: 29 }, [
      num('Thinnest as made 29 x 0.875', 'mm', 25.375, 'minimumAsManufacturedThicknessMm'),
      num('Rating 300 ln(167.3 / 120.55)', 'MPa', rating(25.375), 'pressureRatingMpa'),
      flag('Static check', false, 'staticPass'),
    ], '25.375 mm is below tm = 25.71 mm, and the rating is below 100 MPa.'),
    hand('HAND_SP_ROUND_TRIP', 'Provided wall equal to the required nominal wall rates at exactly P', { ...SP, providedNominalThickness: SP_NOM }, [
      num('Rating = design pressure', 'MPa', 100, 'pressureRatingMpa', 1e-12, 'The rating equation is the inverse of the thickness equation, so this checks both together.'),
      num('Wall margin = 0', 'mm', 0, 'minimumWallMarginMm', 1e-12),
    ]),
    refusal('REFUSE_SP_NO_INTERNAL_ALLOWANCE', 'Refusal: internal allowance left blank (no silent zero)', without(SP, 'internalAllowance'), 'INPUT_REQUIRED'),
    refusal('REFUSE_SP_NO_TOLERANCE', 'Refusal: minus tolerance left blank (no default)', without(SP, 'minusTolerancePct'), 'INPUT_REQUIRED'),
    refusal('REFUSE_SP_WALL_EATEN', 'Refusal: provided wall used up by the allowances', { ...SP, providedNominalThickness: 2 }, 'INPUT_INVALID', '2 x 0.875 = 1.75 mm is less than the 2 mm of allowances.'),
  ];
}

// --- Wall state: Tmin = Tnom (1 - tol); end of life = Tmin - ci - co; brownfield end of life = measured - future losses.
const WS = Object.freeze({ nominalWall: 30, minusTolerancePct: 12.5, internalServiceAllowance: 2, externalServiceAllowance: 0.5 });
const WS_BROWN = Object.freeze({ ...WS, measuredCurrentWall: 27, futureInternalLoss: 1, futureExternalLoss: 0.25 });

function wallStateCases() {
  return [
    hand('HAND_WS_NEW_PIPE', 'New pipe: 30 mm nominal, 12.5 % tolerance, 2 + 0.5 mm service allowances', { ...WS }, [
      num('Thinnest as made 30 x 0.875', 'mm', 26.25, 'minimumAsManufacturedWallMm'),
      num('Start-of-life wall (thinnest as made)', 'mm', 26.25, 'beginOfLifeConservativeWallMm'),
      num('Reserved service loss 2 + 0.5', 'mm', 2.5, 'reservedServiceLossMm'),
      num('End-of-life wall 26.25 - 2.5', 'mm', 23.75, 'endOfLifeEffectiveWallMm'),
    ]),
    hand('HAND_WS_MEASURED', 'Pipe in service: 27 mm measured, 1 + 0.25 mm more loss expected', { ...WS_BROWN }, [
      num('Future loss 1 + 0.25', 'mm', 1.25, 'futureServiceLossMm'),
      num('Projected end-of-life wall 27 - 1.25', 'mm', 25.75, 'projectedEndOfLifeWallMm'),
      num('Design end-of-life wall is unchanged', 'mm', 23.75, 'endOfLifeEffectiveWallMm'),
    ]),
    refusal('REFUSE_WS_LOSS_WITHOUT_MEASURED', 'Refusal: future loss given without a measured wall', without(WS_BROWN, 'measuredCurrentWall'), 'INPUT_INVALID'),
    refusal('REFUSE_WS_ALLOWANCE_TOO_LARGE', 'Refusal: allowances use up the whole wall', { ...WS, internalServiceAllowance: 26.25 }, 'INPUT_INVALID', '26.25 + 0.5 mm is more than the 26.25 mm thinnest as-made wall.'),
    refusal('REFUSE_WS_NO_ALLOWANCE', 'Refusal: external allowance left blank (no silent zero)', without(WS, 'externalServiceAllowance'), 'INPUT_REQUIRED'),
  ];
}

// --- User-calculated KD-3 fatigue: the user brings Seq and N; the app checks Salt and sums Miner usage n / N.
// Salt = dP Y^2 / (Y^2 - 1), Y = D / (D - 2 t): the Lame stress intensity range at the bore, halved.
const FAT_D = 114.3;
const FAT_T = 8.80375;
const FAT_Y = FAT_D / (FAT_D - 2 * FAT_T);
const FAT_SALT = (25 * FAT_Y ** 2) / (FAT_Y ** 2 - 1);
const FAT_BASIS = Object.freeze({ code: 'ASME BPVC VIII-3', edition: '2025', methodRef: 'KD-3', calculationRef: 'HAND-1', calculatedBy: 'CALCULATOR', checkedBy: 'CHECKER', checkedAt: '2026-12-24T00:00:00Z' });

function fatigueInputs(results) {
  return {
    outsideDiameter: FAT_D, effectiveWall: FAT_T, spectrum: { spectrumId: 'S1', designLifeYears: 20 },
    states: [
      { spectrumId: 'S1', stateId: 'LOW', pressureMpa: 5, materialTemperatureC: 40, structuralTemperatureC: 40 },
      { spectrumId: 'S1', stateId: 'HIGH', pressureMpa: 30, materialTemperatureC: 40, structuralTemperatureC: 40 },
    ],
    transitions: [{ spectrumId: 'S1', cycleId: 'C1', fromStateId: 'LOW', toStateId: 'HIGH', totalCycles: 10000, category: 'PROCESS_CYCLE' }],
    externalResults: results,
  };
}
const fatigueResult = (overrides = {}) => ({ cycleId: 'C1', locationId: 'BORE_INNER_SURFACE', fromStateId: 'LOW', toStateId: 'HIGH', userAlternatingStressIntensityMpa: FAT_SALT, equivalentAlternatingStressMpa: 95, permissibleCycles: 20000, calculationBasis: { ...FAT_BASIS }, ...overrides });
const cycle = (key) => (result) => result.outputs.cycles[0][key];

function fatigueCases() {
  return [
    hand('HAND_FAT_ONE_CYCLE', '4 in pipe, 5 to 30 MPa, 10,000 cycles, user N = 20,000 (2025 edition basis)', fatigueInputs([fatigueResult()]), [
      { label: 'Pressure range 30 - 5', unit: 'MPa', expected: 25, actual: cycle('pressureRangeMpa'), tolerance: 1e-12 },
      { label: 'App Salt = dP Y^2 / (Y^2 - 1)', unit: 'MPa', expected: FAT_SALT, actual: cycle('coreSaltMpa'), tolerance: 1e-12 },
      { label: 'Salt check against the user value', unit: '', expected: 'MATCH', actual: cycle('saltCrossCheckStatus') },
      num('Usage n / N = 10,000 / 20,000', '', 0.5, 'cumulativeUsage'),
      flag('Usage within 1', true, 'usageWithinUnity'),
      flag('Independent check recorded', true, 'independentCheckComplete'),
    ]),
    hand('HAND_FAT_OVER_UNITY', 'Same cycle with user N = 8,000: usage above 1', fatigueInputs([fatigueResult({ permissibleCycles: 8000 })]), [
      num('Usage 10,000 / 8,000', '', 1.25, 'cumulativeUsage'),
      flag('Usage within 1', false, 'usageWithinUnity'),
    ]),
    refusal('REFUSE_FAT_NO_RESULTS', 'Refusal: no user-calculated results for the cycle', fatigueInputs([]), 'USER_FATIGUE_RESULTS_REQUIRED'),
  ];
}

const SOURCES = Object.freeze([
  { id: 'hand', label: 'Hand calculation', detail: 'Worked in the suite file from the equations as coded. Edition: 2025, as chosen by the owner; the fatigue cases carry edition 2025 in their basis. The clause text was not checked against the book here.' },
]);
const OUT_OF_SCOPE = Object.freeze([
  'No published worked example: the one found is to the VIII-3 2023 edition and could not be shown unchanged in 2025, so it is left out.',
  'Allowable stress, tolerance and corrosion values: entered by the user; the governed basis-package calcs are not covered here.',
  'Code compliance: these calcs stay benchmark-only until a licensed check of the edition text.',
]);

function suite(calculationId, title, summary, covered, buildCases, toleranceNote) {
  return Object.freeze({
    calculationId, title, summary, fixtures: Object.freeze({}), sources: SOURCES,
    scope: Object.freeze({ covered, outOfScope: OUT_OF_SCOPE }), toleranceNote, buildCases,
  });
}

const SP_COVERED = ['Pressure-design thickness (exponential form)', 'Internal and external allowances', 'Minus tolerance', 'Pressure rating of a provided wall, pass and fail', 'Round trip: rating at the required wall equals P', 'Refusals for blank inputs and a wall used up by allowances'];
const WS_COVERED = ['Thinnest as-made wall', 'Reserved service loss and end-of-life wall', 'Measured wall and projected end-of-life wall', 'Refusals for missing and inconsistent inputs'];
const FAT_COVERED = ['Pressure range from the states', 'Salt cross-check against the user value', 'Miner usage n / N, below and above 1', 'Refusal when no user result is given'];
const HAND_TOL = 'Hand cases: 1e-12.';

export const PIPE_B313_CH9_STRAIGHT_PRESSURE_VALIDATION_SUITE = suite('PIPE.B313.CH9.STRAIGHT_PRESSURE', 'B31.3 Chapter IX straight pipe pressure (benchmark)',
  'Hand cases for the required wall, the rating of a provided wall and a round trip, and refusals, run in benchmark mode.', SP_COVERED,
  () => straightPressureCases().map(withMode(BENCHMARK)), HAND_TOL);
export const PIPE_B313_CH9_STRAIGHT_PRESSURE_REVIEW_VALIDATION_SUITE = suite('PIPE.B313.CH9.STRAIGHT_PRESSURE_REVIEW', 'B31.3 Chapter IX straight pipe pressure (engineering review)',
  'The same hand cases and refusals as the benchmark page, run through the engineering review page.', SP_COVERED, () => straightPressureCases(), HAND_TOL);
export const PIPE_B313_CH9_WALL_STATE_VALIDATION_SUITE = suite('PIPE.B313.CH9.WALL_STATE', 'B31.3 Chapter IX wall state (benchmark)',
  'Hand cases for a new pipe and a pipe in service, and refusals, run in benchmark mode.', WS_COVERED,
  () => wallStateCases().map(withMode(BENCHMARK)), HAND_TOL);
export const PIPE_B313_CH9_WALL_STATE_REVIEW_VALIDATION_SUITE = suite('PIPE.B313.CH9.WALL_STATE_REVIEW', 'B31.3 Chapter IX wall state (engineering review)',
  'The same hand cases and refusals as the benchmark page, run through the engineering review page.', WS_COVERED, () => wallStateCases(), HAND_TOL);
export const PIPE_B313_CH9_FATIGUE_USER_VALIDATION_SUITE = suite('PIPE.B313.CH9.FATIGUE_USER_CALCULATED', 'B31.3 Chapter IX fatigue, user-calculated KD-3',
  'Hand cases for the Salt cross-check and Miner usage with a 2025-edition basis, and a refusal.', FAT_COVERED, () => fatigueCases(), HAND_TOL);
export const PIPE_B313_CH9_FATIGUE_REVIEW_VALIDATION_SUITE = suite('PIPE.B313.CH9.FATIGUE_USER_REVIEW', 'B31.3 Chapter IX fatigue, user-calculated KD-3 (engineering review)',
  'The same hand cases and refusal as the user-calculated fatigue page, run through the engineering review page.', FAT_COVERED, () => fatigueCases(), HAND_TOL);

export const PIPE_B313_CH9_VALIDATION_SUITES = Object.freeze([
  PIPE_B313_CH9_STRAIGHT_PRESSURE_VALIDATION_SUITE, PIPE_B313_CH9_STRAIGHT_PRESSURE_REVIEW_VALIDATION_SUITE,
  PIPE_B313_CH9_WALL_STATE_VALIDATION_SUITE, PIPE_B313_CH9_WALL_STATE_REVIEW_VALIDATION_SUITE,
  PIPE_B313_CH9_FATIGUE_USER_VALIDATION_SUITE, PIPE_B313_CH9_FATIGUE_REVIEW_VALIDATION_SUITE,
]);
