import assert from 'node:assert/strict';
import test from 'node:test';
import { parseAivAssessmentCsv } from '../converters/vibration/aiv/assessment-csv.js';
import { createAivAssumptionProfile } from '../converters/vibration/aiv/aiv-assumption-profile.js';
import { AIV_LINE_AGGREGATION_RULE_ID } from '../converters/vibration/aiv/aiv-line-aggregation.js';
import { parseAivSourceCsv } from '../converters/vibration/aiv/source-csv.js';
import { parseAivSourceAssessmentCsv } from '../converters/vibration/aiv/source-assessment-csv.js';
import { serializeAivInputTable } from '../tabs/vibration-aiv-input-model.js';
import { buildLoadedAivD23Benchmark } from '../tabs/vibration-aiv-benchmarks.js';
import { runAivAutoProductPath } from '../scripts/aiv-auto-product-path.mjs';
import { runAivD23ProductPathValidation } from '../scripts/run-aiv-d23-product-path-validation.mjs';

function parsedBenchmark(profile) {
  const loaded = buildLoadedAivD23Benchmark();
  return runAivAutoProductPath({
    sources: parseAivSourceCsv(serializeAivInputTable(loaded.tables.sources)),
    assessments: parseAivAssessmentCsv(serializeAivInputTable(loaded.tables.assessments)),
    relationships: parseAivSourceAssessmentCsv(serializeAivInputTable(loaded.tables.relationships)),
    exchange: loaded.topology,
    assumptionProfile: profile,
  });
}

test('AUTO product path executes all 10 stages and preserves result scopes', () => {
  const result = parsedBenchmark(createAivAssumptionProfile());
  assert.equal(result.implementedStageCount, 10);
  assert.deepEqual(result.stageOrder, [
    'VALIDATE_INPUT', 'RESOLVE_INPUT', 'EVALUATE_APPLICABILITY', 'CALCULATE_SOURCE_PWL',
    'APPLY_SOURCE_MODIFIERS', 'CALCULATE_POINT_ATTENUATION', 'COMBINE_SIMULTANEOUS_SOURCES',
    'CALCULATE_DISCONTINUITY_RESULT', 'AGGREGATE_LINE_CASE_RESULT', 'ASSESS_RESULT',
  ]);
  assert.equal(result.sourceResults.length, 2);
  assert.equal(result.assessmentResults.length, 1);
  assert.equal(result.lineCaseSummaries.length, 1);
  assert.equal(result.sourceResults[0].schema, 'AivSourceResult.v1');
  assert.equal(result.assessmentResults[0].schema, 'AivAssessmentResult.v1');
  assert.equal(result.lineCaseSummaries[0].schema, 'AivLineCaseSummary.v1');
  assert.equal(result.assessmentResults[0].resultScope, 'ASSESSMENT');
  assert.equal(result.lineCaseSummaries[0].resultScope, 'LINE_CASE_SUMMARY');
  assert.equal(result.lineCaseSummaries[0].valuesAreNotInterchangeable, true);
  assert.equal(result.lineCaseSummaries[0].authoritativeForScreening, false);
  assert.equal(result.universalClassificationProduced, false);
});

// Before this change the stage copied D.2.3's printed A, S, B and FLM1 for every line, so the chain below matched
// EI's printed intermediates exactly. Now A, S, B and FLM1 come from the weldolet's own geometry and the app's
// unrounded point sound power (164.373 dB; EI prints 164.4), so B, N and the N after each factor move slightly and
// the LOF stays 0.29.
test('D.2.3 stage 8 from the weldolet geometry: A and S as printed, LOF 0.29', () => {
  const result = parsedBenchmark(createAivAssumptionProfile());
  const assessment = result.assessmentResults[0];
  const t26 = assessment.t26Intermediates;
  assert.equal(t26.model, 'EI_T2_6_FROM_GEOMETRY');
  assert.ok(Math.abs(assessment.combinedPointPwlDb - 164.3734876408508) < 1e-10);
  assert.ok(Math.abs(t26.A - 0.93989) <= 5e-6);
  assert.ok(Math.abs(t26.S - 68.229) <= 5e-4);
  assert.ok(Math.abs(t26.B - 152.1928034126211) < 1e-9);
  assert.ok(Math.abs(t26.log10N - 9.90669538761722) < 1e-9);
  assert.ok(Math.abs(t26.calculatedFLM1FromGeometry - 1.2109758194311824) < 1e-12);
  assert.equal(t26.FLM1, t26.calculatedFLM1FromGeometry);
  assert.equal(t26.FLM1Mode, 'GEOMETRY');
  assert.ok(t26.FLM1Variance < t26.FLM1ToleranceAbs);
  assert.ok(Math.abs(t26.FLM2 - 0.2009306328510857) < 1e-12);
  assert.equal(t26.FLM2Applied, true);
  assert.equal(t26.FLM3Applied, false);
  assert.ok(Math.abs(t26.Lf - 0.3118874980174784) < 1e-9);
  assert.equal(assessment.lof, 0.29);
  assert.deepEqual(assessment.warnings, []);
});

