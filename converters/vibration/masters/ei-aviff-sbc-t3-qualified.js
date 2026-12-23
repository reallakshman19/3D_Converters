import { deepFreezeVibrationMaster } from './canonical.js';
import { buildVibrationMasterRegistry } from './registry.js';

export const EI_AVIFF_SBC_T3_QUALIFIED_SOURCE = Object.freeze({
  repository: 'reallakshman19/Common',
  commit: '1b31aeb9c63bd075465ad696bb8c19cba471cfb6',
  path: 'EI - AVIFF Guidelines 2nd Edition.pdf',
  gitBlobSha1: '9d3eccc56429411e17c07a579bdebbd13cb0bdc5',
  sizeBytes: 10348594,
});

export const EI_AVIFF_SBC_T3_QUALIFIED_MASTER_IDS = Object.freeze({
  fittingSpanFactors: 'EI_AVIFF.T3.TABLE_T3_1.FITTING_SPAN_FACTORS.QUALIFIED',
  firstSpanLimits: 'EI_AVIFF.T3.TABLE_T3_2.FIRST_SPAN_LIMITS.QUALIFIED',
  betweenMainLinesLimits: 'EI_AVIFF.T3.TABLE_T3_3.BETWEEN_MAIN_LINES_LIMITS.QUALIFIED',
  geometryScores: 'EI_AVIFF.T3.FLOWCHART_T3_3.GEOMETRY_SCORES.QUALIFIED',
  locationScores: 'EI_AVIFF.T3.FLOWCHART_T3_9.LOCATION_SCORES.QUALIFIED',
  spanCurves: 'EI_AVIFF.T3.FIGURES_T3_1_TO_T3_4.CURVES.QUALIFIED',
});

export const SBC_T3_STANDARD_DIAMETERS_IN = Object.freeze([
  0.25, 0.375, 0.5, 0.75, 1.0, 1.25, 1.5, 2.0,
]);

export const SBC_T3_FITTING_SPAN_FACTORS = Object.freeze([
  ['SHORT_CONTOURED_BODY', 1.0],
  ['CONTOURED_BODY', 0.85],
  ['FORGED_REDUCING_TEE', 0.85],
  ['WELDED_TEE', 0.85],
  ['WELDOLET', 0.7],
  ['THREADOLET_FULLY_BACK_WELDED', 0.7],
  ['SCREWED_FULLY_BACK_WELDED', 0.7],
  ['THREADOLET', 0.65],
  ['SCREWED', 0.65],
  ['SOCKOLET', 0.65],
  ['THREADOLET_PARTIALLY_BACK_WELDED', 0.6],
  ['SCREWED_PARTIALLY_BACK_WELDED', 0.6],
  ['SET_ON', 0.55],
  ['SET_IN', 0.55],
  ['SET_THRU', 0.55],
].map(([fittingKey, fittingSpanFactor], index) => Object.freeze({
  rowId: `T3-FSF-${String(index + 1).padStart(3, '0')}`,
  fittingKey,
  fittingSpanFactor,
})));

export const SBC_T3_FIRST_SPAN_LIMITS = Object.freeze([
  [0.25, 0.7], [0.375, 0.8], [0.5, 0.8], [0.75, 0.9],
  [1.0, 1.1], [1.25, 1.2], [1.5, 1.3], [2.0, 1.4],
].map(([sbcSizeIn, minimumAllowableFirstSpanM], index) => Object.freeze({
  rowId: `T3-FSL-${String(index + 1).padStart(3, '0')}`,
  sbcSizeIn,
  minimumAllowableFirstSpanM,
})));

export const SBC_T3_BETWEEN_MAIN_LINES_LIMITS = Object.freeze([
  [0.25, 1.0], [0.375, 1.1], [0.5, 1.1], [0.75, 1.3],
  [1.0, 1.6], [1.25, 1.7], [1.5, 1.8], [2.0, 2.0],
].map(([sbcSizeIn, minimumSpanBetweenMainLinesM], index) => Object.freeze({
  rowId: `T3-BML-${String(index + 1).padStart(3, '0')}`,
  sbcSizeIn,
  minimumSpanBetweenMainLinesM,
})));

