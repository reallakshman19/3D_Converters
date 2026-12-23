import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  ENGINEERING_CALCULATION_CONTRACT_VERSION,
  calculateEngineering,
  calculateEngineeringBatch,
  createEngineeringCalculationEngine,
  createEngineeringCalculationRegistry,
  getEngineeringCalculationDefinition,
  getEngineeringCalculationQualification,
  listEngineeringCalculationFamilies,
  listEngineeringCalculations,
  resolveEngineeringCalculationInputs,
  validateEngineeringCalculationInput,
} from '../converters/engineering-calculations/index.js';
import { convertEngineeringUnit } from '../converters/engineering-calculations/units.js';
import { estimateEmpiricalWeight } from '../converters/empirical-weight/index.js';

// Inputs and expected values come from the repo's published B31.3 benchmark (A106 Gr B, SEAMLESS, 0 °C),
// so the dispatch test checks the same hand calculation as Benchmarks/B313MaterialFactors.
const B313_BENCHMARK = JSON.parse(readFileSync(
  new URL('../Benchmarks/B313MaterialFactors/a106-grb-full-pipeline-benchmark.json', import.meta.url), 'utf8',
));
const B313_BENCHMARK_INPUT = Object.freeze({
  designPressure: B313_BENCHMARK.input.designPressure,
  outsideDiameter: B313_BENCHMARK.input.outsideDiameter,
  allowableStress: B313_BENCHMARK.expected.S_MPa,
  qualityFactorE: B313_BENCHMARK.expected.E,
  weldStrengthReductionW: B313_BENCHMARK.expected.W,
  coefficientY: B313_BENCHMARK.expected.Y,
  corrosionAllowance: B313_BENCHMARK.input.corrosionAllowance,
  // Required since 21 Dec 2026 (owner decision); the benchmark has none of these, so each is typed as 0.
  mechanicalAllowance: 0,
  erosionAllowance: 0,
  otherAllowance: 0,
  negativeMillTolerance: Object.freeze({ ...B313_BENCHMARK.input.negativeMillTolerance }),
  providedNominalThickness: B313_BENCHMARK.expected.selectedWallMm,
});

const empiricalInput = Object.freeze({
  target: 'BW KG',
  typeDesc: 'Flanged Gate Valve',
  ns: 10,
  rating: 900,
  approach: 'FINAL',
});

function fitGasRequest(qualificationMode = 'benchmark') {
  return {
    calculationId: 'VIB.FIV.FLOW_TURBULENCE',
    inputs: {
      phase: 'GAS',
      outsideDiameter: 168.3,
      wallThickness: 21.9456,
      insideDiameter: 124.3838,
      maximumUnsupportedSpan: 4000,
      density: 5,
      massFlow: 20000,
      gasDynamicViscosity: 0.02,
    },
    inputUnits: {
      outsideDiameter: 'mm',
      wallThickness: 'mm',
      insideDiameter: 'mm',
      maximumUnsupportedSpan: 'mm',
      density: 'kg/m3',
      massFlow: 'kg/h',
      gasDynamicViscosity: 'cP',
    },
    options: { qualificationMode, includeEvidence: true },
  };
}

function nearlyEqual(actual, expected, tolerance = 1e-12) {
  assert(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);
}

