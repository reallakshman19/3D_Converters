import {
  ENGINEERING_CALCULATION_CONTRACT_VERSION,
  createEngineeringCalculationError,
} from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import {
  T26_FLOW_BASES,
  T26_GASES,
  T26_GEOMETRIES,
  T26_PHASES,
  T26_SOUND_SPEED_BASES,
  calculateT26DeadlegPulsation,
} from '../../vibration/deadleg/calculate-t26.js';

const ID = 'VIB.DEADLEG.PULSATION';
const METHOD_REVISION = 'ei-aviff2-t26-v1';
const SCREENING_REASONS = Object.freeze([
  'CONTROLLED_EI_PDF_T26_P57_P58_TRANSCRIBED',
  'EI_D22_PUBLISHED_EXAMPLES_REPRODUCED',
  'NO_INPUT_DEFAULTS',
  'DESIGN_AUTHORITY_FALSE',
]);
// The LOF is a likelihood, not a pass or fail; anything at or above the EI trigger is left for the engineer to judge.
const NEEDS_REVIEW = 'INDETERMINATE';
const EQUAL_BORE_MESSAGES = Object.freeze({
  BORES_NEARLY_EQUAL: 'EI doubles the Strouhal number only when the two bores are equal. Yours differ slightly, so it is not doubled; doubled, the LOF would be 1.0. Check the bores.',
  EQUAL_BORES_ABOVE_RE_LIMIT: 'EI doubles the Strouhal number for equal bores only up to Re = 1.6e7, and your flow is above that. Doubled, the LOF would be 1.0.',
});

function qualification(mode) {
  const state = mode === 'screening' ? 'SCREENING' : 'BENCHMARK_ONLY';
  return composeEngineeringQualification({ method: state, data: state, designAuthority: false, reasons: SCREENING_REASONS });
}

function validateInput(input = {}) {
  const known = T26_PHASES.includes(String(input.fluidPhase ?? '').trim().toUpperCase());
  return {
    ok: known,
    errors: known ? [] : [createEngineeringCalculationError('INPUT_REQUIRED', `Choose the fluid phase: ${T26_PHASES.join(', ')}.`, {}, 'fluidPhase')],
    applicability: { applicable: known, limitations: ['EI AVIFF 2nd Ed. T2.6 screening, one sidebranch per run; designAuthority=false.'] },
  };
}

function buildChecks(res) {
  const resonant = res.lof >= 1;
  return [
    {
      id: 'T26_CRITICAL_DIAMETER', title: 'EI Flowchart T2-4: sidebranch bore below the critical diameter',
      status: res.diameterGatePassed ? 'NOT_APPLICABLE' : 'PASS', observed: res.diameterRatio, limit: null,
      message: res.diameterGatePassed ? 'The bore is at or above the critical diameter, so the frequencies are compared.' : 'Below the critical diameter: LOF 0.2, no frequency check needed.',
    },
    {
      id: 'T26_FREQUENCY_RATIO', title: 'EI Flowchart T2-4: Fv / Fs below 1',
      status: !res.diameterGatePassed ? 'NOT_APPLICABLE' : resonant ? NEEDS_REVIEW : 'PASS', observed: res.frequencyRatio ?? null, limit: 1,
      message: resonant ? 'Vortex shedding can lock on to the branch. EI recommends a detailed acoustic analysis for this sidebranch.' : 'No lock-on at this flow.',
    },
    {
      id: 'T26_SBC_TRIGGER', title: 'EI T3.1: SBC assessment when the main-line LOF is 0.3 or more',
      status: resonant ? NEEDS_REVIEW : 'PASS', observed: res.lof, limit: 0.3,
      message: resonant ? 'Assess the small-bore connections on this line.' : 'Below the EI T3.1 trigger.',
    },
    {
      id: 'T26_EQUAL_BORE_RULE', title: 'EI Flowchart T2-4: doubled Strouhal number for equal bores',
      status: res.equalBoreFlag ? NEEDS_REVIEW : 'NOT_APPLICABLE', observed: res.diameterRatio, limit: 1,
      message: EQUAL_BORE_MESSAGES[res.equalBoreFlag] ?? 'The rule does not change the result here.',
    },
  ];
}

