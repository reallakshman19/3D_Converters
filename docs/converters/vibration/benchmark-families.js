function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}

function artifact(path, role) { return Object.freeze({ path, role }); }
function family(input) { return deepFreeze({ ...input, artifactRefs: [...input.artifactRefs], caseIds: [...input.caseIds] }); }
function branchCoverage(state, evidenceRefs = []) { return deepFreeze({ state, evidenceRefs: [...evidenceRefs] }); }

const CUSTODY_ROLE = 'CURRENT_MECHANISM_BENCHMARK_CUSTODY';
const FIT_D2_CASES = Object.freeze([
  'EI-D2-FIT-RECYCLE-SUCTION-6IN', 'EI-D2-FIT-STREAM-4-SUPPLY-COOLER-14IN',
  'EI-D2-FIT-STREAM-5-SUCTION-SCRUBBER-14IN', 'EI-D2-FIT-STREAM-6-COMPRESSOR-SUCTION-14IN',
  'EI-D2-FIT-STREAM-7-COMPRESSOR-DISCHARGE-8IN', 'EI-D2-FIT-RECYCLE-DISCHARGE-8IN',
  'EI-D2-FIT-RELIEF-UPSTREAM-4IN', 'EI-D2-FIT-RELIEF-DOWNSTREAM-6IN',
]);
const FIT_HAND_CASES = Object.freeze([
  'FIT-HAND-LIQ-STIFF-001', 'FIT-HAND-GAS-MEDIUM-STIFF-002', 'FIT-HAND-MULTIPHASE-MEDIUM-003',
  'FIT-HAND-LIQ-MEDIUM-SMALL-008', 'FIT-HAND-FLEX-SMALL-LOF-105-FN2',
  'FIT-HAND-FLEX-LARGE-LOF-120-FN2-009', 'FIT-HAND-SUPPORT-BOUNDARY-004',
  'FIT-HAND-GAS-UNIT-INVARIANCE-005', 'FIT-HAND-GAP-FAIL-006', 'FIT-HAND-FN4-NO-ADVANCED-007',
]);

const FIT_CUSTODY = artifact('engineering/workpacks/VIB-FIT.json', CUSTODY_ROLE);
const AIV_CUSTODY = artifact('engineering/workpacks/VIB-AIV.json', CUSTODY_ROLE);
const SBC_CUSTODY = artifact('ValidationRecords/VibrationMasters/ei-aviff-sbc-t3-controlled-pdf-reconciliation-v1.json', CUSTODY_ROLE);
const T29_CUSTODY = artifact('ValidationRecords/VibrationMasters/ei-aviff-t29-controlled-pdf-reconciliation-v1.json', CUSTODY_ROLE);
const T28_CUSTODY = artifact('ValidationRecords/VibrationMasters/ei-aviff-t28-controlled-pdf-reconciliation-v1.json', CUSTODY_ROLE);
const SLUG_CUSTODY = artifact('Benchmarks/VibrationSlug/slug-tha-benchmarks-v1.json', CUSTODY_ROLE);