test('registry accepts canonical definitions including first-class array fields', () => {
  const definition = {
    contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
    id: 'ESTIMATION.TEST.MINIMAL',
    family: 'ESTIMATION',
    name: 'Minimal canonical definition',
    methodRevision: 'test-v2',
    purpose: 'Prove the production registry accepts the current canonical contract.',
    authority: {
      calculationState: 'IMPLEMENTED',
      qualificationState: 'BENCHMARK_ONLY',
      codeCompliance: false,
    },
    applicability: { description: 'Synthetic registry contract test.', limitations: [] },
    inputs: [{ key: 'rows', label: 'Rows', type: 'array', required: true }],
    outputs: [{ key: 'rows', label: 'Rows', type: 'array' }],
    validateInput() { return { ok: true, errors: [] }; },
    calculate(input) {
      return {
        ok: true,
        outputs: { rows: input.rows },
        checks: [],
        assessment: { status: 'REFERENCE_ONLY' },
        qualification: { method: 'BENCHMARK_ONLY', data: 'BENCHMARK_ONLY', designAuthority: false },
      };
    },
  };
  const registry = createEngineeringCalculationRegistry({ definitions: [definition] });
  const engine = createEngineeringCalculationEngine({ registry });
  assert.equal(registry.get(definition.id).domainModel, undefined);
  assert.equal(registry.get(definition.id).separationOfConcerns, undefined);
  assert.equal(registry.get(definition.id).expectedFailureModes, undefined);
  const result = engine.calculate({ calculationId: definition.id, inputs: { rows: [{ id: 'A1' }] } });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.deepEqual(result.outputs.rows, [{ id: 'A1' }]);
});

test('default catalogue constructs and exposes current executable production routes', () => {
  const all = listEngineeringCalculations();
  const available = listEngineeringCalculations({ availableOnly: true });
  const availableIds = new Set(available.map((row) => row.id));
  for (const id of [
    'PIPE.B313.THICKNESS',
    'PIPE.B313.MATERIAL_DESIGN',
    'PIPE.B313.CH9.STRAIGHT_PRESSURE_REVIEW',
    'PIPE.B313.CH9.WALL_STATE_REVIEW',
    'PIPE.B313.CH9.FATIGUE_USER_REVIEW',
    'VIB.FIV.FLOW_TURBULENCE',
    'VIB.AIV.ACOUSTIC',
  ]) assert(availableIds.has(id), `Expected executable catalogue ID ${id}`);

  const families = listEngineeringCalculationFamilies();
  assert.equal(families.reduce((sum, family) => sum + family.count, 0), all.length);
  assert.equal(
    families.find((family) => family.id === 'VIB')?.count,
    all.filter((definition) => definition.family === 'VIB').length,
  );
  assert(Object.isFrozen(all));
  assert(Object.isFrozen(getEngineeringCalculationDefinition('PIPE.B313.THICKNESS')));
});

test('qualification-gated placeholders remain blocked while AIV is active screening', () => {
  const blockedIds = new Set(listEngineeringCalculations().filter((row) => (
    row.authority?.qualificationState ?? row.authority?.calculationState
  ) === 'BLOCKED').map((row) => row.id));

  for (const id of [
    'PIPE.SHELL_INDENTATION',
    'SUPPORT.TRUNNION.LOCAL_STRESS',
    'SUPPORT.WELDED_SHOE.CHECK',
  ]) assert(blockedIds.has(id), `Expected blocked catalogue ID ${id}`);

  assert.equal(blockedIds.has('VIB.AIV.ACOUSTIC'), false);
  assert.equal(blockedIds.has('VIB.SURGE.MOMENTUM'), false);
  assert.equal(blockedIds.has('VIB.SBC.SMALL_BORE'), false);
  assert.equal(blockedIds.has('VIB.SLUG.TIME_HISTORY'), false);
  assert.equal(blockedIds.has('HAZARD.BLAST.SCREENING'), false);
  assert.equal(blockedIds.has('VIB.CAVITATION.FLASHING'), false);
  assert.equal(blockedIds.has('VIB.MECHANICAL.EXCITATION'), false);
  assert.equal(blockedIds.has('VIB.DEADLEG.PULSATION'), false);
  assert.equal(blockedIds.has('FLANGE.GRE.CHECK'), false);
  assert.equal(blockedIds.has('EQUIP.NEMA_SM23.LOAD_CHECK'), false);
  assert.equal(blockedIds.has('EQUIP.API617.LOAD_CHECK'), false);
  assert.equal(blockedIds.has('RELIEF.GAS.REACTION_FORCE'), false);
  assert.equal(blockedIds.has('RELIEF.LIQUID.REACTION_FORCE'), false);
  assert.equal(blockedIds.has('PIPE.BRANCH.REINFORCEMENT'), false);
  assert.equal(blockedIds.has('EQUIP.API610.NOZZLE_LOADS'), false);
  assert.equal(blockedIds.has('PIPE.EXTERNAL_PRESSURE.CHECK'), false);
  assert.equal(blockedIds.has('FLANGE.LEAKAGE.CHECK'), false);
  const aiv = getEngineeringCalculationDefinition('VIB.AIV.ACOUSTIC');
  assert.equal(aiv.authority.qualificationState, 'SCREENING');
  assert.equal(aiv.inputs.find((field) => field.key === 'inventoryCompletenessAttestations')?.type, 'array');
});

