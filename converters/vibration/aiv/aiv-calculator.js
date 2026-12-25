import { calculateEiT26Discontinuity } from './aiv-t26-discontinuity.js';
import {
  AIV_DEFAULT_ASSUMPTION_PROFILE,
  validateAivAssumptionProfile,
} from './aiv-assumption-profile.js';
import {
  calculateAivKernelCandidatePointContribution,
  calculateAivKernelCandidateSource,
  combineAivKernelCandidatePointContributions,
} from './aiv-kernel-candidate.js';
import {
  AIV_LINE_AGGREGATION_RULE,
  aggregateAivAssessmentResultsToLineCases,
} from './aiv-line-aggregation.js';

export const AIV_CALCULATOR_SCHEMA = 'AivCalculatorResult.v1';
export const AIV_CALCULATOR_STAGE_ORDER = Object.freeze([
  'VALIDATE_INPUT',
  'RESOLVE_INPUT',
  'EVALUATE_APPLICABILITY',
  'CALCULATE_SOURCE_PWL',
  'APPLY_SOURCE_MODIFIERS',
  'CALCULATE_POINT_ATTENUATION',
  'COMBINE_SIMULTANEOUS_SOURCES',
  'CALCULATE_DISCONTINUITY_RESULT',
  'AGGREGATE_LINE_CASE_RESULT',
  'ASSESS_RESULT',
]);

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}

function profileNumber(profile, key) {
  const value = Number(profile?.benchmark?.[key]);
  if (!Number.isFinite(value)) throw new TypeError(`AIV calculator requires finite benchmark.${key}.`);
  return value;
}

function difference(actual, expected, tolerance) {
  const delta = Math.abs(actual - expected);
  return { expected, actual, delta, tolerance, status: delta <= tolerance ? 'MATCH' : 'MISMATCH' };
}

// EI Flowchart T2-6 from this discontinuity's own geometry and sound power (aiv-t26-discontinuity.js). The
// profile's D.2.3 values are kept only as the worked-example reference for the FLM1 variance shown beside it.
function calculateDiscontinuity(combination, assessment, profile) {
  if (profile.benchmark.stage8Model !== 'CONFIGURED_D23_INTERMEDIATES') {
    throw new RangeError('AIV stage 8 supports CONFIGURED_D23_INTERMEDIATES only.');
  }
  const t26 = calculateEiT26Discontinuity({ assessment, pointPwlDb: combination.combinedPointPwlDb });
  const publishedFLM1 = profileNumber(profile, 'flm1Published');
  return {
    ...t26,
    FLM1Mode: t26.enteredValues?.FLM1 !== undefined ? 'ENTERED' : 'GEOMETRY',
    publishedFLM1,
    FLM1Variance: Math.abs(t26.calculatedFLM1FromGeometry - publishedFLM1),
    FLM1ToleranceAbs: profileNumber(profile, 'flm1ToleranceAbs'),
  };
}

function assessmentLine(exchange, assessmentId) {
  return exchange?.elements?.find((item) => item.canonicalId === assessmentId)?.line ?? null;
}

function resultAuthority(qualificationMode) {
  const screening = qualificationMode === 'screening';
  return Object.freeze({
    calculationState: 'IMPLEMENTED',
    qualificationState: screening ? 'SCREENING' : 'BENCHMARK_ONLY',
    engineeringAuthority: screening ? 'SCREENING' : 'BENCHMARK_ONLY',
    productionEquationAuthorized: true,
    screeningAuthority: screening ? 'AUTHORIZED' : 'NOT_AUTHORIZED',
    designAuthority: false,
  });
}

function inventoryState(summaries) {
  if (!summaries.length) return 'UNVERIFIED';
  const verified = summaries.filter((item) => item.assessmentInventoryCompleteness === 'VERIFIED_COMPLETE').length;
  if (verified === summaries.length) return 'VERIFIED_COMPLETE';
  return verified > 0 ? 'PARTIAL' : 'UNVERIFIED';
}

