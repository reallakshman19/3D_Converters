import {
  ENGINEERING_CALCULATION_CONTRACT_VERSION,
  createEngineeringCalculationError,
} from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import { BLAST_DRAG_BASES, BLAST_REGIMES, calculateBlastLoad } from '../../hazard/blast/index.js';

const SCREENING_REASONS = Object.freeze([
  'FPF1_HC009_REVC_PEAK_AVERAGE_CRIT2_PASS',
  'DNV_RP_D101_TABLE_3_1_INTERPOLATION_HAND_CHECKED',
  'DRAG_BASIS_FDLF_CD_WIND_PRESSURE_ALL_USER_ENTERED',
  'DESIGN_AUTHORITY_FALSE',
]);

const BASIS_FIELD = Object.freeze({
  ENTERED: 'dragPressureBar',
  DNV_RP_D101_TABLE_3_1: 'overpressureBar',
  ONE_THIRD_OF_CRITICALITY_1_DRAG: 'criticality1DragPressureBar',
});
const ALWAYS = Object.freeze(['fdlf', 'dragCoefficient', 'referenceWindPressureKpa', 'pipeOutsideDiameterMm']);
/** Inputs the blast check always needs, whatever the regime and drag basis (shown as required on the page, R10.13.11). */
export const HAZARD_BLAST_ALWAYS_REQUIRED_KEYS = ALWAYS;
const blank = (v) => v === undefined || v === null || v === '';

function qualification(mode) {
  const screening = mode === 'screening';
  return composeEngineeringQualification({
    method: screening ? 'SCREENING' : 'BENCHMARK_ONLY',
    data: screening ? 'SCREENING' : 'BENCHMARK_ONLY',
    designAuthority: false,
    reasons: SCREENING_REASONS,
  });
}

function requiredFields(regime, basis) {
  const fields = [...ALWAYS, BASIS_FIELD[basis]];
  if (regime === 'OVERPRESSURE_AND_DRAG') fields.push('overpressureBar');
  return [...new Set(fields)];
}

function validateInput(input = {}) {
  const errors = [];
  const regime = String(input.regime ?? '').trim().toUpperCase();
  const basis = String(input.dragBasis ?? '').trim().toUpperCase();
  if (!BLAST_REGIMES.includes(regime)) errors.push(createEngineeringCalculationError('INPUT_REQUIRED', `Choose the regime: ${BLAST_REGIMES.join(' or ')}.`, {}, 'regime'));
  if (!BLAST_DRAG_BASES.includes(basis)) errors.push(createEngineeringCalculationError('INPUT_REQUIRED', `Choose the drag basis: ${BLAST_DRAG_BASES.join(', ')}.`, {}, 'dragBasis'));
  if (!errors.length) {
    for (const key of requiredFields(regime, basis)) {
      if (blank(input[key])) errors.push(createEngineeringCalculationError('INPUT_REQUIRED', `${key} is required for ${regime} with drag basis ${basis}.`, {}, key));
    }
  }
  return {
    ok: errors.length === 0,
    errors,
    applicability: {
      applicable: errors.length === 0,
      limitations: [
        'Equivalent static wind load for CAESAR from blast pressures; no stress check and no design authority.',
        'Blast pressures come from the project explosion study; this calc does not predict them.',
      ],
    },
  };
}

function buildChecks(res) {
  return [{
    id: 'BLAST_DRAG_BASIS',
    title: 'Drag pressure basis',
    status: 'NOT_APPLICABLE',
    observed: res.dragBar,
    message: `Drag ${res.dragBar.toFixed(4)} bar from ${res.dragBasis}; ${res.activeBranch === 'OD_LT_300MM' ? 'OD under 300 mm, drag only' : 'OD 300 mm or more, overpressure added'}.`,
  }];
}

function successResult(res, mode) {
  const screening = mode === 'screening';
  const warnings = [screening
    ? { code: 'SCREENING_ONLY_NOT_DESIGN_AUTHORITY', message: 'Equivalent blast load only; check stresses in CAESAR.' }
    : { code: 'BENCHMARK_MODE_ONLY', message: 'Benchmark mode.' }];
  if (res.dragBasis === 'ONE_THIRD_OF_CRITICALITY_1_DRAG') {
    warnings.push({ code: 'WORKBOOK_CONVENTION_DRAG', message: 'Drag taken as one third of the criticality 1 drag: the FPF1-HC-009 workbook convention, not a DNV rule.' });
  }
  return {
    ok: true,
    outputs: {
      dragPressureBar: res.dragBar, equivalentPressureKpa: res.equivalentPressureKpa, windShapeFactorCw: res.windShapeFactorCw,
      lineLoadKnPerM: res.lineLoadKnPerM, activeBranch: res.activeBranch,
    },
    intermediates: {
      pequivGe300Kpa: res.pequivGe300Kpa, pequivLt300Kpa: res.pequivLt300Kpa, cwGe300: res.cwGe300, cwLt300: res.cwLt300,
      tableInterval: res.tableInterval, overpressureBar: res.overpressureBar,
    },
    checks: buildChecks(res),
    assessment: {
      outcome: res.activeBranch, disposition: screening ? 'SCREENING' : 'BENCHMARK',
      screeningAuthority: screening ? 'AUTHORIZED_BOUNDED' : 'NOT_AUTHORIZED', designAuthority: false,
    },
    qualification: qualification(mode),
    applicability: { applicable: true, limitations: ['Apply Cw as the wind shape factor with the reference wind pressure entered here.'] },
    provenance: {
      domainApi: 'calculateBlastLoad', methodRevision: 'fpf1-hc009-revc-v2',
      benchmarkFixture: 'tests/fixtures/blast-benchmark-cases.json', validationRecords: 'ValidationRecords/EngineeringCalculations/HAZARD.BLAST.SCREENING',
    },
    evidence: { domainResult: res },
    warnings,
  };
}