test('blocked method states fail closed before numerical output', () => {
  const blocked = calculateEngineering({
    calculationId: 'SUPPORT.TRUNNION.LOCAL_STRESS',
    inputs: { madeUp: 1 },
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.errors[0].code, 'ENGINEERING_METHOD_BLOCKED');
  assert.equal(Object.hasOwn(blocked, 'outputs'), false);
});

test('B31.3 benchmark direct-factor path survives centralized API dispatch', () => {
  const result = calculateEngineering({
    contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
    calculationId: 'PIPE.B313.THICKNESS',
    inputs: B313_BENCHMARK_INPUT,
    inputUnits: {
      designPressure: 'barg',
      outsideDiameter: 'mm',
      allowableStress: 'MPa',
      corrosionAllowance: 'mm',
      providedNominalThickness: 'mm',
    },
  });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert(Math.abs(result.outputs.requiredNominalThicknessMm - B313_BENCHMARK.expected.requiredNominalThicknessMm) < 1e-9);
  assert.equal(result.checks.length, 1);
  assert.equal(result.checks[0].status, 'PASS');
  assert.equal(result.assessment.pass, true);
  assert.equal(result.qualification.method, 'IMPLEMENTED');
  assert.equal(result.qualification.designAuthority, false);
});

test('empirical documented sample remains available through the centralized API', () => {
  // NPS 10 Class 900 flanged gate valve: the weight master holds this cell (BW KG 765), so FINAL returns it exactly.
  const direct = estimateEmpiricalWeight(empiricalInput);
  const result = calculateEngineering({ calculationId: 'ESTIMATION.WEIGHT.EMPIRICAL', inputs: empiricalInput });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.outputs.weightKg, direct.weightKg);
  assert.equal(result.outputs.weightKg, 765);
  assert.equal(result.outputs.approach, 'EXACT');
  assert.equal(result.outputs.confidence, 'EXACT');
  assert.equal(result.outputs.modelId, 'MASTER_CELL');
  assert.equal(result.qualification.effective, 'BENCHMARK_ONLY');
  assert.equal(result.qualification.designAuthority, false);
});

test('central unit resolver normalizes explicit gauge pressure and geometric inputs', () => {
  assert.equal(convertEngineeringUnit(10, 'pressure', 'barg', 'MPa'), 1);
  const resolved = resolveEngineeringCalculationInputs(
    'PIPE.B313.THICKNESS',
    {
      designPressure: 10, outsideDiameter: 10, allowableStress: 20,
      qualityFactorE: 1, weldStrengthReductionW: 1, coefficientY: 0.4,
      corrosionAllowance: 0, mechanicalAllowance: 0, erosionAllowance: 0, otherAllowance: 0,
      negativeMillTolerance: { basis: 'percent', value: 12.5 },
    }, {},
    { inputUnits: { designPressure: 'barg', outsideDiameter: 'in', allowableStress: 'ksi' } },
  );
  assert.equal(resolved.ok, true, JSON.stringify(resolved));
  assert(Math.abs(resolved.canonicalInput.designPressure - 1) < 1e-12);
  assert(Math.abs(resolved.canonicalInput.outsideDiameter - 254) < 1e-12);
  assert(Math.abs(resolved.canonicalInput.allowableStress - 137.89514586336722) < 1e-9);
});

