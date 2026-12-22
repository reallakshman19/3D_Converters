import {
  ENGINEERING_CALCULATION_CONTRACT_VERSION,
  createEngineeringCalculationError,
} from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import {
  T23_DYNAMIC_ANALYSIS,
  T23_LOCATIONS,
  T23_MACHINES,
  T23_MACHINE_FIELDS,
  calculateT23MechanicalExcitation,
} from '../../vibration/mechanical/calculate-t23.js';

const ID = 'VIB.MECHANICAL.EXCITATION';
const METHOD_REVISION = 'ei-aviff2-t23-v1';
const SCREENING_REASONS = Object.freeze([
  'CONTROLLED_EI_PDF_T23_P54_TABLE_T2_3_TRANSCRIBED',
  'EI_D24_PUBLISHED_EXAMPLE_REPRODUCED',
  'NO_INPUT_DEFAULTS',
  'DESIGN_AUTHORITY_FALSE',
]);
// The LOF is a likelihood, not a pass or fail; anything at or above the EI trigger is left for the engineer to judge.
const NEEDS_REVIEW = 'INDETERMINATE';

function qualification(mode) {
  const state = mode === 'screening' ? 'SCREENING' : 'BENCHMARK_ONLY';
  return composeEngineeringQualification({ method: state, data: state, designAuthority: false, reasons: SCREENING_REASONS });
}

function validateInput(input = {}) {
  const located = T23_LOCATIONS.includes(String(input.pipeLocation ?? '').trim().toUpperCase());
  const errors = located ? [] : [createEngineeringCalculationError('INPUT_REQUIRED', `Choose where the pipe is: ${T23_LOCATIONS.join(', ')}.`, {}, 'pipeLocation')];
  return {
    ok: located,
    errors,
    applicability: { applicable: located, limitations: ['EI AVIFF 2nd Ed. T2.3 screening, one length of pipe per run; designAuthority=false.'] },
  };
}

function buildChecks(res) {
  return [{
    id: 'T23_SBC_TRIGGER', title: 'EI T3.1: SBC assessment when the main-line LOF is 0.3 or more',
    status: res.sbcAssessmentTriggered ? NEEDS_REVIEW : 'PASS', observed: res.lof, limit: 0.3,
    message: res.sbcAssessmentTriggered ? 'Assess the small-bore connections on this pipework.' : 'Below the EI T3.1 trigger.',
  }];
}

function warningsFor(res, screening) {
  const warnings = [screening
    ? { code: 'SCREENING_ONLY_NOT_DESIGN_AUTHORITY', message: 'EI AVIFF T2.3 screening only; design authority remains false.' }
    : { code: 'BENCHMARK_MODE_ONLY', message: 'Benchmark mode.' }];
  if (res.items.some((item) => item.reduced)) warnings.push({ code: 'DYNAMIC_ANALYSIS_REDUCTION_USED', message: 'LOF reduced to 0.4 on your statement that a detailed dynamic analysis (EI TM-09) of the pipework and its supports found no coincidence. Keep that report with this result.' });
  if (res.pipeLocation === 'ONSHORE_NEAR_MACHINE') warnings.push({ code: 'CLOSE_IS_A_RULE_OF_THUMB', message: 'EI calls the skid-length radius a rule of thumb, not a definitive limit.' });
  if (res.items.some((item) => item.source === 'ADJACENT_PIPEWORK_ON_SHARED_SUPPORTS')) warnings.push({ code: 'SHARED_SUPPORT_VISUAL_INSPECTION', message: 'EI T2.3.1: vibration passed through shared supports can only practically be covered by a visual inspection.' });
  return warnings;
}

function successResult(res, mode) {
  const screening = mode === 'screening';
  return {
    ok: true,
    outputs: { lof: res.lof, governingSource: res.governingSource, lofBeforeReduction: res.lofBeforeReduction, sbcAssessmentTriggered: res.sbcAssessmentTriggered },
    intermediates: {
      items: res.items, tableSource: res.source, extentOfExcitation: res.extentOfExcitation, dynamicAnalysis: res.dynamicAnalysis,
      distanceM: res.distanceM, skidMaxLengthM: res.skidMaxLengthM,
    },
    checks: buildChecks(res),
    assessment: {
      outcome: 'LOF_CALCULATED', disposition: screening ? 'SCREENING' : 'BENCHMARK',
      screeningAuthority: screening ? 'AUTHORIZED_BOUNDED' : 'NOT_AUTHORIZED', designAuthority: false,
    },
    qualification: qualification(mode),
    applicability: { applicable: true, limitations: [res.extentOfExcitation] },
    provenance: {
      domainApi: 'calculateT23MechanicalExcitation', methodRevision: METHOD_REVISION,
      benchmarkFixture: 'tests/fixtures/mechanical-t23-benchmark-cases.json', validationRecords: `ValidationRecords/EngineeringCalculations/${ID}`,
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
      errors: [createEngineeringCalculationError('ENGINEERING_METHOD_NOT_QUALIFIED', 'Mechanical excitation needs qualificationMode benchmark or screening.', { allowedQualificationModes: ['benchmark', 'screening'], qualificationIssue: 429 })],
      qualification: qualification('screening'),
    };
  }
  const res = calculateT23MechanicalExcitation(input);
  if (res.ok) return successResult(res, mode);
  return {
    ok: false,
    errors: res.errors.map((err) => createEngineeringCalculationError(errorCode(err.code), err.message, { domainCode: err.code }, err.field)),
    qualification: qualification(mode),
    evidence: { domainResult: res },
  };
}

