import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { parseEnergyInstituteEit } from '../converters/vibration/eit/parse.js';
import { parseEitSbcLengthMm } from '../tabs/vibration-integrity-sbc-screening-actions.js';
import {
  EI_AVIFF_SBC_T3_QUALIFIED_MASTER_IDS,
  SBC_T3_QUALIFIED_CURVES,
  buildEiAviffSbcT3QualifiedRegistry,
} from '../converters/vibration/masters/index.js';
import { calculateSbcScreening } from '../converters/vibration/sbc/calculate-sbc.js';
import { evaluateSbcMinimumSpanTable, evaluateSbcSpanCurve } from '../converters/vibration/sbc/t3-curves.js';
import { evaluateFlowchartT33 } from '../converters/vibration/sbc/t3-geometry.js';
import { resolveParentLocationScore } from '../converters/vibration/sbc/t3-location.js';
import { calculateSbcType1 } from '../converters/vibration/sbc/type1/calculate-type1.js';
import { calculateSbcType2 } from '../converters/vibration/sbc/type2/calculate-type2.js';
import { calculateSbcType3 } from '../converters/vibration/sbc/type3/calculate-type3.js';
import { calculateSbcType4 } from '../converters/vibration/sbc/type4/calculate-type4.js';

async function loadJson(rel) {
  return JSON.parse(await readFile(new URL(`../${rel}`, import.meta.url), 'utf8'));
}

test('qualified SBC master registry publishes T3-1..T3-3 tables and digitized T3-1..T3-4 curves', async () => {
  const registry = await buildEiAviffSbcT3QualifiedRegistry();
  assert.equal(registry.records.length, 6);
  for (const id of Object.values(EI_AVIFF_SBC_T3_QUALIFIED_MASTER_IDS)) {
    const rec = registry.records.find((r) => r.masterId === id);
    assert.equal(rec?.publicationState, 'ACTIVE');
    assert.equal(rec?.authorityClass, 'EI_METHOD_MASTER');
  }
  for (const fig of ['T3-1', 'T3-2', 'T3-3', 'T3-4']) {
    assert.equal(SBC_T3_QUALIFIED_CURVES[fig].diametersIn.length, 8);
  }
  const t34 = evaluateSbcSpanCurve('T3-4', 1.5, 1.4);
  assert.equal(t34.lof, 0.2);
  assert.match(t34.diagramBottomLabelNote, /0\.3/u);
});

test('all four EI Appendix D worked examples (D5, D6, D7, D8) pass exact intermediate & final parity', async () => {
  const bench = await loadJson('Benchmarks/VibrationSBC/sbc-ei-worked-examples-v1.json');
  const [d5, d6, d7, d8] = bench.cases;

  const r5 = calculateSbcType1(d5.input);
  assert.equal(r5.ok, true);
  assert.deepEqual(r5.geometry.scores, [0.9, 0.7, 0.5, 0.5, 0.7]);
  assert.ok(Math.abs(r5.lofGeom - d5.expected.lofGeom) < 1e-12);
  assert.equal(r5.lofLoc, d5.expected.lofLoc);
  assert.ok(Math.abs(r5.lof - d5.expected.lof) < 1e-12);
  assert.equal(r5.actions.band, d5.expected.actionBand);
  assert.equal(r5.actions.advisories.length, 1);

  const r6 = calculateSbcType2(d6.input);
  assert.equal(r6.ok, true);
  assert.ok(Math.abs(r6.lofGeomA - 0.7) < 1e-12);
  assert.ok(Math.abs(r6.lofGeomB - 0.7) < 1e-12);
  assert.ok(Math.abs(r6.lofLoc - 0.8) < 1e-12);
  assert.ok(Math.abs(r6.lof - 0.6958) < 1e-12);
  assert.equal(Number(r6.lof.toFixed(3)), 0.696);

  const r7 = calculateSbcType3(d7.input);
  assert.equal(r7.ok, true);
  assert.ok(Math.abs(r7.firstSpan.c - 0.68) < 1e-12);
  assert.equal(r7.firstSpan.d, 0.2);
  assert.equal(r7.firstSpan.e, 0.7);
  assert.equal(r7.firstSpan.modifier, 0.7);
  assert.equal(r7.subsequentSpans.f, 0.6);
  assert.equal(r7.subsequentSpans.g, 0.2);
  assert.equal(r7.subsequentSpans.modifier, 0.6);
  assert.equal(r7.lof, 0.7);

  const r8 = calculateSbcType4(d8.input);
  assert.equal(r8.ok, true);
  assert.ok(Math.abs(r8.lofGeomH - 0.62) < 1e-12);
  assert.ok(Math.abs(r8.lofGeomI - 0.62) < 1e-12);
  assert.equal(r8.lofGeomJ, 0.6);
  assert.equal(r8.lofGeomK, 0.2);
  assert.ok(Math.abs(r8.lofGeom - 0.62) < 1e-12);
  assert.ok(Math.abs(r8.lofLoc - 0.2) < 1e-12);
  assert.ok(Math.abs(r8.lof - 0.2) < 1e-12);
});