test('validation and resolution remain independently callable and fail closed', () => {
  const invalid = validateEngineeringCalculationInput('PIPE.B313.THICKNESS', {});
  assert.equal(invalid.ok, false);
  assert(invalid.errors.some((error) => error.code === 'INPUT_REQUIRED'));

  const resolved = resolveEngineeringCalculationInputs(
    'PIPE.B313.THICKNESS',
    {
      designPressure: 10, outsideDiameter: 10, allowableStress: 20,
      qualityFactorE: 1, weldStrengthReductionW: 1, coefficientY: 0.4,
      corrosionAllowance: 0, mechanicalAllowance: 0, erosionAllowance: 0, otherAllowance: 0,
      negativeMillTolerance: { basis: 'percent', value: 12.5 },
    }, {},
    { inputUnits: { designPressure: 'psig', outsideDiameter: 'in', allowableStress: 'ksi' } },
  );
  assert.equal(resolved.ok, true, JSON.stringify(resolved));
  // 1 psi = 6894.757293168361 Pa exactly (lbf/in2), so 10 psig = 0.06894757293168361 MPa.
  assert(Math.abs(resolved.canonicalInput.designPressure - 0.06894757293168361) < 1e-12);
});

test('AIV array input survives central resolution without scalar coercion', () => {
  const attestations = [{ assessmentId: 'A1', complete: true }];
  const resolved = resolveEngineeringCalculationInputs(
    'VIB.AIV.ACOUSTIC',
    {
      sources: [],
      assessments: [],
      relationships: [],
      topology: {},
      inventoryCompletenessAttestations: attestations,
      engineeringInputRevision: 3,
    }, {},
    { qualificationMode: 'screening' },
  );
  assert.deepEqual(resolved.canonicalInput.inventoryCompletenessAttestations, attestations);
  assert.deepEqual(resolved.resolvedInputs.inventoryCompletenessAttestations.canonicalValue, attestations);
});

test('AIV rejects non-array inventory attestations at central input normalization', () => {
  const resolved = resolveEngineeringCalculationInputs(
    'VIB.AIV.ACOUSTIC',
    {
      sources: [], assessments: [], relationships: [], topology: {},
      inventoryCompletenessAttestations: { assessmentId: 'A1' },
      engineeringInputRevision: 3,
    }, {},
    { qualificationMode: 'screening' },
  );
  assert.equal(resolved.ok, false);
  assert(resolved.errors.some((error) => error.field === 'inventoryCompletenessAttestations'));
});

test('FIT is active with bounded screening qualification and retains issue #429', () => {
  const definition = getEngineeringCalculationDefinition('VIB.FIV.FLOW_TURBULENCE');
  const qualification = getEngineeringCalculationQualification(definition.id);
  assert.equal(definition.id, 'VIB.FIV.FLOW_TURBULENCE');
  assert.equal(definition.name, 'Flow-Induced Vibration Screening — FIT');
  assert.equal(definition.shortName, 'Flow-Induced Vibration Screening');
  assert.equal(definition.methodRevision, 'ei-aviff2-fit-screening-v1');
  assert.equal(definition.authority.calculationState, 'IMPLEMENTED');
  assert.equal(definition.authority.qualificationState, 'SCREENING');
  assert.equal(definition.authority.engineeringAuthority, 'SCREENING');
  assert.equal(definition.authority.screeningAuthority, 'AUTHORIZED_BOUNDED');
  assert.equal(definition.authority.codeCompliance, false);
  assert.equal(definition.qualificationIssue, 429);
  assert.equal(qualification.qualificationIssue, 429);
  assert.equal(definition.ui.requiredQualificationMode, 'screening');
  assert.equal(definition.ui.productSurface, 'VIBRATION_INTEGRITY_TABLE_WORKSPACE');
  assert(definition.inputs.every((field) => field.engineeringDefault === undefined));
});