const geoRow = (rowId, dimension, key, score) => Object.freeze({ rowId, dimension, key, score });

export const SBC_T3_QUALIFIED_GEOMETRY_SCORES = Object.freeze([
  geoRow('T3-GEO-001', 'FITTING_TYPE', 'SHORT_CONTOURED_BODY', 0.4),
  geoRow('T3-GEO-002', 'FITTING_TYPE', 'CONTOURED_BODY', 0.6),
  geoRow('T3-GEO-003', 'FITTING_TYPE', 'FORGED_REDUCING_TEE', 0.6),
  geoRow('T3-GEO-004', 'FITTING_TYPE', 'WELDED_TEE', 0.6),
  geoRow('T3-GEO-005', 'FITTING_TYPE', 'WELDOLET', 0.9),
  geoRow('T3-GEO-006', 'FITTING_TYPE', 'THREADOLET_FULLY_BACK_WELDED', 0.9),
  geoRow('T3-GEO-007', 'FITTING_TYPE', 'SCREWED_FULLY_BACK_WELDED', 0.9),
  geoRow('T3-GEO-008', 'FITTING_TYPE', 'THREADOLET', 0.95),
  geoRow('T3-GEO-009', 'FITTING_TYPE', 'SCREWED', 0.95),
  geoRow('T3-GEO-010', 'FITTING_TYPE', 'SOCKOLET', 1.0),
  geoRow('T3-GEO-011', 'FITTING_TYPE', 'THREADOLET_PARTIALLY_BACK_WELDED', 1.1),
  geoRow('T3-GEO-012', 'FITTING_TYPE', 'SCREWED_PARTIALLY_BACK_WELDED', 1.1),
  geoRow('T3-GEO-013', 'FITTING_TYPE', 'SET_ON', 1.3),
  geoRow('T3-GEO-014', 'FITTING_TYPE', 'SET_IN', 1.3),
  geoRow('T3-GEO-015', 'FITTING_TYPE', 'SET_THRU', 1.3),
  geoRow('T3-GEO-016', 'BRANCH_LENGTH_MM', 'LE_200_MM', 0.1),
  geoRow('T3-GEO-017', 'BRANCH_LENGTH_MM', 'GT_200_LE_400_MM', 0.3),
  geoRow('T3-GEO-018', 'BRANCH_LENGTH_MM', 'GT_400_LE_600_MM', 0.7),
  geoRow('T3-GEO-019', 'BRANCH_LENGTH_MM', 'GT_600_MM', 0.9),
  geoRow('T3-GEO-020', 'VALVE_FLANGE_BELOW_ANSI_900', 'FLANGE_ONLY', 0.2),
  geoRow('T3-GEO-021', 'VALVE_FLANGE_BELOW_ANSI_900', 'ONE_VALVE_OR_INTEGRAL_DBB', 0.5),
  geoRow('T3-GEO-022', 'VALVE_FLANGE_BELOW_ANSI_900', 'TWO_OR_MORE_VALVES', 0.9),
  geoRow('T3-GEO-023', 'VALVE_FLANGE_ANSI_900_OR_GREATER', 'FLANGE_ONLY', 0.5),
  geoRow('T3-GEO-024', 'VALVE_FLANGE_ANSI_900_OR_GREATER', 'ONE_OR_MORE_VALVES', 0.9),
  geoRow('T3-GEO-025', 'PARENT_PIPE_SCHEDULE', '10S', 0.9),
  geoRow('T3-GEO-026', 'PARENT_PIPE_SCHEDULE', '20', 0.8),
  geoRow('T3-GEO-027', 'PARENT_PIPE_SCHEDULE', '40', 0.7),
  geoRow('T3-GEO-028', 'PARENT_PIPE_SCHEDULE', '80', 0.5),
  geoRow('T3-GEO-029', 'PARENT_PIPE_SCHEDULE', '160', 0.3),
  geoRow('T3-GEO-030', 'PARENT_PIPE_SCHEDULE', 'GT_160', 0.3),
  geoRow('T3-GEO-031', 'SBC_MIN_DIAMETER_IN', '0.5', 0.9),
  geoRow('T3-GEO-032', 'SBC_MIN_DIAMETER_IN', '0.75', 0.8),
  geoRow('T3-GEO-033', 'SBC_MIN_DIAMETER_IN', '1', 0.7),
  geoRow('T3-GEO-034', 'SBC_MIN_DIAMETER_IN', '1.5', 0.6),
  geoRow('T3-GEO-035', 'SBC_MIN_DIAMETER_IN', '2', 0.5),
]);

