import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import {
  SBC_T3_BETWEEN_MAIN_LINES_LIMITS,
  SBC_T3_FIRST_SPAN_LIMITS,
  SBC_T3_FITTING_SPAN_FACTORS,
  SBC_T3_QUALIFIED_CURVES,
} from '../converters/vibration/masters/ei-aviff-sbc-t3-qualified.js';
import { evaluateSbcSpanCurve } from '../converters/vibration/sbc/t3-curves.js';
import { evaluateFlowchartT39 } from '../converters/vibration/sbc/t3-location.js';
import { calculateSbcType1 } from '../converters/vibration/sbc/type1/calculate-type1.js';
import { VIBRATION_SBC_ENGINEERING_CALCULATION_DEFINITION as SBC } from '../converters/engineering-calculations/adapters/vibration-sbc.js';
import { calculateEngineering } from '../converters/engineering-calculations/index.js';
import { buildValidationReport } from '../converters/engineering-calculations/validation/index.js';

// Values typed here were read off EI AVIFF 2nd edition T3 pages (printed 74 to 84), not from the code.
const fixture = async (name) => JSON.parse(await readFile(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
const SCREENING = { qualificationMode: 'screening' };

test('Tables T3-1 to T3-3 hold the EI values', () => {
  const fsf = Object.fromEntries(SBC_T3_FITTING_SPAN_FACTORS.map((row) => [row.fittingKey, row.fittingSpanFactor]));
  assert.deepEqual([fsf.SHORT_CONTOURED_BODY, fsf.WELDOLET, fsf.SOCKOLET, fsf.SET_ON], [1.0, 0.7, 0.65, 0.55]);
  assert.deepEqual(SBC_T3_FIRST_SPAN_LIMITS.map((row) => row.minimumAllowableFirstSpanM), [0.7, 0.8, 0.8, 0.9, 1.1, 1.2, 1.3, 1.4]);
  assert.deepEqual(SBC_T3_BETWEEN_MAIN_LINES_LIMITS.map((row) => row.minimumSpanBetweenMainLinesM), [1.0, 1.1, 1.1, 1.3, 1.6, 1.7, 1.8, 2.0]);
});

test('Figures T3-1 to T3-4 curve points and lowest-zone labels match the EI pages', () => {
  assert.deepEqual(SBC_T3_QUALIFIED_CURVES['T3-1'].topLof06M, [1.9, 2.4, 2.9, 3.2, 3.5, 3.7, 4.0, 4.4]);
  assert.deepEqual(SBC_T3_QUALIFIED_CURVES['T3-2'].botLof02M, [1.8, 2.0, 2.2, 2.5, 2.8, 3.2, 3.4, 3.9]);
  assert.deepEqual(SBC_T3_QUALIFIED_CURVES['T3-3'].midLof04M, [1.1, 1.3, 1.6, 1.7, 1.9, 2.0, 2.2, 2.4]);
  assert.deepEqual(SBC_T3_QUALIFIED_CURVES['T3-4'].botLof02M, [1.4, 1.6, 1.8, 2.0, 2.3, 2.5, 2.7, 3.0]);
  for (const id of ['T3-1', 'T3-2', 'T3-3']) assert.equal(SBC_T3_QUALIFIED_CURVES[id].bottomRegionLof, 0.2);
  assert.equal(SBC_T3_QUALIFIED_CURVES['T3-4'].bottomRegionLof, 0.3);
  const lowest = evaluateSbcSpanCurve('T3-4', 1.5, 1.4);
  assert.equal(lowest.lof, 0.3);
  assert.match(lowest.sourceNote, /D\.7/u);
});

test('Flowchart T3-3 length bands follow EI C.1.1 ("up to" is inclusive)', () => {
  const base = {
    fittingKey: 'WELDOLET', valvePressureClass: 600, valveConfiguration: 'ONE_VALVE_OR_INTEGRAL_DBB', parentSchedule: '40',
    sbcMinDiameterIn: 1, mainLineStatus: 'UNKNOWN_OR_STANDALONE_CONSERVATIVE',
  };
  const lengthScore = (mm) => calculateSbcType1({ ...base, branchLengthMm: mm }).geometry.components.branchLength.score;
  assert.deepEqual([200, 201, 400, 401, 600, 601].map(lengthScore), [0.1, 0.3, 0.3, 0.7, 0.7, 0.9]);
});

test('Flowchart T3-9: unknown or high main line and Type 3 take LOFLOC 1; fixed support overrides', () => {
  const known = { mainLineStatus: 'QUALIFIED_ASSESSED', mainLineSourceContract: 'QUALIFIED_EI_MAIN_LINE_ASSESSMENT', mainLineSourceRef: 't', parentSchedule: '40' };
  assert.equal(evaluateFlowchartT39({ mainLineStatus: 'UNKNOWN_OR_STANDALONE_CONSERVATIVE' }).lofLoc, 1);
  assert.equal(evaluateFlowchartT39({ ...known, mainLineLof: 1.2, locationKey: 'MID_SPAN' }).lofLoc, 1);
  assert.equal(evaluateFlowchartT39({ ...known, mainLineLof: 0.5, locationKey: 'MID_SPAN', hasSubsequentSpan: true }).lofLoc, 1);
  assert.equal(evaluateFlowchartT39({ ...known, mainLineLof: 0.5, locationKeys: ['VALVE', 'FIXED_SUPPORT'] }).lofLoc, (0.1 + 0.7) / 2);
  assert.equal(evaluateFlowchartT39({ ...known, mainLineLof: 0.5, locationKeys: ['MID_SPAN', 'BEND'] }).lofLoc, (0.9 + 0.7) / 2);
});

test('blank inputs are refused per type, never filled', () => {
  const missing = (input) => SBC.validateInput(input).errors.map((item) => item.field).sort();
  assert.deepEqual(missing({ sbcType: 'TYPE_2', mainLineStatus: 'UNKNOWN_OR_STANDALONE_CONSERVATIVE' }),
    ['fittingKey', 'legALengthMm', 'legBLengthMm', 'parentSchedule', 'sbcMinDiameterIn', 'valveConfiguration', 'valvePressureClass']);
  assert.ok(missing({ sbcType: 'TYPE_1', mainLineStatus: 'QUALIFIED_ASSESSED', mainLineLof: 0.5 }).includes('locationKey'));
  assert.ok(missing({ sbcType: 'TYPE_1', mainLineStatus: 'QUALIFIED_ASSESSED', mainLineLof: 0.5 }).includes('mainLineSourceRef'));
  assert.ok(missing({ sbcType: 'TYPE_4', mainLineStatus: 'QUALIFIED_ASSESSED', mainLineLof: 0.5 }).includes('endIMainLineLof'));
  assert.equal(SBC.inputs.some((field) => Object.hasOwn(field, 'default') || Object.hasOwn(field, 'defaultValue')), false);
});

test('Type 3 with every later span declared absent is refused', async () => {
  const bench = await fixture('sbc-t3-benchmark-cases.json');
  const d7 = bench.published.find((item) => item.id === 'EI_D7_TYPE3').inputs;
  const { subsequentMassSpanMm: _m, subsequentNoMassSpanMm: _n, ...rest } = d7;
  const result = await calculateEngineering({ calculationId: 'VIB.SBC.SMALL_BORE', inputs: { ...rest, noSubsequentMassSpans: true, noSubsequentNoMassSpans: true }, options: SCREENING });
  assert.equal(result.ok, false);
});

test('the SBC suite passes every case through the central engine', async () => {
  const report = await buildValidationReport('VIB.SBC.SMALL_BORE', {
    loadFixture: fixture,
    calculate: calculateEngineering,
  });
  const failed = report.cases.filter((item) => item.status !== 'PASS').map((item) => item.id);
  assert.deepEqual(failed, []);
  assert.equal(report.cases.length, 11);
  assert.deepEqual([...new Set(report.cases.map((item) => item.basis))].sort(), ['HAND', 'ORACLE', 'PUBLISHED', 'REFUSAL']);
});