test('FIT strict execution fails closed while benchmark and bounded screening modes reproduce gas reference', () => {
  const blocked = calculateEngineering(fitGasRequest('strict'));
  assert.equal(blocked.ok, false);
  assert.equal(blocked.errors[0].code, 'ENGINEERING_METHOD_NOT_QUALIFIED');
  assert.equal(blocked.qualification.effective, 'SCREENING');
  assert.equal(Object.hasOwn(blocked, 'outputs'), false);

  const result = calculateEngineering(fitGasRequest('benchmark'));
  assert.equal(result.ok, true, JSON.stringify(result));
  nearlyEqual(result.outputs.standardLof, 0.06111973374777248, 1e-12);
  nearlyEqual(result.outputs.standardFv, 96734.96621707715, 1e-8);
  assert.equal(result.outputs.refinedLof, null);
  assert.equal(result.outputs.referenceBand, 'LOF_LT_0_3');
  assert.equal(result.assessment.status, 'REFERENCE_BELOW_THRESHOLD');
  assert.equal(Object.hasOwn(result.assessment, 'pass'), false);
  assert.equal(result.qualification.effective, 'BENCHMARK_ONLY');
  assert.equal(result.qualification.designAuthority, false);
  assert.equal(result.provenance.engineeringAuthority, 'WORKBOOK_REFERENCE_ONLY');
  assert.equal(result.provenance.sourceWorkbook.gitBlob, 'd7d4c1a773fe1b2e9791f258b2b7a07e95bdc41e');

  const screening = calculateEngineering(fitGasRequest('screening'));
  assert.equal(screening.ok, true, JSON.stringify(screening));
  nearlyEqual(screening.outputs.standardLof, result.outputs.standardLof, 1e-12);
  assert.equal(screening.qualification.effective, 'SCREENING');
  assert.equal(screening.qualification.designAuthority, false);
  assert.equal(screening.assessment.screeningAuthority, 'AUTHORIZED_BOUNDED');
  assert.equal(screening.provenance.engineeringAuthority, 'SCREENING');
});

test('FIT central Resolve normalizes native workbook units including dynamic viscosity', () => {
  const request = fitGasRequest('benchmark');
  const resolved = resolveEngineeringCalculationInputs(
    request.calculationId, request.inputs, {},
    { inputUnits: request.inputUnits, qualificationMode: 'benchmark' },
  );
  assert.equal(resolved.ok, true, JSON.stringify(resolved));
  nearlyEqual(resolved.canonicalInput.outsideDiameter, 0.1683);
  nearlyEqual(resolved.canonicalInput.wallThickness, 0.0219456);
  nearlyEqual(resolved.canonicalInput.insideDiameter, 0.1243838);
  nearlyEqual(resolved.canonicalInput.maximumUnsupportedSpan, 4);
  nearlyEqual(resolved.canonicalInput.massFlow, 20000 / 3600);
  nearlyEqual(resolved.canonicalInput.gasDynamicViscosity, 0.00002);
  assert.equal(resolved.resolvedInputs.massFlow.transformation, 'kg/h->kg/s');
  assert.equal(resolved.resolvedInputs.gasDynamicViscosity.transformation, 'cP->Pa*s');
});