test('Veridian .eit Line 4 Stream 7 SBC payload reproduces EI D5 (0.66)', async () => {
  const eitRaw = JSON.stringify({
    options: { title: 'Energy Institute AVIFF - Worked Examples', version: 5, project: 3010 },
    lines: [{
      rid: '4', pnid: 'Figure D-1', lref: 'Stream 7', ldesc: 'Downstream of K402',
      pi: 2, si: 4, modules: 'fit,fip,sbc,mex', maxLof: '1.00', fit: '0.02', sbc: '0.66',
      sbc_data: JSON.stringify([{
        sref: 'Example D5', stag: 'Pressure tapping', ftype: 'weldolet', mlof: '1.00', msch: '80',
        mod: '0.66/1.00/0.66', len: '< 600mm', valves: '1 (Less than #900)', bdi: "1'' DN25",
        loc: 'mid span', lof: 0.6599999999999999,
      }]),
    }],
    pipes: [{ pi: 2, nb: "8''", sch: '120', od: '219.075', wt: '18.263', mat: 'Carbon Steel' }],
    streams: [{ si: 4, desc: 'Stream 7', phase: 'gas', mfr: '53482', t: '136.7', rho: '62', p: '88' }],
    mats: [],
  });
  const parsed = parseEnergyInstituteEit(eitRaw);
  const sbcModule = parsed.lines[0].modules.find((m) => m.code === 'sbc');
  assert.equal(Number(sbcModule.rawResult), 0.66);
  const row = sbcModule.parsedData[0];
  const calc = calculateSbcType1({
    scopeId: parsed.lines[0].lineId ?? parsed.lines[0].lref ?? 'Stream 7',
    fittingKey: 'WELDOLET',
    branchLengthMm: 500,
    valvePressureClass: 600,
    valveConfiguration: 'ONE_VALVE_OR_INTEGRAL_DBB',
    parentSchedule: row.msch,
    sbcMinDiameter: 'DN25',
    locationKey: 'MID_SPAN',
    mainLineStatus: 'QUALIFIED_ASSESSED',
    mainLineSourceContract: 'QUALIFIED_EI_MAIN_LINE_ASSESSMENT',
    mainLineSourceRef: `Veridian .eit ${row.sref}`,
    mainLineLof: Number(row.mlof),
  });
  assert.equal(calc.ok, true);
  assert.ok(Math.abs(calc.lof - row.lof) < 1e-12);
});

