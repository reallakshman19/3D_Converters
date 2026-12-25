// EI AVIFF D.2.3 AIV worked example, run live through the AIV network calculation in the browser, and its
// EngineeringValidationReport. R10.6 registers it with the one-click validation panel; the records script
// and the D.2.3 product-path script use the same functions (moved here from scripts/ so the page can run them).
import { parseAivAssessmentCsv } from '../converters/vibration/aiv/assessment-csv.js';
import { AIV_DEFAULT_ASSUMPTION_PROFILE } from '../converters/vibration/aiv/aiv-assumption-profile.js';
import { calculateAiv } from '../converters/vibration/aiv/aiv-calculator.js';
import { AIV_LINE_AGGREGATION_RULE_ID } from '../converters/vibration/aiv/aiv-line-aggregation.js';
import { parseAivSourceCsv } from '../converters/vibration/aiv/source-csv.js';
import { parseAivSourceAssessmentCsv } from '../converters/vibration/aiv/source-assessment-csv.js';
import { registerValidationReportBuilder } from '../converters/engineering-calculations/validation/index.js';
import { serializeAivInputTable } from './vibration-aiv-input-model.js';
import { buildLoadedAivD23Benchmark } from './vibration-aiv-benchmarks.js';

export const AIV_D23_PRODUCT_PATH_RECEIPT_SCHEMA = 'AivProductPathBenchmarkParityReceipt.v1';

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}

function numericCheck(id, label, expected, actual, tolerance, scope) {
  const delta = Math.abs(actual - expected);
  return { id, label, scope, expected, actual, delta, tolerance, status: delta <= tolerance ? 'PASS' : 'FAIL' };
}

function exactCheck(id, label, expected, actual, scope) {
  return { id, label, scope, expected, actual, delta: expected === actual ? 0 : null, tolerance: 0, status: expected === actual ? 'PASS' : 'FAIL' };
}

// EI D.2.3's printed A, S, B and FLM1, entered on the weldolet for the printed-chain checks (06 to 18), so that
// the N, FLM and Lf arithmetic is checked against EI's own printed numbers. The geometry run enters nothing.
export const AIV_D23_PRINTED_T26_VALUES = Object.freeze({
  A: 0.93989, S: 68.229, B: 152.207, FLM1: 1.2133,
  source: 'EI AVIFF Guidelines 2nd ed., worked example D.2.3, page 185 (printed values)',
});

function d23Assessments(loaded, entered) {
  const rows = parseAivAssessmentCsv(serializeAivInputTable(loaded.tables.assessments));
  return entered ? rows.map((row) => ({ ...row, t26EnteredValues: entered })) : rows;
}

// Same call as scripts/aiv-auto-product-path.mjs: the calculator in benchmark mode.
function runD23Network(loaded, entered = null) {
  const result = calculateAiv({
    sources: parseAivSourceCsv(serializeAivInputTable(loaded.tables.sources)),
    assessments: d23Assessments(loaded, entered),
    relationships: parseAivSourceAssessmentCsv(serializeAivInputTable(loaded.tables.relationships)),
    exchange: loaded.topology,
    assumptionProfile: AIV_DEFAULT_ASSUMPTION_PROFILE,
    qualificationMode: 'benchmark',
  });
  const relief = result.sourceResults.find((item) => item.sourceCanonicalId === 'AIV-D23-RELIEF-SOURCE');
  const recycle = result.sourceResults.find((item) => item.sourceCanonicalId === 'AIV-D23-RECYCLE-SOURCE');
  const assessment = result.assessmentResults.find((item) => item.assessmentCanonicalId === 'AIV-D23-WELDOLET-01');
  const line = result.lineCaseSummaries.find((item) => item.line === 'D2.3 Relief line');
  const workedExampleLineReference = Number(AIV_DEFAULT_ASSUMPTION_PROFILE.benchmark.workedExampleReliefLineLof);
  return { result, relief, recycle, assessment, line, workedExampleLineReference, t26: assessment.t26Intermediates, point: assessment.sourceContributionsAtPoint[0] };
}