function calculate(input = {}, runtime = {}) {
  const mode = runtime.options?.qualificationMode;
  if (!['benchmark', 'screening'].includes(mode)) {
    return {
      ok: false,
      errors: [createEngineeringCalculationError('ENGINEERING_METHOD_NOT_QUALIFIED', 'Blast loads need qualificationMode benchmark or screening.', { allowedQualificationModes: ['benchmark', 'screening'], qualificationIssue: 434 })],
      qualification: qualification('screening'),
    };
  }
  const res = calculateBlastLoad(input);
  if (!res.ok) {
    return {
      ok: false,
      errors: res.errors.map((err) => createEngineeringCalculationError(String(err.code).endsWith('_REQUIRED') ? 'INPUT_REQUIRED' : 'INPUT_INVALID', err.message, { domainCode: err.code })),
      qualification: qualification(mode),
      evidence: { domainResult: res },
    };
  }
  return successResult(res, mode);
}

// No input has a default: every value comes from the user, a pipe-size pick (with its source) or a benchmark load.
const pressure = (key, label) => ({ key, label, type: 'number', quantity: 'pressure', canonicalUnit: 'bar', pressureReference: 'gauge', min: 0, required: false });
const factor = (key, label) => ({ key, label, type: 'number', quantity: 'dimensionless', canonicalUnit: null, minExclusive: 0, required: false });
const inputs = Object.freeze([
  { key: 'regime', label: 'Regime', type: 'enum', values: BLAST_REGIMES, required: true, help: 'OVERPRESSURE_AND_DRAG adds the overpressure for pipes of OD 300 mm or more.' },
  { key: 'dragBasis', label: 'Drag pressure basis', type: 'enum', values: BLAST_DRAG_BASES, required: true, help: 'ENTERED: from the explosion study. DNV_RP_D101_TABLE_3_1: read from the overpressure. ONE_THIRD_OF_CRITICALITY_1_DRAG: FPF1-HC-009 workbook convention.' },
  pressure('dragPressureBar', 'Drag pressure'),
  pressure('overpressureBar', 'Side-on overpressure'),
  pressure('criticality1DragPressureBar', 'Criticality 1 drag pressure'),
  { ...factor('fdlf', 'Dynamic load factor FDLF'), help: 'From the explosion study or a dynamic analysis. DNVGL-RP-D101 (2017) 3.11.2.6: without a dynamic or modal analysis, a conservative 1.5 to 2.0; with the span frequency and blast duration, read it from a response chart.' },
  { ...factor('dragCoefficient', 'Drag coefficient Cd'), help: 'DNVGL-RP-D101 (2017) 3.11.2.5 recommends 1.0 for blast loads on piping, following API RP 2FB. Steady-flow charts give about 0.6 to 0.7, but they do not hold for an accelerating blast wind.' },
  { key: 'referenceWindPressureKpa', label: 'Reference wind pressure in the CAESAR model', type: 'number', quantity: 'pressure', canonicalUnit: 'kPa', pressureReference: 'gauge', minExclusive: 0, required: false },
  { key: 'pipeOutsideDiameterMm', label: 'Pipe outside diameter', type: 'number', quantity: 'length', canonicalUnit: 'mm', minExclusive: 0, required: false },
]);

const kpa = (key, label) => Object.freeze({ key, label, type: 'number', quantity: 'pressure', canonicalUnit: 'kPa' });
export const HAZARD_BLAST_ENGINEERING_CALCULATION_DEFINITION = Object.freeze({
  contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
  id: 'HAZARD.BLAST.SCREENING',
  family: 'HAZARD',
  name: 'Blast Screening',
  shortName: 'Blast load',
  methodRevision: 'fpf1-hc009-revc-v2',
  purpose: 'Equivalent static blast load on piping as a CAESAR wind shape factor and line load, from blast pressures and the factors you enter.',
  authority: Object.freeze({
    calculationState: 'IMPLEMENTED',
    qualificationState: 'SCREENING',
    engineeringAuthority: 'SCREENING',
    screeningAuthority: 'AUTHORIZED_BOUNDED',
    designAuthority: false,
    codeCompliance: false,
  }),
  applicability: Object.freeze({
    description: 'FPF1-HC-009 Rev C method: P = (drag [+ overpressure]) x FDLF, Cw = Cd P / reference wind pressure.',
    limitations: Object.freeze([
      'Loads only; designAuthority=false.',
      'FDLF, Cd, the drag basis and the CAESAR reference wind pressure are your engineering choices.',
    ]),
  }),
  inputs,
  outputs: Object.freeze([
    Object.freeze({ key: 'dragPressureBar', label: 'Drag pressure used', type: 'number', quantity: 'pressure', canonicalUnit: 'bar' }),
    kpa('equivalentPressureKpa', 'Equivalent blast pressure'),
    Object.freeze({ key: 'windShapeFactorCw', label: 'CAESAR wind shape factor Cw', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'lineLoadKnPerM', label: 'Line load (kN/m)', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'activeBranch', label: 'OD branch', type: 'string' }),
  ]),
  qualificationIssue: 434,
  ui: Object.freeze({
    visible: true,
    productSurface: 'ENGINEERING_CALCULATIONS',
    executionModes: Object.freeze(['single', 'sandbox', 'batch']),
    minimumQualificationToShow: 'SCREENING',
    requiredQualificationMode: 'screening',
    warning: 'SCREENING ONLY: equivalent blast load for CAESAR; designAuthority=false.',
  }),
  validateInput,
  calculate,
});
