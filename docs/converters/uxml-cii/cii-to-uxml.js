/**
 * CII model (cii-reader.js) -> UXML document (uxml-topology-v1, piping-adapter dialect).
 *
 * Parameters: model from readCii(); options { sourceName, createdAt, labels, unreadableTrace }
 *   where labels are optional rows from the stage 1 trace CSV (uxmlId, uxmlType, position) used
 *   only to name components: they never change a CII value, and rows that do not lie on the model
 *   or that contradict a rigid's type block. unreadableTrace names a trace file that could not be read.
 * Outputs: { doc, diagnostics, trace, summary, releaseBlocked } where doc has the sections
 *   the UXML reader returns (components, anchors, ports, segments, supports, ...).
 * Geometry (as the editor exports it and stage 1 reads it):
 *   - CAESAR coordinates are Y up (X, Y, Z) = (E, U, -N), or Z up when CONTROL says so;
 *     node positions come from COORDS plus element deltas, walked by connectivity;
 *   - each element is one component between its two nodes: PIPE, a rigid (VALVE or FLANGE when its
 *     RIGID record or the stage 1 trace says so, else UNKNOWN) or a REDUCER;
 *   - a bend sits on the corner node: an ELBOW with EP1/EP2 at R*tan(angle/2) from it and no
 *     ports, and the pipes run to the corner;
 *   - a node with three elements is a TEE of zero size at the node (a CII has no tee body),
 *     or an OLET on the header surface when its SIF type says so;
 *   - restraints become supports hosted on a pipe at the node.
 * Fallback: none is guessed. Anything that cannot be placed blocks (releaseBlocked);
 *   anything written but not carried in full is a named warning.
 */
import { readCii } from './cii-reader.js';
import { projectPsi2014CoincidentLinks } from './cii-psi2014-coincident.js';
import { axesBlock } from '../../vendor/uxml-axes/uxml-axes.mjs';
import { sourceBendProjection } from './source-bends.js';
import { sourceClearanceAttributes } from './source-clearances.js';
import { markInlineSif } from './source-inline-sif.js';

export const CII_TO_UXML_SCHEMA = 'cii-to-uxml/v1';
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

export function convertCiiTextToUxml(text, options = {}) {
  return convertCiiToUxml(readCii(text), options);
}

