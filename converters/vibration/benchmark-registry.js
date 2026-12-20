import {
  VIBRATION_MECHANISM_IDS,
  VIBRATION_MECHANISM_REGISTRY,
} from './mechanisms/registry.js';

export const VIBRATION_BENCHMARK_REGISTRY_SCHEMA = 'VibrationBenchmarkRegistry.v1';
export const VIBRATION_BENCHMARK_COMPLIANCE_SCHEMA = 'VibrationBenchmarkCompliance.v1';
export const VIBRATION_BENCHMARK_REGISTRY_REVISION = 'VIB-BENCHMARK-CUSTODY-2026-08-17';

const EVIDENCE_CLASSES = Object.freeze(['B1', 'B2', 'B3', 'B4']);
const REGRESSION_ONLY_CLASSES = new Set(['B3', 'B4']);
const EXECUTION_REQUIREMENTS = Object.freeze(['EXECUTABLE', 'NOT_EXECUTABLE']);
const REGISTRY_AUTHORITY = Object.freeze({
  registryAuthority: 'BENCHMARK_CUSTODY_ONLY', engineeringAuthority: 'NONE',
  screeningAuthority: 'NOT_AUTHORIZED', designAuthority: false, codeCompliance: false,
});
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

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}
function artifact(path, role) { return Object.freeze({ path, role }); }
function family(input) { return deepFreeze({ ...input, artifactRefs: [...input.artifactRefs], caseIds: [...input.caseIds] }); }
function branchCoverage(state, evidenceRefs = []) { return deepFreeze({ state, evidenceRefs: [...evidenceRefs] }); }
function pendingMechanism(mechanismId) {
  return deepFreeze({ mechanismId, capabilityId: null, executionRequirement: 'NOT_EXECUTABLE',
    benchmarkStatus: 'BENCHMARK_REQUIREMENT_PENDING', branchCoverage: branchCoverage('PENDING'), families: [] });
}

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
const EXECUTABLE = new Map([
  ['slugFlow', {
    capabilityId: 'VIB.SLUG.TIME_HISTORY', families: SLUG_FAMILIES,
    branchCoverage: branchCoverage('FROZEN_WITHIN_QUALIFIED_SCOPE', [SLUG_CUSTODY,
      artifact('tests/vibration-slug-tha.test.mjs', 'MATERIAL_BRANCH_COVERAGE')]),
  }],
  ['fit', {
    capabilityId: 'VIB.FIV.FLOW_TURBULENCE', families: FIT_FAMILIES,
    branchCoverage: branchCoverage('FROZEN_WITHIN_QUALIFIED_SCOPE', [FIT_CUSTODY,
      artifact('converters/vibration/fit/qualification-coverage.js', 'MATERIAL_BRANCH_COVERAGE')]),
  }],
  ['aiv', {
    capabilityId: 'VIB.AIV.ACOUSTIC', families: AIV_FAMILIES,
    branchCoverage: branchCoverage('FROZEN_WITHIN_QUALIFIED_SCOPE', [AIV_CUSTODY,
      artifact('tests/vibration-aiv-independent-benchmarks.test.mjs', 'MATERIAL_BRANCH_COVERAGE')]),
  }],
  ['smallBoreConnections', {
    capabilityId: 'VIB.SBC.SMALL_BORE', families: SBC_FAMILIES,
    branchCoverage: branchCoverage('FROZEN_WITHIN_QUALIFIED_SCOPE', [SBC_CUSTODY,
      artifact('tests/vibration-sbc-qualified-types.test.mjs', 'MATERIAL_BRANCH_COVERAGE')]),
  }],
  ['cavitationFlashing', {
    capabilityId: 'VIB.CAVITATION.FLASHING', families: T29_FAMILIES,
    branchCoverage: branchCoverage('FROZEN_WITHIN_QUALIFIED_SCOPE', [T29_CUSTODY,
      artifact('tests/vibration-cavitation-t29.test.mjs', 'MATERIAL_BRANCH_COVERAGE')]),
  }],
  ['valveTransients', {
    capabilityId: 'VIB.SURGE.MOMENTUM', families: T28_FAMILIES,
    branchCoverage: branchCoverage('FROZEN_WITHIN_QUALIFIED_SCOPE', [T28_CUSTODY,
      artifact('tests/vibration-surge-t28.test.mjs', 'MATERIAL_BRANCH_COVERAGE')]),
  }],
]);
const REGISTRY_MECHANISMS = VIBRATION_MECHANISM_IDS.map((mechanismId) => {
  const executable = EXECUTABLE.get(mechanismId);
  if (!executable) return pendingMechanism(mechanismId);
  return deepFreeze({ mechanismId, capabilityId: executable.capabilityId, executionRequirement: 'EXECUTABLE',
    benchmarkStatus: 'FROZEN_CUSTODY', branchCoverage: executable.branchCoverage, families: executable.families });
});

