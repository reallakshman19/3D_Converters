import {
  ENGINEERING_CALCULATION_CONTRACT_VERSION,
  createEngineeringCalculationError,
} from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import {
  THERMOWELL_ONE_PIECE,
  THERMOWELL_SCOPE_SOURCE,
  THERMOWELL_SHANK_TYPES,
  evaluateThermowellScope,
} from '../../vibration/thermowell/scope-ptc193.js';

const ID = 'VIB.THERMOWELL.SCOPE';
const METHOD_REVISION = 'ptc193tw-2016-scope-v1';
const REASONS = Object.freeze(['PTC_19_3_TW_SCOPE_FROM_PUBLIC_WIKA_IN_00_15', 'PTC_19_3_TW_CHECKS_NOT_RUN', 'NO_INPUT_DEFAULTS', 'DESIGN_AUTHORITY_FALSE']);
const PTC_CHECKS = Object.freeze([
  ['PTC_FREQUENCY_LIMIT', 'PTC 19.3 TW frequency limit (wake versus natural frequency)'],
  ['PTC_STEADY_STRESS', 'PTC 19.3 TW steady-state stress'],
  ['PTC_DYNAMIC_STRESS', 'PTC 19.3 TW dynamic (fatigue) stress'],
  ['PTC_PRESSURE', 'PTC 19.3 TW hydrostatic pressure'],
]);
const PTC_MESSAGE = 'Not run: this needs the equations and factors of ASME PTC 19.3 TW-2016, which are not in the app.';

function qualification(mode) {
  const state = mode === 'screening' ? 'SCREENING' : 'BENCHMARK_ONLY';
  return composeEngineeringQualification({ method: state, data: state, designAuthority: false, reasons: REASONS });
}

function validateInput(input = {}) {
  const known = THERMOWELL_SHANK_TYPES.includes(String(input.shankType ?? '').trim().toUpperCase());
  return {
    ok: known,
    errors: known ? [] : [createEngineeringCalculationError('INPUT_REQUIRED', `Choose the shank type: ${THERMOWELL_SHANK_TYPES.join(', ')}.`, {}, 'shankType')],
    applicability: { applicable: known, limitations: ['Geometry scope of ASME PTC 19.3 TW-2016 only; designAuthority=false.'] },
  };
}

function buildChecks(res) {
  const scope = res.checks.map((c) => ({
    id: `SCOPE_${c.id}`, title: c.label, status: c.status, observed: c.observed,
    limit: c.max ?? c.min, min: c.min, max: c.max,
    message: c.note ?? (c.status === 'PASS' ? 'Inside the PTC 19.3 TW scope.' : 'Outside the geometry PTC 19.3 TW-2016 covers.'),
  }));
  return [...scope, ...PTC_CHECKS.map(([id, title]) => ({ id, title, status: 'NOT_EVALUATED', observed: null, limit: null, message: PTC_MESSAGE }))];
}

function successResult(res, mode) {
  const screening = mode === 'screening';
  return {
    ok: true,
    outputs: { wallMm: res.wallMm, aspectRatio: res.aspectRatio, taperRatio: res.taperRatio, boreRatio: res.boreRatio, stepLengthRatio: res.stepLengthRatio, outsideScopeCount: res.failed.length },
    intermediates: { shankType: res.shankType, inScope: res.inScope, failed: res.failed, open: res.open, methodSource: res.source },
    checks: buildChecks(res),
    assessment: {
      outcome: 'NOT_ASSESSED', disposition: res.inScope ? 'INSIDE_PTC_19_3_TW_SCOPE' : res.failed.length ? 'OUTSIDE_PTC_19_3_TW_SCOPE' : 'SCOPE_INCOMPLETE',
      screeningAuthority: screening ? 'AUTHORIZED_BOUNDED' : 'NOT_AUTHORIZED', designAuthority: false,
    },
    qualification: qualification(mode),
    applicability: { applicable: true, limitations: ['A thermowell inside the scope still needs the PTC 19.3 TW frequency, stress and pressure checks.'] },
    provenance: { domainApi: 'evaluateThermowellScope', methodRevision: METHOD_REVISION, validationRecords: `ValidationRecords/EngineeringCalculations/${ID}` },
    evidence: { domainResult: res },
    warnings: [{ code: 'PTC_19_3_TW_CHECKS_NOT_RUN', message: 'Geometry scope only. The PTC 19.3 TW frequency, stress and pressure checks are not run.' }],
  };
}

