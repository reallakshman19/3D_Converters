import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  EQUIP_API610_ENGINEERING_CALCULATION_ID,
  calculateEngineering,
  getEngineeringCalculationDefinition,
  listEngineeringCalculations,
} from '../converters/engineering-calculations/index.js';
import {
  API610_NOMINAL_SIZES,
  api610AxisFrame,
  api610Table5Allowables,
  calculateApi610NozzleLoads,
} from '../converters/engineering-calculations/equipment/api610.js';

const ID = EQUIP_API610_ENGINEERING_CALCULATION_ID;
const crf = JSON.parse(readFileSync(new URL('./fixtures/api610-crf-parity-cases.json', import.meta.url), 'utf8'));

function close(actual, expected, tolerance = 1e-12) {
  assert(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)), `${actual} != ${expected}`);
}

function run(inputs) {
  return calculateEngineering({ calculationId: ID, inputs });
}

// Physical meaning of the CRF pump types (CRF axis labels: suction centerline axis and shaft axis).
const ARRANGEMENT = {
  'Side suction Side discharge': 'HORIZONTAL',
  'End suction Top discharge': 'HORIZONTAL',
  'Top suction Top dishcarge': 'HORIZONTAL',
  'Vertical In-line pumps': 'VERTICAL_INLINE',
};

// Nozzle centerline axes for a CRF type in a model whose vertical axis is `vertical`.
function centerlines(type, vertical) {
  const kind = type.PUMPTYPE;
  const shaft = type.PumpShaftAxis;
  const across = ['X', 'Y', 'Z'].find((axis) => axis !== shaft && axis !== vertical);
  if (kind === 'Side suction Side discharge') return { suction: across, discharge: across };
  if (kind === 'End suction Top discharge') return { suction: shaft, discharge: vertical };
  if (kind === 'Top suction Top dishcarge') return { suction: vertical, discharge: vertical };
  return { suction: type.SuctionNozzleCLAxis, discharge: type.SuctionNozzleCLAxis };
}

// Kernel allowables per model component (Fx..Mz) for one CRF type, size and nozzle; null when the geometry is impossible.
function kernelModelAllowables(type, ns, nozzle, vertical) {
  let frame;
  try {
    frame = api610AxisFrame({
      modelVerticalAxis: vertical,
      pumpArrangement: ARRANGEMENT[type.PUMPTYPE],
      shaftAxis: type.PumpShaftAxis,
      nozzleCenterlineAxis: centerlines(type, vertical)[nozzle],
    });
  } catch {
    return null;
  }
  if (ARRANGEMENT[type.PUMPTYPE] === 'VERTICAL_INLINE' && type.PumpShaftAxis !== vertical) return null;
  const table = api610Table5Allowables(ns, frame.orientation);
  const out = {};
  for (const apiAxis of ['X', 'Y', 'Z']) {
    out[`F${frame[apiAxis].toLowerCase()}`] = table[`F${apiAxis}`];
    out[`M${frame[apiAxis].toLowerCase()}`] = table[`M${apiAxis}`];
  }
  return out;
}

const sorted = (values) => [...values].sort((a, b) => a - b).join(',');

test('API 610 is registered as an available, non-authorizing benchmark-only EQUIP calculation', () => {
  const definition = getEngineeringCalculationDefinition(ID);
  assert.equal(definition?.family, 'EQUIP');
  assert.equal(definition?.authority?.calculationState, 'BENCHMARK_ONLY');
  assert.equal(definition?.authority?.codeCompliance, false);
  assert.ok(listEngineeringCalculations({ availableOnly: true }).some((item) => item.id === ID));
  assert.equal(definition.inputs.find((field) => field.key === 'allowableMultiplier')?.engineeringDefault, undefined);
});