function fingerprintFamily(item) {
  return [item.familyId, item.evidenceClass, item.countsTowardMinimum, item.engineeringExampleId,
    item.independenceBasis, item.artifactRefs, item.caseIds, item.oracleCustody];
}
export function vibrationBenchmarkRegistryFingerprint(mechanisms = REGISTRY_MECHANISMS) {
  return JSON.stringify([VIBRATION_BENCHMARK_REGISTRY_SCHEMA, VIBRATION_BENCHMARK_REGISTRY_REVISION,
    VIBRATION_MECHANISM_REGISTRY.fingerprint, mechanisms.map((item) => [item.mechanismId, item.capabilityId,
      item.executionRequirement, item.benchmarkStatus, item.branchCoverage, item.families.map(fingerprintFamily)])]);
}
export const VIBRATION_BENCHMARK_REGISTRY = deepFreeze({
  schema: VIBRATION_BENCHMARK_REGISTRY_SCHEMA, revision: VIBRATION_BENCHMARK_REGISTRY_REVISION,
  mechanismRegistryRevision: VIBRATION_MECHANISM_REGISTRY.revision,
  mechanismRegistryFingerprint: VIBRATION_MECHANISM_REGISTRY.fingerprint,
  fingerprint: vibrationBenchmarkRegistryFingerprint(REGISTRY_MECHANISMS), authority: REGISTRY_AUTHORITY,
  mechanisms: REGISTRY_MECHANISMS,
});

