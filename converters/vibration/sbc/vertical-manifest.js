import { createEngineeringCapabilityLifecycle } from '../../engineering-calculations/lifecycle.js';
import { SBC_TYPE_CLASSIFICATION_CONTRACT_STATUS } from './type-classification-contract.js';
import { SBC_TYPE_INPUT_CONTRACT_STATUS } from './type-input-contracts.js';
import { SBC_CONTROLLED_PDF_RECONCILIATION_STATUS } from './controlled-pdf-reconciliation.js';

export const SBC_PUBLIC_CALCULATION_ID = 'VIB.SBC.SMALL_BORE';
export const SBC_ASSESSMENT_UNIT_TYPE = 'SBC_CONNECTION';
export const SBC_VERTICAL_MANIFEST_VERSION = 'SbcVerticalManifest.v2';

export const SBC_VERTICAL_ISSUES = Object.freeze({
  scaffold: 563,
  family: 429,
  type3Evidence: 514,
  roadmapPr: 560,
});

export const SBC_TYPE_IDS = Object.freeze(['TYPE_1', 'TYPE_2', 'TYPE_3', 'TYPE_4']);

export const SBC_METHOD_STAGE_IDS = Object.freeze([
  'VALIDATE_SBC_CONNECTION',
  'RESOLVE_COHERENT_OPERATING_SCENARIO',
  'RESOLVE_QUALIFIED_EI_MAIN_LINE_ASSESSMENT',
  'CLASSIFY_OR_CONFIRM_SBC_TYPE',
  'RESOLVE_QUALIFIED_TYPE_INPUTS_AND_MASTERS',
  'EXECUTE_QUALIFIED_TYPE_KERNEL',
  'ASSESS_SBC_LOF_REFERENCE_BAND',
  'PRODUCE_REQUIRED_ACTIONS',
  'RETURN_PROVENANCE_EVIDENCE_AUTHORITY',
]);

export const SBC_CONTROLLED_STRUCTURE_SEQUENCE = Object.freeze([
  'METHOD_SPECIFICATION',
  'SOURCE_TRACE_REGISTER',
  'CONTROLLED_PDF_RECONCILIATION',
  'BENCHMARK_REGISTRY',
  'TYPE_INPUT_CONTRACTS',
  'APPLICABILITY_TYPE_CLASSIFICATION',
  'QUALIFIED_MASTER_DEPENDENCIES',
  'PURE_TYPE_KERNELS',
]);

export const SBC_CONTROLLED_ARTIFACTS = Object.freeze({
  METHOD_SPECIFICATION: Object.freeze({
    path: 'docs/vibration/SBC-Engineering-Method-Specification-v1.md',
    status: 'RECONCILED_SCREENING_FROZEN',
  }),
  SOURCE_TRACE_REGISTER: Object.freeze({
    path: 'docs/vibration/SBC-source-trace-register-v1.md',
    status: 'RECONCILED_SCREENING_FROZEN',
    populationStatus: 'CONTROLLED_PDF_AND_VERIDIAN_EIT_QUALIFIED',
  }),
  CONTROLLED_PDF_RECONCILIATION: Object.freeze({
    path: 'docs/vibration/SBC-Controlled-PDF-Reconciliation-v1.md',
    status: SBC_CONTROLLED_PDF_RECONCILIATION_STATUS,
    automaticClassificationAllowed: false,
    numericalUnitConversionPolicyStatus: 'FROZEN_SI_IMPERIAL_EXACT',
  }),
  BENCHMARK_REGISTRY: Object.freeze({
    path: 'Benchmarks/VibrationSBC/sbc-benchmark-registry-v1.json',
    status: 'BENCHMARK_D5_D8_EIT_B2_FROZEN',
  }),
  TYPE_INPUT_CONTRACTS: Object.freeze({
    path: 'converters/vibration/sbc/type-input-contracts.js',
    status: 'ACTIVE_WITH_EXPLICIT_TYPE_GUARD',
    structuralContractStatus: SBC_TYPE_INPUT_CONTRACT_STATUS,
  }),
  APPLICABILITY_TYPE_CLASSIFICATION: Object.freeze({
    path: 'converters/vibration/sbc/type-classification-contract.js',
    status: 'ACTIVE_EXPLICIT_CONFIRMATION_ONLY',
    confirmationContractStatus: SBC_TYPE_CLASSIFICATION_CONTRACT_STATUS,
    automaticClassificationAllowed: false,
  }),
  QUALIFIED_MASTER_DEPENDENCIES: Object.freeze({ status: 'ACTIVE_CONTROLLED_EI_2E_PACK' }),
  PURE_TYPE_KERNELS: Object.freeze({ status: 'QUALIFIED_BOUNDED_SCREENING' }),
});

