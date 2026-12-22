export const SBC_CONTROLLED_PDF_RECONCILIATION_STATUS =
  'CONTROLLED_PDF_RECONCILED_SCREENING_QUALIFIED';

const structuredReference = (path, blob, role) => Object.freeze({
  repository: 'reallaksh19/Advanced_Analysis',
  commit: '16d1e58f728e72b04b761c02dce682aa189779f2',
  path,
  blob,
  role,
  independentEngineeringSource: false,
});

export const SBC_CONTROLLED_PDF_RECONCILIATION = Object.freeze({
  schema: 'SbcControlledPdfReconciliation.v1',
  calculationId: 'VIB.SBC.SMALL_BORE',
  status: SBC_CONTROLLED_PDF_RECONCILIATION_STATUS,
  controlledPdf: Object.freeze({
    repository: 'reallaksh19/Common',
    commit: '1b31aeb9c63bd075465ad696bb8c19cba471cfb6',
    path: 'EI - AVIFF Guidelines 2nd Edition.pdf',
    blob: '9d3eccc56429411e17c07a579bdebbd13cb0bdc5',
    identityVerified: true,
  }),
  controlledPdfPageReview: Object.freeze({
    status: 'RECONCILED_CONTROLLED_PDF_PAGES_AND_VECTOR_CURVES',
    binaryContentAvailableToReviewer: true,
    screenshotReviewPerformed: true,
    governingRulesReconciled: true,
    pagesReviewed: '78-92 (T3), 170-177 (App C), 215-228 (D.5-D.8)',
    receiptPath: 'ValidationRecords/VibrationMasters/ei-aviff-sbc-t3-controlled-pdf-reconciliation-v1.json',
  }),
  structuredReferences: Object.freeze([
    structuredReference(
      'docs/EI data/EI_AVIFF_Guidelines_2nd_Edition_Examples.md',
      'c050cd90802c27241c510c6f0ac43bfaf7a89e9d',
      'APPENDIX_D_WORKED_EXAMPLE_TRANSCRIPTION',
    ),
    structuredReference(
      'docs/EI data/P0_SBC_Master_Data.md',
      '5312c9e2cf86af9e940ba722fcbee64702aeccd3',
      'HISTORICAL_P0_TRANSCRIPTION_SUPERSEDED_BY_CONTROLLED_VECTOR_PACK',
    ),
    structuredReference(
      'docs/EI data/EI_AVIFF_Complete_Master_Register.md',
      '51bca43473be8018d4ce48fb440ee4d7bd0abc82',
      'COMPILED_REFERENCE_REGISTER_NOT_INDEPENDENT_SOURCE',
    ),
    structuredReference(
      'docs/EI data/woodEI.md',
      '24ecf4cba407effad5bd2a5cc39db592fe7c67fe',
      'WORKED_REPORT_OUTPUT_REFERENCE_NOT_GOVERNING_SOURCE',
    ),
  ]),
  typeSelection: Object.freeze({
    governingArtifact: 'FLOWCHART_T3_1',
    governingArtifactTranscriptionLocated: true,
    controlledPdfReconciled: true,
    completeFourWayRuleStatus: 'RECONCILED_EXPLICIT_TYPE_SELECTION_ENFORCED',
    automaticClassificationAllowed: false,
  }),
  numericalUnitConversionPolicy: Object.freeze({
    status: 'FROZEN_SI_IMPERIAL_EXACT',
    acceptedRuntimeUnitsFrozen: true,
    conversionConstantsFrozen: true,
    normalizationExecutionAllowed: true,
  }),
  independentEngineeringReview: Object.freeze({
    status: 'QUALIFIED_BOUNDED_T3_SCREENING',
    controlledPdfReviewRequired: true,
    independentReviewerRequired: false,
  }),
  authority: Object.freeze({
    engineeringQualificationEstablished: true,
    numericalExecutionAllowed: true,
    benchmarkExecutionAllowed: true,
    lifecyclePromotionAllowed: true,
  }),
  blockers: Object.freeze([]),
});

export function getSbcControlledPdfReconciliation() {
  return SBC_CONTROLLED_PDF_RECONCILIATION;
}