function warningsFor(res, screening) {
  const warnings = [screening
    ? { code: 'SCREENING_ONLY_NOT_DESIGN_AUTHORITY', message: 'EI AVIFF T2.6 screening only; design authority remains false.' }
    : { code: 'BENCHMARK_MODE_ONLY', message: 'Benchmark mode.' }];
  if (res.equalBoreFlag) warnings.push({ code: res.equalBoreFlag, message: EQUAL_BORE_MESSAGES[res.equalBoreFlag] });
  // From 1.05 up the ratio no longer prints as 1.0, so this is a different size and not a rounded bore.
  if (res.diameterRatio >= 1.05) warnings.push({ code: 'SIDEBRANCH_LARGER_THAN_MAIN', message: 'The sidebranch bore is larger than the main line bore. EI prints no limit for this; check that the two are not swapped.' });
  return warnings;
}

const OUTPUT_KEYS = ['lof', 'criticalBranchDiameterMm', 'excitationHz', 'naturalHz', 'frequencyRatio', 'strouhal', 'reynolds', 'speedOfSoundMs', 'velocityMs', 'rhoV2Pa'];

function successResult(res, mode) {
  const screening = mode === 'screening';
  return {
    ok: true,
    outputs: Object.fromEntries(OUTPUT_KEYS.map((key) => [key, res[key] ?? null])),
    intermediates: {
      diameterGatePassed: res.diameterGatePassed, diameterRatio: res.diameterRatio, strouhalRule: res.strouhalRule ?? null,
      soundSpeedSource: res.soundSpeedSource ?? null, molecularWeight: res.molecularWeight ?? null, flowBasis: res.flowBasis, methodSource: res.source,
    },
    checks: buildChecks(res),
    assessment: {
      outcome: 'LOF_CALCULATED', disposition: screening ? 'SCREENING' : 'BENCHMARK',
      screeningAuthority: screening ? 'AUTHORIZED_BOUNDED' : 'NOT_AUTHORIZED', designAuthority: false,
    },
    qualification: qualification(mode),
    applicability: { applicable: true, limitations: ['The highest LOF of all sidebranches on the main line is the line LOF (EI T2.6.3).'] },
    provenance: {
      domainApi: 'calculateT26DeadlegPulsation', methodRevision: METHOD_REVISION,
      benchmarkFixture: 'tests/fixtures/deadleg-t26-benchmark-cases.json', validationRecords: `ValidationRecords/EngineeringCalculations/${ID}`,
    },
    evidence: { domainResult: res },
    warnings: warningsFor(res, screening),
  };
}

function errorCode(domainCode) {
  if (/_REQUIRED$/u.test(domainCode)) return 'INPUT_REQUIRED';
  return /_OUTSIDE_APPLICABILITY$/u.test(domainCode) ? 'INPUT_OUTSIDE_APPLICABILITY' : 'INPUT_INVALID';
}

function calculate(input = {}, runtime = {}) {
  const mode = runtime.options?.qualificationMode;
  if (!['benchmark', 'screening'].includes(mode)) {
    return {
      ok: false,
      errors: [createEngineeringCalculationError('ENGINEERING_METHOD_NOT_QUALIFIED', 'Deadleg pulsation needs qualificationMode benchmark or screening.', { allowedQualificationModes: ['benchmark', 'screening'], qualificationIssue: 429 })],
      qualification: qualification('screening'),
    };
  }
  const res = calculateT26DeadlegPulsation(input);
  if (res.ok) return successResult(res, mode);
  return {
    ok: false,
    errors: res.errors.map((err) => createEngineeringCalculationError(errorCode(err.code), err.message, { domainCode: err.code }, err.field)),
    qualification: qualification(mode),
    evidence: { domainResult: res },
  };
}

