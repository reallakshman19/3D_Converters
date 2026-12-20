// Validation suite: API 610 pump nozzle loads, Table 5 (EQUIP.API610.NOZZLE_LOADS).
// Cases: published USC Table 5 and worked example, CRF-4-1 kernel parity runs, and two hand cases.

import { FT_LBF_NM, LBF_N } from './units.js';

const PUBLIC_URL = 'https://midstreamcalculator.com/engineering/pumps/api610-nozzle-loads-fundamentals.html';

// Published USC Table 5 (lbf, ft·lbf), read 20 Dec 2026 from the public guide above.
const PUBLISHED_USC = Object.freeze({
  sizes: [2, 3, 4, 6, 8, 10, 12, 14, 16],
  TOP: { FX: [160, 240, 320, 560, 850, 1200, 1500, 1600, 1900], FY: [130, 200, 260, 460, 700, 1000, 1200, 1300, 1500], FZ: [200, 300, 400, 700, 1100, 1500, 1800, 2000, 2300] },
  SIDE: { FX: [160, 240, 320, 560, 850, 1200, 1500, 1600, 1900], FY: [200, 300, 400, 700, 1100, 1500, 1800, 2000, 2300], FZ: [130, 200, 260, 460, 700, 1000, 1200, 1300, 1500] },
  END: { FX: [200, 300, 400, 700, 1100, 1500, 1800, 2000, 2300], FY: [160, 240, 320, 560, 850, 1200, 1500, 1600, 1900], FZ: [130, 200, 260, 460, 700, 1000, 1200, 1300, 1500] },
  FR_TOP: [290, 430, 570, 1010, 1560, 2200, 2600, 2900, 3300],
  MOMENTS: { MX: [340, 700, 980, 1700, 2600, 3700, 4500, 4700, 5400], MY: [170, 350, 500, 870, 1300, 1800, 2200, 2300, 2700], MZ: [260, 530, 740, 1300, 1900, 2800, 3400, 3500, 4000] },
  MR: [460, 950, 1330, 2310, 3500, 5000, 6100, 6300, 7200],
});

const component = (nozzleIndex, name, field) => (result) => result.intermediates.nozzles[nozzleIndex].components
  .find((item) => item.component === name)[field];

// Z-up model, shaft on X: centerline Z is a top nozzle, Y a side nozzle, X an end nozzle.
const ORIENTATIONS = Object.freeze([['TOP', 'Z'], ['SIDE', 'Y'], ['END', 'X']]);

function tableChecks(index) {
  const checks = [];
  ORIENTATIONS.forEach(([orientation], nozzle) => {
    for (const name of ['FX', 'FY', 'FZ']) {
      checks.push({ label: `${orientation} ${name}`, unit: 'lbf', expected: PUBLISHED_USC[orientation][name][index], actual: (result) => component(nozzle, name, 'allowable')(result) / LBF_N, tolerance: 0.004 });
    }
  });
  for (const name of ['MX', 'MY', 'MZ']) {
    checks.push({ label: `Moment ${name}`, unit: 'ft·lbf', expected: PUBLISHED_USC.MOMENTS[name][index], actual: (result) => component(0, name, 'allowable')(result) / FT_LBF_NM, tolerance: 0.01 });
  }
  checks.push({ label: 'FR (root-sum-square, TOP)', unit: 'lbf', expected: PUBLISHED_USC.FR_TOP[index], actual: (result) => component(0, 'FR', 'allowable')(result) / LBF_N, tolerance: 0.016, note: 'Published FR is rounded to 10 lbf.' });
  checks.push({ label: 'MR (root-sum-square)', unit: 'ft·lbf', expected: PUBLISHED_USC.MR[index], actual: (result) => component(0, 'MR', 'allowable')(result) / FT_LBF_NM, tolerance: 0.016, note: 'Published MR is rounded to 10 ft·lbf.' });
  return checks;
}

function tableCase(nps, index) {
  const nozzle = ([orientation, axis]) => ({ id: orientation, nominalSizeIn: nps, centerlineAxis: axis, forceN: [0, 0, 0], momentNm: [0, 0, 0] });
  return {
    id: `API610_TABLE5_NPS${nps}`,
    label: `Table 5 allowables, NPS ${nps} (top, side and end nozzles)`,
    basis: 'PUBLISHED',
    source: 'public-guide',
    request: { inputs: { modelVerticalAxis: 'Z', pumpArrangement: 'HORIZONTAL', shaftAxis: 'X', allowableMultiplier: 1, nozzles: ORIENTATIONS.map(nozzle) } },
    checks: tableChecks(index),
  };
}

function exampleRequest(fxLbf) {
  return {
    inputs: {
      modelVerticalAxis: 'Z', pumpArrangement: 'HORIZONTAL', shaftAxis: 'X', allowableMultiplier: 1,
      nozzles: [{ id: 'Top', nominalSizeIn: 6, centerlineAxis: 'Z', forceN: [fxLbf, 200, 400].map((value) => value * LBF_N), momentNm: [1000, 500, 800].map((value) => value * FT_LBF_NM) }],
    },
  };
}