function sourceAndPointChecks({ relief, recycle, assessment, point }) {
  return [
    numericCheck('01', 'Relief raw source PWL', 164.7, relief.rawSourcePwlDb, 0.05, 'SOURCE'),
    numericCheck('02', 'Recycle raw source PWL', 159.4, recycle.rawSourcePwlDb, 0.05, 'SOURCE'),
    numericCheck('03', 'Recycle effective PWL after 30 dB trim', 129.36, recycle.effectiveSourcePwlDb, 0.05, 'SOURCE'),
    numericCheck('04', 'Relief attenuation to first discontinuity', 0.312, point.attenuationDb, 0.001, 'ASSESSMENT'),
    numericCheck('05', 'Relief first-discontinuity point PWL', 164.4, assessment.combinedPointPwlDb, 0.05, 'ASSESSMENT'),
  ];
}

function t26Checks({ assessment, t26 }) {
  return [
    numericCheck('06', 'Printed A, entered', 0.93989, t26.A, 1e-9, 'ASSESSMENT'),
    numericCheck('07', 'Printed S, entered', 68.229, t26.S, 1e-9, 'ASSESSMENT'),
    numericCheck('08', 'Printed B, entered', 152.207, t26.B, 1e-9, 'ASSESSMENT'),
    numericCheck('09', 'Errata log10(N)', 9.9026, t26.log10N, 0.0001, 'ASSESSMENT'),
    numericCheck('10', 'Fatigue cycles N', 7.99e9, t26.N, 1e7, 'ASSESSMENT'),
    numericCheck('11', 'Dext/dext ratio', 2.791, t26.diameterRatio, 0.001, 'ASSESSMENT'),
    numericCheck('12', 'Printed FLM1, entered', 1.2133, t26.FLM1, 1e-9, 'ASSESSMENT'),
    numericCheck('13', 'Displayed-input FLM1 arithmetic variance', 1.2133, t26.calculatedFLM1FromGeometry, t26.FLM1ToleranceAbs, 'ASSESSMENT'),
    numericCheck('14', 'FLM2', 0.2009, t26.FLM2, 0.0001, 'ASSESSMENT'),
    numericCheck('15', 'N after FLM1', 9.70e9, t26.NAfterFLM1, 1e7, 'ASSESSMENT'),
    numericCheck('16', 'N after FLM2', 1.95e9, t26.NAfterFLM2, 5e6, 'ASSESSMENT'),
    numericCheck('17', 'Loss factor Lf', 0.31, t26.Lf, 0.01, 'ASSESSMENT'),
    numericCheck('18', 'First-discontinuity LOF', 0.29, assessment.lof, 0.01, 'ASSESSMENT'),
  ];
}

// The same weldolet worked out from its geometry and sound power, with nothing entered. EI prints the point
// sound power to 0.1 dB (164.4), so B can be checked to a x 0.05 dB; A and S to half their last printed digit.
function geometryChecks({ assessment, t26 }) {
  return [
    numericCheck('26', 'A from Dext/T', 0.93989, t26.A, 5e-6, 'ASSESSMENT'),
    numericCheck('27', 'S from Dext/T', 68.229, t26.S, 5e-4, 'ASSESSMENT'),
    numericCheck('28', 'B from Dext/T and the point sound power', 152.207, t26.B, 0.05 * t26.A, 'ASSESSMENT'),
    numericCheck('29', 'FLM1 from Dext/dext', 1.2133, t26.FLM1, t26.FLM1ToleranceAbs, 'ASSESSMENT'),
    numericCheck('30', 'Loss factor Lf from geometry', 0.31, t26.Lf, 0.01, 'ASSESSMENT'),
    numericCheck('31', 'First-discontinuity LOF from geometry', 0.29, assessment.lof, 0.01, 'ASSESSMENT'),
  ];
}

