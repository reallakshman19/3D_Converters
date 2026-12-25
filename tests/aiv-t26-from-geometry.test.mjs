import assert from 'node:assert/strict';
import test from 'node:test';

import {
  calculateEiT26Discontinuity,
  eiT26Flm1,
  eiT26Lof,
  eiT26StressParameters,
} from '../converters/vibration/aiv/aiv-t26-discontinuity.js';

const mm = (value) => ({ value, unit: 'mm' });
// A plain weldolet line: 6 in Sch 40 main, 2 in branch, carbon steel. Not a worked example.
const weldolet = Object.freeze({
  assessmentType: 'WELDOLET', duplexState: 'NO',
  mainOutsideDiameter: mm(168.3), mainWallThickness: mm(7.11), branchOutsideDiameter: mm(60.3),
});
const run = (assessment, pointPwlDb) => calculateEiT26Discontinuity({ assessment, pointPwlDb });

test('A and S follow EI Flowchart T2-6 and match D.2.3 as printed for Dext 168.3 mm, T 7.11 mm', () => {
  const { A, S, B } = eiT26StressParameters(168.3 / 7.11, 164.388);
  assert.ok(Math.abs(A - 0.93989) <= 5e-6);
  assert.ok(Math.abs(S - 68.229) <= 5e-4);
  assert.ok(Math.abs(B - 152.207) <= 1e-3);
});

test('LOF responds to the sound power at the weld', () => {
  const quiet = run(weldolet, 164);
  const loud = run(weldolet, 174);
  assert.equal(quiet.lof, 0.29);
  assert.ok(loud.B > quiet.B);
  assert.ok(loud.N < quiet.N);
  assert.ok(loud.lof > 0.5 && loud.lof <= 1, `${loud.lof}`);
});

test('LOF responds to the line geometry: a thicker main wall gives a lower LOF at the same sound power', () => {
  const sch40 = run(weldolet, 174);
  const sch80 = run({ ...weldolet, mainWallThickness: mm(10.97) }, 174);
  assert.notEqual(sch80.A, sch40.A);
  assert.ok(sch80.lof < sch40.lof, `${sch80.lof} vs ${sch40.lof}`);
});

test('FLM1 uses the EI formula below Dext/dext = 10 and 0.5 at or above it', () => {
  assert.ok(Math.abs(eiT26Flm1(168.3 / 60.3) - 1.2109758194311824) < 1e-12);
  assert.equal(eiT26Flm1(10), 0.5);
  assert.equal(run({ ...weldolet, mainOutsideDiameter: mm(609.6), mainWallThickness: mm(6.35) }, 170).FLM1Rule, 'HALF_RATIO_GE_10');
});

test('FLM2 applies to a weldolet only and FLM3 to duplex piping only', () => {
  const tee = run({ ...weldolet, assessmentType: 'WELDED_TEE' }, 174);
  assert.equal(tee.FLM2, null);
  assert.equal(tee.NAfterFLM2, tee.NAfterFLM1);
  const olet = run(weldolet, 174);
  assert.ok(olet.FLM2 > 0 && olet.FLM2Applied);
  const duplex = run({ ...weldolet, duplexState: 'YES' }, 174);
  assert.ok(duplex.FLM3Applied && duplex.NAfterFLM3 < duplex.NAfterFLM2);
  const unresolved = run({ ...weldolet, duplexState: 'UNRESOLVED' }, 174);
  assert.equal(unresolved.FLM3Applied, false);
  assert.equal(unresolved.warnings[0].code, 'AIV_DUPLEX_STATE_UNRESOLVED');
});

test('Lf is limited to 0..1 and LOF is Lf from 0.5, else 0.29 (EI Flowchart T2-6)', () => {
  assert.deepEqual(eiT26Lof(1).Lf, 1);
  assert.equal(eiT26Lof(1).lof, 1);
  assert.equal(eiT26Lof(1e15).Lf, 0);
  assert.equal(eiT26Lof(1e15).lof, 0.29);
  const mid = eiT26Lof(Math.exp((3.1 - 0.7) / 0.1303));
  assert.ok(Math.abs(mid.lof - 0.7) < 1e-12);
});

test('a missing main wall thickness stops the calculation with the value named; no example value is used', () => {
  const { mainWallThickness, ...noWall } = weldolet;
  assert.throws(() => run(noWall, 170), /main line wall thickness \(T\).*no example value/u);
  const { branchOutsideDiameter, ...noBranch } = weldolet;
  assert.throws(() => run(noBranch, 170), /branch outside diameter/u);
});

test('values the user enters in place of the calculated ones are used, named in a warning, and need a source', () => {
  const entered = run({ ...weldolet, t26EnteredValues: { FLM1: 1.2133, source: 'EI D.2.3 printed value' } }, 164.4);
  assert.equal(entered.FLM1, 1.2133);
  assert.equal(entered.warnings[0].code, 'AIV_T26_VALUES_ENTERED');
  assert.throws(() => run({ ...weldolet, t26EnteredValues: { B: 150 } }, 164.4), /need their source/u);
});

test('the AIV page shows a discontinuity warning in its result, naming the assessment', async () => {
  const { calculateEngineering } = await import('../converters/engineering-calculations/index.js');
  const { parseAivAssessmentCsv } = await import('../converters/vibration/aiv/assessment-csv.js');
  const { parseAivSourceCsv } = await import('../converters/vibration/aiv/source-csv.js');
  const { parseAivSourceAssessmentCsv } = await import('../converters/vibration/aiv/source-assessment-csv.js');
  const { buildLoadedAivD23Benchmark } = await import('../tabs/vibration-aiv-benchmarks.js');
  const { serializeAivInputTable } = await import('../tabs/vibration-aiv-input-model.js');
  const loaded = buildLoadedAivD23Benchmark();
  const table = (name) => serializeAivInputTable(loaded.tables[name]);
  const result = calculateEngineering({
    calculationId: 'VIB.AIV.ACOUSTIC',
    options: { qualificationMode: 'screening' },
    inputs: {
      sources: parseAivSourceCsv(table('sources')),
      assessments: parseAivAssessmentCsv(table('assessments')).map((row) => ({ ...row, duplexState: 'UNRESOLVED' })),
      relationships: parseAivSourceAssessmentCsv(table('relationships')),
      topology: loaded.topology,
    },
  });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const warning = result.warnings.find((w) => w.code === 'AIV_DUPLEX_STATE_UNRESOLVED');
  assert.ok(warning);
  assert.match(warning.message, /AIV-D23-WELDOLET-01/u);
});
