const POS_TOL_MM = 1;
const IN_LINE_COS = Math.cos(Math.PI / 180); // two elements within 1 degree are in line
const STRAIGHT_COS = -0.99995; // two elements in line (within about 0.6 degrees)
const MAX_BEND_DEG = 170;
const RIGID_STIFFNESS = 1e12; // at or above this a CII restraint is rigid
const G = 9.80665;

// Standard pipe ODs (mm) -> NPS (inch) and DN (mm).
const PIPE_SIZES = [
  [21.3, 0.5, 15], [26.7, 0.75, 20], [33.4, 1, 25], [42.2, 1.25, 32], [48.3, 1.5, 40], [60.3, 2, 50], [73, 2.5, 65],
  [88.9, 3, 80], [101.6, 3.5, 90], [114.3, 4, 100], [141.3, 5, 125], [168.3, 6, 150], [219.1, 8, 200], [273, 10, 250],
  [323.9, 12, 300], [355.6, 14, 350], [406.4, 16, 400], [457, 18, 450], [508, 20, 500], [559, 22, 550], [610, 24, 600],
  [660, 26, 650], [711, 28, 700], [762, 30, 750], [813, 32, 800], [864, 34, 850], [914, 36, 900], [1067, 42, 1050], [1219, 48, 1200],
];
function sizeOf(od) { return PIPE_SIZES.find(([o]) => Math.abs(o - od) <= 0.6) || null; }
function boreOf(od) { const s = sizeOf(od); return s ? s[2] : Math.round(od); }

// RIGID record types (measured on InputXML/CII benchmark pairs); 0 is "unspecified".
const RIGID_TYPES = Object.freeze({ 1: 'VALVE', 2: 'FLANGE', 3: 'FLANGE PAIR', 4: 'FLANGED VALVE' });
const RIGID_TYPE_FITS = Object.freeze({ VALVE: [0, 1, 4], FLANGE: [0, 2, 3] }); // trace type -> record types it may name
// A trace row may sit this far off the model: XML->CII(2019) merges spans of 6 mm or less.
const TRACE_TOL_MM = 7;
const SECTION_TOL_MM = 0.05;

// SIF&TEES types: 4/5 sweepolet/weldolet (and the Bonney Forge 15/16) are olets; 0-3, 6 and 17 are tees.
const OLET_SIF = new Set([4, 5, 15, 16]);
const TEE_SIF = new Set([0, 1, 2, 3, 6, 17]);

// CII restraint codes that name a global axis of the file: [axis index, 0 two-way or the sign].
const AXIS_CODES = Object.freeze({ 2: [0, 0], 3: [1, 0], 4: [2, 0], 13: [0, 1], 14: [1, 1], 15: [2, 1], 16: [0, -1], 17: [1, -1], 18: [2, -1] });
// The file's X, Y, Z axes in UXML (E, N, U): [axis, sign], for Y up and for Z up.
const UXML_AXES = Object.freeze({ 0: [['X', 1], ['Z', 1], ['Y', -1]], 1: [['X', 1], ['Y', 1], ['Z', 1]] });
const COSINE_TOL = 1e-3;
/**
 * An axis code's direction cosines name its own axis (0,0,0: not stated). Their sign matters only for
 * the + codes: files write a - code (16-18) with +1 (CAESAR benchmarks) or -1 (XML->CII(2019)).
 */
function cosinesFit([axis, sign], cosines) {
  if (cosines.every((v) => Math.abs(v) <= COSINE_TOL)) return true;
  if (cosines.some((v, i) => i !== axis && Math.abs(v) > COSINE_TOL)) return false;
  return sign <= 0 || cosines[axis] > 0;
}
/**
 * The UXML restraint for an axis code: up (or two-way vertical) is a REST, the rest name their axis. The sign
 * follows the letter (X+): the editor (GLB-PCF-2.5-Editor) reads no direction from +X.
 */
function axisRestraint([axis, sign], izup) {
  const [name, flip] = UXML_AXES[izup][axis];
  if (name === 'Z' && sign * flip >= 0) return { kind: 'REST', frame: 'GLOBAL', direction: 'Z', unilateral: sign !== 0 };
  return { kind: 'RESTRAINT', frame: 'GLOBAL', direction: `${name}${sign === 0 ? '' : sign * flip > 0 ? '+' : '-'}`, unilateral: sign !== 0 };
}

const r6 = (v) => Math.round(v * 1e6) / 1e6 + 0; // + 0 turns -0 into 0
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const add = (a, b, s = 1) => ({ x: a.x + b.x * s, y: a.y + b.y * s, z: a.z + b.z * s });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a) => Math.hypot(a.x, a.y, a.z);
const dist = (a, b) => len(sub(a, b));
const unit = (a) => { const l = len(a); return l > 0 ? { x: a.x / l, y: a.y / l, z: a.z / l } : null; };
const pt = (p) => ({ x: r6(p.x), y: r6(p.y), z: r6(p.z) });
const fmt = (n) => String(Number(Number(n).toFixed(3)));
const posText = (p) => `${fmt(p.x)} ${fmt(p.y)} ${fmt(p.z)}`;
const some = (list, n = 5) => `${list.slice(0, n).join(', ')}${list.length > n ? ', ...' : ''}`;
/** Distance from point q to the segment a-b. */
function offSegment(q, a, b) {
  const ab = sub(b, a); const l2 = dot(ab, ab);
  const t = l2 > 0 ? Math.min(1, Math.max(0, dot(sub(q, a), ab) / l2)) : 0;
  return dist(q, add(a, ab, t));
}

/** Read a stage 1 trace CSV (uxmlId, uxmlType, psiType, node, position, note) into rows. */
export function parseStage1Trace(csvText) {
  const lines = String(csvText ?? '').replace(/\r/g, '').split('\n').filter((l) => l.trim());
  // One cell per comma outside quotes; an empty cell stays a cell.
  const cells = (line) => [...`,${line}`.matchAll(/,(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => (m[1] !== undefined ? m[1].replace(/""/g, '"') : m[2].trim()));
  const head = cells(lines[0] || '');
  if (!['uxmlId', 'uxmlType', 'position'].every((k) => head.includes(k))) return null;
  return lines.slice(1).map((l) => { const c = cells(l); return Object.fromEntries(head.map((k, i) => [k, c[i] ?? ''])); });
}

export { POS_TOL_MM, IN_LINE_COS, STRAIGHT_COS, MAX_BEND_DEG, RIGID_STIFFNESS, G, sizeOf, boreOf, RIGID_TYPES, RIGID_TYPE_FITS, TRACE_TOL_MM, SECTION_TOL_MM, OLET_SIF, TEE_SIF, AXIS_CODES, cosinesFit, axisRestraint, r6, sub, add, dot, dist, unit, pt, fmt, posText, some, offSegment };
