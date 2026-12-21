import {
  ENGINEERING_CALCULATION_CONTRACT_VERSION,
  createEngineeringCalculationError,
} from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import {
  BLAST_REGIMES,
  calculateBlastScreening,
  listBlastSampleDatasets,
} from '../../hazard/blast/index.js';

const SCREENING_REASONS = Object.freeze([
  'DNV_RP_D101_TABLE_3_1_VERIFIED',
  'FPF1_HC009_15X3_BENCHMARK_PARITY_PASS',
  'EXPLICIT_PROJECT_PRESSURE_OR_SAMPLE_REQUIRED',
  'SAMPLE_DATASETS_FLAGGED_BENCHMARK_OR_SAMPLE_ONLY',
  'DESIGN_AUTHORITY_FALSE',
]);

function qualification(mode, isSample) {
  const screening = mode === 'screening';
  const reasons = isSample
    ? [...SCREENING_REASONS, 'SAMPLE_DATASET_BENCHMARK_OR_SAMPLE_ONLY']
    : SCREENING_REASONS;
  return composeEngineeringQualification({
    method: screening ? 'SCREENING' : 'BENCHMARK_ONLY',
    data: isSample ? 'BENCHMARK_ONLY' : (screening ? 'SCREENING' : 'BENCHMARK_ONLY'),
    designAuthority: false,
    reasons,
  });
}

function hasPressureSource(input = {}) {
  if (String(input.sampleDatasetId || '').trim()) return true;
  if (Array.isArray(input.zones) && input.zones.length > 0) return true;
  return input.overpressureBar !== undefined
    || input.overpressure !== undefined
    || input.dragBar !== undefined
    || input.dragPressure !== undefined;
}

function validateInput(input = {}) {
  const errors = [];
  if (!hasPressureSource(input)) {
    errors.push(createEngineeringCalculationError(
      'INPUT_REQUIRED',
      'Project blast pressures (zones, overpressureBar, or dragBar) or explicit sampleDatasetId are required.',
      {},
      'zones',
    ));
  }
  const fdlf = input.fdlf === undefined || input.fdlf === '' ? 1.25 : Number(input.fdlf);
  if (!Number.isFinite(fdlf) || fdlf <= 0) {
    errors.push(createEngineeringCalculationError('INPUT_INVALID', 'FDLF must be positive.', {}, 'fdlf'));
  }
  return {
    ok: errors.length === 0,
    errors,
    applicability: {
      applicable: errors.length === 0,
      limitations: [
        'Screening authority only (DNV-RP-D101 Sec 3.11 & UKOOA Part 1); designAuthority=false.',
        'Every project facility requires verified site/CFD blast pressures; sample datasets remain BENCHMARK_OR_SAMPLE_ONLY.',
        'Criticality 2 small-bore (< 300 mm O/D) applies dynamic drag pressure only; O/D >= 300 mm applies overpressure + drag.',
      ],
    },
  };
}

function buildChecks(result) {
  const isSample = !result.projectTruth;
  const firstScreened = result.zones.find((z) => z.status === 'SCREENED');
  const checks = [
    {
      id: 'BLAST_PROJECT_PRESSURE_CUSTODY',
      title: 'Project Pressure-Wave Custody',
      status: isSample ? 'REVIEW' : 'PASS',
      observed: result.dataQualification,
      limit: 'PROJECT_SUPPLIED_DATA',
      message: isSample ? 'Using explicit non-project sample dataset (BENCHMARK_OR_SAMPLE_ONLY); do not issue for final project design.' : 'Project-supplied pressure-wave dataset.',
    },
    {
      id: 'BLAST_OD_BRANCH_RULE',
      title: 'Pipe O/D 300 mm Criticality-2 Rule',
      status: 'PASS',
      observed: firstScreened?.activeBranch ?? 'DRAG_ONLY',
      limit: 'DNV-RP-D101 / FPF1-HC-009',
      message: `Governing zone ${result.summary.governingZoneId} evaluated under ${firstScreened?.regime ?? 'DRAG_ONLY'}.`,
    },
  ];
  return checks;
}