const FIT_FAMILIES = Object.freeze([
  family({
    familyId: 'FIT-EI-D2', evidenceClass: 'B1', countsTowardMinimum: true,
    engineeringExampleId: 'EI-AVIFF-D2-FIT', independenceBasis: 'CONTROLLED_PUBLISHED_EXAMPLE',
    artifactRefs: [artifact('Benchmarks/VibrationFIT/fit-ei-worked-examples-v1.json', 'CONTROLLED_BENCHMARK_SET'), FIT_CUSTODY],
    caseIds: FIT_D2_CASES, oracleCustody: 'CONTROLLED_PUBLISHED_ORACLE',
  }),
  family({
    familyId: 'FIT-EI-D4', evidenceClass: 'B1', countsTowardMinimum: true,
    engineeringExampleId: 'EI-AVIFF-D4-FIT', independenceBasis: 'CONTROLLED_PUBLISHED_EXAMPLE',
    artifactRefs: [artifact('Benchmarks/VibrationFIT/fit-ei-worked-examples-v1.json', 'CONTROLLED_BENCHMARK_SET'), FIT_CUSTODY],
    caseIds: ['EI-D4-FIT-SEPARATOR-INLET-20IN', 'EI-D4-FIT-PRODUCED-WATER-10IN'],
    oracleCustody: 'CONTROLLED_PUBLISHED_ORACLE',
  }),
  family({
    familyId: 'FIT-INDEPENDENT-HAND-V1', evidenceClass: 'B2', countsTowardMinimum: true,
    engineeringExampleId: 'FIT-INDEPENDENT-HAND-DERIVATIONS-V1', independenceBasis: 'INDEPENDENT_HAND_DERIVATION',
    artifactRefs: [artifact('Benchmarks/VibrationFIT/fit-independent-hand-benchmarks-v1.json', 'INDEPENDENT_BENCHMARK_SET'), FIT_CUSTODY],
    caseIds: FIT_HAND_CASES, oracleCustody: 'INDEPENDENT_HAND_ORACLE',
  }),
]);
const AIV_FAMILIES = Object.freeze([
  family({
    familyId: 'AIV-EI-D2.3', evidenceClass: 'B1', countsTowardMinimum: true,
    engineeringExampleId: 'EI-AVIFF-D2.3-AIV', independenceBasis: 'CONTROLLED_PUBLISHED_EXAMPLE',
    artifactRefs: [
      artifact('docs/vibration/AIV-D2.3-Working-Table-Benchmark-v1.md', 'CONTROLLED_BENCHMARK_DOCUMENT'),
      artifact('docs/vibration/validation/AIV-D2.3-Product-Path-Validation-v1.json', 'PRODUCT_PATH_VALIDATION_EVIDENCE'), AIV_CUSTODY,
    ], caseIds: [], oracleCustody: 'CONTROLLED_PUBLISHED_ORACLE',
  }),
  family({
    familyId: 'AIV-INDEPENDENT-ANALYTICAL-V1', evidenceClass: 'B2', countsTowardMinimum: true,
    engineeringExampleId: 'AIV-INDEPENDENT-ANALYTICAL-VECTORS-V1', independenceBasis: 'INDEPENDENT_ANALYTICAL_DERIVATION',
    artifactRefs: [artifact('converters/vibration/aiv/aiv-independent-benchmark-evidence.js', 'INDEPENDENT_BENCHMARK_MODULE'), AIV_CUSTODY],
    caseIds: ['AIV-HAND-SONIC-SFF6-001', 'AIV-HAND-MULTI-SOURCE-EQUAL-001', 'AIV-HAND-MULTI-SOURCE-ASYM-001'],
    oracleCustody: 'INDEPENDENT_ANALYTICAL_ORACLE',
  }),
]);
const SBC_FAMILIES = Object.freeze([
  family({
    familyId: 'SBC-EI-D5-D8', evidenceClass: 'B1', countsTowardMinimum: true,
    engineeringExampleId: 'EI-AVIFF-D5-TO-D8-SBC', independenceBasis: 'CONTROLLED_PUBLISHED_EXAMPLE',
    artifactRefs: [artifact('Benchmarks/VibrationSBC/sbc-ei-worked-examples-v1.json', 'CONTROLLED_BENCHMARK_SET'), SBC_CUSTODY],
    caseIds: ['EI-D5-SBC-PRESSURE-TAPPING', 'EI-D6-SBC-BYPASS-LOOP', 'EI-D7-SBC-CHEMICAL-INJECTION', 'EI-D8-SBC-TWO-MAIN-LINES'],
    oracleCustody: 'CONTROLLED_PUBLISHED_ORACLE',
  }),
  family({
    familyId: 'SBC-INDEPENDENT-B2-V1', evidenceClass: 'B2', countsTowardMinimum: true,
    engineeringExampleId: 'SBC-INDEPENDENT-ANALYTICAL-SUITE-V1', independenceBasis: 'INDEPENDENT_ANALYTICAL_DERIVATION',
    artifactRefs: [artifact('tests/vibration-sbc-qualified-types.test.mjs', 'INDEPENDENT_BENCHMARK_MODULE'), SBC_CUSTODY],
    caseIds: ['SBC-B2-ANSI900-VALVE', 'SBC-B2-FIXED-SUPPORT-OVERRIDE', 'SBC-B2-TYPE2-4-ESCALATION', 'SBC-B2-FIT-ONLY-REJECTION', 'SBC-B2-UNIT-INVARIANCE'],
    oracleCustody: 'INDEPENDENT_ANALYTICAL_ORACLE',
  }),
]);
const T29_FAMILIES = Object.freeze([
  family({
    familyId: 'T29-EI-FLOWCHART-T29', evidenceClass: 'B1', countsTowardMinimum: true,
    engineeringExampleId: 'EI-AVIFF-T29-FLOWCHART-EIT-L12', independenceBasis: 'CONTROLLED_PUBLISHED_EXAMPLE',
    artifactRefs: [artifact('Benchmarks/VibrationCavitation/cavitation-t29-benchmarks-v1.json', 'CONTROLLED_BENCHMARK_SET'), T29_CUSTODY],
    caseIds: ['T29-ARITH-GLOBE-PA', 'T29-CAVITATION-MID', 'T29-FLASHING-VALVE'],
    oracleCustody: 'CONTROLLED_PUBLISHED_ORACLE',
  }),
  family({
    familyId: 'T29-INDEPENDENT-B2-V1', evidenceClass: 'B2', countsTowardMinimum: true,
    engineeringExampleId: 'T29-BOUNDARY-EQUALITY-SUITE-V1', independenceBasis: 'INDEPENDENT_ANALYTICAL_DERIVATION',
    artifactRefs: [artifact('tests/vibration-cavitation-t29.test.mjs', 'INDEPENDENT_VERIFICATION_SUITE'), T29_CUSTODY],
    caseIds: ['T29-JUST-BELOW-CRITERION', 'T29-EXACT-CRITERION-EQUALITY', 'T29-EXACT-P2-EQUALS-PV', 'T29-FLASHING-RESTRICTION'],
    oracleCustody: 'INDEPENDENT_BOUNDARY_EQUALITY_ORACLE',
  }),
]);
const T28_FAMILIES = Object.freeze([
  family({
    familyId: 'T28-EI-D25-KSCAL90-EIT', evidenceClass: 'B1', countsTowardMinimum: true,
    engineeringExampleId: 'EI-AVIFF-T28-KSCAL90-EIT-L7-L8-L12', independenceBasis: 'CONTROLLED_PUBLISHED_EXAMPLE',
    artifactRefs: [artifact('Benchmarks/VibrationSurge/surge-t28-benchmarks-v1.json', 'CONTROLLED_BENCHMARK_SET'), T28_CUSTODY],
    caseIds: ['KS-CAL-0090-CASE-I-DRY-GAS-STD', 'KS-CAL-0090-CASE-IV-LIQ-CLOSE-BUTTERFLY', 'KS-CAL-0090-CASE-VII-LIQ-OPEN'],
    oracleCustody: 'CONTROLLED_PUBLISHED_ORACLE',
  }),
  family({
    familyId: 'T28-INDEPENDENT-B2-V1', evidenceClass: 'B2', countsTowardMinimum: true,
    engineeringExampleId: 'T28-BOUNDARY-GATES-SUITE-V1', independenceBasis: 'INDEPENDENT_ANALYTICAL_DERIVATION',
    artifactRefs: [artifact('tests/vibration-surge-t28.test.mjs', 'INDEPENDENT_VERIFICATION_SUITE'), T28_CUSTODY],
    caseIds: ['EIT-LINE-7-PSV-UPSTREAM', 'EIT-LINE-8-PSV-DOWNSTREAM', 'EIT-LINE-12-FCV1002-CLOSURE'],
    oracleCustody: 'INDEPENDENT_ANALYTICAL_ORACLE',
  }),
]);
const SLUG_FAMILIES = Object.freeze([
  family({
    familyId: 'SLUG-REVA-ITHACA-V1', evidenceClass: 'B1', countsTowardMinimum: true,
    engineeringExampleId: 'SLUGFLOW-REVA-AND-ITHACA-BENCHMARKS', independenceBasis: 'CONTROLLED_PUBLISHED_EXAMPLE',
    artifactRefs: [artifact('Benchmarks/VibrationSlug/slug-tha-benchmarks-v1.json', 'CONTROLLED_BENCHMARK_SET'), SLUG_CUSTODY],
    caseIds: ['REVA-LONG-SLUG-7-BENDS', 'REVA-SHORT-SLUG-7-BENDS', 'ITHACA-SINGLE-ELBOW-78DEG'],
    oracleCustody: 'CONTROLLED_PUBLISHED_ORACLE',
  }),
  family({
    familyId: 'SLUG-CAESAR-SDOF-B2-V1', evidenceClass: 'B2', countsTowardMinimum: true,
    engineeringExampleId: 'CAESAR-II-SDOF-TRAPEZOIDAL-DLF-V1', independenceBasis: 'INDEPENDENT_ANALYTICAL_DERIVATION',
    artifactRefs: [artifact('tests/vibration-slug-tha.test.mjs', 'INDEPENDENT_VERIFICATION_SUITE'), SLUG_CUSTODY],
    caseIds: ['CAESAR-SDOF-STEP-DLF-2', 'CAESAR-SDOF-TRI-UNIT', 'CAESAR-SDOF-IMPULSE-ASYMPTOTE'],
    oracleCustody: 'INDEPENDENT_ANALYTICAL_ORACLE',
  }),
]);

