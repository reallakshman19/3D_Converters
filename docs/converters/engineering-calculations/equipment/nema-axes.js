// Map piping-model (CAESAR II) global vectors to NEMA SM 23 equipment axes:
// x along the shaft (equipment centerline), y vertical, z horizontal across the shaft.
// Same rotation as the "4.1 NEMA SM23" workbook (Rev B), applied to positions, forces and moments alike.

export const NEMA_MODEL_VERTICAL_AXES = Object.freeze(['Y', 'Z']);
export const NEMA_CENTERLINE_AXES = Object.freeze({
  Y: Object.freeze(['+X', '-X', '+Z', '-Z']),
  Z: Object.freeze(['+X', '-X', '+Y', '-Y']),
});

const Y_UP = Object.freeze({
  '+X': ([x, y, z]) => [x, y, z],
  '-X': ([x, y, z]) => [-x, y, -z],
  '+Z': ([x, y, z]) => [z, y, -x],
  '-Z': ([x, y, z]) => [-z, y, x],
});

const Z_UP = Object.freeze({
  '+X': ([x, y, z]) => [x, z, -y],
  '-X': ([x, y, z]) => [-x, z, y],
  '+Y': ([x, y, z]) => [y, z, x],
  '-Y': ([x, y, z]) => [-y, z, -x],
});

function fail(field, message) {
  const error = new RangeError(message);
  error.code = 'INPUT_INVALID';
  error.field = field;
  throw error;
}

export function nemaAxisMapper({ verticalAxis, centerlineAxis } = {}) {
  const table = verticalAxis === 'Y' ? Y_UP : verticalAxis === 'Z' ? Z_UP : null;
  if (!table) fail('modelVerticalAxis', 'Model vertical axis must be Y or Z.');
  const map = table[centerlineAxis];
  if (!map) {
    fail('equipmentCenterlineAxis', `Centerline axis must be one of ${NEMA_CENTERLINE_AXES[verticalAxis].join(', ')} when ${verticalAxis} is vertical.`);
  }
  return (vector) => Object.freeze(map(vector.map(Number)));
}