function lineAndMethodChecks({ result, line, workedExampleLineReference }) {
  return [
    exactCheck('19', 'Line result scope remains separate from assessment result scope', true, line.valuesAreNotInterchangeable, 'LINE_CASE_SUMMARY'),
    numericCheck('20', 'Derived line candidate from available discontinuity inventory', 0.29, line.lof, 1e-12, 'LINE_CASE_SUMMARY'),
    exactCheck('21', 'Line reduction uses EI T2.7 greatest-discontinuity rule', AIV_LINE_AGGREGATION_RULE_ID, line.aggregationBasis, 'LINE_CASE_SUMMARY'),
    exactCheck('22', 'Derived line candidate remains non-authoritative for screening', false, line.authoritativeForScreening, 'LINE_CASE_SUMMARY'),
    numericCheck('23', 'Frozen full worked-example relief-line reference remains 1.48', 1.48, workedExampleLineReference, 1e-12, 'BENCHMARK_REFERENCE'),
    exactCheck('24', 'All 10 stages executed', 10, result.implementedStageCount, 'METHOD'),
    exactCheck('25', 'No universal operating classification emitted', false, result.universalClassificationProduced, 'METHOD'),
  ];
}

function resultSnapshot({ relief, recycle, assessment, line, point, t26 }) {
  return {
    reliefRawSourcePwlDb: relief.rawSourcePwlDb,
    recycleRawSourcePwlDb: recycle.rawSourcePwlDb,
    recycleEffectiveSourcePwlDb: recycle.effectiveSourcePwlDb,
    attenuationDb: point.attenuationDb,
    firstDiscontinuityPointPwlDb: assessment.combinedPointPwlDb,
    t26,
    firstDiscontinuityLof: assessment.lof,
    reliefLineCandidateLof: line.lof,
    reliefLineCandidateAuthority: line.authoritativeForScreening,
    assessmentInventoryCompleteness: line.assessmentInventoryCompleteness,
  };
}

function receiptOf(loaded, run, checks, failed, geometry) {
  return deepFreeze({
    schema: AIV_D23_PRODUCT_PATH_RECEIPT_SCHEMA,
    methodId: 'VIB.AIV.ACOUSTIC',
    benchmarkId: loaded.benchmark.id,
    releaseTarget: 'BENCHMARK_ONLY',
    status: failed.length ? 'FAIL' : 'PASS',
    completeKernelStageCount: run.result.implementedStageCount,
    resultContractsValidated: run.result.sourceResults.every((item) => item.schema === 'AivSourceResult.v1')
      && run.result.assessmentResults.every((item) => item.schema === 'AivAssessmentResult.v1')
      && run.result.lineCaseSummaries.every((item) => item.schema === 'AivLineCaseSummary.v1'),
    sourceAssessmentLineScopesValidated: run.assessment.resultScope === 'ASSESSMENT'
      && run.line.resultScope === 'LINE_CASE_SUMMARY'
      && run.line.aggregationBasis === AIV_LINE_AGGREGATION_RULE_ID
      && run.line.authoritativeForScreening === false,
    counts: { checks: checks.length, passed: checks.length - failed.length, failed: failed.length },
    checks,
    resultSnapshot: resultSnapshot(geometry),
    printedChainSnapshot: resultSnapshot(run),
    benchmarkReferences: {
      workedExampleReliefLineLof: run.workedExampleLineReference,
      role: 'BENCHMARK_ORACLE_ONLY',
    },
    assumptions: {
      profileSchema: AIV_DEFAULT_ASSUMPTION_PROFILE.schema,
      printedT26ValuesEnteredForChecks: ['A', 'S', 'B', 'FLM1'],
      geometryRunChecks: ['26', '27', '28', '29', '30', '31'],
      lineLofDerivedFromAssessmentResults: true,
      workedExampleLineLofRuntimeInput: false,
      humanEvidenceRequired: false,
    },
    authorityTransitionApplied: false,
    calculationState: 'IMPLEMENTED',
    qualificationState: 'QUALIFIED_REDUCTION_RULE',
    screeningAuthority: 'NOT_AUTHORIZED',
    screeningAuthorityBlocker: 'AIV_WELDED_DISCONTINUITY_INVENTORY_COMPLETENESS_UNPROVEN',
    designAuthority: false,
  });
}