const NEEDED_ABOVE_CRITICAL = 'Needed when the sidebranch bore is at or above the critical diameter.';
const choice = (key, label, values, help, required = false) => ({ key, label, type: 'enum', values, required, help });
const number = (key, label, quantity, canonicalUnit, help, required = false) => ({ key, label, type: 'number', quantity, canonicalUnit, minExclusive: 0, required, help });
const inputs = Object.freeze([
  choice('fluidPhase', 'Fluid phase', T26_PHASES, 'EI T2.6 covers gas only.', true),
  choice('sidebranchGeometry', 'Sidebranch geometry', T26_GEOMETRIES, 'One line from the main pipe to a closed end, such as a shut valve or a blind; or a branch that divides.', true),
  number('mainInsideDiameterMm', 'Main line bore Dint', 'length', 'mm', undefined, true),
  number('branchInsideDiameterMm', 'Sidebranch bore dint', 'length', 'mm', undefined, true),
  number('branchLengthM', 'Sidebranch length Lbranch', 'length', 'm', `Total distance from the main pipe to the closed end. ${NEEDED_ABOVE_CRITICAL}`),
  number('gasDensityKgM3', 'Gas density at line conditions', 'density', 'kg/m3', undefined, true),
  choice('flowBasis', 'Main line flow given as', T26_FLOW_BASES, undefined, true),
  number('meanVelocityMs', 'Mean velocity in the main line', 'velocity', 'm/s', 'Needed for VELOCITY.'),
  number('massFlowKgS', 'Mass flow in the main line', 'mass_flow', 'kg/s', 'Needed for MASS_FLOW.'),
  number('dynamicViscosityPaS', 'Gas dynamic viscosity', 'dynamic_viscosity', 'Pa*s', NEEDED_ABOVE_CRITICAL),
  choice('soundSpeedBasis', 'Sound speed in the gas', T26_SOUND_SPEED_BASES, `Type it, or work it out from the gas data (EI B.8.1). ${NEEDED_ABOVE_CRITICAL}`),
  number('speedOfSoundMs', 'Sound speed c', 'velocity', 'm/s', 'Needed for ENTERED.'),
  choice('gas', 'Gas (molecular weight from EI B.4)', T26_GASES, 'Needed for FROM_GAS_DATA_EI_B8. Air 29.0, chlorine 70.9, methane 16.0, typical natural gas 19.5, steam 18.0.'),
  number('molecularWeight', 'Molecular weight Mw (kg/kmol)', 'dimensionless', null, 'Needed for OTHER. Overrides the EI value for the others.'),
  number('specificHeatRatio', 'Specific heat ratio Cp/Cv', 'dimensionless', null, 'Needed for FROM_GAS_DATA_EI_B8.'),
  number('gasTemperatureK', 'Gas temperature', 'temperature', 'K', 'Needed for FROM_GAS_DATA_EI_B8.'),
  { key: 'tag', label: 'Line and sidebranch tag', type: 'string', required: false },
]);

const out = (key, label, quantity, canonicalUnit) => Object.freeze({ key, label, type: 'number', quantity, canonicalUnit });
export const VIBRATION_DEADLEG_ENGINEERING_CALCULATION_DEFINITION = Object.freeze({
  contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
  id: ID,
  family: 'VIB',
  name: 'Deadleg Pulsation Screening',
  shortName: 'Deadleg Pulsation',
  methodRevision: METHOD_REVISION,
  purpose: 'EI AVIFF 2nd Ed. Module T2.6 (Flowchart T2-4): main-line LOF for pulsation caused by gas flow past a closed sidebranch.',
  authority: Object.freeze({
    calculationState: 'IMPLEMENTED',
    qualificationState: 'SCREENING',
    engineeringAuthority: 'SCREENING',
    screeningAuthority: 'AUTHORIZED_BOUNDED',
    designAuthority: false,
    codeCompliance: false,
  }),
  applicability: Object.freeze({
    description: 'EI AVIFF 2nd Edition T2.6, one closed sidebranch on a gas line per run.',
    limitations: Object.freeze([
      'Screening only; designAuthority=false.',
      'One operating point per run. EI T2.6.1 asks for the whole expected range of flow, pressure, temperature and molecular weight.',
      'The pulsation travels up and down the main line as far as the first diameter change by a factor of 2 or more (EI T2.6.1).',
    ]),
  }),
  inputs,
  outputs: Object.freeze([
    out('lof', 'Deadleg pulsation LOF', 'dimensionless', null),
    out('criticalBranchDiameterMm', 'Critical sidebranch diameter', 'length', 'mm'),
    out('excitationHz', 'Excitation frequency Fv', 'frequency', 'Hz'),
    out('naturalHz', 'Acoustic natural frequency Fs', 'frequency', 'Hz'),
    out('frequencyRatio', 'Frequency ratio Fv / Fs', 'dimensionless', null),
    out('strouhal', 'Strouhal number S', 'dimensionless', null),
    out('reynolds', 'Reynolds number', 'dimensionless', null),
    out('speedOfSoundMs', 'Sound speed used', 'velocity', 'm/s'),
    out('velocityMs', 'Main line velocity used', 'velocity', 'm/s'),
    out('rhoV2Pa', 'rho v2', 'pressure', 'Pa'),
  ]),
  qualificationIssue: 429,
  ui: Object.freeze({
    visible: true,
    productSurface: 'ENGINEERING_CALCULATIONS',
    executionModes: Object.freeze(['single', 'sandbox', 'batch']),
    minimumQualificationToShow: 'SCREENING',
    requiredQualificationMode: 'screening',
    warning: 'SCREENING ONLY: EI AVIFF 2nd Ed. T2.6 (printed pp. 57 and 58); designAuthority=false.',
  }),
  validateInput,
  calculate,
});