function exampleCases() {
  const published = { FX: 560, FY: 460, FZ: 700, MX: 1700, MY: 870, MZ: 1300 };
  const applied = { FX: 300, FY: 200, FZ: 400, MX: 1000, MY: 500, MZ: 800 };
  const ratios = Object.keys(published).map((name) => ({ label: `${name} utilization (${applied[name]} / ${published[name]})`, unit: '-', expected: applied[name] / published[name], actual: component(0, name, 'utilization'), tolerance: 0.01 }));
  return [{
    id: 'API610_EXAMPLE_PASS', label: 'Worked example: 6 NPS top nozzle passes', basis: 'PUBLISHED', source: 'public-guide',
    request: exampleRequest(300),
    checks: [
      { label: 'Resultant force FR', unit: 'lbf', expected: 538.5, actual: (result) => component(0, 'FR', 'demand')(result) / LBF_N, tolerance: 1e-4 },
      { label: 'Resultant moment MR', unit: 'ft·lbf', expected: 1374.8, actual: (result) => component(0, 'MR', 'demand')(result) / FT_LBF_NM, tolerance: 1e-4 },
      ...ratios,
      { label: 'All checks pass', expected: true, actual: (result) => result.outputs.allChecksPass },
    ],
  }, {
    id: 'API610_EXAMPLE_FX900', label: 'Worked example: FX raised to 900 lbf fails on FX', basis: 'PUBLISHED', source: 'public-guide',
    request: exampleRequest(900),
    checks: [
      { label: 'Governing component', expected: 'FX', actual: (result) => result.outputs.governingComponent },
      { label: 'Governing utilization (900 / 560)', unit: '-', expected: 900 / 560, actual: (result) => result.outputs.governingUtilization, tolerance: 0.004 },
      { label: 'All checks pass', expected: false, actual: (result) => result.outputs.allChecksPass },
    ],
  }];
}

function crfCenterlines(type) {
  const shaft = type.PumpShaftAxis;
  const across = ['X', 'Y', 'Z'].find((axis) => axis !== shaft && axis !== 'Z');
  if (type.PUMPTYPE === 'Side suction Side discharge') return { suction: across, discharge: across };
  if (type.PUMPTYPE === 'End suction Top discharge') return { suction: shaft, discharge: 'Z' };
  return { suction: 'Z', discharge: 'Z' };
}

function sideChecks(side, index, crf) {
  const theirs = crf[side];
  return [
    { label: `${side} FR allowable`, unit: 'N', expected: theirs.allowable.FR, actual: component(index, 'FR', 'allowable'), tolerance: 1e-12 },
    { label: `${side} MR allowable`, unit: 'N·m', expected: theirs.allowable.MR, actual: component(index, 'MR', 'allowable'), tolerance: 1e-12 },
    { label: `${side} FR demand`, unit: 'N', expected: theirs.actual.F.R, actual: component(index, 'FR', 'demand'), tolerance: 1e-12 },
    { label: `${side} MR demand`, unit: 'N·m', expected: theirs.actual.M.R, actual: component(index, 'MR', 'demand'), tolerance: 1e-12 },
  ];
}

function crfCase(fixture, run, index) {
  const type = fixture.axisMatch.find((item) => item.PumpID === run.pumpId);
  const axes = crfCenterlines(type);
  return {
    id: `API610_CRF_${index + 1}`,
    label: `CRF type ${run.pumpId} (${type.PUMPTYPE}), NPS ${run.suctionNS}/${run.dischargeNS}, factor ${run.apiFactor}`,
    basis: 'ORACLE', source: 'crf-kernel',
    request: {
      inputs: {
        modelVerticalAxis: 'Z', pumpArrangement: 'HORIZONTAL', shaftAxis: type.PumpShaftAxis, allowableMultiplier: run.apiFactor,
        nozzles: [
          { id: 'Suction', nominalSizeIn: run.suctionNS, centerlineAxis: axes.suction, forceN: run.suction.F, momentNm: run.suction.M },
          { id: 'Discharge', nominalSizeIn: run.dischargeNS, centerlineAxis: axes.discharge, forceN: run.discharge.F, momentNm: run.discharge.M },
        ],
      },
    },
    checks: [
      ...sideChecks('suction', 0, run.crf), ...sideChecks('discharge', 1, run.crf),
      { label: 'Overall pass (CRF verdict)', expected: run.crf.pass, actual: (result) => result.outputs.allChecksPass },
    ],
  };
}

