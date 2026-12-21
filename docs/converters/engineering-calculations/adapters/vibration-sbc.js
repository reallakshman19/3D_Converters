import {
  ENGINEERING_CALCULATION_CONTRACT_VERSION,
  createEngineeringCalculationError,
} from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import { calculateSbcScreening } from '../../vibration/sbc/calculate-sbc.js';
import { SBC_TYPE_IDS, SBC_VERTICAL_LIFECYCLE } from '../../vibration/sbc/vertical-manifest.js';

const SCREENING_REASONS = Object.freeze([
  'CONTROLLED_EI_PDF_T3_RECONCILED_2E',
  'EI_D5_D6_D7_D8_AND_VERIDIAN_EIT_PARITY_PASS',
  'INDEPENDENT_B2_BOUNDARY_CHECKS_PASS',
  'EXPLICIT_TYPE_1_TO_4_CONFIRMATION_REQUIRED',
  'FIT_ONLY_MAIN_LINE_REJECTED',
  'DESIGN_AUTHORITY_FALSE',
]);

function qualification(mode) {
  const screening = mode === 'screening';
  return composeEngineeringQualification({
    method: screening ? 'SCREENING' : 'BENCHMARK_ONLY',
    data: screening ? 'SCREENING' : 'BENCHMARK_ONLY',
    designAuthority: false,
    reasons: SCREENING_REASONS,
  });
}

function validateInput(input = {}) {
  const errors = [];
  const sbcType = String(input.sbcType ?? input.declaredSbcType ?? '').trim().toUpperCase();
  if (!SBC_TYPE_IDS.includes(sbcType)) {
    errors.push(createEngineeringCalculationError(
      'INPUT_REQUIRED',
      'Explicit sbcType (TYPE_1, TYPE_2, TYPE_3, or TYPE_4) is required.',
      {},
      'sbcType',
    ));
  }
  if (input.mainLineSourceContract === 'FIT_LOF_ONLY' || input.fitOnly === true) {
    errors.push(createEngineeringCalculationError(
      'INPUT_INVALID',
      'FIT LOF alone cannot authorize an EI T3 SBC assessment (#429).',
      {},
      'mainLineSourceContract',
    ));
  }
  return {
    ok: errors.length === 0,
    errors,
    applicability: {
      applicable: errors.length === 0,
      limitations: [
        'Screening authority is bounded to EI AVIFF 2nd Ed. Module T3 (Types 1–4); designAuthority=false.',
        'FIT-only main-line LOF is rejected (#429); use qualified main-line assessment or explicit T3.1 standalone 1.0.',
        'Figure T3-4 bottom zone uses 0.2 per worked example D.7 p.223 (diagram caption 0.3 recorded in evidence).',
      ],
    },
  };
}

function domainOutputs(res) {
  const governingGeom = res.lofGeom ?? Math.max(res.firstSpan?.lofGeom ?? 0, res.subsequentSpans?.lofGeom ?? 0);
  const governingLoc = res.lofLoc ?? res.firstSpan?.lofLoc ?? 1.0;
  return {
    sbcLof: res.lof,
    sbcModifier: res.sbcModifier,
    governingGeometryLof: governingGeom,
    governingLocationLof: governingLoc,
    actionBand: res.actions?.band ?? 'UNSPECIFIED',
  };
}

