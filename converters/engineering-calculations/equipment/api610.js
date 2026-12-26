// API 610 pump nozzle load check (Table 5 component and resultant limits), self-contained.
//
// Allowable values: SI form of API 610 Table 5 as carried in the CRF-4-1 misc-calc master tables
// (misc calc update/viewer/calc/master/api-610-master-data.js). Every one of the 144 CRF rows is a
// permutation of the three base rows below (see API610_BASIS.md). The SI values match API 610 12th edition
// (2021) Table 5, and the 11th edition (2010) has the same SI values; the standard is not kept in the controlled
// package, so the calculation stays benchmark-only.
//
// API 610 pump axes: X along the shaft (horizontal pumps), Z vertical, Y horizontal across the shaft.
// Top nozzle: centerline along Z. Side nozzle: centerline along Y. End nozzle: centerline along X.
// Vertical in-line pumps: Z along the (vertical) shaft, Y along the nozzle centerline, side-nozzle row.
// Only absolute component values are compared, so the sign of each axis does not matter.

export const API610_NOMINAL_SIZES = Object.freeze([2, 3, 4, 6, 8, 10, 12, 14, 16]);

// Per NPS: forces in N as [axial (largest), middle, smallest], moments in N·m as [MX, MZ, MY].
const BASE = Object.freeze({
  2: Object.freeze({ force: [890, 710, 580], moment: [460, 350, 230] }),
  3: Object.freeze({ force: [1330, 1070, 890], moment: [950, 720, 470] }),
  4: Object.freeze({ force: [1780, 1420, 1160], moment: [1330, 1000, 680] }),
  6: Object.freeze({ force: [3110, 2490, 2050], moment: [2300, 1760, 1180] }),
  8: Object.freeze({ force: [4890, 3780, 3110], moment: [3530, 2580, 1760] }),
  10: Object.freeze({ force: [6670, 5340, 4450], moment: [5020, 3800, 2440] }),
  12: Object.freeze({ force: [8000, 6670, 5340], moment: [6100, 4610, 2980] }),
  14: Object.freeze({ force: [8900, 7120, 5780], moment: [6370, 4750, 3120] }),
  16: Object.freeze({ force: [10230, 8450, 6670], moment: [7320, 5420, 3660] }),
});

export const API610_NOZZLE_ORIENTATIONS = Object.freeze(['TOP', 'SIDE', 'END']);
export const API610_PUMP_ARRANGEMENTS = Object.freeze(['HORIZONTAL', 'VERTICAL_INLINE']);
const AXES = Object.freeze(['X', 'Y', 'Z']);
export const API610_COMPONENTS = Object.freeze(['FX', 'FY', 'FZ', 'FR', 'MX', 'MY', 'MZ', 'MR']);

function fail(field, message, code = 'INPUT_INVALID') {
  const error = new RangeError(message);
  error.code = code;
  error.field = field;
  throw error;
}

function axisOf(value, field) {
  const axis = String(value ?? '').trim().toUpperCase().replace(/^[+-]/, '');
  if (!AXES.includes(axis)) fail(field, `${field} must be X, Y or Z (a sign is allowed and ignored).`);
  return axis;
}

function vector(value, field) {
  if (!Array.isArray(value) || value.length !== 3) fail(field, `${field} must have three components [x, y, z].`);
  const numbers = value.map(Number);
  if (numbers.some((item) => !Number.isFinite(item))) fail(field, `${field} components must be finite numbers.`);
  return numbers;
}

// Table 5 allowables in API pump axes for one nozzle.
export function api610Table5Allowables(nominalSizeIn, orientation) {
  const nps = Number(nominalSizeIn);
  const row = BASE[nps];
  if (!row) {
    fail('nominalSizeIn', `API 610 Table 5 covers NPS ${API610_NOMINAL_SIZES.join(', ')}; NPS ${nominalSizeIn} is not tabulated (no interpolation).`, 'OUTSIDE_METHOD_SCOPE');
  }
  const [large, middle, small] = row.force;
  const force = {
    TOP: { FX: middle, FY: small, FZ: large },
    SIDE: { FX: middle, FY: large, FZ: small },
    END: { FX: large, FY: middle, FZ: small },
  }[orientation];
  if (!force) fail('orientation', `Nozzle orientation must be one of ${API610_NOZZLE_ORIENTATIONS.join(', ')}.`);
  const [mx, mz, my] = row.moment;
  return Object.freeze({
    ...force,
    FR: Math.hypot(force.FX, force.FY, force.FZ),
    MX: mx,
    MY: my,
    MZ: mz,
    MR: Math.hypot(mx, my, mz),
  });
}

