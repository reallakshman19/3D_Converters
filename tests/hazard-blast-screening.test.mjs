import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  calculateEngineering,
  getEngineeringCalculationDefinition,
} from '../converters/engineering-calculations/index.js';
import { PENDING_ENGINEERING_CALCULATION_DEFINITIONS } from '../converters/engineering-calculations/pending-definitions.js';
import {
  BLAST_REGIMES,
  calculateBlastScreening,
  calculateBlastZone,
  computeTriangularPulseDlfEnvelope,
  computeTriangularSpecificImpulseKpaS,
  getBlastSampleDataset,
  interpolateDnvTable31DragBar,
  listBlastSampleDatasets,
} from '../converters/hazard/blast/index.js';

const ROOT = new URL('../', import.meta.url);
const BENCHMARK = JSON.parse(fs.readFileSync(new URL('../Benchmarks/HazardBlast/fpf1-hc009-blast-benchmarks-v1.json', import.meta.url), 'utf8'));

test('blast engine modules stay under 300 lines, use named exports, and match docs mirrors', () => {
  for (const rel of [
    'converters/hazard/blast/table-d101.js',
    'converters/hazard/blast/sample-sources.js',
    'converters/hazard/blast/calculate.js',
    'converters/hazard/blast/index.js',
    'converters/engineering-calculations/adapters/hazard-blast.js',
    'tabs/hazard-blast-view.js',
    'tabs/hazard-blast-workspace.js',
  ]) {
    const src = fs.readFileSync(new URL(rel, ROOT), 'utf8');
    const doc = fs.readFileSync(new URL(`docs/${rel}`, ROOT), 'utf8');
    assert.equal(src, doc, `${rel} out of sync with docs/${rel}`);
    assert(src.split(/\r?\n/u).length < 300, `${rel} exceeds 300 lines`);
    assert.equal(/\bexport\s+default\b/u.test(src), false, `${rel} uses forbidden default export`);
  }
});

test('HAZARD.BLAST.SCREENING adapter is promoted out of pending and enforces custody + qualification modes', () => {
  assert.equal(PENDING_ENGINEERING_CALCULATION_DEFINITIONS.some((d) => d.id === 'HAZARD.BLAST.SCREENING'), false);
  const def = getEngineeringCalculationDefinition('HAZARD.BLAST.SCREENING');
  assert.equal(def.authority.qualificationState, 'SCREENING');
  assert.equal(def.ui.productSurface, 'HAZARD_BLAST_WORKSPACE');

  const strictRun = calculateEngineering({
    calculationId: 'HAZARD.BLAST.SCREENING',
    inputs: { sampleDatasetId: 'SAMPLE_FPF1_HC009_BENCHMARK' },
    options: { qualificationMode: 'strict' },
  });
  assert.equal(strictRun.ok, false);
  assert.equal(strictRun.errors[0].code, 'ENGINEERING_METHOD_NOT_QUALIFIED');

  const missingRun = calculateEngineering({
    calculationId: 'HAZARD.BLAST.SCREENING',
    inputs: { fdlf: 1.25 },
    options: { qualificationMode: 'screening' },
  });
  assert.equal(missingRun.ok, false);

  const fpf1Run = calculateEngineering({
    calculationId: 'HAZARD.BLAST.SCREENING',
    inputs: { sampleDatasetId: 'SAMPLE_FPF1_HC009_BENCHMARK', pipeOutsideDiameterMm: 323.9 },
    options: { qualificationMode: 'screening' },
  });
  assert.equal(fpf1Run.ok, true);
  assert.equal(fpf1Run.assessment.projectTruth, false);
  assert.equal(fpf1Run.qualification.data, 'BENCHMARK_ONLY');
  assert.equal(fpf1Run.qualification.designAuthority, false);
  assert.equal(fpf1Run.outputs.dataQualification, 'BENCHMARK_OR_SAMPLE_ONLY');
  assert.equal(fpf1Run.outputs.governingZoneId, 'Z-05');
  assert(Math.abs(fpf1Run.outputs.equivalentWindPressureKnM2 - 27.5) < 1e-11);
  assert(Math.abs(fpf1Run.outputs.windShapeFactorCw - 2.75) < 1e-11);

  const projectRun = calculateEngineering({
    calculationId: 'HAZARD.BLAST.SCREENING',
    inputs: { zoneId: 'PROJ-1', overpressureBar: 0.16, dragBar: 0.04, pipeOutsideDiameterMm: 323.9 },
    options: { qualificationMode: 'screening' },
  });
  assert.equal(projectRun.ok, true);
  assert.equal(projectRun.assessment.projectTruth, true);
  assert.equal(projectRun.outputs.dataQualification, 'PROJECT_SUPPLIED_DATA');
  assert.equal(projectRun.qualification.data, 'SCREENING');
  assert(Math.abs(projectRun.outputs.equivalentWindPressureKnM2 - 25) < 1e-12);
});