test('B2 independent analytical boundary checks pass without circular coupling', () => {
  const highClass1Valve = evaluateFlowchartT33({
    fittingKey: 'WELDOLET', branchLengthMm: 500, valvePressureClass: 900,
    valveConfiguration: 'ONE_VALVE_OR_INTEGRAL_DBB', parentSchedule: '80', sbcMinDiameterIn: 1,
  });
  const highClassFlange = evaluateFlowchartT33({
    fittingKey: 'WELDOLET', branchLengthMm: 500, valvePressureClass: 1500,
    valveConfiguration: 'FLANGE_ONLY', parentSchedule: '80', sbcMinDiameterIn: 1,
  });
  assert.equal(highClass1Valve.components.valve.score, 0.9);
  assert.equal(highClassFlange.components.valve.score, 0.5);

  const loc = resolveParentLocationScore({ locationKeys: ['VALVE', 'BEND', 'FIXED_SUPPORT'] });
  assert.equal(loc.governingKey, 'FIXED_SUPPORT');
  assert.equal(loc.score, 0.1);

  const t2Esc = calculateSbcType2({ hasIntermediateSupport: true });
  const t4Esc = calculateSbcType4({ hasIntermediateSupport: true });
  assert.equal(t2Esc.ok, false);
  assert.equal(t2Esc.errors[0].code, 'SBC_TYPE2_RECLASSIFY_TYPE3_INTERMEDIATE_SUPPORT');
  assert.equal(t4Esc.ok, false);
  assert.equal(t4Esc.errors[0].code, 'SBC_TYPE4_RECLASSIFY_TYPE3_INTERMEDIATE_SUPPORT');

  for (const sbcType of ['TYPE_1', 'TYPE_2', 'TYPE_3', 'TYPE_4']) {
    const blocked = calculateSbcScreening({
      sbcType, fittingKey: 'WELDOLET', branchLengthMm: 500, legALengthMm: 900, legBLengthMm: 1300,
      legHLengthMm: 1800, legILengthMm: 1200, firstSpanHasUnsupportedMass: false,
      firstSpanLengthMm: 900, noSubsequentMassSpans: true, subsequentNoMassSpanMm: 1400,
      valvePressureClass: 600, valveConfiguration: 'ONE_VALVE_OR_INTEGRAL_DBB',
      parentSchedule: '80', sbcMinDiameterIn: 1.5, locationKey: 'MID_SPAN',
      mainLineSourceContract: 'FIT_LOF_ONLY', mainLineSourceRef: 'FIT', mainLineLof: 0.5,
    });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.errors[0].code, 'SBC_FIT_ONLY_MAIN_LINE_REJECTED');
  }

  const noType = calculateSbcScreening({ fittingKey: 'WELDOLET' });
  assert.equal(noType.ok, false);
  assert.equal(noType.errors[0].code, 'SBC_EXPLICIT_TYPE_REQUIRED');

  const t4Asym = calculateSbcType4({
    fittingKey: 'SHORT_CONTOURED_BODY',
    endI: { fittingKey: 'WELDOLET' },
    legHLengthMm: 1800, legILengthMm: 1200,
    valvePressureClass: 600, valveConfiguration: 'ONE_VALVE_OR_INTEGRAL_DBB',
    parentSchedule: '160', sbcMinDiameter: { value: 2, unit: 'in' },
    locationKey: 'FIXED_SUPPORT',
    mainLineStatus: 'QUALIFIED_ASSESSED',
    mainLineSourceContract: 'QUALIFIED_EI_MAIN_LINE_ASSESSMENT',
    mainLineSourceRef: 'ML',
    mainLineLof: 0.3,
  });
  assert.equal(t4Asym.ok, true);
  assert.equal(t4Asym.effectiveFsf, 0.7);

  const t3NoMassFirst = calculateSbcType3({
    fittingKey: 'WELDOLET',
    firstSpanHasUnsupportedMass: false,
    firstSpanLength: { value: 1.8, unit: 'm' },
    subsequentMassSpan: { value: 2.3, unit: 'm' },
    subsequentNoMassSpan: { value: 1.4, unit: 'm' },
    valvePressureClass: 600, valveConfiguration: 'ONE_VALVE_OR_INTEGRAL_DBB',
    parentSchedule: '80', sbcMinDiameter: 'DN40',
    locationKey: 'MID_SPAN',
    mainLineStatus: 'UNKNOWN_OR_STANDALONE_CONSERVATIVE',
  });
  assert.equal(t3NoMassFirst.ok, true);
  assert.equal(t3NoMassFirst.firstSpan.c, 0);
  assert.equal(t3NoMassFirst.firstSpan.curveD.figureId, 'T3-2');
  assert.equal(evaluateSbcMinimumSpanTable('TABLE_T3_3', 2, 1.9).lof, 0.7);

  assert.equal(parseEitSbcLengthMm('< 600mm'), '500');
  assert.equal(parseEitSbcLengthMm('<= 600 mm'), '500');
  assert.equal(parseEitSbcLengthMm('>600 mm'), '700');
  assert.equal(parseEitSbcLengthMm('>= 600 mm'), '700');
  assert.equal(parseEitSbcLengthMm('1600 mm'), '1600');
});