export const SBC_T3_QUALIFIED_LOCATION_SCORES = Object.freeze([
  geoRow('T3-LOC-001', 'LOCATION', 'VALVE', 0.9),
  geoRow('T3-LOC-002', 'LOCATION', 'REDUCER', 0.9),
  geoRow('T3-LOC-003', 'LOCATION', 'BEND', 0.9),
  geoRow('T3-LOC-004', 'LOCATION', 'TEE', 0.9),
  geoRow('T3-LOC-005', 'LOCATION', 'MID_SPAN', 0.7),
  geoRow('T3-LOC-006', 'LOCATION', 'PARTIALLY_FIXED_SUPPORT', 0.6),
  geoRow('T3-LOC-007', 'LOCATION', 'FIXED_SUPPORT', 0.1),
  geoRow('T3-LOC-008', 'PARENT_PIPE_SCHEDULE', '10S', 0.9),
  geoRow('T3-LOC-009', 'PARENT_PIPE_SCHEDULE', '20', 0.8),
  geoRow('T3-LOC-010', 'PARENT_PIPE_SCHEDULE', '40', 0.7),
  geoRow('T3-LOC-011', 'PARENT_PIPE_SCHEDULE', '80', 0.5),
  geoRow('T3-LOC-012', 'PARENT_PIPE_SCHEDULE', '160', 0.3),
  geoRow('T3-LOC-013', 'PARENT_PIPE_SCHEDULE', 'GT_160', 0.3),
]);

const curve = (figureId, pdfPage, printedPage, scope, botM, midM, topM, bottomRegionLof = 0.2, note = null) => deepFreezeVibrationMaster({
  figureId,
  pdfPage,
  printedPage,
  scope,
  diametersIn: SBC_T3_STANDARD_DIAMETERS_IN,
  botLof02M: botM,
  midLof04M: midM,
  topLof06M: topM,
  aboveTopLof: 0.7,
  bottomRegionLof,
  diagramBottomLabelNote: note,
});

export const SBC_T3_QUALIFIED_CURVES = Object.freeze({
  'T3-1': curve('T3-1', 90, 82, 'FIRST_SPAN_WITH_MASS', [0.8, 1.0, 1.25, 1.35, 1.5, 1.6, 1.7, 1.8], [1.4, 1.7, 2.1, 2.3, 2.5, 2.7, 2.9, 3.1], [1.9, 2.4, 2.9, 3.2, 3.5, 3.7, 4.0, 4.4]),
  'T3-2': curve('T3-2', 91, 83, 'FIRST_SPAN_NO_MASS', [1.8, 2.0, 2.2, 2.5, 2.8, 3.2, 3.4, 3.9], [2.6, 3.0, 3.4, 3.8, 4.3, 4.8, 5.2, 5.8], [3.4, 3.9, 4.4, 4.9, 5.5, 6.3, 6.7, 7.5]),
  'T3-3': curve('T3-3', 91, 83, 'SUBSEQUENT_SPAN_WITH_MASS', [0.6, 0.8, 1.0, 1.0, 1.1, 1.2, 1.3, 1.4], [1.1, 1.3, 1.6, 1.7, 1.9, 2.0, 2.2, 2.4], [1.5, 1.8, 2.3, 2.4, 2.7, 2.9, 3.1, 3.4]),
  'T3-4': curve('T3-4', 92, 84, 'SUBSEQUENT_SPAN_NO_MASS', [1.4, 1.6, 1.8, 2.0, 2.3, 2.5, 2.7, 3.0], [2.1, 2.4, 2.7, 3.0, 3.4, 3.8, 4.1, 4.6], [2.7, 3.1, 3.4, 3.9, 4.4, 4.9, 5.3, 5.9], 0.3, 'Figure T3-4 labels the zone below its lowest curve LOF=0.3 (the other three figures label it 0.2). Worked example D.7 reads 0.2 there; the figure governs, which is the more conservative value. D.7 result is unchanged because LOFGEOM(F) = 0.6 governs.'),
});