test('Table 5 values reproduce all 144 CRF master-table rows (same three base rows, any axis order)', () => {
  let rows = 0;
  for (const row of crf.tables) {
    for (const nozzle of ['suction', 'discharge']) {
      const values = row[nozzle];
      const forces = sorted([values.Fx, values.Fy, values.Fz]);
      const moments = sorted([values.Mx, values.My, values.Mz]);
      const base = api610Table5Allowables(row.ns, 'TOP');
      assert.equal(forces, sorted([base.FX, base.FY, base.FZ]), `NPS ${row.ns} type ${row.pumpId} ${nozzle}`);
      assert.equal(moments, sorted([base.MX, base.MY, base.MZ]), `NPS ${row.ns} type ${row.pumpId} ${nozzle}`);
      rows += 1;
    }
  }
  assert.equal(rows, 144);
});

test('CRF axis-match is right only for shaft-X types 2, 3 and 5, and only if the model is Z-up', () => {
  const summary = {};
  for (const vertical of ['Y', 'Z']) {
    for (const type of crf.axisMatch) {
      let match = 0;
      let total = 0;
      let impossible = false;
      for (const row of crf.tables.filter((item) => item.pumpId === type.PumpID)) {
        for (const nozzle of ['suction', 'discharge']) {
          const ours = kernelModelAllowables(type, row.ns, nozzle, vertical);
          if (!ours) { impossible = true; continue; }
          for (const key of Object.keys(ours)) {
            total += 1;
            if (ours[key] === row[nozzle][key]) match += 1;
          }
        }
      }
      summary[`${vertical}${type.PumpID}`] = impossible ? 'IMPOSSIBLE' : match === total ? 'ALL' : `${match}/${total}`;
    }
  }
  assert.deepEqual(summary, {
    Y1: '0/108', Y2: '36/108', Y3: '36/108', Y4: '18/108', Y5: '36/108', Y6: '0/108', Y7: '0/108', Y8: '36/108',
    Z1: 'IMPOSSIBLE', Z2: 'ALL', Z3: 'ALL', Z4: 'IMPOSSIBLE', Z5: 'ALL', Z6: 'IMPOSSIBLE', Z7: 'IMPOSSIBLE', Z8: 'IMPOSSIBLE',
  });
});

for (const caseRun of crf.runs.filter((item) => [2, 3, 5].includes(item.pumpId))) {
  test(`engine matches the CRF kernel: type ${caseRun.pumpId}, NPS ${caseRun.suctionNS}/${caseRun.dischargeNS}, factor ${caseRun.apiFactor} (Z-up model)`, () => {
    const type = crf.axisMatch.find((item) => item.PumpID === caseRun.pumpId);
    const axes = centerlines(type, 'Z');
    const result = run({
      modelVerticalAxis: 'Z',
      pumpArrangement: 'HORIZONTAL',
      shaftAxis: type.PumpShaftAxis,
      allowableMultiplier: caseRun.apiFactor,
      nozzles: [
        { id: 'Suction', nominalSizeIn: caseRun.suctionNS, centerlineAxis: axes.suction, forceN: caseRun.suction.F, momentNm: caseRun.suction.M },
        { id: 'Discharge', nominalSizeIn: caseRun.dischargeNS, centerlineAxis: axes.discharge, forceN: caseRun.discharge.F, momentNm: caseRun.discharge.M },
      ],
    });
    assert.equal(result.ok, true, JSON.stringify(result.errors));
    const nozzles = result.intermediates.nozzles;
    let allPass = true;
    [['suction', nozzles[0]], ['discharge', nozzles[1]]].forEach(([side, ours]) => {
      const theirs = caseRun.crf[side];
      const byComponent = Object.fromEntries(ours.components.map((item) => [item.component, item]));
      for (const i of [1, 2, 3]) {
        for (const kind of ['F', 'M']) {
          const modelAxis = type[`CIIMatchAxis${kind}${i}`][1].toUpperCase();
          const apiAxis = Object.keys(ours.apiAxesInModel).find((key) => ours.apiAxesInModel[key] === modelAxis);
          const item = byComponent[`${kind}${apiAxis}`];
          close(item.allowable, theirs.allowable[`${kind}${i}`]);
          close(item.demand, Math.abs(theirs.actual[kind][i]));
          assert.equal(item.pass, theirs.pass[`${kind}${i}`]);
        }
      }
      close(byComponent.FR.allowable, theirs.allowable.FR);
      close(byComponent.MR.allowable, theirs.allowable.MR);
      close(byComponent.FR.demand, theirs.actual.F.R);
      close(byComponent.MR.demand, theirs.actual.M.R);
      assert.equal(byComponent.FR.pass, theirs.pass.FR);
      assert.equal(byComponent.MR.pass, theirs.pass.MR);
      allPass &&= Object.values(theirs.pass).every(Boolean);
    });
    assert.equal(result.outputs.allChecksPass, allPass);
    assert.equal(result.outputs.allChecksPass, caseRun.crf.pass);
  });
}