// Which model axis each API axis lies on, plus each nozzle's orientation.
export function api610AxisFrame({ modelVerticalAxis, pumpArrangement, shaftAxis, nozzleCenterlineAxis }) {
  const vertical = axisOf(modelVerticalAxis, 'modelVerticalAxis');
  if (vertical === 'X') fail('modelVerticalAxis', 'Model vertical axis must be Y or Z.');
  const centerline = axisOf(nozzleCenterlineAxis, 'centerlineAxis');
  if (pumpArrangement === 'HORIZONTAL') {
    const shaft = axisOf(shaftAxis, 'shaftAxis');
    if (shaft === vertical) fail('shaftAxis', 'A horizontal pump shaft cannot lie on the model vertical axis.');
    const across = AXES.find((axis) => axis !== shaft && axis !== vertical);
    const orientation = centerline === vertical ? 'TOP' : centerline === shaft ? 'END' : 'SIDE';
    return Object.freeze({ X: shaft, Y: across, Z: vertical, orientation });
  }
  if (pumpArrangement === 'VERTICAL_INLINE') {
    if (centerline === vertical) fail('centerlineAxis', 'Vertical in-line pump nozzles must be horizontal.');
    const across = AXES.find((axis) => axis !== centerline && axis !== vertical);
    return Object.freeze({ X: across, Y: centerline, Z: vertical, orientation: 'SIDE' });
  }
  return fail('pumpArrangement', `Pump arrangement must be one of ${API610_PUMP_ARRANGEMENTS.join(', ')}.`);
}

const MODEL_INDEX = Object.freeze({ X: 0, Y: 1, Z: 2 });

export function calculateApi610NozzleLoads({ modelVerticalAxis, pumpArrangement, shaftAxis, nozzles, allowableMultiplier } = {}) {
  const factor = Number(allowableMultiplier);
  if (!Number.isFinite(factor) || factor <= 0) fail('allowableMultiplier', 'Allowable multiplier must be a positive number (enter 1.0 for Table 5 as written).');
  if (!Array.isArray(nozzles) || nozzles.length === 0) fail('nozzles', 'Enter at least one nozzle.');
  const seen = new Set();
  const results = nozzles.map((nozzle, index) => {
    const id = String(nozzle?.id ?? `Nozzle ${index + 1}`);
    if (seen.has(id)) fail(`nozzles[${index}].id`, `Nozzle id "${id}" is used twice.`);
    seen.add(id);
    const frame = api610AxisFrame({
      modelVerticalAxis, pumpArrangement, shaftAxis, nozzleCenterlineAxis: nozzle?.centerlineAxis,
    });
    const table = api610Table5Allowables(nozzle?.nominalSizeIn, frame.orientation);
    const force = vector(nozzle?.forceN, `nozzles[${index}].forceN`);
    const moment = vector(nozzle?.momentNm, `nozzles[${index}].momentNm`);
    const pick = (values, apiAxis) => values[MODEL_INDEX[frame[apiAxis]]];
    const demand = {
      FX: Math.abs(pick(force, 'X')),
      FY: Math.abs(pick(force, 'Y')),
      FZ: Math.abs(pick(force, 'Z')),
      FR: Math.hypot(...force),
      MX: Math.abs(pick(moment, 'X')),
      MY: Math.abs(pick(moment, 'Y')),
      MZ: Math.abs(pick(moment, 'Z')),
      MR: Math.hypot(...moment),
    };
    const components = API610_COMPONENTS.map((component) => {
      const allowable = table[component] * factor;
      const utilization = demand[component] / allowable;
      return Object.freeze({ component, demand: demand[component], tableValue: table[component], allowable, utilization, pass: utilization <= 1 });
    });
    const governing = components.reduce((worst, item) => (item.utilization > worst.utilization ? item : worst));
    return Object.freeze({
      id,
      nominalSizeIn: Number(nozzle.nominalSizeIn),
      orientation: frame.orientation,
      apiAxesInModel: Object.freeze({ X: frame.X, Y: frame.Y, Z: frame.Z }),
      components: Object.freeze(components),
      governingComponent: governing.component,
      utilization: governing.utilization,
      pass: components.every((item) => item.pass),
    });
  });
  const governing = results.reduce((worst, item) => (item.utilization > worst.utilization ? item : worst));
  return Object.freeze({
    allowableMultiplier: factor,
    nozzles: Object.freeze(results),
    governingNozzleId: governing.id,
    governingComponent: governing.governingComponent,
    governingUtilization: governing.utilization,
    pass: results.every((item) => item.pass),
  });
}
