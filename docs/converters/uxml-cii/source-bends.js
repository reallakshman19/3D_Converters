const ATTRIBUTE = 'PIPETOOLS-ELBOW-TOLERANCE-MM';
const EPS = 1e-8;
const MIN_STRAIGHT_MM = 0.002;

const separation = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Keep CII corners and tangents in the exchange. Record a bounded projection for a consumer that fits the arc. */
export function sourceBendProjection(angle, miters, corner, ports, ends, limit) {
  if (miters > 1) return {};
  const lengths = ends.map((end) => separation(corner, end));
  const tangent = ports.map((port) => separation(corner, port));
  const shortfall = Math.max(0, ...tangent.map((distance, index) => distance - lengths[index]));
  if (Math.abs(angle - 90) <= EPS && lengths.every((length, index) => length > tangent[index] + MIN_STRAIGHT_MM)) return {};
  const mismatch = Math.max(shortfall, Math.abs(tangent[0] - tangent[1]));
  const tolerance = Math.ceil(Math.max(0, mismatch - EPS) * 1000) / 1000;
  if (tolerance > limit) return {};
  const snapped = lengths.map((length, index) => Math.abs(length - tangent[index]) <= tolerance + EPS);
  const first = snapped.indexOf(true);
  const cut = first < 0 ? tangent[0] : lengths[first];
  const fits = tangent.every((distance, index) => Math.abs(distance - cut) <= tolerance + EPS
    && (snapped[index] ? Math.abs(lengths[index] - cut) <= EPS : lengths[index] - cut > MIN_STRAIGHT_MM));
  return fits ? { [ATTRIBUTE]: tolerance } : {};
}