test('hand case: end-suction top-discharge pump, Y-up model, shaft along X', () => {
  // Suction NPS 6 end nozzle: FX 3110, FY 2490, FZ 2050; MX 2300, MY 1180, MZ 1760 (N, N·m).
  // Discharge NPS 4 top nozzle: FX 1420, FY 1160, FZ 1780; MX 1330, MY 680, MZ 1000.
  // Y-up model: API Y (across) = model Z, API Z (vertical) = model Y.
  const result = run({
    modelVerticalAxis: 'Y',
    pumpArrangement: 'HORIZONTAL',
    shaftAxis: 'X',
    allowableMultiplier: 1,
    nozzles: [
      { id: 'Suction', nominalSizeIn: 6, centerlineAxis: 'X', forceN: [1000, -2000, 500], momentNm: [800, -300, 1500] },
      { id: 'Discharge', nominalSizeIn: 4, centerlineAxis: 'Y', forceN: [100, 1500, -900], momentNm: [200, 900, -400] },
    ],
  });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const [suction, discharge] = result.intermediates.nozzles;
  assert.equal(suction.orientation, 'END');
  assert.equal(discharge.orientation, 'TOP');
  const u = (nozzle, component) => nozzle.components.find((item) => item.component === component).utilization;
  close(u(suction, 'FZ'), 2000 / 2050); // model Fy is vertical = API FZ
  close(u(suction, 'FY'), 500 / 2490); // model Fz is across = API FY
  close(u(suction, 'MY'), 1500 / 1180); // model Mz = API MY
  close(u(suction, 'FR'), Math.hypot(1000, 2000, 500) / Math.hypot(3110, 2490, 2050));
  close(u(discharge, 'FZ'), 1500 / 1780);
  close(u(discharge, 'MZ'), 900 / 1000);
  assert.equal(result.outputs.allChecksPass, false);
  assert.equal(result.outputs.governingNozzle, 'Suction');
  assert.equal(result.outputs.governingComponent, 'MY');
  close(result.outputs.governingUtilization, 1500 / 1180);
  assert.equal(result.checks.length, 16);
  assert.equal(result.checks.filter((item) => item.status === 'FAIL').length, 1);
});

test('hand case: vertical in-line pump uses the side-nozzle row with Y along the nozzles', () => {
  // NPS 3 side nozzle: FX 1070, FY 1330 (along nozzle), FZ 890 (vertical); MX 950, MY 470, MZ 720.
  const result = run({
    modelVerticalAxis: 'Y',
    pumpArrangement: 'VERTICAL_INLINE',
    allowableMultiplier: 2,
    nozzles: [{ id: 'Inlet', nominalSizeIn: 3, centerlineAxis: 'Z', forceN: [2000, 1700, 2600], momentNm: [1800, 1400, 900] }],
  });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const [nozzle] = result.intermediates.nozzles;
  assert.deepEqual(nozzle.apiAxesInModel, { X: 'X', Y: 'Z', Z: 'Y' });
  const u = (component) => nozzle.components.find((item) => item.component === component).utilization;
  close(u('FY'), 2600 / 2660);
  close(u('FX'), 2000 / 2140);
  close(u('FZ'), 1700 / 1780);
  close(u('MX'), 1800 / 1900);
  close(u('MZ'), 1400 / 1440);
  close(u('MY'), 900 / 940);
  assert.equal(result.outputs.allChecksPass, true);
  assert(result.warnings.some((item) => item.code === 'INLINE_AXIS_ASSIGNMENT_ASSUMED'));
  assert(result.warnings.some((item) => item.code === 'MULTIPLIER_ABOVE_TABLE5'));
});