test('DNV-RP-D101 Table 3-1 sorted piecewise interpolation reproduces all 21 points and fails closed above 4 bar', () => {
  for (const pt of BENCHMARK.dnvTable31) {
    const res = interpolateDnvTable31DragBar(pt.overpressureBar);
    assert.equal(res.ok, true);
    assert(Math.abs(res.dynamicDragBar - pt.dynamicDragBar) < 1e-12, `PO=${pt.overpressureBar}`);
  }
  assert(Math.abs(interpolateDnvTable31DragBar(0.37).dynamicDragBar - 0.0455) < 1e-12);
  assert(Math.abs(interpolateDnvTable31DragBar(0.71).dynamicDragBar - 0.1275) < 1e-12);
  assert(Math.abs(interpolateDnvTable31DragBar(2.9).dynamicDragBar - 1.20) < 1e-12);
  assert.equal(interpolateDnvTable31DragBar(4.01).code, 'BLAST_OVERPRESSURE_OUT_OF_D101_RANGE');
  assert.equal(interpolateDnvTable31DragBar(-0.1).code, 'BLAST_INVALID_OVERPRESSURE');
});

test('FPF1-HC-009 Peak and Average sheets match 15 zones x 2 criticality tiers to 1e-12', () => {
  assert.deepEqual(BLAST_REGIMES, ['DRAG_ONLY', 'OVERPRESSURE_AND_DRAG_CRIT2']);
  for (const sheetName of ['Blast (Peak)', 'Blast (Average)']) {
    const rows = BENCHMARK.sheets[sheetName];
    assert.equal(rows.length, 15);
    const crit1Res = calculateBlastScreening({
      regime: 'DRAG_ONLY',
      zones: rows.map((r) => ({ zoneId: r.zoneId, dragBar: r.colF_bar })),
    });
    const crit2Res = calculateBlastScreening({
      regime: 'DRAG_ONLY',
      criticality: 2,
      zones: rows.map((r) => ({ zoneId: r.zoneId, crit1DragBar: r.colF_bar })),
    });
    assert.equal(crit1Res.ok, true);
    assert.equal(crit2Res.ok, true);
    rows.forEach((row, idx) => {
      assert(Math.abs(crit1Res.zones[idx].equivalentWindPressureKnM2 - row.colL_knM2) < 1e-11, `${sheetName} C1 ${row.zoneId} Pequiv`);
      assert(Math.abs(crit1Res.zones[idx].windShapeFactorCw - row.colX_cw) < 1e-11, `${sheetName} C1 ${row.zoneId} Cw`);
      assert(Math.abs(crit2Res.zones[idx].dragBar - row.colI_bar) < 1e-12, `${sheetName} C2 ${row.zoneId} drag`);
      assert(Math.abs(crit2Res.zones[idx].equivalentWindPressureKnM2 - row.colP_knM2) < 1e-11, `${sheetName} C2 ${row.zoneId} Pequiv`);
      assert(Math.abs(crit2Res.zones[idx].windShapeFactorCw - row.colAB_cw) < 1e-11, `${sheetName} C2 ${row.zoneId} Cw`);
    });
  }
});

test('FPF1-HC-009 Criticality 2 reproduces O/D >= 300mm, O/D < 300mm, and excluded zero-blast zones', () => {
  const rows = BENCHMARK.sheets['Blast (Criticality 2)'];
  assert.equal(rows.length, 15);
  const resLarge = calculateBlastScreening({
    regime: 'OVERPRESSURE_AND_DRAG_CRIT2',
    pipeOutsideDiameterMm: 323.9,
    zones: rows.map((r) => ({ zoneId: r.zoneId, overpressureBar: r.colF_bar, dragBar: r.colI_bar })),
  });
  const resSmall = calculateBlastScreening({
    regime: 'OVERPRESSURE_AND_DRAG_CRIT2',
    pipeOutsideDiameterMm: 168.3,
    zones: rows.map((r) => ({ zoneId: r.zoneId, overpressureBar: r.colF_bar, dragBar: r.colI_bar })),
  });
  assert.equal(resLarge.ok, true);
  assert.equal(resSmall.ok, true);
  assert.equal(resLarge.summary.excludedZoneCount, 2);
  rows.forEach((row, idx) => {
    const lg = resLarge.zones[idx];
    const sm = resSmall.zones[idx];
    if (row.colF_bar === null) {
      assert.equal(lg.status, 'NOT_REQUIRED_ZERO_BLAST');
      assert.equal(sm.status, 'NOT_REQUIRED_ZERO_BLAST');
    } else {
      assert(Math.abs(lg.equivalentWindPressureKnM2 - row.colL_knM2) < 1e-11, `Crit2 >=300 ${row.zoneId}`);
      assert(Math.abs(lg.windShapeFactorCw - row.colX_cw) < 1e-11, `Crit2 Cw >=300 ${row.zoneId}`);
      assert(Math.abs(sm.equivalentWindPressureKnM2 - row.colP_knM2) < 1e-11, `Crit2 <300 ${row.zoneId}`);
      assert(Math.abs(sm.windShapeFactorCw - row.colAB_cw) < 1e-11, `Crit2 Cw <300 ${row.zoneId}`);
    }
  });
});