const MACHINE_HELP = Object.freeze({
  machine1: 'Needed unless the pipe only shares supports with a line that vibrates.',
  machine2: 'For a driver and its driven machine, choose both: the highest LOF governs.',
});
const machineInput = (key, k) => ({ key, label: `Machine ${k + 1} (EI Table T2-3)`, type: 'enum', values: T23_MACHINES, required: false, help: MACHINE_HELP[key] });
const lengthInput = (key, label) => ({ key, label, type: 'number', quantity: 'length', canonicalUnit: 'm', min: 0, required: false, help: 'Needed for ONSHORE_NEAR_MACHINE.' });
const inputs = Object.freeze([
  { key: 'pipeLocation', label: 'Where the pipe is (EI T2.3.1)', type: 'enum', values: T23_LOCATIONS, required: true, help: 'Attached to the machine; or offshore on the same module or deck; or onshore within one skid length; or only sharing supports with a line that vibrates.' },
  ...T23_MACHINE_FIELDS.map(machineInput),
  { key: 'dynamicAnalysis', label: 'Detailed dynamic analysis of the pipework (EI TM-09)', type: 'enum', values: T23_DYNAMIC_ANALYSIS, required: false, help: 'Needed for a reciprocating or PD machine or a diesel engine. With no coincidence found, EI lets their LOF drop to 0.4.' },
  lengthInput('distanceToMachineM', 'Distance from the machine to the pipe'),
  lengthInput('skidMaxLengthM', 'Maximum length of the machine skid'),
  { key: 'adjacentPipeworkLof', label: 'LOF of a line on shared supports', type: 'number', quantity: 'dimensionless', canonicalUnit: null, min: 0, required: false, help: 'Needed for SHARED_SUPPORTS_ONLY. EI counts it from 0.5 upwards.' },
  { key: 'tag', label: 'Line or machine tag', type: 'string', required: false },
]);

const dim = (key, label) => Object.freeze({ key, label, type: 'number', quantity: 'dimensionless', canonicalUnit: null });
export const VIBRATION_MECHANICAL_ENGINEERING_CALCULATION_DEFINITION = Object.freeze({
  contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
  id: ID,
  family: 'VIB',
  name: 'Mechanical Excitation Screening',
  shortName: 'Mechanical Excitation',
  methodRevision: METHOD_REVISION,
  purpose: 'EI AVIFF 2nd Ed. Module T2.3 (Table T2-3): main-line LOF for pipework connected to, close to, or sharing supports with a source of mechanical vibration.',
  authority: Object.freeze({
    calculationState: 'IMPLEMENTED',
    qualificationState: 'SCREENING',
    engineeringAuthority: 'SCREENING',
    screeningAuthority: 'AUTHORIZED_BOUNDED',
    designAuthority: false,
    codeCompliance: false,
  }),
  applicability: Object.freeze({
    description: 'EI AVIFF 2nd Edition T2.3, one length of pipe per run with up to four machines.',
    limitations: Object.freeze([
      'Screening only; designAuthority=false.',
      'EI sets the LOF by machine type. Speed, balance, power (other than 15 kW for motors) and support stiffness do not change it.',
      'Pulsation from reciprocating and PD machines (EI T2.4) is a separate mechanism and is not covered here.',
    ]),
  }),
  inputs,
  outputs: Object.freeze([
    dim('lof', 'Mechanical excitation LOF'),
    Object.freeze({ key: 'governingSource', label: 'Governing source', type: 'string' }),
    dim('lofBeforeReduction', 'Highest LOF before any dynamic analysis reduction'),
    Object.freeze({ key: 'sbcAssessmentTriggered', label: 'SBC assessment triggered (LOF 0.3 or more)', type: 'boolean' }),
  ]),
  qualificationIssue: 429,
  ui: Object.freeze({
    visible: true,
    productSurface: 'ENGINEERING_CALCULATIONS',
    executionModes: Object.freeze(['single', 'sandbox', 'batch']),
    minimumQualificationToShow: 'SCREENING',
    requiredQualificationMode: 'screening',
    warning: 'SCREENING ONLY: EI AVIFF 2nd Ed. T2.3 (printed p. 54); designAuthority=false.',
  }),
  validateInput,
  calculate,
});