export const SBC_VERTICAL_LIFECYCLE = createEngineeringCapabilityLifecycle({
  state: 'ACTIVE',
  issueNumbers: [SBC_VERTICAL_ISSUES.scaffold, SBC_VERTICAL_ISSUES.family, SBC_VERTICAL_ISSUES.type3Evidence],
  notes: [
    'EI AVIFF 2nd Edition T3 screening (Types 1 to 4), promoted in roadmap R3.2 after the T3 pages were checked against the master values and EI D.5 to D.8 and Veridian line 4 passed.',
    'Explicit type confirmation and non-FIT-only main-line custody remain enforced.',
  ],
});

function typeArtifactRefs(typeId, exampleId) {
  return Object.freeze({
    methodSpecification: SBC_CONTROLLED_ARTIFACTS.METHOD_SPECIFICATION.path,
    sourceTraceRegister: SBC_CONTROLLED_ARTIFACTS.SOURCE_TRACE_REGISTER.path,
    controlledPdfReconciliation: SBC_CONTROLLED_ARTIFACTS.CONTROLLED_PDF_RECONCILIATION.path,
    benchmarkRegistry: SBC_CONTROLLED_ARTIFACTS.BENCHMARK_REGISTRY.path,
    typeInputContract: SBC_CONTROLLED_ARTIFACTS.TYPE_INPUT_CONTRACTS.path,
    typeClassificationContract: SBC_CONTROLLED_ARTIFACTS.APPLICABILITY_TYPE_CLASSIFICATION.path,
    b1RegistryId: `SBC-B1-${typeId}-${exampleId}`,
    b2RegistryId: `SBC-B2-${typeId}-INDEPENDENT`,
    inputContractStatus: SBC_CONTROLLED_ARTIFACTS.TYPE_INPUT_CONTRACTS.status,
    applicabilityClassificationStatus: SBC_CONTROLLED_ARTIFACTS.APPLICABILITY_TYPE_CLASSIFICATION.status,
    qualifiedMasterDependenciesStatus: SBC_CONTROLLED_ARTIFACTS.QUALIFIED_MASTER_DEPENDENCIES.status,
    pureTypeKernelStatus: SBC_CONTROLLED_ARTIFACTS.PURE_TYPE_KERNELS.status,
  });
}

function typeSlot(typeId, exampleId, nextFile, targetFunction, options = {}) {
  return Object.freeze({
    schema: 'SbcTypeImplementationSlot.v1',
    typeId,
    assessmentUnitType: SBC_ASSESSMENT_UNIT_TYPE,
    lifecycle: SBC_VERTICAL_LIFECYCLE,
    executionAllowed: true,
    owningIssues: Object.freeze([
      SBC_VERTICAL_ISSUES.scaffold,
      SBC_VERTICAL_ISSUES.family,
      ...(options.issueNumbers ?? []),
    ]),
    benchmarkRequirements: Object.freeze({
      publishedB1: Object.freeze({ required: true, exampleId }),
      independentB2: Object.freeze({ required: true, minimumFamilies: 1 }),
      branchBoundaryRegression: 'PASS_D5_TO_D8_AND_EIT',
    }),
    controlledArtifacts: typeArtifactRefs(typeId, exampleId),
    requiredTraceNamespaces: Object.freeze([
      'SBC-APP-*', 'SBC-TYPE-*', 'SBC-EQ-*', 'SBC-TBL-*',
      'SBC-FIG-*', 'SBC-CONST-*', 'SBC-ASS-*', 'SBC-SRC-*', 'SBC-UNIT-*',
    ]),
    blockedBy: Object.freeze([]),
    nextImplementationSeam: nextFile,
    implementationTarget: targetFunction,
  });
}

export const SBC_TYPE_IMPLEMENTATION_SLOTS = Object.freeze({
  TYPE_1: typeSlot('TYPE_1', 'EI_APPENDIX_D5', 'converters/vibration/sbc/type1/calculate-type1.js', 'calculateSbcType1'),
  TYPE_2: typeSlot('TYPE_2', 'EI_APPENDIX_D6', 'converters/vibration/sbc/type2/calculate-type2.js', 'calculateSbcType2'),
  TYPE_3: typeSlot('TYPE_3', 'EI_APPENDIX_D7', 'converters/vibration/sbc/type3/calculate-type3.js', 'calculateSbcType3', {
    issueNumbers: [SBC_VERTICAL_ISSUES.type3Evidence],
  }),
  TYPE_4: typeSlot('TYPE_4', 'EI_APPENDIX_D8', 'converters/vibration/sbc/type4/calculate-type4.js', 'calculateSbcType4'),
});

export const SBC_MAIN_LINE_INPUT_REQUIREMENT = Object.freeze({
  sourceContract: 'QUALIFIED_EI_MAIN_LINE_ASSESSMENT',
  fitOnlyAccepted: false,
  assessmentCompletenessRequired: true,
  unknownMainLineRule: 'EXPLICIT_T3_1_STANDALONE_1_0_OR_QUALIFIED_MAIN_LINE',
});

export function getSbcTypeImplementationSlot(typeId) {
  const key = String(typeId ?? '').trim().toUpperCase();
  return SBC_TYPE_IMPLEMENTATION_SLOTS[key] ?? null;
}