test('FIT validation fails closed on missing gas viscosity and unresolved manual-diameter family', () => {
  const missingViscosity = fitGasRequest('benchmark');
  delete missingViscosity.inputs.gasDynamicViscosity;
  delete missingViscosity.inputUnits.gasDynamicViscosity;
  const missing = validateEngineeringCalculationInput(
    missingViscosity.calculationId, missingViscosity.inputs,
    { inputUnits: missingViscosity.inputUnits, qualificationMode: 'benchmark' },
  );
  assert.equal(missing.ok, false);
  assert(missing.errors.some((error) => error.field === 'gasDynamicViscosity'));

  const gap = calculateEngineering({
    calculationId: 'VIB.FIV.FLOW_TURBULENCE',
    inputs: {
      phase: 'LIQUID', outsideDiameter: 250, wallThickness: 10,
      maximumUnsupportedSpan: 20, density: 900, massFlow: 36000,
    },
    inputUnits: {
      outsideDiameter: 'mm', wallThickness: 'mm', maximumUnsupportedSpan: 'm',
      density: 'kg/m3', massFlow: 'kg/h',
    },
    options: { qualificationMode: 'benchmark' },
  });
  assert.equal(gap.ok, false);
  assert.equal(gap.errors[0].code, 'INPUT_OUTSIDE_APPLICABILITY');
});

test('batch execution preserves result isolation and immutability with a genuinely blocked mechanism', () => {
  const batch = calculateEngineeringBatch({
    contractVersion: 'engineering-calculation-batch/v1',
    requests: [
      { calculationId: 'PIPE.B313.THICKNESS', inputs: B313_BENCHMARK_INPUT },
      { calculationId: 'ESTIMATION.WEIGHT.EMPIRICAL', inputs: empiricalInput },
      { calculationId: 'SUPPORT.TRUNNION.LOCAL_STRESS', inputs: {} },
    ],
  });
  assert.equal(batch.ok, false);
  assert.equal(batch.total, 3);
  assert.equal(batch.succeeded, 2);
  assert.equal(batch.failed, 1);
  assert.equal(batch.results[0].ok, true);
  assert.equal(batch.results[1].ok, true);
  assert.equal(batch.results[2].errors[0].code, 'ENGINEERING_METHOD_BLOCKED');
  assert(Object.isFrozen(batch));
});

test('mixed batch preserves benchmark FIT, successful empirical, and blocked mechanism independently', () => {
  const batch = calculateEngineeringBatch({
    contractVersion: 'engineering-calculation-batch/v1',
    requests: [
      fitGasRequest('benchmark'),
      { calculationId: 'ESTIMATION.WEIGHT.EMPIRICAL', inputs: empiricalInput },
      { calculationId: 'SUPPORT.TRUNNION.LOCAL_STRESS', inputs: {} },
    ],
  });
  assert.equal(batch.ok, false);
  assert.equal(batch.total, 3);
  assert.equal(batch.succeeded, 2);
  assert.equal(batch.failed, 1);
  assert.equal(batch.results[0].qualification.effective, 'BENCHMARK_ONLY');
  assert.equal(batch.results[1].ok, true);
  assert.equal(batch.results[2].errors[0].code, 'ENGINEERING_METHOD_BLOCKED');
  assert(Object.isFrozen(batch));
});

test('B31.3 thickness refuses a blank allowance instead of using 0 (owner decision, 21 Dec 2026)', () => {
  const base = {
    designPressure: 1, outsideDiameter: 273, allowableStress: 138,
    qualityFactorE: 1, weldStrengthReductionW: 1, coefficientY: 0.4,
    negativeMillTolerance: { basis: 'percent', value: 12.5 },
  };
  const blank = resolveEngineeringCalculationInputs('PIPE.B313.THICKNESS', { ...base, corrosionAllowance: 3 }, {}, {});
  assert.equal(blank.ok, false);
  assert.deepEqual(blank.errors.map((error) => error.field).sort(), ['erosionAllowance', 'mechanicalAllowance', 'otherAllowance']);
  assert(blank.errors.every((error) => error.code === 'INPUT_REQUIRED'));
  const typed = resolveEngineeringCalculationInputs('PIPE.B313.THICKNESS', {
    ...base, corrosionAllowance: 3, mechanicalAllowance: 0, erosionAllowance: 0, otherAllowance: 0,
  }, {}, {});
  assert.equal(typed.ok, true, JSON.stringify(typed.errors));
  assert.equal(typed.canonicalInput.otherAllowance, 0);
});