test('D.2.3 printed A, S, B and FLM1, when entered, reproduce the published assessment chain', () => {
  const loaded = buildLoadedAivD23Benchmark();
  const entered = { A: 0.93989, S: 68.229, B: 152.207, FLM1: 1.2133, source: 'EI AVIFF 2nd ed. D.2.3, page 185' };
  const result = runAivAutoProductPath({
    sources: parseAivSourceCsv(serializeAivInputTable(loaded.tables.sources)),
    assessments: parseAivAssessmentCsv(serializeAivInputTable(loaded.tables.assessments)).map((row) => ({ ...row, t26EnteredValues: entered })),
    relationships: parseAivSourceAssessmentCsv(serializeAivInputTable(loaded.tables.relationships)),
    exchange: loaded.topology,
    assumptionProfile: createAivAssumptionProfile(),
  });
  const assessment = result.assessmentResults[0];
  const t26 = assessment.t26Intermediates;
  assert.ok(Math.abs(t26.log10N - 9.902567870507482) < 1e-10);
  assert.ok(Math.abs(t26.N - 7990388037.921443) < 1);
  assert.equal(t26.FLM1, 1.2133);
  assert.equal(t26.FLM1Mode, 'ENTERED');
  assert.ok(Math.abs(t26.NAfterFLM1 - 9694737806.410088) < 2);
  assert.ok(Math.abs(t26.NAfterFLM2 - 1947969802.7673252) < 2);
  assert.ok(Math.abs(t26.Lf - 0.31287602368755874) < 1e-12);
  assert.equal(assessment.lof, 0.29);
  assert.equal(assessment.warnings[0].code, 'AIV_T26_VALUES_ENTERED');
});

test('FLM1 comes from geometry whatever the profile FLM1 mode, and the worked-example line reference cannot drive Stage 9', () => {
  const profile = createAivAssumptionProfile({
    benchmark: {
      flm1Mode: 'RECALCULATED',
      workedExampleReliefLineLof: '1.55',
    },
  });
  const result = parsedBenchmark(profile);
  assert.equal(result.assessmentResults[0].t26Intermediates.FLM1, 1.2109758194311824);
  assert.equal(result.assessmentResults[0].lof, 0.29);
  assert.equal(result.lineCaseSummaries[0].lof, 0.29);
  assert.equal(result.lineCaseSummaries[0].aggregationBasis, AIV_LINE_AGGREGATION_RULE_ID);
  assert.equal(result.lineCaseSummaries[0].assessmentInventoryCompleteness, 'UNVERIFIED');
});

test('stepwise D.2.3 product-path validation preserves the 1.48 line reference as oracle-only evidence', () => {
  const receipt = runAivD23ProductPathValidation();
  assert.equal(receipt.schema, 'AivProductPathBenchmarkParityReceipt.v1');
  assert.equal(receipt.status, 'PASS');
  assert.deepEqual(receipt.counts, { checks: 31, passed: 31, failed: 0 });
  assert.equal(receipt.completeKernelStageCount, 10);
  assert.equal(receipt.resultContractsValidated, true);
  assert.equal(receipt.sourceAssessmentLineScopesValidated, true);
  assert.equal(receipt.resultSnapshot.reliefLineCandidateLof, 0.29);
  assert.equal(receipt.benchmarkReferences.workedExampleReliefLineLof, 1.48);
  assert.equal(receipt.assumptions.lineLofDerivedFromAssessmentResults, true);
  assert.equal(receipt.assumptions.workedExampleLineLofRuntimeInput, false);
  assert.equal(receipt.authorityTransitionApplied, false);
  assert.equal(receipt.screeningAuthority, 'NOT_AUTHORIZED');
});