const COMMON = Object.freeze({
  schema: 'VibrationMaster.v1',
  methodId: 'VIB.SBC.T3',
  edition: 'EI AVIFF 2nd Edition (2008)',
  revision: 'COMMON-1B31AEB9-QUALIFIED',
  authorityClass: 'EI_METHOD_MASTER',
  publicationState: 'ACTIVE',
  applicability: Object.freeze({ sbcNominalSizeInMin: 0.25, sbcNominalSizeInMax: 2.0 }),
});

const loc = (sourceType, identifier, printedPage, pdfPage) => ({
  ...EI_AVIFF_SBC_T3_QUALIFIED_SOURCE,
  locator: { sourceType, identifier, section: 'T3', printedPage, pdfPage },
});

const QUALIFIED_MASTERS = Object.freeze([
  Object.freeze({ ...COMMON, masterId: EI_AVIFF_SBC_T3_QUALIFIED_MASTER_IDS.fittingSpanFactors, source: loc('TABLE', 'Table T3-1', 81, 89), dataSchema: 'SbcT3FittingSpanFactorTable.v1', data: SBC_T3_FITTING_SPAN_FACTORS }),
  Object.freeze({ ...COMMON, masterId: EI_AVIFF_SBC_T3_QUALIFIED_MASTER_IDS.firstSpanLimits, source: loc('TABLE', 'Table T3-2', 81, 89), dataSchema: 'SbcT3FirstSpanLimitTable.v1', data: SBC_T3_FIRST_SPAN_LIMITS }),
  Object.freeze({ ...COMMON, masterId: EI_AVIFF_SBC_T3_QUALIFIED_MASTER_IDS.betweenMainLinesLimits, source: loc('TABLE', 'Table T3-3', 82, 90), dataSchema: 'SbcT3BetweenMainLinesLimitTable.v1', data: SBC_T3_BETWEEN_MAIN_LINES_LIMITS }),
  Object.freeze({ ...COMMON, masterId: EI_AVIFF_SBC_T3_QUALIFIED_MASTER_IDS.geometryScores, source: loc('RULE', 'Flowchart T3-3 / C.1.1-C.1.4', 74, 82), dataSchema: 'SbcT3GeometryScores.v1', data: SBC_T3_QUALIFIED_GEOMETRY_SCORES }),
  Object.freeze({ ...COMMON, masterId: EI_AVIFF_SBC_T3_QUALIFIED_MASTER_IDS.locationScores, source: loc('RULE', 'Flowchart T3-9 / C.1.9-C.1.10', 80, 88), dataSchema: 'SbcT3LocationScores.v1', data: SBC_T3_QUALIFIED_LOCATION_SCORES }),
  Object.freeze({ ...COMMON, masterId: EI_AVIFF_SBC_T3_QUALIFIED_MASTER_IDS.spanCurves, source: loc('CURVE', 'Figures T3-1..T3-4', 82, 90), dataSchema: 'SbcT3SpanCurves.v1', data: SBC_T3_QUALIFIED_CURVES }),
]);

export async function buildEiAviffSbcT3QualifiedRegistry() {
  return buildVibrationMasterRegistry(QUALIFIED_MASTERS);
}