function buildOutputs(result) {
  const gov = result.zones.find((z) => z.zoneId === result.summary.governingZoneId) ?? result.zones[0];
  return {
    equivalentWindPressureKnM2: result.summary.maxEquivalentWindPressureKnM2,
    windShapeFactorCw: result.summary.maxWindShapeFactorCw,
    dragBarUsed: gov?.dragBar ?? 0,
    distributedLineLoadKnPerM: result.summary.maxDistributedLineLoadKnPerM,
    specificImpulseKpaS: gov?.specificImpulseKpaS ?? null,
    governingZoneId: result.summary.governingZoneId,
    zoneCount: result.summary.zoneCount,
    dataQualification: result.dataQualification,
  };
}

function buildBlastSuccessResult(result, mode) {
  const screening = mode === 'screening';
  const warnings = result.warnings.map((code) => ({
    code,
    message: 'Sample pressure dataset is BENCHMARK_OR_SAMPLE_ONLY (projectTruth=false); replace with verified facility blast pressures for project engineering.',
  }));
  return {
    ok: true,
    outputs: buildOutputs(result),
    intermediates: { parameters: result.parameters, summary: result.summary, zones: result.zones, sampleDataset: result.sampleDataset },
    checks: buildChecks(result),
    assessment: {
      outcome: result.projectTruth ? 'SCREENED_PROJECT_DATA' : 'SAMPLE_ONLY_SCREENING',
      disposition: screening ? 'SCREENING' : 'BENCHMARK',
      designAuthority: false, projectTruth: result.projectTruth,
    },
    qualification: qualification(mode, !result.projectTruth),
    applicability: {
      applicable: true,
      limitations: [
        screening ? 'Bounded blast screening authority (designAuthority=false).' : 'Benchmark mode only.',
        'Equivalent static wind pressure assumes FDLF per DNV-RP-D101 Sec 3.11.2.6 (1.25 default for td/T > 3).',
      ],
    },
    provenance: {
      domainApi: 'calculateBlastScreening', methodRevision: 'dnv-rp-d101-fpf1-v1',
      benchmarkSuite: 'Benchmarks/HazardBlast/fpf1-hc009-blast-benchmarks-v1.json',
    },
    evidence: { domainResult: result },
    warnings,
  };
}

function calculate(input = {}, runtime = {}) {
  const mode = runtime.options?.qualificationMode;
  const isSample = Boolean(String(input.sampleDatasetId || '').trim());
  if (!['benchmark', 'screening'].includes(mode)) {
    return {
      ok: false,
      errors: [createEngineeringCalculationError(
        'ENGINEERING_METHOD_NOT_QUALIFIED',
        'Blast screening execution requires explicit qualificationMode=benchmark or qualificationMode=screening.',
        { allowedQualificationModes: ['benchmark', 'screening'], qualificationIssue: 434 },
      )],
      qualification: qualification('screening', isSample),
    };
  }
  const result = calculateBlastScreening(input);
  if (!result.ok) {
    return {
      ok: false,
      errors: result.errors.map((err) => createEngineeringCalculationError('INPUT_INVALID', err.message, { domainCode: err.code })),
      qualification: qualification(mode, isSample),
    };
  }
  return buildBlastSuccessResult(result, mode);
}

const sampleIds = listBlastSampleDatasets().map((entry) => entry.id);

