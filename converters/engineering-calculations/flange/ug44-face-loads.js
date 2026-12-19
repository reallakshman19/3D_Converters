// Resolves a 3D force/moment set at a flange face into the two UG-44(b) load terms:
// FE = opening (tensile) axial force, ME = resultant bending moment in the flange plane.
// Torsion and transverse shear are reported but not used by the UG-44(b) relationship.

export const UG44_FLANGE_AXIS_VALUES = Object.freeze(['+X', '-X', '+Y', '-Y', '+Z', '-Z']);

const AXIS_VECTORS = Object.freeze({
  '+X': [1, 0, 0],
  '-X': [-1, 0, 0],
  '+Y': [0, 1, 0],
  '-Y': [0, -1, 0],
  '+Z': [0, 0, 1],
  '-Z': [0, 0, -1],
});

function inputError(message, field, Type = TypeError) {
  const error = new Type(message);
  error.code = 'INPUT_INVALID';
  error.field = field;
  return error;
}

function vector(values, field) {
  if (!Array.isArray(values) || values.length !== 3) {
    throw inputError(`${field} must have three components.`, field);
  }
  return values.map((value, index) => {
    const number = Number(value);
    if (!Number.isFinite(number)) throw inputError(`${field}[${index}] must be a finite number.`, field);
    return number;
  });
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function inPlaneMagnitude(v, axis) {
  const along = dot(v, axis);
  return Math.hypot(v[0] - along * axis[0], v[1] - along * axis[1], v[2] - along * axis[2]);
}

/**
 * @param {object} input
 * @param {number[]} input.forceN  Force applied by the attached piping on the flange, model axes [x, y, z].
 * @param {number[]} input.momentNm Moment applied by the attached piping on the flange, model axes [x, y, z].
 * @param {string} input.flangeAxis Direction from the vessel/nozzle side into the attached pipe (one of ±X, ±Y, ±Z).
 */
export function resolveUg44FaceLoads({ forceN, momentNm, flangeAxis } = {}) {
  const axis = AXIS_VECTORS[flangeAxis];
  if (!axis) {
    throw inputError(`flangeAxis must be one of: ${UG44_FLANGE_AXIS_VALUES.join(', ')}.`, 'flangeAxis', RangeError);
  }
  const force = vector(forceN, 'forceN');
  const moment = vector(momentNm, 'momentNm');
  const signedAxialForceN = dot(force, axis);
  return Object.freeze({
    flangeAxis,
    signedAxialForceN,
    openingAxialForceN: Math.max(0, signedAxialForceN),
    axialForceIsOpening: signedAxialForceN > 0,
    bendingMomentNm: inPlaneMagnitude(moment, axis),
    torsionalMomentNm: Math.abs(dot(moment, axis)),
    transverseShearN: inPlaneMagnitude(force, axis),
  });
}