test('fail-closed project pressure custody, explicit sample custody, unit conversion, and impulse helpers', () => {
  const missing = calculateBlastScreening({ fdlf: 1.25 });
  assert.equal(missing.ok, false);
  assert.equal(missing.errors[0].code, 'BLAST_PROJECT_PRESSURES_REQUIRED');

  const samples = listBlastSampleDatasets();
  assert.equal(samples.length, 3);
  assert(samples.every((s) => s.dataQualification === 'BENCHMARK_OR_SAMPLE_ONLY' && s.projectTruth === false));
  assert(getBlastSampleDataset('SAMPLE_TNO_MULTI_ENERGY_CURVE5').zones.length === 4);

  const sampleRun = calculateBlastScreening({ sampleDatasetId: 'SAMPLE_TNO_MULTI_ENERGY_CURVE5', pipeOutsideDiameterMm: 273.1 });
  assert.equal(sampleRun.ok, true);
  assert.equal(sampleRun.dataQualification, 'BENCHMARK_OR_SAMPLE_ONLY');
  assert.equal(sampleRun.projectTruth, false);
  assert.deepEqual(sampleRun.warnings, ['SAMPLE_DATASET_NOT_FOR_PROJECT_DESIGN']);

  const kpaZone = calculateBlastZone(
    { zoneId: 'PRO-KPA', overpressure: 6, dragPressure: 6, pressureUnit: 'kPa', durationS: 0.12, pipeOutsideDiameterMm: 323.9 },
    { regime: 'OVERPRESSURE_AND_DRAG_CRIT2', fdlf: 1.25, cd: 1.0, windRefKnM2: 10 },
  );
  assert.equal(kpaZone.ok, true);
  assert(Math.abs(kpaZone.equivalentWindPressureKnM2 - 15) < 1e-12);
  assert(Math.abs(kpaZone.distributedLineLoadKnPerM - 15 * 0.3239) < 1e-12);
  assert(Math.abs(computeTriangularSpecificImpulseKpaS(0.6, 0.1) - 3.0) < 1e-12);
  assert.equal(computeTriangularPulseDlfEnvelope(0.12, 0.03).recommendedFdlf, 1.25);

  const fallbackDrag = calculateBlastZone(
    { zoneId: 'CRIT2-DIV3', overpressureBar: 0.18 },
    { regime: 'OVERPRESSURE_AND_DRAG_CRIT2', fdlf: 1.25, cd: 1.0, windRefKnM2: 10, pipeOutsideDiameterMm: 168.3 },
  );
  assert.equal(fallbackDrag.dragSource, 'OVERPRESSURE_DIV_3_FALLBACK');
  assert(Math.abs(fallbackDrag.dragBar - 0.06) < 1e-12);
  assert(Math.abs(fallbackDrag.equivalentWindPressureKnM2 - 7.5) < 1e-12);

  const negCrit1 = calculateBlastZone({ zoneId: 'Z-NEG', crit1DragBar: -0.5, criticality: 2 }, { fdlf: 1.25, cd: 1, windRefKnM2: 10 });
  assert.equal(negCrit1.ok, false);
  assert.equal(negCrit1.code, 'BLAST_NEGATIVE_PRESSURE');

  const bogusRegime = calculateBlastScreening({ regime: 'BOGUS_REGIME', overpressureBar: 0.2 });
  assert.equal(bogusRegime.ok, false);
  assert.equal(bogusRegime.errors[0].code, 'BLAST_INVALID_REGIME');

  const explicitZeroLoad = calculateBlastScreening({
    pipeOutsideDiameterMm: 323.9,
    zones: [{ zoneId: 'ZERO-LOAD', overpressureBar: 0, dragBar: 0 }],
  });
  assert.equal(explicitZeroLoad.ok, true);
  assert.equal(explicitZeroLoad.summary.maxDistributedLineLoadKnPerM, 0);
});