function buildSbcSuccessResult(result, mode) {
  const screening = mode === 'screening';
  return {
    ok: true,
    outputs: domainOutputs(result),
    intermediates: {
      flowchart: result.flowchart, combination: result.combination,
      firstSpan: result.firstSpan ?? null, subsequentSpans: result.subsequentSpans ?? null,
    },
    checks: [],
    assessment: {
      outcome: result.actions.band, disposition: screening ? 'SCREENING' : 'BENCHMARK',
      screeningAuthority: screening ? 'AUTHORIZED_BOUNDED' : 'NOT_AUTHORIZED', designAuthority: false,
    },
    qualification: qualification(mode),
    applicability: {
      applicable: true,
      limitations: [screening ? 'Bounded EI T3 screening authority only (designAuthority=false).' : 'Benchmark mode only.', 'FIT-only main-line assessment is not accepted (#429).'],
    },
    provenance: {
      domainApi: 'calculateSbcScreening', methodId: result.methodId, methodRevision: 'ei-aviff2-t3-sbc-screening-v1',
      flowchart: result.flowchart, reconciliationReceipt: 'ValidationRecords/VibrationMasters/ei-aviff-sbc-t3-controlled-pdf-reconciliation-v1.json',
    },
    evidence: { domainResult: result },
    warnings: screening ? [{
      code: 'SCREENING_ONLY_NOT_DESIGN_AUTHORITY',
      message: 'EI AVIFF 2nd Ed. T3 SBC screening only; design authority remains false.',
    }] : [{ code: 'BENCHMARK_REFERENCE_ONLY', message: 'Running in benchmark mode; does not grant screening authority.' }],
  };
}

function calculate(input = {}, runtime = {}) {
  const mode = runtime.options?.qualificationMode;
  if (!['benchmark', 'screening'].includes(mode)) {
    return {
      ok: false,
      errors: [createEngineeringCalculationError(
        'ENGINEERING_METHOD_NOT_QUALIFIED',
        'SBC execution requires explicit qualificationMode=benchmark or qualificationMode=screening.',
        { allowedQualificationModes: ['benchmark', 'screening'], qualificationIssue: 563 },
      )],
      qualification: qualification('screening'),
    };
  }
  const result = calculateSbcScreening(input);
  if (!result.ok) {
    return {
      ok: false,
      errors: result.errors.map((err) => createEngineeringCalculationError(
        err.code === 'SBC_FIT_ONLY_MAIN_LINE_REJECTED' ? 'ENGINEERING_METHOD_NOT_QUALIFIED' : 'INPUT_INVALID',
        err.message,
        { sbcType: result.sbcType, domainCode: err.code },
      )),
      qualification: qualification(mode),
      evidence: { domainResult: result },
    };
  }
  return buildSbcSuccessResult(result, mode);
}

const inputs = Object.freeze([
  { key: 'sbcType', label: 'SBC type', type: 'enum', values: SBC_TYPE_IDS, required: true },
  { key: 'fittingKey', label: 'Branch fitting type', type: 'string', required: true },
  { key: 'branchLengthMm', label: 'Branch length (Type 1/3)', type: 'number', quantity: 'length', canonicalUnit: 'mm', minExclusive: 0 },
  { key: 'legALengthMm', label: 'Leg A length (Type 2)', type: 'number', quantity: 'length', canonicalUnit: 'mm', minExclusive: 0 },
  { key: 'legBLengthMm', label: 'Leg B length (Type 2)', type: 'number', quantity: 'length', canonicalUnit: 'mm', minExclusive: 0 },
  { key: 'legHLengthMm', label: 'End H length (Type 4)', type: 'number', quantity: 'length', canonicalUnit: 'mm', minExclusive: 0 },
  { key: 'legILengthMm', label: 'End I length (Type 4)', type: 'number', quantity: 'length', canonicalUnit: 'mm', minExclusive: 0 },
  { key: 'firstSpanHasUnsupportedMass', label: 'First span has unsupported mass (Type 3)', type: 'boolean' },
  { key: 'firstSpanLengthMm', label: 'First span length (Type 3)', type: 'number', quantity: 'length', canonicalUnit: 'mm', minExclusive: 0 },
  { key: 'subsequentMassSpanMm', label: 'Max subsequent span w/ mass (Type 3)', type: 'number', quantity: 'length', canonicalUnit: 'mm', minExclusive: 0 },
  { key: 'subsequentNoMassSpanMm', label: 'Max subsequent span w/o mass (Type 3)', type: 'number', quantity: 'length', canonicalUnit: 'mm', minExclusive: 0 },
  { key: 'valvePressureClass', label: 'Valve/flange ANSI class', type: 'number', quantity: 'dimensionless', canonicalUnit: null, required: true, minExclusive: 0 },
  { key: 'valveConfiguration', label: 'Valve/flange configuration', type: 'enum', values: ['FLANGE_ONLY', 'ONE_VALVE_OR_INTEGRAL_DBB', 'TWO_OR_MORE_VALVES', 'ONE_OR_MORE_VALVES'], required: true },
  { key: 'parentSchedule', label: 'Parent pipe schedule', type: 'string', required: true },
  { key: 'sbcMinDiameterIn', label: 'Minimum SBC nominal diameter', type: 'number', quantity: 'length', canonicalUnit: 'in', required: true, minExclusive: 0 },
  { key: 'locationKey', label: 'Parent pipe location context', type: 'string', required: true },
  { key: 'mainLineStatus', label: 'Main-line assessment status', type: 'enum', values: ['QUALIFIED_ASSESSED', 'UNKNOWN_OR_STANDALONE_CONSERVATIVE'] },
  { key: 'mainLineSourceContract', label: 'Main-line contract', type: 'string' },
  { key: 'mainLineSourceRef', label: 'Main-line evidence reference', type: 'string' },
  { key: 'mainLineLof', label: 'Qualified main-line LOF', type: 'number', quantity: 'dimensionless', canonicalUnit: null, min: 0 },
]);