const inputs = Object.freeze([
  { key: 'sampleDatasetId', label: 'Non-project sample dataset (optional)', type: 'enum', values: sampleIds },
  { key: 'regime', label: 'Blast load regime', type: 'enum', values: BLAST_REGIMES, default: 'OVERPRESSURE_AND_DRAG_CRIT2' },
  { key: 'zoneId', label: 'Zone ID (single-zone mode)', type: 'string', default: 'ZONE-01' },
  { key: 'overpressureBar', label: 'Peak side-on overpressure', type: 'number', quantity: 'pressure', canonicalUnit: 'bar', min: 0 },
  { key: 'dragBar', label: 'Dynamic drag pressure (optional if PO given)', type: 'number', quantity: 'pressure', canonicalUnit: 'bar', min: 0 },
  { key: 'dragSourceMode', label: 'Drag derivation when drag omitted', type: 'enum', values: ['AUTO', 'DNV_TABLE_3_1', 'OVERPRESSURE_DIV_3'], default: 'AUTO' },
  { key: 'pipeOutsideDiameterMm', label: 'Pipe + insulation O/D', type: 'number', quantity: 'length', canonicalUnit: 'mm', min: 0, default: 323.9 },
  { key: 'fdlf', label: 'Dynamic load factor FDLF', type: 'number', quantity: 'dimensionless', canonicalUnit: null, default: 1.25, min: 0.1 },
  { key: 'dragCoefficient', label: 'Drag coefficient CD', type: 'number', quantity: 'dimensionless', canonicalUnit: null, default: 1.0, min: 0.1 },
  { key: 'referenceWindPressureKnM2', label: 'CAESAR reference wind pressure (kN/m^2)', type: 'number', quantity: 'dimensionless', canonicalUnit: null, default: 10.0, min: 0.1 },
  { key: 'durationS', label: 'Positive phase duration td (optional)', type: 'number', quantity: 'time', canonicalUnit: 's', min: 0 },
  { key: 'naturalPeriodS', label: 'Span natural period Tn (optional)', type: 'number', quantity: 'time', canonicalUnit: 's', min: 0 },
  { key: 'zones', label: 'Multi-zone pressure array (JSON)', type: 'array' },
]);

export const HAZARD_BLAST_ENGINEERING_CALCULATION_DEFINITION = Object.freeze({
  contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
  id: 'HAZARD.BLAST.SCREENING',
  family: 'HAZARD',
  name: 'Blast Screening',
  shortName: 'Blast Screening',
  methodRevision: 'dnv-rp-d101-fpf1-v1',
  purpose: 'Screen vapor cloud / explosion overpressure and dynamic drag piping loads per DNV-RP-D101 Table 3-1 and export CAESAR II wind shape factors.',
  authority: Object.freeze({
    calculationState: 'IMPLEMENTED',
    qualificationState: 'SCREENING',
    engineeringAuthority: 'SCREENING',
    screeningAuthority: 'AUTHORIZED_BOUNDED',
    designAuthority: false,
    codeCompliance: false,
  }),
  applicability: Object.freeze({
    description: 'Bounded DNV-RP-D101 Section 3.11 and UKOOA Part 1 equivalent static blast pressure screening for piping.',
    limitations: Object.freeze([
      'Every project facility requires verified site/CFD blast pressures; sample datasets carry BENCHMARK_OR_SAMPLE_ONLY and projectTruth=false.',
      'Criticality 2 O/D < 300 mm applies dynamic drag pressure only; O/D >= 300 mm applies overpressure + drag.',
      'Screening authority only; designAuthority=false.',
    ]),
  }),
  inputs,
  outputs: Object.freeze([
    Object.freeze({ key: 'equivalentWindPressureKnM2', label: 'Max equivalent wind pressure (kN/m^2)', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'windShapeFactorCw', label: 'Max CAESAR wind shape factor Cw', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'dragBarUsed', label: 'Governing dynamic drag pressure', type: 'number', quantity: 'pressure', canonicalUnit: 'bar' }),
    Object.freeze({ key: 'distributedLineLoadKnPerM', label: 'Max distributed line load (kN/m)', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'specificImpulseKpaS', label: 'Triangular pulse specific impulse (kPa*s)', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'governingZoneId', label: 'Governing blast zone', type: 'string' }),
    Object.freeze({ key: 'zoneCount', label: 'Evaluated zones', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'dataQualification', label: 'Pressure dataset custody', type: 'string' }),
  ]),
  qualificationIssue: 434,
  ui: Object.freeze({
    visible: true,
    productSurface: 'HAZARD_BLAST_WORKSPACE',
    executionModes: Object.freeze(['single', 'sandbox', 'batch']),
    minimumQualificationToShow: 'SCREENING',
    requiredQualificationMode: 'screening',
    sampleDatasets: listBlastSampleDatasets(),
    warning: 'SCREENING ONLY — Supply verified project zone blast pressures (sample datasets remain BENCHMARK_OR_SAMPLE_ONLY).',
  }),
  validateInput,
  calculate,
});