function calculate(input = {}, runtime = {}) {
  const mode = runtime.options?.qualificationMode;
  if (!['benchmark', 'screening'].includes(mode)) {
    return {
      ok: false,
      errors: [createEngineeringCalculationError('ENGINEERING_METHOD_NOT_QUALIFIED', 'The thermowell scope check needs qualificationMode benchmark or screening.', { allowedQualificationModes: ['benchmark', 'screening'] })],
      qualification: qualification('screening'),
    };
  }
  const res = evaluateThermowellScope(input);
  if (res.ok) return successResult(res, mode);
  return {
    ok: false,
    errors: res.errors.map((e) => createEngineeringCalculationError(/_REQUIRED$/u.test(e.code) ? 'INPUT_REQUIRED' : 'INPUT_INVALID', e.message, { domainCode: e.code }, e.field)),
    qualification: qualification(mode),
    evidence: { domainResult: res },
  };
}

const choice = (key, label, values, help, required = false) => ({ key, label, type: 'enum', values, required, help });
const length = (key, label, help, required = false) => ({ key, label, type: 'number', quantity: 'length', canonicalUnit: 'mm', minExclusive: 0, required, help });
const inputs = Object.freeze([
  choice('shankType', 'Shank type', THERMOWELL_SHANK_TYPES, 'Tapered, straight or stepped, as on the thermowell datasheet.', true),
  length('insertionLengthMm', 'Insertion (unsupported) length L', 'From the support plane to the tip.', true),
  length('rootDiameterMm', 'Root diameter A', 'Diameter at the support. For a stepped well, the larger diameter. Not needed for a straight shank.'),
  length('tipDiameterMm', 'Tip diameter B', 'For a stepped well, the step diameter.', true),
  length('boreDiameterMm', 'Bore diameter d', undefined, true),
  { key: 'stepLengthMm', label: 'Step length Ls', type: 'number', quantity: 'length', canonicalUnit: 'mm', min: 0, required: false, help: 'Stepped shank only: length of the small-diameter step.' },
  choice('onePieceDesign', 'One-piece design (no weld seams)', THERMOWELL_ONE_PIECE, 'Needed only when L is above 609.6 mm.'),
  { key: 'tag', label: 'Thermowell tag', type: 'string', required: false },
]);

const out = (key, label, quantity, canonicalUnit) => Object.freeze({ key, label, type: 'number', quantity, canonicalUnit });
export const VIBRATION_THERMOWELL_ENGINEERING_CALCULATION_DEFINITION = Object.freeze({
  contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
  id: ID,
  family: 'VIB',
  name: 'Thermowell Geometry Scope (PTC 19.3 TW)',
  shortName: 'Thermowell Scope',
  methodRevision: METHOD_REVISION,
  purpose: 'Checks whether a thermowell lies inside the geometry scope of ASME PTC 19.3 TW-2016, from the limits WIKA IN 00.15 publishes.',
  authority: Object.freeze({
    calculationState: 'IMPLEMENTED', qualificationState: 'SCREENING', engineeringAuthority: 'SCREENING',
    screeningAuthority: 'AUTHORIZED_BOUNDED', designAuthority: false, codeCompliance: false,
  }),
  applicability: Object.freeze({
    description: `Geometry scope only. Source: ${THERMOWELL_SCOPE_SOURCE.document}.`,
    limitations: Object.freeze([
      'Screening only; designAuthority=false.',
      'The PTC 19.3 TW wake frequency, stress and pressure checks are not run: they need the standard itself.',
      'Support collars are outside the PTC 19.3 TW scope (WIKA IN 00.15 p. 4).',
    ]),
  }),
  inputs,
  outputs: Object.freeze([
    out('wallMm', 'Minimum wall (B - d) / 2', 'length', 'mm'),
    out('aspectRatio', 'Aspect ratio L / B', 'dimensionless', null),
    out('taperRatio', 'Taper or step ratio B / A', 'dimensionless', null),
    out('boreRatio', 'Bore ratio d / B', 'dimensionless', null),
    out('stepLengthRatio', 'Step length ratio Ls / L', 'dimensionless', null),
    out('outsideScopeCount', 'Limits outside the scope', 'dimensionless', null),
  ]),
  ui: Object.freeze({
    visible: true, productSurface: 'ENGINEERING_CALCULATIONS', executionModes: Object.freeze(['single', 'sandbox', 'batch']),
    minimumQualificationToShow: 'SCREENING', requiredQualificationMode: 'screening',
    warning: 'SCREENING ONLY: PTC 19.3 TW geometry scope; the frequency, stress and pressure checks are not run.',
  }),
  validateInput,
  calculate,
});