function handCases() {
  return [{
    id: 'API610_HAND_END_TOP', label: 'Hand case: end-suction top-discharge, Y-up, shaft X', basis: 'HAND', source: 'hand-table5',
    request: { inputs: { modelVerticalAxis: 'Y', pumpArrangement: 'HORIZONTAL', shaftAxis: 'X', allowableMultiplier: 1, nozzles: [
      { id: 'Suction', nominalSizeIn: 6, centerlineAxis: 'X', forceN: [1000, -2000, 500], momentNm: [800, -300, 1500] },
      { id: 'Discharge', nominalSizeIn: 4, centerlineAxis: 'Y', forceN: [100, 1500, -900], momentNm: [200, 900, -400] },
    ] } },
    checks: [
      { label: 'Suction FZ (model Fy vertical): 2000 / 2050', unit: '-', expected: 2000 / 2050, actual: component(0, 'FZ', 'utilization'), tolerance: 1e-12 },
      { label: 'Suction MY: 1500 / 1180', unit: '-', expected: 1500 / 1180, actual: component(0, 'MY', 'utilization'), tolerance: 1e-12 },
      { label: 'Discharge FZ: 1500 / 1780', unit: '-', expected: 1500 / 1780, actual: component(1, 'FZ', 'utilization'), tolerance: 1e-12 },
      { label: 'Governing', expected: 'Suction MY', actual: (result) => `${result.outputs.governingNozzle} ${result.outputs.governingComponent}` },
    ],
  }, {
    id: 'API610_HAND_INLINE', label: 'Hand case: vertical in-line, NPS 3 side row, factor 2', basis: 'HAND', source: 'hand-table5',
    request: { inputs: { modelVerticalAxis: 'Y', pumpArrangement: 'VERTICAL_INLINE', allowableMultiplier: 2, nozzles: [
      { id: 'Inlet', nominalSizeIn: 3, centerlineAxis: 'Z', forceN: [2000, 1700, 2600], momentNm: [1800, 1400, 900] },
    ] } },
    checks: [
      { label: 'FY along nozzle: 2600 / 2660', unit: '-', expected: 2600 / 2660, actual: component(0, 'FY', 'utilization'), tolerance: 1e-12 },
      { label: 'FX: 2000 / 2140', unit: '-', expected: 2000 / 2140, actual: component(0, 'FX', 'utilization'), tolerance: 1e-12 },
      { label: 'MX: 1800 / 1900', unit: '-', expected: 1800 / 1900, actual: component(0, 'MX', 'utilization'), tolerance: 1e-12 },
      { label: 'All checks pass', expected: true, actual: (result) => result.outputs.allChecksPass },
    ],
  }];
}

export const API610_VALIDATION_SUITE = Object.freeze({
  calculationId: 'EQUIP.API610.NOZZLE_LOADS',
  title: 'API 610 pump nozzle loads (Table 5)',
  summary: 'Table 5 component and resultant allowables for top, side and end nozzles, checked against a published USC Table 5 and worked example, and against the CRF-4-1 kernel on 18 load runs.',
  fixtures: Object.freeze({ crf: 'api610-crf-parity-cases.json' }),
  sources: Object.freeze([
    { id: 'public-guide', label: 'midstreamcalculator.com, API 610 Nozzle Loads Guide (read 20 Dec 2026)', detail: 'USC Table 5 for NPS 2 to 16 and a 6 NPS top-nozzle worked example. Its text calls FY vertical, but its own table only works with Z vertical, which the calc uses.', url: PUBLIC_URL },
    { id: 'crf-kernel', label: 'CRF-4-1 misc-calc API 610 kernel and master tables', detail: 'Reference code, not an independent source: pump types 2, 3 and 5 in a Z-up model, factors 1 and 2 (scripts/api610-crf-parity-fixture.mjs).' },
    { id: 'hand-table5', label: 'Hand cases on Table 5 values', detail: 'Utilizations worked by hand from the SI Table 5 rows.' },
  ]),
  scope: Object.freeze({
    covered: ['Table 5 rows for NPS 2 to 16, top / side / end nozzles', 'FR and MR as root-sum-square of components', 'Model-to-pump axis mapping (Y-up and Z-up)', 'User-entered multiplier'],
    outOfScope: ['Annex F (F.1.2 b and c)', 'Sizes outside NPS 2 to 16 (refused)', 'Vertical suspended pumps', 'Manufacturer limits', 'Vertical in-line axis assignment is assumed and flagged'],
  }),
  toleranceNote: 'Published table: 0.4 % forces, 1 % moments, 1.6 % FR/MR (USC rounding). Worked example: FR and MR 0.01 %, utilization ratios 1 %. CRF parity and hand cases: 1e-12.',
  buildCases: (fixtures) => [
    ...PUBLISHED_USC.sizes.map(tableCase),
    ...exampleCases(),
    ...fixtures.crf.runs.filter((run) => [2, 3, 5].includes(run.pumpId)).map((run, index) => crfCase(fixtures.crf, run, index)),
    ...handCases(),
  ],
});