export function calculateAiv({
  sources = [],
  assessments = [],
  relationships = [],
  exchange = null,
  assumptionProfile = AIV_DEFAULT_ASSUMPTION_PROFILE,
  qualificationMode = 'benchmark',
  inventoryCompletenessAttestations = [],
  engineeringInputRevision = null,
} = {}) {
  if (!['benchmark', 'screening'].includes(qualificationMode)) {
    throw new RangeError('AIV qualificationMode must be benchmark or screening.');
  }
  const profileValidation = validateAivAssumptionProfile(assumptionProfile);
  if (!profileValidation.valid) throw new TypeError('AIV calculator requires a valid assumption profile.');
  if (!Array.isArray(sources) || !sources.length) throw new TypeError('AIV calculator requires at least one source.');
  if (!Array.isArray(assessments) || !assessments.length) throw new TypeError('AIV calculator requires at least one assessment.');
  if (!Array.isArray(relationships) || !relationships.length) throw new TypeError('AIV calculator requires at least one source-to-assessment relationship.');
  if (!Array.isArray(inventoryCompletenessAttestations)) throw new TypeError('AIV inventory completeness attestations must be an array.');
  const authority = resultAuthority(qualificationMode);
  const sourceCandidates = sources.map(calculateAivKernelCandidateSource);
  const sourceMap = new Map(sourceCandidates.map((item) => [`${item.sourceCanonicalId}\u0000${item.caseId}`, item]));
  const assessmentMap = new Map(assessments.map((item) => [item.assessmentCanonicalId, item]));
  const contributions = relationships
    .filter((item) => item.applicabilityDisposition === 'APPLICABLE')
    .map((relationship) => {
      const sourceResult = sourceMap.get(`${relationship.sourceCanonicalId}\u0000${relationship.caseId}`);
      const assessment = assessmentMap.get(relationship.assessmentCanonicalId);
      return calculateAivKernelCandidatePointContribution({ sourceResult, relationship, assessment });
    });
  const grouped = new Map();
  for (const item of contributions) {
    const key = JSON.stringify([item.assessmentCanonicalId, item.caseId]);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(item);
  }
  const assessmentResults = [...grouped.values()].map((rows) => {
    const combined = combineAivKernelCandidatePointContributions(rows);
    const assessment = assessmentMap.get(combined.assessmentCanonicalId);
    const t26 = calculateDiscontinuity(combined, assessment, assumptionProfile);
    return {
      schema: 'AivAssessmentResult.v1',
      resultScope: 'ASSESSMENT',
      calculationId: 'VIB.AIV.ACOUSTIC',
      status: qualificationMode === 'screening' ? 'SCREENING_CALCULATED' : 'BENCHMARK_CALCULATED',
      assessmentCanonicalId: combined.assessmentCanonicalId,
      assessmentType: assessment.assessmentType,
      line: assessmentLine(exchange, combined.assessmentCanonicalId),
      caseId: combined.caseId,
      contributingSourceCanonicalIds: combined.sourceCanonicalIds,
      sourceContributionsAtPoint: rows,
      combinedPointPwlDb: combined.combinedPointPwlDb,
      t26Intermediates: t26,
      lof: t26.lof,
      warnings: t26.warnings,
      comparison: difference(
        t26.lof,
        profileNumber(assumptionProfile, 'd23FirstDiscontinuityLof'),
        profileNumber(assumptionProfile, 'lofToleranceAbs'),
      ),
      authority,
    };
  });
  if (assumptionProfile.benchmark.lineAggregationMode !== 'SEPARATE_RESULT_SCOPES') {
    throw new RangeError('AIV stage 9 currently supports SEPARATE_RESULT_SCOPES only.');
  }
  const lineCaseSummaries = aggregateAivAssessmentResultsToLineCases(
    assessmentResults,
    {
      qualificationMode,
      topology: exchange,
      inventoryCompletenessAttestations,
      engineeringInputRevision,
    },
  );
  const sourceResults = sourceCandidates.map((item) => ({
    schema: 'AivSourceResult.v1',
    resultScope: 'SOURCE',
    calculationId: 'VIB.AIV.ACOUSTIC',
    status: qualificationMode === 'screening' ? 'SCREENING_CALCULATED' : 'BENCHMARK_CALCULATED',
    sourceCanonicalId: item.sourceCanonicalId,
    caseId: item.caseId,
    rawSourcePwlDb: item.rawSourcePwlDb,
    sonicFlowFactorDb: item.sonicFlowFactorDb,
    trimReductionDb: item.trimReductionDb,
    effectiveSourcePwlDb: item.effectiveSourcePwlDb,
    authority,
    trace: item.trace,
  }));
  return deepFreeze({
    schema: AIV_CALCULATOR_SCHEMA,
    methodId: 'VIB.AIV.ACOUSTIC',
    status: qualificationMode === 'screening' ? 'SCREENING_CALCULATED' : 'BENCHMARK_CALCULATED',
    qualificationMode,
    stageOrder: AIV_CALCULATOR_STAGE_ORDER,
    implementedStageCount: AIV_CALCULATOR_STAGE_ORDER.length,
    sourceResults,
    assessmentResults,
    lineCaseSummaries,
    screeningResultScope: 'ASSESSMENT',
    lineCaseAggregationRuleId: AIV_LINE_AGGREGATION_RULE.ruleId,
    lineCaseAggregationRuleQualification: AIV_LINE_AGGREGATION_RULE.qualification.reductionRule,
    lineCaseAssessmentInventoryCompleteness: inventoryState(lineCaseSummaries),
    lineCaseSummaryAuthoritativeForScreening: false,
    universalClassificationProduced: false,
    engineeringInputRevision: Number.isSafeInteger(Number(engineeringInputRevision)) ? Number(engineeringInputRevision) : null,
    assumptionProfile,
    profileValidation,
    authority,
  });
}