function forbiddenNumericalField(value, path = 'registry') {
  if (!value || typeof value !== 'object') return null;
  for (const [key, child] of Object.entries(value)) {
    if (['expected', 'tolerance', 'equation', 'equations', 'coefficient', 'coefficients'].includes(key)) return `${path}.${key}`;
    const nested = forbiddenNumericalField(child, `${path}.${key}`);
    if (nested) return nested;
  }
  return null;
}
function validateRef(ref, identity) {
  if (!ref?.path || !ref?.role) throw new TypeError(`MALFORMED_BENCHMARK_ARTIFACT_REF:${identity}`);
  if (ref.role === 'EXPECTED_VALUE_SOURCE') throw new Error(`PRODUCTION_ORACLE_SOURCE_FORBIDDEN:${identity}`);
}
function validateFamily(item, mechanismId, familyIds) {
  if (!item?.familyId) throw new TypeError(`benchmark familyId required for ${mechanismId}`);
  if (familyIds.has(item.familyId)) throw new Error(`DUPLICATE_BENCHMARK_FAMILY_ID:${mechanismId}:${item.familyId}`);
  familyIds.add(item.familyId);
  if (!EVIDENCE_CLASSES.includes(item.evidenceClass)) throw new Error(`UNKNOWN_BENCHMARK_EVIDENCE_CLASS:${item.evidenceClass}`);
  if (REGRESSION_ONLY_CLASSES.has(item.evidenceClass) && item.countsTowardMinimum) throw new Error(`REGRESSION_FAMILY_CANNOT_COUNT:${item.familyId}`);
  if (typeof item.countsTowardMinimum !== 'boolean' || !item.engineeringExampleId || !item.independenceBasis) throw new TypeError(`MALFORMED_BENCHMARK_FAMILY:${item.familyId}`);
  if (!Array.isArray(item.artifactRefs) || item.artifactRefs.length === 0 || !Array.isArray(item.caseIds)) throw new TypeError(`MALFORMED_BENCHMARK_FAMILY:${item.familyId}`);
  for (const ref of item.artifactRefs) validateRef(ref, item.familyId);
}
function validateBranchCoverage(item) {
  if (!item?.branchCoverage || !Array.isArray(item.branchCoverage.evidenceRefs)) throw new TypeError(`MALFORMED_BRANCH_COVERAGE:${item.mechanismId}`);
  if (item.executionRequirement === 'EXECUTABLE' && item.branchCoverage.evidenceRefs.length === 0) throw new Error(`BRANCH_COVERAGE_EVIDENCE_REQUIRED:${item.mechanismId}`);
  for (const ref of item.branchCoverage.evidenceRefs) validateRef(ref, item.mechanismId);
}
function validateExecutionState(item, capabilityIds) {
  if (!EXECUTION_REQUIREMENTS.includes(item.executionRequirement)) throw new Error(`UNKNOWN_BENCHMARK_EXECUTION_REQUIREMENT:${item.mechanismId}`);
  if (item.executionRequirement === 'EXECUTABLE') {
    if (!item.capabilityId) throw new Error(`EXECUTABLE_CAPABILITY_ID_REQUIRED:${item.mechanismId}`);
    if (item.benchmarkStatus !== 'FROZEN_CUSTODY') throw new Error(`EXECUTABLE_BENCHMARK_STATUS_INVALID:${item.mechanismId}`);
    if (capabilityIds.has(item.capabilityId)) throw new Error(`DUPLICATE_BENCHMARK_CAPABILITY_ID:${item.capabilityId}`);
    capabilityIds.add(item.capabilityId);
  } else {
    if (item.capabilityId != null) throw new Error(`NON_EXECUTABLE_CAPABILITY_ID_FORBIDDEN:${item.mechanismId}`);
    if (item.benchmarkStatus !== 'BENCHMARK_REQUIREMENT_PENDING') throw new Error(`NON_EXECUTABLE_BENCHMARK_STATUS_INVALID:${item.mechanismId}`);
  }
}
export function validateVibrationBenchmarkRegistry(registry = VIBRATION_BENCHMARK_REGISTRY) {
  if (registry?.schema !== VIBRATION_BENCHMARK_REGISTRY_SCHEMA) throw new Error('VIBRATION_BENCHMARK_REGISTRY_SCHEMA_INVALID');
  if (registry.revision !== VIBRATION_BENCHMARK_REGISTRY_REVISION) throw new Error('VIBRATION_BENCHMARK_REGISTRY_REVISION_INVALID');
  if (registry.mechanismRegistryRevision !== VIBRATION_MECHANISM_REGISTRY.revision
      || registry.mechanismRegistryFingerprint !== VIBRATION_MECHANISM_REGISTRY.fingerprint) throw new Error('VIBRATION_MECHANISM_REGISTRY_BINDING_MISMATCH');
  if (!Array.isArray(registry.mechanisms)) throw new TypeError('benchmark registry mechanisms must be an array.');
  const numericalField = forbiddenNumericalField(registry);
  if (numericalField) throw new Error(`NUMERICAL_ORACLE_FIELD_FORBIDDEN:${numericalField}`);
  const mechanismIds = new Set(); const capabilityIds = new Set();
  for (const item of registry.mechanisms) {
    if (!VIBRATION_MECHANISM_IDS.includes(item.mechanismId)) throw new Error(`UNKNOWN_VIBRATION_MECHANISM:${item.mechanismId}`);
    if (mechanismIds.has(item.mechanismId)) throw new Error(`DUPLICATE_BENCHMARK_MECHANISM_ID:${item.mechanismId}`);
    mechanismIds.add(item.mechanismId); validateExecutionState(item, capabilityIds); validateBranchCoverage(item);
    const familyIds = new Set();
    for (const benchmarkFamily of item.families ?? []) validateFamily(benchmarkFamily, item.mechanismId, familyIds);
  }
  if (VIBRATION_MECHANISM_IDS.some((id) => !mechanismIds.has(id)) || mechanismIds.size !== VIBRATION_MECHANISM_IDS.length) throw new Error('BENCHMARK_MECHANISM_UNIVERSE_MISMATCH');
  if (JSON.stringify(registry.authority) !== JSON.stringify(REGISTRY_AUTHORITY)) throw new Error('BENCHMARK_REGISTRY_AUTHORITY_INVALID');
  if (registry.fingerprint !== vibrationBenchmarkRegistryFingerprint(registry.mechanisms)) throw new Error('VIBRATION_BENCHMARK_REGISTRY_FINGERPRINT_MISMATCH');
  return true;
}