export function runAivD23ProductPathValidation() {
  const loaded = buildLoadedAivD23Benchmark();
  const run = runD23Network(loaded, AIV_D23_PRINTED_T26_VALUES);
  const geometry = runD23Network(loaded);
  const checks = [...sourceAndPointChecks(run), ...t26Checks(run), ...lineAndMethodChecks(geometry), ...geometryChecks(geometry)];
  const failed = checks.filter((item) => item.status === 'FAIL');
  return receiptOf(loaded, run, checks, failed, geometry);
}

const UNITS = Object.freeze({ '01': 'dB', '02': 'dB', '03': 'dB', '04': 'dB', '05': 'dB', '10': 'cycles', '15': 'cycles', '16': 'cycles' });
const CASES = Object.freeze([
  { id: 'D23_SOURCES', label: 'D.2.3 sources: relief valve and recycle valve sound power', ids: ['01', '02', '03'], table: 'sources' },
  { id: 'D23_WELDOLET_01', label: 'D.2.3 first discontinuity: weldolet on the relief line', ids: ['04', '05', '06', '07', '08', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18'], table: 'assessments' },
  { id: 'D23_WELDOLET_01_GEOMETRY', label: 'D.2.3 first discontinuity worked out from the line geometry', ids: ['26', '27', '28', '29', '30', '31'], table: 'assessments' },
  { id: 'D23_RELIEF_LINE', label: 'D.2.3 relief line result from the discontinuities entered', ids: ['20'], table: 'relationships' },
]);

function rowOf(check) {
  const band = Math.max(1, Math.abs(check.expected));
  const relative = Math.abs(check.expected) >= 1;
  return {
    label: check.label, unit: UNITS[check.id] ?? '', expected: check.expected, computed: check.actual, note: '',
    tolerance: check.tolerance / band,
    deviation: relative ? (check.actual - check.expected) / Math.abs(check.expected) : check.actual - check.expected,
    deviationKind: relative ? 'RELATIVE' : 'ABSOLUTE',
    pass: check.status === 'PASS',
  };
}

// One row per field, with its unit column folded in ("Mass Flow" + "Mass Flow Unit" -> 53482 kg/h).
function nativeInputs(table) {
  const row = table.rows[0];
  const value = (name) => row[table.header.indexOf(name)] ?? '';
  return table.header
    .filter((key) => !/ Unit$|Revision|Record ID|Reviewer|^Status$|^Source$/u.test(key) && value(key) !== '')
    .map((key) => {
      const unit = value(`${key} Unit`);
      return { key, nativeValue: value(key), nativeUnit: unit, canonicalValue: value(key), canonicalUnit: unit };
    });
}

// Step names only; the method text is in the calc basis, so no formula is restated here.
function analysisSteps(snapshot) {
  const t = snapshot.t26;
  const v = (value) => String(Number(Number(value).toPrecision(7)));
  const s = (label, formula, value, unit = '') => ({ label, formula, value, unit });
  return [
    s('Source PWL relief / recycle (after trim)', 'EI T2.6 source sound power', `${v(snapshot.reliefRawSourcePwlDb)} / ${v(snapshot.recycleEffectiveSourcePwlDb)}`, 'dB'),
    s('Attenuation to the weldolet / point PWL', 'EI T2.6 attenuation over the 0.8 m run', `${v(snapshot.attenuationDb)} / ${v(snapshot.firstDiscontinuityPointPwlDb)}`, 'dB'),
    s('A / S / B', 'EI Flowchart T2-6 from Dext/T and the point sound power', `${v(t.A)} / ${v(t.S)} / ${v(t.B)}`),
    s('Fatigue cycles N (log10 N)', 'EI T2.6 with the published errata', `${v(t.N)} (${v(t.log10N)})`, 'cycles'),
    s('Fitting modifiers FLM1 / FLM2', 'EI T2.6 fitting factors', `${v(t.FLM1)} / ${v(t.FLM2)}`),
    s('Loss factor Lf / LOF', 'EI T2.6', `${v(t.Lf)} / ${v(snapshot.firstDiscontinuityLof)}`),
  ];
}

function d23Cases(receipt, loaded) {
  const byId = new Map(receipt.checks.map((check) => [check.id, check]));
  const cases = CASES.map((spec) => {
    const rows = spec.ids.map((id) => rowOf(byId.get(id)));
    const table = loaded.tables[spec.table];
    return {
      id: spec.id, label: spec.label, basis: 'PUBLISHED', sourceId: 'ei-d23', note: 'Run live through the AIV network calculation with the D.2.3 tables.',
      status: rows.every((row) => row.pass) ? 'PASS' : 'FAIL', rows, error: null,
      nativeInputs: nativeInputs(table), workbookRaw: null, analysisSteps: analysisSteps(receipt.resultSnapshot), loadable: false,
      request: { inputs: { [spec.table]: serializeAivInputTable(table) }, inputUnits: {} },
    };
  });
  return cases;
}

export async function buildAivD23ValidationReport() {
  const receipt = runAivD23ProductPathValidation();
  const cases = d23Cases(receipt, buildLoadedAivD23Benchmark());
  const rows = cases.flatMap((item) => item.rows);
  const passed = cases.filter((item) => item.status === 'PASS').length;
  return {
    reportVersion: 'EngineeringValidationReport.v1', calculationId: 'VIB.AIV.ACOUSTIC',
    title: 'Acoustic-induced vibration (EI AVIFF T2.6), worked example D.2.3',
    summaryText: 'Source sound power, attenuation, fatigue cycles, fitting modifiers and LOF for the EI D.2.3 relief and recycle example, run through the AIV network calculation.',
    sources: [{ id: 'ei-d23', label: 'EI AVIFF Guidelines 2nd edition, Appendix D.2.3 (High frequency acoustic excitation)', detail: 'Owner-supplied EI worked examples, reallakshman19/Common at 1b31aeb9.', url: 'https://github.com/reallakshman19/Common/tree/1b31aeb9c63bd075465ad696bb8c19cba471cfb6' }],
    scope: {
      covered: ['Relief and recycle source PWL with a 30 dB low-noise trim', 'Attenuation to the first discontinuity and point PWL', 'Fatigue cycles, FLM1, FLM2, loss factor and LOF at the weldolet', 'Line result as the greatest discontinuity entered'],
      outOfScope: ['The full relief line LOF of 1.48 in D.2.3 needs every discontinuity on the line; only the first is entered, so the line result here is 0.29 and stays non-authoritative', 'Veridian .eit AIV values (0.29, 0.29, 1.48) are imported as legacy review evidence, not compared here', 'Screening authority for AIV (blocked until the discontinuity inventory is complete)'],
    },
    toleranceNote: 'Absolute bands from the published rounding: 0.05 dB for sound power, 0.001 dB attenuation, 0.0001 on log10 N and FLM2, 0.01 on Lf and LOF.',
    fixtures: [], status: passed === cases.length ? 'PASS' : 'FAIL',
    summary: { cases: cases.length, passedCases: passed, failedCases: cases.length - passed, checks: rows.length, passedChecks: rows.filter((row) => row.pass).length },
    cases,
  };
}


registerValidationReportBuilder('VIB.AIV.ACOUSTIC', buildAivD23ValidationReport);