test('the same pump gives the same result in Y-up and Z-up models and either shaft direction', () => {
  const loads = { s: { F: [1200, -2400, 700], M: [900, -1400, 600] }, d: { F: [-300, 1100, 800], M: [500, 300, -700] } };
  const yUp = calculateApi610NozzleLoads({
    modelVerticalAxis: 'Y', pumpArrangement: 'HORIZONTAL', shaftAxis: 'X', allowableMultiplier: 1,
    nozzles: [
      { id: 'S', nominalSizeIn: 8, centerlineAxis: 'Z', forceN: loads.s.F, momentNm: loads.s.M },
      { id: 'D', nominalSizeIn: 6, centerlineAxis: 'Z', forceN: loads.d.F, momentNm: loads.d.M },
    ],
  });
  // Rotate: model (x, y, z) Y-up -> Z-up with the shaft on Y: x -> y, y (vertical) -> z, z -> x.
  const rotate = ([x, y, z]) => [z, x, y];
  const zUp = calculateApi610NozzleLoads({
    modelVerticalAxis: 'Z', pumpArrangement: 'HORIZONTAL', shaftAxis: 'Y', allowableMultiplier: 1,
    nozzles: [
      { id: 'S', nominalSizeIn: 8, centerlineAxis: 'X', forceN: rotate(loads.s.F), momentNm: rotate(loads.s.M) },
      { id: 'D', nominalSizeIn: 6, centerlineAxis: 'X', forceN: rotate(loads.d.F), momentNm: rotate(loads.d.M) },
    ],
  });
  yUp.nozzles.forEach((nozzle, index) => {
    assert.equal(nozzle.orientation, 'SIDE');
    nozzle.components.forEach((item, k) => close(item.utilization, zUp.nozzles[index].components[k].utilization));
  });
  close(yUp.governingUtilization, zUp.governingUtilization);
});

test('fail-closed inputs', () => {
  const base = {
    modelVerticalAxis: 'Y', pumpArrangement: 'HORIZONTAL', shaftAxis: 'X', allowableMultiplier: 1,
    nozzles: [{ id: 'S', nominalSizeIn: 6, centerlineAxis: 'X', forceN: [1, 2, 3], momentNm: [1, 2, 3] }],
  };
  const code = (inputs) => run(inputs).errors?.[0]?.code;
  assert.equal(run(base).ok, true);
  assert.equal(code({ ...base, nozzles: [{ ...base.nozzles[0], nominalSizeIn: 5 }] }), 'OUTSIDE_METHOD_SCOPE');
  assert.equal(code({ ...base, nozzles: [{ ...base.nozzles[0], nominalSizeIn: 18 }] }), 'OUTSIDE_METHOD_SCOPE');
  assert.equal(code({ ...base, shaftAxis: 'Y' }), 'INPUT_INVALID');
  assert.equal(code({ ...base, shaftAxis: undefined }), 'INPUT_INVALID');
  assert.equal(run({ ...base, allowableMultiplier: undefined }).ok, false);
  assert.equal(code({ ...base, pumpArrangement: 'VERTICAL_INLINE', nozzles: [{ ...base.nozzles[0], centerlineAxis: 'Y' }] }), 'INPUT_INVALID');
  assert.equal(code({ ...base, nozzles: [{ ...base.nozzles[0], forceN: [1, 2] }] }), 'INPUT_INVALID');
  assert.equal(code({ ...base, nozzles: [base.nozzles[0], base.nozzles[0]] }), 'INPUT_INVALID');
  assert.deepEqual(API610_NOMINAL_SIZES, [2, 3, 4, 6, 8, 10, 12, 14, 16]);
});

test('docs mirror carries identical copies of the API 610 files', () => {
  for (const file of [
    'converters/engineering-calculations/equipment/api610.js',
    'converters/engineering-calculations/adapters/equipment-api610.js',
    'converters/engineering-calculations/default-registry.js',
    'converters/engineering-calculations/index.js',
    'converters/engineering-calculations/pending-definitions.js',
    'tabs/engineering-calculation-console-json-guidance.js',
  ]) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    const mirror = readFileSync(new URL(`../docs/${file}`, import.meta.url), 'utf8');
    assert.equal(mirror, source, file);
  }
});