function duplicateValues(values) {
  const seen = new Set(); const duplicate = new Set();
  for (const value of values) (seen.has(value) ? duplicate : seen).add(value);
  return [...duplicate].sort();
}
function mechanismCompliance(item, activeSet) {
  if (item.executionRequirement !== 'EXECUTABLE') return deepFreeze({ mechanismId: item.mechanismId, executable: false,
    state: 'NOT_REQUIRED', countableFamilyCount: 0, hasB1: false, hasB2: false, branchCoverageReady: false,
    duplicateExampleIds: [], reasons: ['BENCHMARK_REQUIREMENT_PENDING'] });
  const countable = item.families.filter((value) => value.countsTowardMinimum && ['B1', 'B2'].includes(value.evidenceClass));
  const examples = countable.map((value) => value.engineeringExampleId);
  const duplicateExampleIds = duplicateValues(examples); const reasons = [];
  if (!activeSet.has(item.capabilityId)) reasons.push('DECLARED_EXECUTABLE_CAPABILITY_NOT_ACTIVE');
  if (new Set(examples).size < 2) reasons.push('MINIMUM_INDEPENDENT_FAMILIES_NOT_MET');
  if (!countable.some((value) => value.evidenceClass === 'B1')) reasons.push('B1_CONTROLLED_FAMILY_MISSING');
  if (!countable.some((value) => value.evidenceClass === 'B2')) reasons.push('B2_INDEPENDENT_FAMILY_MISSING');
  if (duplicateExampleIds.length) reasons.push('DUPLICATE_COUNTABLE_ENGINEERING_EXAMPLE');
  const branchCoverageReady = item.branchCoverage.state === 'FROZEN_WITHIN_QUALIFIED_SCOPE';
  if (!branchCoverageReady) reasons.push('MATERIAL_BRANCH_COVERAGE_NOT_FROZEN');
  return deepFreeze({ mechanismId: item.mechanismId, executable: true, state: reasons.length ? 'BLOCKED' : 'READY',
    countableFamilyCount: new Set(examples).size, hasB1: countable.some((value) => value.evidenceClass === 'B1'),
    hasB2: countable.some((value) => value.evidenceClass === 'B2'), branchCoverageReady, duplicateExampleIds, reasons });
}
export function evaluateVibrationBenchmarkRegistry({ registry = VIBRATION_BENCHMARK_REGISTRY, activeCapabilityIds = [] } = {}) {
  validateVibrationBenchmarkRegistry(registry);
  if (!Array.isArray(activeCapabilityIds)) throw new TypeError('activeCapabilityIds must be an array.');
  const activeVib = [...new Set(activeCapabilityIds.filter((id) => String(id).startsWith('VIB.')))].sort();
  const activeSet = new Set(activeVib);
  const mapped = new Set(registry.mechanisms.map((item) => item.capabilityId).filter(Boolean));
  const unmappedActiveCapabilityIds = activeVib.filter((id) => !mapped.has(id));
  const mechanisms = registry.mechanisms.map((item) => mechanismCompliance(item, activeSet)); const reasons = [];
  if (unmappedActiveCapabilityIds.length) reasons.push('ACTIVE_VIB_CAPABILITY_UNMAPPED');
  if (mechanisms.some((item) => item.executable && item.state !== 'READY')) reasons.push('EXECUTABLE_MECHANISM_BENCHMARK_BLOCKED');
  return deepFreeze({ schema: VIBRATION_BENCHMARK_COMPLIANCE_SCHEMA, registryRevision: registry.revision,
    registryFingerprint: registry.fingerprint, state: reasons.length ? 'BLOCKED' : 'READY',
    mechanisms, unmappedActiveCapabilityIds, reasons, authority: REGISTRY_AUTHORITY });
}