export const VIBRATION_SBC_ENGINEERING_CALCULATION_DEFINITION = Object.freeze({
  contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
  id: 'VIB.SBC.SMALL_BORE',
  family: 'VIB',
  name: 'Small-Bore Connection Vibration Screening',
  shortName: 'Small-Bore Connection Vibration',
  methodRevision: 'ei-aviff2-t3-sbc-screening-v1',
  purpose: 'Execute qualified EI AVIFF 2nd Ed. Module T3 screening across Types 1–4 with explicit type selection, digitized T3-1..T3-4 curves, and qualified main-line custody.',
  authority: Object.freeze({
    calculationState: 'IMPLEMENTED',
    qualificationState: 'SCREENING',
    engineeringAuthority: 'SCREENING',
    screeningAuthority: 'AUTHORIZED_BOUNDED',
    designAuthority: false,
    codeCompliance: false,
  }),
  lifecycle: SBC_VERTICAL_LIFECYCLE,
  applicability: Object.freeze({
    description: 'Bounded EI AVIFF 2nd Edition T3 screening for 0.25" to 2.0" NB small-bore connections (Types 1–4).',
    limitations: Object.freeze([
      'Bounded screening authority only; designAuthority=false.',
      'Requires qualified EI main-line assessment or explicit EI T3.1 standalone 1.0 (FIT_LOF_ONLY rejected, #429).',
      'Type 2 or Type 4 connections with intermediate deck supports must be re-evaluated as Type 3.',
      'Automatic Type 1–4 classification is forbidden; explicit type selection is mandatory.',
    ]),
  }),
  inputs,
  outputs: Object.freeze([
    Object.freeze({ key: 'sbcLof', label: 'Governing SBC LOF', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'sbcModifier', label: 'Overall SBC Modifier', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'governingGeometryLof', label: 'Governing Geometry LOF', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'governingLocationLof', label: 'Governing Location LOF', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'actionBand', label: 'Required EI Action Band', type: 'string' }),
  ]),
  qualificationIssue: 563,
  ui: Object.freeze({
    visible: true,
    productSurface: 'VIBRATION_SBC_CONNECTION_WORKSPACE',
    executionModes: Object.freeze(['single', 'sandbox', 'batch']),
    minimumQualificationToShow: 'SCREENING',
    requiredQualificationMode: 'screening',
    warning: 'SCREENING ONLY — EI AVIFF 2nd Ed. T3 (Types 1–4); FIT-only rejected (#429); designAuthority=false.',
  }),
  validateInput,
  calculate,
});