export function convertCiiToUxml(model, options = {}) {
  const inputElements = model.elements?.length ?? 0;
  const legacy = model.version === 4.5 ? projectPsi2014CoincidentLinks(model) : null;
  if (legacy) model = legacy.model;
  const diagnostics = [];
  const trace = [];
  const diag = (severity, code, message, context = {}) => diagnostics.push({ severity, code, message, ...context });
  for (const i of model.issues || []) diag(i.severity, i.code, i.message, i.element ? { element: i.element } : {});
  if (options.unreadableTrace) diag('warning', 'CII_UXML_TRACE_UNREADABLE', `${options.unreadableTrace} is not a stage 1 trace CSV (uxmlId, uxmlType, position); components keep CII names.`);
  const source = String(options.sourceName || 'model.cii');
  const project = source.replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '_') || 'cii';
  const doc = {
    schemaVersion: 'uxml-topology-v1', profile: 'UXML-TOPOLOGY-FULL',
    header: { projectId: '', modelId: project, createdBy: 'cii-to-uxml', createdAt: options.createdAt || new Date().toISOString(), purpose: 'cross-repo-piping-exchange', notes: `Converted from ${source}`,
      // Contract uxml-axes/1: always stored Z up; this says which way was up in the CII. A CII states no north.
      axes: axesBlock(`CII ${options.sourceVersion ?? model.version ?? ''}`.trim(), model.izup === 1 ? '+Z' : '+Y') },
    units: { coordinates: 'MM', bore: 'MM', length: 'MM', weight: 'KG', pressure: 'kPa', temperature: 'C', rotation: 'DEGREES' },
    adapter: { name: 'cii-to-uxml', version: '1', schema: 'piping-adapter/v1', importSessionId: '', idNamespace: 'CII', datasetVersions: {} },
    sources: [], mappings: [], pipelines: [], components: [], anchors: [], ports: [], segments: [], supports: [], topologyHints: [], rayEvidence: [], lossContract: [], diagnostics: [],
  };
  const done = () => {
    const releaseBlocked = diagnostics.some((d) => d.severity === 'error');
    const count = (type) => doc.components.filter((c) => c.type === type).length;
    return {
      schema: CII_TO_UXML_SCHEMA, doc, diagnostics, trace, releaseBlocked,
      ...(legacy ? { psi2014: { inputElements, coincidentLinks: legacy.links } } : {}),
      summary: {
        elements: (model.elements || []).length, components: doc.components.length, pipes: count('PIPE'), elbows: count('ELBOW'), tees: count('TEE'), olets: count('OLET'),
        reducers: count('REDUCER'), rigids: doc.components.filter((c) => c.rawAttributes?.['CII-ELEMENT-TYPE'] === 'RIGID').length, supports: doc.supports.length,
        errors: diagnostics.filter((d) => d.severity === 'error').length, warnings: diagnostics.filter((d) => d.severity === 'warning').length,
      },
    };
  };
  if (diagnostics.some((d) => d.severity === 'error')) return done();
  const els = model.elements;

  // ---- node graph and positions ----
  const at = new Map(); // node -> [{ el, end: 'from' | 'to' }]
  for (const e of els) for (const end of ['from', 'to']) { if (!at.has(e[end])) at.set(e[end], []); at.get(e[end]).push({ el: e, end }); }
  const cii = new Map(); // node -> CII-frame position
  const conflicts = new Set();
  let widest = 0;
  const clash = (node, gap) => { conflicts.add(node); widest = Math.max(widest, gap); };
  const place = (startNode, p) => {
    const stack = [startNode];
    cii.set(startNode, p);
    while (stack.length) {
      const n = stack.pop();
      for (const { el, end } of at.get(n) || []) {
        const other = end === 'from' ? el.to : el.from;
        const s = end === 'from' ? 1 : -1;
        const q = { x: cii.get(n).x + s * el.delta[0], y: cii.get(n).y + s * el.delta[1], z: cii.get(n).z + s * el.delta[2] };
        if (cii.has(other)) { const gap = dist(cii.get(other), q); if (gap > POS_TOL_MM) clash(other, gap); continue; }
        cii.set(other, q); stack.push(other);
      }
    }
  };
  if (!model.coords.length) {
    if (els.length) { diag('warning', 'CII_UXML_COORDS_MISSING', `The file has no COORDS; node ${els[0].from} is placed at the origin.`); place(els[0].from, { x: 0, y: 0, z: 0 }); }
  }
  for (const c of model.coords) {
    if (!at.has(c.node)) { diag('error', 'CII_UXML_COORDS_NODE_UNKNOWN', `COORDS names node ${c.node}, which no element uses.`); continue; }
    if (cii.has(c.node)) { const gap = dist(cii.get(c.node), c); if (gap > POS_TOL_MM) clash(c.node, gap); continue; }
    place(c.node, { x: c.x, y: c.y, z: c.z });
  }
  if (conflicts.size) diag('error', 'CII_UXML_NODE_POSITION_CONFLICT', `Node(s) ${[...conflicts].slice(0, 8).join(', ')} are reached at two positions up to ${fmt(widest)} mm apart (at most ${POS_TOL_MM} mm is read): a loop that does not close, or COORDS that disagree with the element lengths.`);
  const unplaced = [...at.keys()].filter((n) => !cii.has(n));
  if (unplaced.length) diag('error', 'CII_UXML_NODE_NOT_PLACED', `${unplaced.length} node(s) have no path to a COORDS node: ${unplaced.slice(0, 8).join(', ')}.`);
  if (diagnostics.some((d) => d.severity === 'error')) return done();
  const toEnu = model.izup === 1 ? (p) => ({ x: p.x, y: p.y, z: p.z }) : (p) => ({ x: p.x, y: -p.z, z: p.y });
  const pos = new Map([...cii].map(([n, p]) => [n, toEnu(p)]));

  // ---- element checks and kinds ----
  let placeholderWalls = 0;
  const equalReducers = [];
  for (const e of els) {
    const L = dist(pos.get(e.from), pos.get(e.to));
    e.length = L;
    e.kind = e.ptr.rigid > 0 ? 'RIGID' : e.ptr.reducer > 0 ? 'REDUCER' : 'PIPE';
    if (e.ptr.rigid > 0 && e.ptr.reducer > 0) diag('error', 'CII_UXML_RIGID_AND_REDUCER', `Element ${e.from}-${e.to} is both a rigid and a reducer; one component cannot carry both.`, { element: e.index });
    if (e.kind === 'REDUCER') {
      // A reducer record that changes nothing is a pipe (XML->CII(2019) can put a reducer's record on the pipe before it).
      const rec = model.reducers[e.ptr.reducer - 1];
      if (rec.od2 > 0 && Math.abs(rec.od2 - e.od) <= SECTION_TOL_MM && (rec.wall2 === 0 || Math.abs(rec.wall2 - e.wall) <= SECTION_TOL_MM)) { e.kind = 'PIPE'; equalReducers.push(`${e.from}-${e.to}`); }
    }
    if (L < 1e-6) diag('error', 'CII_UXML_ZERO_LENGTH', `Element ${e.from}-${e.to} has no length.`, { element: e.index });
    if (!(e.od > 0)) diag('error', 'CII_UXML_SECTION_MISSING', `Element ${e.from}-${e.to} has OD ${e.od}; a CII element needs its OD.`, { element: e.index });
    if (!(e.wall > 0)) diag('error', 'CII_UXML_SECTION_MISSING', `Element ${e.from}-${e.to} has wall ${e.wall}.`, { element: e.index });
    if (Math.abs(e.wall - 0.01) < 1e-9) placeholderWalls += 1;
    if (e.ptr.bend > 0 && e.kind !== 'PIPE') diag('error', 'CII_UXML_BEND_ON_COMPONENT', `Element ${e.from}-${e.to} is a ${e.kind.toLowerCase()} with a bend; only a pipe element ends in a bend.`, { element: e.index });
  }
  if (placeholderWalls) diag('warning', 'CII_UXML_WALL_PLACEHOLDER', `${placeholderWalls} element(s) have wall 0.01 mm, the XML->CII(2019) "no wall given" value; written as 0.01.`);
  if (equalReducers.length) diag('warning', 'CII_UXML_REDUCER_WITHOUT_CHANGE', `${equalReducers.length} reducer record(s) state the element's own OD and wall at both ends, so nothing is reduced; written as pipe: ${some(equalReducers)}.`);
  if (diagnostics.some((d) => d.severity === 'error')) return done();

  // ---- names, SIFs, bend records by node ----
  const nameOf = new Map(model.nodeNames);
  for (const e of els) {
    const rec = e.ptr.nodename > 0 ? model.nodenames[e.ptr.nodename - 1] : null;
    if (rec?.from && !nameOf.has(e.from)) nameOf.set(e.from, rec.from);
    if (rec?.to && !nameOf.has(e.to)) nameOf.set(e.to, rec.to);
  }
  // A node's SIF type: a stated type wins over 0 (unspecified); two different ones at a branch block.
  const sifAt = new Map();
  const sifConflict = new Map();
  for (const e of els) {
    for (const s of (e.ptr.sif > 0 ? model.sifs[e.ptr.sif - 1].slots : [])) {
      const had = sifAt.get(s.node);
      if (had > 0 && s.type > 0 && had !== s.type) sifConflict.set(s.node, `${had} and ${s.type}`);
      if (!(had > 0)) sifAt.set(s.node, s.type);
    }
  }
  const bendNodes = new Map(); // intermediate bend node -> element
  const bendAt = new Map(); // corner node -> { el, rec }
  for (const e of els) {
    if (!(e.ptr.bend > 0)) continue;
    const rec = model.bends[e.ptr.bend - 1];
    if (bendAt.has(e.to)) diag('error', 'CII_UXML_BEND_TWICE', `Node ${e.to} is the corner of two bends (elements ${bendAt.get(e.to).el.from}-${e.to} and ${e.from}-${e.to}).`, { element: e.index });
    bendAt.set(e.to, { el: e, rec });
    for (const p of rec.points) bendNodes.set(p.node, e);
  }

  const lineRef = (e) => { const m = /^\/([^/]+)/.exec(e.lineName || ''); return m ? m[1] : (e.lineName || project); };
  const raw = (e, extra = {}) => {
    const out = {};
    e.temperatures.forEach((v, i) => { if (v !== 0) out[`TEMPERATURE-${i + 1}`] = r6(v); });
    e.pressures.forEach((v, i) => { if (v !== 0) out[`PRESSURE-${i + 1}`] = r6(v); });
    Object.assign(out, {
      'CORROSION-ALLOWANCE': r6(e.ca), 'INSULATION-THICKNESS': r6(e.insul), 'FLUID-DENSITY-KG-M3': r6(e.fluidDensityKgM3), 'INSULATION-DENSITY-KG-M3': r6(e.insulationDensityKgM3),
      MATERIAL: '', 'CII-MATERIAL-NUMBER': e.materialNumber ?? '', 'PIPELINE-REFERENCE': lineRef(e), 'CII-LINE': e.lineName || '',
      'CII-ELEMENT': e.index, 'CII-FROM-NODE': e.from, 'CII-TO-NODE': e.to, SOURCE: 'cii-to-uxml', ...extra,
    });
    return out;
  };

  // ---- optional labels from the stage 1 trace (by position only) ----
  const labels = (options.labels || []).map((row) => {
    const pts = String(row.position || '').split('->').map((s) => s.trim().split(/\s+/).map(Number)).filter((v) => v.length === 3 && v.every(Number.isFinite)).map(([x, y, z]) => ({ x, y, z }));
    return { id: row.uxmlId, type: String(row.uxmlType || '').toUpperCase(), pts };
  }).filter((l) => l.id && l.pts.length);
  const usedIds = new Set();
  // Every component row must lie on the model; a trace of another model (or an older one) blocks.
  const TRACED = ['PIPE', 'FLANGE', 'VALVE', 'GASKET', 'REDUCER', 'ELBOW', 'TEE', 'OLET'];
  const componentRows = labels.filter((l) => TRACED.includes(l.type));
  if ((options.labels || []).length) {
    const onModel = (q) => els.some((e) => offSegment(q, pos.get(e.from), pos.get(e.to)) <= TRACE_TOL_MM);
    const off = componentRows.filter((l) => !l.pts.every(onModel));
    if (!componentRows.length) diag('warning', 'CII_UXML_TRACE_NOT_USED', 'The trace CSV has no component rows with a position; components keep CII names.');
    if (off.length) diag('error', 'CII_UXML_TRACE_MISMATCH', `${off.length} of the trace's ${componentRows.length} component row(s) do not lie on this model: ${some(off.map((l) => `${l.type} ${l.id}`))}. It is the trace of another model or of another version of it; run without it, or with the right one.`);
  }
  /** A label at a point (elbow, tee, olet). */
  const labelFor = (types, a) => {
    const hit = labels.find((l) => types.includes(l.type) && !usedIds.has(l.id) && l.pts.length === 1 && dist(l.pts[0], a) <= POS_TOL_MM);
    if (hit) usedIds.add(hit.id);
    return hit || null;
  };
  /**
   * A label for a rigid span a-b: the trace pieces (flange, valve, gasket) that lie on the span and
   * cover it end to end. The engine merges gaskets into a neighbour, so a span may hold one flange
   * or valve plus gaskets; it takes the flange's or valve's id and type and names the gaskets.
   */
  const rigidLabel = (a, b) => {
    const L = dist(a, b); const u = unit(sub(b, a));
    const on = labels.filter((l) => ['FLANGE', 'VALVE', 'GASKET'].includes(l.type) && !usedIds.has(l.id) && l.pts.length === 2).map((l) => {
      const t = l.pts.map((q) => dot(sub(q, a), u));
      const off = l.pts.map((q, i) => dist(q, add(a, u, t[i])));
      return { l, lo: Math.min(...t), hi: Math.max(...t), off: Math.max(...off) };
    }).filter((x) => x.off <= POS_TOL_MM && x.lo >= -POS_TOL_MM && x.hi <= L + POS_TOL_MM).sort((x, y) => x.lo - y.lo);
    let reach = 0;
    for (const x of on) { if (x.lo > reach + POS_TOL_MM) return null; reach = Math.max(reach, x.hi); }
    const main = on.filter((x) => x.l.type !== 'GASKET');
    if (reach < L - POS_TOL_MM || main.length !== 1) return null;
    for (const x of on) usedIds.add(x.l.id);
    return { ...main[0].l, merged: on.filter((x) => x.l.type === 'GASKET').map((x) => x.l.id) };
  };

  /** A label for a reducer: the trace row with the same two ends. */
  const reducerLabel = (a, b) => {
    const hit = labels.find((l) => l.type === 'REDUCER' && !usedIds.has(l.id) && l.pts.length === 2 && [[a, b], [b, a]].some(([p, q]) => dist(l.pts[0], p) <= POS_TOL_MM && dist(l.pts[1], q) <= POS_TOL_MM));
    if (hit) usedIds.add(hit.id);
    return hit || null;
  };
  /** The section of the element at one of its ends (a reducer's far end has its second size). */
  const sectionAt = ({ el, end }) => {
    if (el.kind !== 'REDUCER' || end === 'from') return { od: el.od, wall: el.wall };
    const rec = model.reducers[el.ptr.reducer - 1];
    return { od: rec.od2, wall: rec.wall2 > 0 ? rec.wall2 : el.wall };
  };

  // ---- writers ----
  const ids = new Set();
  const portById = new Map();
  const uniqueId = (want) => { let id = want; for (let k = 2; ids.has(id); k++) id = `${want}#${k}`; ids.add(id); return id; };
  const addComponent = (id, type, e, extra = {}) => {
    const od = extra.od ?? e.od;
    const c = {
      id, sourceRefs: [], type, normalizedType: type, pipelineRef: lineRef(e), lineKey: e.lineName || '', refNo: '', seqNo: '', name: id,
      bore: extra.bore ?? boreOf(od), branchBore: extra.branchBore ?? null, boreUnit: 'MM', sizeRaw: String(extra.bore ?? boreOf(od)), skey: '', ca: {},
      rawAttributes: raw(e, extra.raw), normalized: { type, subtype: extra.subtype || '', nps: String(extra.bore ?? boreOf(od)), dn: '', schedule: '', classRating: '', facing: '', endType: '', supportKind: extra.supportKind || '' },
      derived: { bore: extra.bore ?? boreOf(od), outletBore: null, branchBore: extra.branchBore ?? null, sourceAnchorRolesExplicit: true, engineeringGeometry: extra.geometry ?? { odMm: r6(od), wallThicknessMm: r6(e.wall) } },
      anchorIds: [], portIds: [], segmentIds: [], supportId: '', confidence: 'EXACT_SOURCE', diagnostics: [],
    };
    doc.components.push(c);
    return c;
  };
  const addAnchor = (c, role, p) => {
    const id = `${c.id}:${role}`;
    doc.anchors.push({ id, componentId: c.id, role, point: pt(p), sourceField: role, confidence: 'EXACT_SOURCE', fallbackLevel: '', derivationMethod: 'CII_NODE', diagnostics: [] });
    c.anchorIds.push(id);
    return id;
  };
  const addPort = (c, role, anchorRole, bore) => {
    const id = `${c.id}:${role}`;
    const port = { id, componentId: c.id, anchorId: `${c.id}:${anchorRole}`, role, bore, connectsTo: 'ENDPOINT', maxDegree: 1, diagnostics: [] };
    doc.ports.push(port);
    portById.set(id, port);
    c.portIds.push(id);
    return id;
  };
  const addSegment = (c, type, a, b) => {
    const id = `${c.id}:SEG`;
    doc.segments.push({ id, componentId: c.id, type, startAnchorId: `${c.id}:${a}`, endAnchorId: `${c.id}:${b}`, supportAnchorId: '', bore: c.bore, length: null, lengthUnit: 'MM', diagnostics: [] });
    c.segmentIds.push(id);
  };
  const link = (a, b) => {
    const pa = portById.get(a); const pb = portById.get(b);
    if (pa.connectsTo !== 'ENDPOINT' || pb.connectsTo !== 'ENDPOINT') { diag('error', 'CII_UXML_PORT_TWICE', `Port ${a} or ${b} would be joined twice.`); return; }
    pa.connectsTo = b; pb.connectsTo = a;
  };

  // ---- nodes with three elements: tee or olet ----
  const junction = new Map(); // node -> { kind: 'TEE'|'OLET', run: [ref, ref], branch: ref }
  const inlineSifs = new Map(); const plainSifs = []; const emptySifs = [];
  for (const [n, list] of at) {
    const sif = sifAt.get(n);
    if (list.length <= 2) {
      if (sif === 0) emptySifs.push(n);
      else if (sifConflict.has(n) || (sif !== undefined && (!Number.isInteger(sif) || sif < 0))) {
        plainSifs.push(`${n} (type ${sifConflict.get(n) || sif})`);
      } else if (sif > 0) inlineSifs.set(n, sif);
      continue;
    }
    if (sifConflict.has(n)) { diag('error', 'CII_UXML_SIF_CONFLICT', `Node ${n} has two SIF types, ${sifConflict.get(n)}.`); continue; }
    if (list.length > 3) { diag('error', 'CII_UXML_NODE_DEGREE', `Node ${n} joins ${list.length} elements; at most three (a tee) are written.`); continue; }
    if (bendAt.has(n)) { diag('error', 'CII_UXML_BEND_AT_BRANCH', `Node ${n} is a bend corner and a branch point.`); continue; }
    const away = list.map((ref) => ({ ref, u: unit(sub(pos.get(ref.end === 'from' ? ref.el.to : ref.el.from), pos.get(n))) }));
    const pairs = [[0, 1, 2], [0, 2, 1], [1, 2, 0]].filter(([i, j]) => dot(away[i].u, away[j].u) <= STRAIGHT_COS);
    if (pairs.length !== 1) { diag('error', 'CII_UXML_TEE_RUN_NOT_STRAIGHT', `Node ${n}: no two of its three elements are in line, so the run of the tee is not known.`); continue; }
    const [i, j, k] = pairs[0];
    let kind = 'TEE';
    const tracedOlet = labels.some((l) => l.type === 'OLET' && l.pts.length === 1 && dist(l.pts[0], pos.get(n)) <= POS_TOL_MM);
    if (tracedOlet && (sif === undefined || sif === 0)) kind = 'OLET';
    else if (sif === undefined) diag('warning', 'CII_UXML_BRANCH_WITHOUT_TEE', `Node ${n} joins three elements with no SIF&TEES record; written as a tee.`);
    else if (OLET_SIF.has(sif)) kind = 'OLET';
    else if (!TEE_SIF.has(sif)) diag('warning', 'CII_UXML_SIF_TYPE_NOT_A_TEE', `Node ${n}: SIF type ${sif} is not a tee or olet type; written as a tee.`);
    // The run's section is the one at this node (the small end of a reducer that ends here), read from
    // a pipe or reducer before a rigid, whose OD may be its own.
    const run = [away[i].ref, away[j].ref];
    const [s1, s2] = run.map(sectionAt);
    const sized = run[0].el.kind === 'RIGID' && run[1].el.kind !== 'RIGID' ? s2 : s1;
    const differ = run.every((ref) => ref.el.kind !== 'RIGID') && Math.abs(s1.od - s2.od) > 0.5;
    const section = kind === 'OLET' && differ && s2.od > s1.od ? s2 : sized;
    if (differ) diag('warning', 'CII_UXML_RUN_SIZES_DIFFER', `Node ${n}: the ${kind.toLowerCase()}'s two run elements have ODs ${s1.od} and ${s2.od} there; ${kind === 'OLET' ? `its tap sits on the larger, ${section.od}` : `the tee states ${section.od}`}.`);
    junction.set(n, { kind, run, section, branch: away[k].ref, branchSection: sectionAt(away[k].ref), branchDir: away[k].u });
  }
  if (plainSifs.length) diag('warning', 'CII_UXML_SIF_NOT_CARRIED', `${plainSifs.length} SIF&TEES record(s) sit on nodes where no branch leaves; their SIF types are not carried: ${some(plainSifs)}.`);
  if (inlineSifs.size) diag('warning', 'CII_UXML_INLINE_SIF_RETAINED', `${inlineSifs.size} inline SIF type(s) are retained at their CII nodes.`);
  if (emptySifs.length) diag('warning', 'CII_UXML_SIF_EMPTY_NOT_CARRIED', `${emptySifs.length} SIF&TEES record(s) of type 0 (nothing stated) sit on nodes where no branch leaves; not carried: ${some(emptySifs)}.`);
  // A size change between two elements with no reducer or rigid between them.
  const steps = [];
  for (const [n, list] of at) {
    if (list.length !== 2 || list.some((ref) => ref.el.kind === 'RIGID')) continue;
    const [p, q] = list.map(sectionAt);
    if (Math.abs(p.od - q.od) > SECTION_TOL_MM || Math.abs(p.wall - q.wall) > SECTION_TOL_MM) steps.push(`${n} (${fmt(p.od)}x${fmt(p.wall)} to ${fmt(q.od)}x${fmt(q.wall)})`);
  }
  if (steps.length) diag('warning', 'CII_UXML_SECTION_CHANGE_WITHOUT_REDUCER', `${steps.length} node(s) change OD or wall with no reducer there: ${some(steps)}. Written as stated; UXML -> CII refuses such a joint between two pipes, and writes the pipe's wall where only a reducer's second wall differs.`);
  // A bend corner must have exactly one element after it.
  for (const [n, { el }] of bendAt) {
    if ((at.get(n) || []).length !== 2) diag('error', 'CII_UXML_BEND_AT_BRANCH', `Bend at node ${n} (element ${el.from}-${el.to}) has ${(at.get(n) || []).length - 1} element(s) after it; exactly one is needed.`);
  }
  if (diagnostics.some((d) => d.severity === 'error')) return done();

  // ---- olets shorten their branch element: it starts on the header surface ----
  const startShift = new Map(); // element index -> { end, point }
  for (const [n, j] of junction) {
    if (j.kind !== 'OLET') continue;
    const header = j.section;
    const tap = add(pos.get(n), j.branchDir, header.od / 2);
    if (j.branch.el.kind !== 'PIPE' || j.branch.el.length <= header.od / 2 + POS_TOL_MM) { diag('error', 'CII_UXML_OLET_BRANCH_NOT_PIPE', `Olet at node ${n}: its branch must start with a pipe longer than the header radius (${fmt(header.od / 2)} mm).`); continue; }
    startShift.set(j.branch.el.index, { end: j.branch.end, point: tap });
    j.tap = tap;
  }
  if (diagnostics.some((d) => d.severity === 'error')) return done();

  // ---- one component per element ----
  const endPort = new Map(); // `${elIndex}:${from|to}` -> port id
  const compOf = new Map(); // element index -> component
  const rigidTypes = { FLANGE: ['FLANGE_END_1', 'FLANGE_END_2', 'FLANGE_AXIS'], VALVE: ['VALVE_END_1', 'VALVE_END_2', 'VALVE_AXIS'], GASKET: ['GASKET_END_1', 'GASKET_END_2', 'GASKET_AXIS'] };
  let unknownRigids = 0;
  const combinedRigids = [];
  const weightless = [];
  for (const e of els) {
    let a = pos.get(e.from); let b = pos.get(e.to);
    const shift = startShift.get(e.index);
    if (shift?.end === 'from') a = shift.point;
    if (shift?.end === 'to') b = shift.point;
    let c;
    if (e.kind === 'PIPE') {
      c = addComponent(uniqueId(`cii:${project}:el${e.index}`), 'PIPE', e, { raw: { 'CII-ELEMENT-TYPE': 'PIPE' } });
      addAnchor(c, 'EP1', a); addAnchor(c, 'EP2', b);
      addPort(c, 'PIPE_END_1', 'EP1', c.bore);
      addPort(c, 'PIPE_END_2', 'EP2', c.bore);
      addSegment(c, 'PIPE_AXIS', 'EP1', 'EP2');
      endPort.set(`${e.index}:from`, `${c.id}:PIPE_END_1`); endPort.set(`${e.index}:to`, `${c.id}:PIPE_END_2`);
      trace.push({ ciiElement: e.index, ciiNodes: `${e.from}-${e.to}`, uxmlId: c.id, uxmlType: 'PIPE', position: `${posText(a)} -> ${posText(b)}`, note: `OD ${e.od} wall ${e.wall}` });
    } else if (e.kind === 'RIGID') {
      const rec = model.rigids[e.ptr.rigid - 1];
      const kg = rec.weightN / G;
      const label = rigidLabel(a, b);
      const stated = RIGID_TYPES[rec.type] || '';
      if (label && !RIGID_TYPE_FITS[label.type].includes(rec.type)) diag('error', 'CII_UXML_TRACE_MISMATCH', `Rigid ${e.from}-${e.to}: the trace names ${label.type} ${label.id}, but the CII states type ${rec.type}${stated ? ` (${stated.toLowerCase()})` : ''}.`, { element: e.index });
      const type = label ? label.type : (rigidTypes[stated] ? stated : 'UNKNOWN');
      if (type === 'UNKNOWN') { if (stated) combinedRigids.push(`${e.from}-${e.to} (${stated.toLowerCase()})`); else unknownRigids += 1; }
      const [p1, p2, seg] = rigidTypes[type] || ['RIGID_END_1', 'RIGID_END_2', 'RIGID_AXIS'];
      c = addComponent(uniqueId(label ? label.id : `cii:${project}:el${e.index}`), type, e, { raw: { 'CII-ELEMENT-TYPE': 'RIGID', WEIGHT: r6(kg), 'CII-RIGID-WEIGHT-N': rec.weightN, 'CII-RIGID-TYPE': rec.type, ...(stated ? { 'CII-RIGID-TYPE-NAME': stated } : {}), LENGTH: r6(e.length), ...(label?.merged?.length ? { 'CII-MERGED-GASKETS': label.merged.join(' ') } : {}) } });
      addAnchor(c, 'EP1', a); addAnchor(c, 'EP2', b);
      addPort(c, p1, 'EP1', c.bore);
      addPort(c, p2, 'EP2', c.bore);
      addSegment(c, seg, 'EP1', 'EP2');
      endPort.set(`${e.index}:from`, `${c.id}:${p1}`); endPort.set(`${e.index}:to`, `${c.id}:${p2}`);
      if (rec.weightN === 0) weightless.push(`${e.from}-${e.to}`);
      trace.push({ ciiElement: e.index, ciiNodes: `${e.from}-${e.to}`, uxmlId: c.id, uxmlType: type, position: `${posText(a)} -> ${posText(b)}`, note: `rigid ${fmt(rec.weightN)} N = ${fmt(kg)} kg${label ? ' (type from the stage 1 trace)' : stated ? ` (CII type ${rec.type}, ${stated.toLowerCase()})` : ''}${label?.merged?.length ? `; gasket ${label.merged.join(', ')} merged into it by the engine` : ''}` });
    } else {
      const rec = model.reducers[e.ptr.reducer - 1];
      const { od: od2, wall: wall2 } = sectionAt({ el: e, end: 'to' });
      if (!(od2 > 0)) { diag('error', 'CII_UXML_SECTION_MISSING', `Reducer ${e.from}-${e.to} states no second OD.`, { element: e.index }); continue; }
      const largeAtFrom = e.od >= od2;
      const large = largeAtFrom ? { od: e.od, wall: e.wall, p: a, end: 'from' } : { od: od2, wall: wall2, p: b, end: 'to' };
      const small = largeAtFrom ? { od: od2, wall: wall2, p: b, end: 'to' } : { od: e.od, wall: e.wall, p: a, end: 'from' };
      const label = reducerLabel(a, b);
      c = addComponent(uniqueId(label ? label.id : `cii:${project}:el${e.index}`), 'REDUCER', e, {
        od: large.od, raw: { 'CII-ELEMENT-TYPE': 'REDUCER', 'CII-REDUCER-ALPHA': rec.alpha },
        geometry: { odMm: large.od, wallThicknessMm: large.wall, reducerSmallOdMm: small.od, reducerSmallWallThicknessMm: small.wall },
      });
      addAnchor(c, 'EP1', large.p); addAnchor(c, 'EP2', small.p);
      addPort(c, 'REDUCER_END_1', 'EP1', boreOf(large.od));
      addPort(c, 'REDUCER_END_2', 'EP2', boreOf(small.od));
      addSegment(c, 'REDUCER_AXIS', 'EP1', 'EP2');
      endPort.set(`${e.index}:${large.end}`, `${c.id}:REDUCER_END_1`); endPort.set(`${e.index}:${small.end}`, `${c.id}:REDUCER_END_2`);
      trace.push({ ciiElement: e.index, ciiNodes: `${e.from}-${e.to}`, uxmlId: c.id, uxmlType: 'REDUCER', position: `${posText(a)} -> ${posText(b)}`, note: `OD ${large.od} -> ${small.od}` });
    }
    compOf.set(e.index, c);
  }
  if (weightless.length) diag('warning', 'CII_UXML_RIGID_WEIGHTLESS', `${weightless.length} rigid element(s) have weight 0 in the CII and are written with WEIGHT 0: ${weightless.slice(0, 5).join(', ')}${weightless.length > 5 ? ', ...' : ''}.`);
  if (unknownRigids) diag('warning', 'CII_UXML_RIGID_TYPE_UNKNOWN', `${unknownRigids} rigid element(s) are written as UNKNOWN: their CII records state no type (valve, flange)${labels.length ? ' and the trace names none' : ''}.`);
  if (combinedRigids.length) diag('warning', 'CII_UXML_RIGID_COMBINED', `${combinedRigids.length} rigid element(s) hold more than one component, which UXML has no type for; written as UNKNOWN with CII-RIGID-TYPE-NAME: ${some(combinedRigids)}.`);
  if (labels.length && model.rigids.some((r) => r.weightN > 0)) diag('warning', 'CII_UXML_RIGID_WEIGHT_FROM_STAGE1', 'Rigid weights are read as N / 9.80665. A CII made by UXML -> CII holds kg x 10, so its rigids read 2% heavier than in the UXML it was made from.');
  if (diagnostics.some((d) => d.severity === 'error')) return done();

  const anchorIndex = new Map(doc.anchors.map((anchor) => [anchor.id, anchor]));
  for (const [node, type] of inlineSifs) {
    const ref = at.get(node)[0];
    const port = portById.get(endPort.get(`${ref.el.index}:${ref.end}`));
    markInlineSif(anchorIndex.get(port?.anchorId), type);
  }

  // ---- elbows on bend corners ----
  const bendProjections = [];
  for (const [n, { el, rec }] of bendAt) {
    const next = at.get(n).find((ref) => ref.el !== el);
    const corner = pos.get(n);
    const uIn = unit(sub(corner, pos.get(el.from)));
    const uOut = unit(sub(pos.get(next.end === 'from' ? next.el.to : next.el.from), corner));
    const angle = Math.acos(Math.max(-1, Math.min(1, dot(uIn, uOut)))) * 180 / Math.PI;
    if (angle < 0.01 || angle > MAX_BEND_DEG) { diag('error', 'CII_UXML_BEND_ANGLE', `Bend at node ${n} turns ${fmt(angle)} degrees; 0.01 to ${MAX_BEND_DEG} are written.`); continue; }
    let radius = rec.radius;
    if (!(radius > 0)) {
      const size = sizeOf(el.od);
      if (!size) { diag('error', 'CII_UXML_BEND_RADIUS_UNKNOWN', `Bend at node ${n} has radius 0 (CAESAR's long radius) and OD ${el.od} is not a standard pipe size.`); continue; }
      radius = r6(1.5 * size[1] * 25.4);
      el.defaultRadius = true;
    }
    if (rec.miters > 1) diag('warning', 'CII_UXML_MITER_NOT_CARRIED', `Bend at node ${n} is a ${rec.miters}-cut miter; written as a smooth elbow.`);
    const tangent = radius * Math.tan(angle * Math.PI / 360);
    const label = labelFor(['ELBOW'], corner);
    const ep1 = add(corner, uIn, -tangent); const ep2 = add(corner, uOut, tangent);
    const out = pos.get(next.end === 'from' ? next.el.to : next.el.from);
    const projection = next.el.kind === 'PIPE' ? sourceBendProjection(angle, rec.miters, pt(corner),
      [pt(ep1), pt(ep2)], [pt(pos.get(el.from)), pt(out)], POS_TOL_MM) : {};
    const snap = projection['PIPETOOLS-ELBOW-TOLERANCE-MM'];
    if (snap > 0) bendProjections.push(`${n} (${snap} mm)`);
    const c = addComponent(uniqueId(label ? label.id : `cii:${project}:bend${n}`), 'ELBOW', el, { raw: { 'CII-ELEMENT-TYPE': 'BEND', 'BEND-RADIUS-MM': radius, ANGLE: r6(angle), 'CII-BEND-NODES': rec.points.map((p) => p.node).join(' '), ...projection } });
    addAnchor(c, 'EP1', ep1); addAnchor(c, 'CP', corner); addAnchor(c, 'EP2', ep2);
    el.tangentEnd = tangent;
    next.el[next.end === 'from' ? 'tangentStart' : 'tangentEnd'] = (next.el[next.end === 'from' ? 'tangentStart' : 'tangentEnd'] || 0) + tangent;
    trace.push({ ciiElement: el.index, ciiNodes: `${n}`, uxmlId: c.id, uxmlType: 'ELBOW', position: posText(corner), note: `radius ${fmt(radius)} mm${el.defaultRadius ? ' (CII radius 0: long radius 1.5 x NPS)' : ''}, ${fmt(angle)} deg` });
  }
  const defaults = els.filter((e) => e.defaultRadius).length;
  if (bendProjections.length) diag('warning', 'CII_UXML_BEND_PROJECTION', `PipeTools receives a local bend fitting tolerance at CII node(s) ${some(bendProjections)}. The exchange keeps the nominal radii and source coordinates.`);
  if (defaults) diag('warning', 'CII_UXML_BEND_RADIUS_DEFAULT', `${defaults} bend(s) state radius 0; written with CAESAR's long radius, 1.5 x the nominal size.`);
  for (const e of els) {
    const t = (e.tangentStart || 0) + (e.tangentEnd || 0);
    if (t > e.length + POS_TOL_MM) diag('error', 'CII_UXML_BEND_DOES_NOT_FIT', `Element ${e.from}-${e.to} (${fmt(e.length)} mm) is shorter than the bend tangents at its ends (${fmt(t)} mm).`, { element: e.index });
  }
  for (const [n] of bendNodes) if (at.has(n)) diag('error', 'CII_UXML_BEND_NODE_IS_ELEMENT_NODE', `Bend point node ${n} is also an element node.`);

  // ---- joints, tees and olets ----
  for (const [n, list] of at) {
    const j = junction.get(n);
    const key = (ref) => endPort.get(`${ref.el.index}:${ref.end}`);
    if (!j) { if (list.length === 2) link(key(list[0]), key(list[1])); continue; }
    const run = { ...j.run[0].el, ...j.section }; const br = { ...j.branch.el, ...j.branchSection };
    if (j.kind === 'TEE') {
      const label = labelFor(['TEE'], pos.get(n));
      const c = addComponent(uniqueId(label ? label.id : `cii:${project}:tee${n}`), 'TEE', run, {
        branchBore: boreOf(br.od), raw: { 'CII-ELEMENT-TYPE': 'TEE', 'CII-NODE': n, 'CII-SIF-TYPE': sifAt.get(n) ?? '' },
        geometry: { odMm: run.od, wallThicknessMm: run.wall, branchOdMm: br.od, branchWallThicknessMm: br.wall },
      });
      for (const role of ['EP1', 'CP', 'EP2', 'BP']) addAnchor(c, role, pos.get(n));
      for (const [role, anchor, bore] of [['TEE_RUN_IN', 'EP1', c.bore], ['TEE_RUN_OUT', 'EP2', c.bore], ['TEE_BRANCH_OUT', 'BP', c.branchBore]]) addPort(c, role, anchor, bore);
      addSegment(c, 'TEE_MAIN_RUN', 'EP1', 'EP2');
      link(key(j.run[0]), `${c.id}:TEE_RUN_IN`); link(key(j.run[1]), `${c.id}:TEE_RUN_OUT`); link(key(j.branch), `${c.id}:TEE_BRANCH_OUT`);
      trace.push({ ciiElement: '', ciiNodes: `${n}`, uxmlId: c.id, uxmlType: 'TEE', position: posText(pos.get(n)), note: `zero size at the node (a CII has no tee body); run ${run.od}, branch ${br.od}` });
    } else {
      const label = labelFor(['OLET'], pos.get(n));
      const c = addComponent(uniqueId(label ? label.id : `cii:${project}:olet${n}`), 'OLET', br, {
        bore: boreOf(br.od), branchBore: boreOf(br.od), raw: { 'CII-ELEMENT-TYPE': 'OLET', 'CII-NODE': n, 'CII-SIF-TYPE': sifAt.get(n) },
        geometry: { odMm: br.od, wallThicknessMm: br.wall },
      });
      addAnchor(c, 'EP1', j.tap); addAnchor(c, 'EP2', j.tap); addAnchor(c, 'CP', pos.get(n)); addAnchor(c, 'BP', j.tap);
      addPort(c, 'OLET_HEADER_TAP', 'EP1', boreOf(br.od));
      addPort(c, 'OLET_BRANCH_OUT', 'EP2', boreOf(br.od));
      addSegment(c, 'OLET_BRANCH', 'EP1', 'EP2');
      link(key(j.run[0]), key(j.run[1])); link(key(j.branch), `${c.id}:OLET_BRANCH_OUT`);
      trace.push({ ciiElement: '', ciiNodes: `${n}`, uxmlId: c.id, uxmlType: 'OLET', position: posText(j.tap), note: `on the header surface; branch ${br.od} on header ${run.od}` });
    }
  }

  // ---- supports ----
  const restraintsAt = new Map();
  const repeated = new Set();
  const atBendEnd = [];
  for (const e of els) {
    const rec = e.ptr.restraint > 0 ? model.restraints[e.ptr.restraint - 1] : null;
    for (const s of rec?.slots || []) {
      if (!restraintsAt.has(s.node)) restraintsAt.set(s.node, []);
      const had = restraintsAt.get(s.node);
      if (had.some((x) => ['type', 'stiffness', 'gap', 'friction', 'cnode'].every((k) => x[k] === s[k]) && x.cosines.join() === s.cosines.join())) { repeated.add(s.node); continue; }
      had.push({ ...s, el: e });
    }
  }
  if (repeated.size) diag('warning', 'CII_UXML_RESTRAINT_REPEATED', `Node(s) ${some([...repeated])} state the same restraint more than once; written once.`);
  // A guide (8) or limit stop (9) takes its direction from the element that carries it, and a support has one certain
  // host: guides carried by elements in different directions at one node are written as two supports.
  const dirOf = (el) => unit(sub(pos.get(el.to), pos.get(el.from)));
  const inLine = (a, b) => Math.abs(dot(dirOf(a), dirOf(b))) >= IN_LINE_COS;
  const supportGroups = [];
  for (const [n, all] of restraintsAt) {
    const groups = [{ n, slots: [], aim: null }];
    for (const s of all) {
      const aims = [8, 9].includes(Math.round(s.type)) && pos.has(n);
      let group = aims ? groups.find((g) => !g.aim || inLine(g.aim, s.el)) : groups[0];
      if (!group) { group = { n, slots: [], aim: null }; groups.push(group); }
      if (aims) group.aim ??= s.el;
      group.slots.push(s);
    }
    supportGroups.push(...groups);
  }
  for (const { n, slots, aim } of supportGroups) {
    if (bendNodes.has(n)) { diag('error', 'CII_UXML_BEND_NODE_RESTRAINT', `Node ${n} is a point on a bend; a restraint there is not written (stage 1 places supports on straight pipe and corners only).`); continue; }
    if (!pos.has(n)) { diag('error', 'CII_UXML_RESTRAINT_NODE_UNKNOWN', `A restraint names node ${n}, which no element uses.`); continue; }
    const p = pos.get(n);
    if (bendAt.has(n)) atBendEnd.push(n);
    // Host: a pipe ending at the node, else the rigid or reducer ending there (a support on a flange face).
    const endOf = (c, role) => doc.anchors.find((x) => x.id === `${c.id}:${role}`)?.point;
    const endsAt = (c) => ['EP1', 'EP2'].find((role) => endOf(c, role) && dist(endOf(c, role), p) <= POS_TOL_MM);
    // Not rounded: the editor refuses a station past the pipe's end, by however little.
    const fromEnds = (c) => ['EP1', 'EP2'].map((role) => dist(endOf(c, role), p));
    const stationOn = (c) => (fromEnds(c)[0] <= fromEnds(c)[1] ? 0 : dist(endOf(c, 'EP1'), endOf(c, 'EP2')));
    const ending = (at.get(n) || []).map((ref) => ({ el: ref.el, c: compOf.get(ref.el.index) })).filter((x) => x.c && endsAt(x.c));
    const hosts = ending.map((x) => x.c);
    // One host is certain, or the editor leaves the support loose: the pipe whose element carries the restraint, else
    // another pipe ending here. For a guide or limit stop that pipe must be in line with the element that carries it;
    // without one the rigid or reducer itself is the host, so the direction stays right. An olet's branch pipe starts on
    // the header's surface, not at the node; it is still the host of the guide it carries.
    const carrying = aim ?? slots[0].el;
    const carrier = compOf.get(carrying.index);
    const ownsIt = hosts.includes(carrier) || (aim && [aim.from, aim.to].includes(n));
    const fits = (x) => x.c.type === 'PIPE' && (!aim || inLine(x.el, aim));
    const host = hosts.length ? (ownsIt && carrier?.type === 'PIPE' ? carrier : null) || ending.find(fits)?.c || (ownsIt && carrier ? carrier : hosts[0]) : null;
    if (!host) { diag('error', 'CII_UXML_SUPPORT_NOT_HOSTED', `Node ${n}: no element component ends at the restraint node.`); continue; }
    const restraints = [];
    for (const s of slots) {
      if (s.cnode !== 0) { diag('error', 'CII_UXML_RESTRAINT_CNODE', `Node ${n}: restraint type ${s.type} connects to node ${s.cnode}; connected restraints are not written.`); continue; }
      if (s.stiffness < 0) { diag('error', 'CII_UXML_RESTRAINT_STIFFNESS_INVALID', `Node ${n}: restraint stiffness must be nonnegative.`); continue; }
      const code = Math.round(s.type);
      const stiff = s.stiffness > 0 && s.stiffness < RIGID_STIFFNESS ? s.stiffness : null;
      // UXML holds stiffness in N/mm; a CII in N/cm.
      const common = { gap: s.gap !== 0 ? s.gap : null, stiffness: stiff === null ? null : stiff / 10,
        ...(stiff === null ? { ciiRigidStiffnessNPerCm: s.stiffness } : {}),
        frictionCoefficient: s.friction, ciiRestraintCode: code };
      if (code === 1) restraints.push({ kind: 'ANCHOR', frame: 'GLOBAL', direction: '', unilateral: false, ...common });
      else if (code === 8) restraints.push({ kind: 'GUIDE', frame: 'PIPE', direction: 'LATERAL', unilateral: false, ...common });
      else if (code === 9) restraints.push({ kind: 'LINESTOP', frame: 'PIPE', direction: 'AXIAL', unilateral: false, ...common });
      else if (AXIS_CODES[code]) {
        if (cosinesFit(AXIS_CODES[code], s.cosines)) restraints.push({ ...axisRestraint(AXIS_CODES[code], model.izup), ...common });
        else diag('error', 'CII_UXML_RESTRAINT_SKEWED', `Node ${n}: restraint type ${code} names a global axis, but its direction cosines are ${s.cosines.join(', ')}; a skewed restraint is not written.`);
      } else diag('error', 'CII_UXML_RESTRAINT_TYPE_NOT_MAPPED', `Node ${n}: CII restraint type ${code} is not written (anchor, guide, limit and the X/Y/Z axes are).`);
      if (stiff !== null) diag('warning', 'CII_UXML_RESTRAINT_STIFFNESS', `Node ${n}: restraint type ${code} has stiffness ${stiff} N/cm, carried in UXML as ${stiff / 10} N/mm.`);
    }
    if (!restraints.length) continue;
    const name = nameOf.get(n) || slots.find((s) => s.tag)?.tag || `CII-${n}`;
    const clearanceAttributes = sourceClearanceAttributes(restraints, [endOf(host, 'EP1'), endOf(host, 'EP2')],
      aim ? [pos.get(aim.from), pos.get(aim.to)] : null);
    const c = addComponent(uniqueId(name), 'SUPPORT', slots[0].el, { supportKind: restraints[0].kind, subtype: restraints[0].kind, raw: { 'CII-ELEMENT-TYPE': 'RESTRAINT', 'CII-NODE': n, NAME: name, KIND: restraints[0].kind, 'CII-RESTRAINT-TAG': slots.map((s) => s.tag).filter(Boolean).join(' | '), ...clearanceAttributes }, geometry: {} });
    addAnchor(c, 'SUPPORT_POINT', p);
    addPort(c, 'SUPPORT_POINT', 'SUPPORT_POINT', c.bore);
    doc.segments.push({ id: `${c.id}:SEG`, componentId: c.id, type: 'SUPPORT_ASSOCIATION', startAnchorId: `${c.id}:SUPPORT_POINT`, endAnchorId: `${c.id}:SUPPORT_POINT`, supportAnchorId: `${c.id}:SUPPORT_POINT`, bore: c.bore, length: null, lengthUnit: 'MM', diagnostics: [] });
    c.segmentIds.push(`${c.id}:SEG`);
    c.supportId = `${c.id}:SUPPORT`;
    const [first, ...more] = restraints;
    doc.supports.push({
      id: c.supportId, componentId: c.id, supportAnchorId: `${c.id}:SUPPORT_POINT`, supportKind: first.kind,
      hostCandidates: [host, ...hosts.filter((h) => h !== host)].map((h) => ({ componentId: h.id, segmentId: `${h.id}:SEG`, stationMm: stationOn(h), distanceMm: hosts.includes(h) ? 0 : r6(Math.min(...fromEnds(h))), confidence: h === host ? 'EXPLICIT_ENGINEERING' : 'TOPOLOGY_INFERRED' })),
      restraint: { ...first, ...(more.length ? { additionalRestraints: more } : {}) }, diagnostics: [],
    });
    trace.push({ ciiElement: slots[0].el.index, ciiNodes: `${n}`, uxmlId: c.id, uxmlType: 'SUPPORT', position: posText(p), note: restraints.map((r) => `${r.kind}${r.direction ? ' ' + r.direction : ''}${r.unilateral ? ' one-way' : ''} (CII ${r.ciiRestraintCode})`).join(' + ') });
  }

  if (atBendEnd.length) diag('warning', 'CII_UXML_RESTRAINT_AT_BEND_CORNER', `${atBendEnd.length} restraint(s) sit on the node a bend ends at: ${some(atBendEnd)}. Their supports are written at the bend's corner, the position the CII states for that node; CAESAR II applies them at the bend's far end.`);

  // ---- trace rows that named nothing ----
  const unusedRows = componentRows.filter((l) => l.type !== 'PIPE' && !usedIds.has(l.id));
  if (unusedRows.length) diag('warning', 'CII_UXML_TRACE_ROWS_NOT_USED', `${unusedRows.length} trace row(s) lie on the model but name no component of that kind in the CII: ${some(unusedRows.map((l) => `${l.type} ${l.id}`), 8)}.`);

  // ---- named losses ----
  const restrained = new Set(els.flatMap((e) => (e.ptr.restraint > 0 ? model.restraints[e.ptr.restraint - 1].slots.map((s) => s.node) : [])));
  const namesLost = [...nameOf].filter(([n]) => !restrained.has(n)).map(([n, name]) => `${n} (${name})`);
  if (namesLost.length) diag('warning', 'CII_UXML_NODE_NAME_NOT_CARRIED', `${namesLost.length} node name(s) are on nodes without a restraint; UXML names supports and components, so they are not carried: ${some(namesLost)}.`);
  if (model.izup === 1) diag('warning', 'CII_UXML_Z_UP', 'The CII is Z up. UXML is Z up too, but UXML -> CII always writes a Y-up CII: the same model, with other axis names in its numbers and restraints.');
  diag('warning', 'CII_UXML_MATERIAL_NAME_UNKNOWN', 'A CII holds material numbers, not names: MATERIAL is blank and CII-MATERIAL-NUMBER carries the number.');
  if (els.some((e) => e.reals.slice(27, 30).some((v) => v !== 0) || e.reals.slice(32).some((v) => v !== 0))) diag('warning', 'CII_UXML_ELEMENT_VALUES_NOT_CARRIED', 'Some elements carry values beyond OD, wall, insulation, corrosion, T1-T9, P1-P9 and the two densities (for example modulus, Poisson ratio or hydro pressure); they are not carried.');
  return done();
}