export const EXECUTABLE_BENCHMARK_FAMILIES = new Map([
  ['slugFlow', {
    capabilityId: 'VIB.SLUG.TIME_HISTORY', families: SLUG_FAMILIES,
    branchCoverage: branchCoverage('FROZEN_WITHIN_QUALIFIED_SCOPE', [SLUG_CUSTODY, artifact('tests/vibration-slug-tha.test.mjs', 'MATERIAL_BRANCH_COVERAGE')]),
  }],
  ['fit', {
    capabilityId: 'VIB.FIV.FLOW_TURBULENCE', families: FIT_FAMILIES,
    branchCoverage: branchCoverage('FROZEN_WITHIN_QUALIFIED_SCOPE', [FIT_CUSTODY, artifact('converters/vibration/fit/qualification-coverage.js', 'MATERIAL_BRANCH_COVERAGE')]),
  }],
  ['aiv', {
    capabilityId: 'VIB.AIV.ACOUSTIC', families: AIV_FAMILIES,
    branchCoverage: branchCoverage('FROZEN_WITHIN_QUALIFIED_SCOPE', [AIV_CUSTODY, artifact('tests/vibration-aiv-independent-benchmarks.test.mjs', 'MATERIAL_BRANCH_COVERAGE')]),
  }],
  ['smallBoreConnections', {
    capabilityId: 'VIB.SBC.SMALL_BORE', families: SBC_FAMILIES,
    branchCoverage: branchCoverage('FROZEN_WITHIN_QUALIFIED_SCOPE', [SBC_CUSTODY, artifact('tests/vibration-sbc-qualified-types.test.mjs', 'MATERIAL_BRANCH_COVERAGE')]),
  }],
  ['cavitationFlashing', {
    capabilityId: 'VIB.CAVITATION.FLASHING', families: T29_FAMILIES,
    branchCoverage: branchCoverage('FROZEN_WITHIN_QUALIFIED_SCOPE', [T29_CUSTODY, artifact('tests/vibration-cavitation-t29.test.mjs', 'MATERIAL_BRANCH_COVERAGE')]),
  }],
  ['valveTransients', {
    capabilityId: 'VIB.SURGE.MOMENTUM', families: T28_FAMILIES,
    branchCoverage: branchCoverage('FROZEN_WITHIN_QUALIFIED_SCOPE', [T28_CUSTODY, artifact('tests/vibration-surge-t28.test.mjs', 'MATERIAL_BRANCH_COVERAGE')]),
  }],
]);
export { deepFreeze, branchCoverage };
