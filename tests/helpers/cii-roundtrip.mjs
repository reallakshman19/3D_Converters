// Round-trip helpers for the UXML <-> CII tests: run the XML->CII(2019) engine on a PSI XML,
// and compare two CII models by geometry (node numbers differ between the two files).
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

// XML->CII(2019) as the app runs it writes rigid weights as kg x 10 (labelled N); stage 1 scales a
// rigid read from a CII so that its N comes back.
export const ENGINE_WEIGHT_FACTOR = 10;

export function findPython() {
  for (const exe of ['python', 'python3', 'py']) {
    const r = spawnSync(exe, ['--version'], { encoding: 'utf8' });
    if (r.status === 0) return exe;
  }
  return null;
}

/**
 * PSI XML text -> CII text, through the engine wrapper the app uses. Each run has its own temp folder:
 * the engine writes <stem>_final_enriched.xml to the system temp folder, so runs in parallel test
 * files would overwrite each other's file.
 */
export function runEngine(python, root, xmlText) {
  const dir = mkdtempSync(join(tmpdir(), 'cii-rt-'));
  const xml = join(dir, 'm.psi.xml'); const cii = join(dir, 'm.cii');
  writeFileSync(xml, xmlText);
  const run = spawnSync(python, [join(root, 'converters/scripts/xml_to_cii2019_contracted_direction.py'), '--input', xml, '--output', cii, '--coords-mode', 'first', '--weight-scale', String(ENGINE_WEIGHT_FACTOR)], { encoding: 'utf8', maxBuffer: 1 << 26, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', TMP: dir, TEMP: dir, TMPDIR: dir } });
  if (run.status !== 0) throw new Error(`engine failed: ${run.stderr.split('\n').slice(-6).join('\n')}`);
  return readFileSync(cii, 'utf8');
}

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a) => Math.hypot(a.x, a.y, a.z);
const dist = (a, b) => len(sub(a, b));

/** A Z-up model in the Y-up frame XML->CII(2019) writes: (X, Y, Z) -> (X, Z, -Y), restraint codes with it. */
export function toYUp(model) {
  if (model.izup !== 1) return model;
  const CODES = { 3: 4, 4: 3, 14: 18, 15: 14, 17: 15, 18: 17 };
  const turn = ([x, y, z]) => [x, z, -y];
  return {
    ...model, izup: 0,
    elements: model.elements.map((e) => ({ ...e, delta: turn(e.delta) })),
    coords: model.coords.map((c) => { const [x, y, z] = turn([c.x, c.y, c.z]); return { node: c.node, x, y, z }; }),
    restraints: model.restraints.map((r) => ({ ...r, slots: r.slots.map((s) => ({ ...s, type: CODES[s.type] ?? s.type })) })),
  };
}

/** Node positions (CII frame) from COORDS plus deltas. */
export function nodePositions(model) {
  const at = new Map();
  for (const e of model.elements) for (const [n, o, s] of [[e.from, e.to, 1], [e.to, e.from, -1]]) { if (!at.has(n)) at.set(n, []); at.get(n).push({ o, d: e.delta.map((v) => v * s) }); }
  const pos = new Map();
  for (const c of model.coords) {
    if (pos.has(c.node)) continue;
    pos.set(c.node, { x: c.x, y: c.y, z: c.z });
    const stack = [c.node];
    while (stack.length) { const n = stack.pop(); for (const { o, d } of at.get(n) || []) if (!pos.has(o)) { const p = pos.get(n); pos.set(o, { x: p.x + d[0], y: p.y + d[1], z: p.z + d[2] }); stack.push(o); } }
  }
  return pos;
}

function spans(model) {
  const pos = nodePositions(model);
  return model.elements.map((e) => ({ e, a: pos.get(e.from), b: pos.get(e.to) })).filter((s) => s.a && s.b && dist(s.a, s.b) > 1e-6);
}

/** Is span s covered by the union of spans in `others` (collinear, within tol)? Returns the covering pieces. */
function cover(s, others, tol) {
  const L = dist(s.a, s.b); const u = { x: (s.b.x - s.a.x) / L, y: (s.b.y - s.a.y) / L, z: (s.b.z - s.a.z) / L };
  const off = (q) => { const v = sub(q, s.a); const t = dot(v, u); return { t, d: len({ x: v.x - u.x * t, y: v.y - u.y * t, z: v.z - u.z * t }) }; };
  const pieces = [];
  for (const o of others) {
    const p = off(o.a); const q = off(o.b);
    if (p.d > tol || q.d > tol) continue;
    const lo = Math.max(0, Math.min(p.t, q.t)); const hi = Math.min(L, Math.max(p.t, q.t));
    if (hi - lo > tol) pieces.push({ lo, hi, o });
  }
  pieces.sort((x, y) => x.lo - y.lo);
  let reach = 0;
  for (const p of pieces) { if (p.lo > reach + tol) return null; reach = Math.max(reach, p.hi); }
  return reach >= L - tol ? pieces.map((p) => p.o) : null;
}

/**
 * Compare CII model `b` (the round trip) with `a` (the original) by geometry.
 * Returns counts of what does not match; `values` lists element value differences. Compared: OD,
 * wall, CA, insulation, T1-T9, P1-P9, fluid density, material number and reducer sizes on every
 * span; restraints (code, gap, friction, rigid or not), rigids (weight), bends (radius), reducers
 * (which span, angle, the two walls), SIF types and node names by position. Not compared: insulation density (the
 * engine writes its own; stage 1 warns) and rigid types (`rigidTypes` lists them; the engine writes none).
 */
export function compareCii(a, b, { tol = 1 } = {}) {
  const sa = spans(a); const sb = spans(b);
  const out = { spansA: sa.length, spansB: sb.length, uncoveredA: [], extraB: [], values: [], restraints: null, rigids: null, bends: null };
  const close = (x, y, t = 1e-3) => Math.abs(x - y) <= t * Math.max(1, Math.abs(x));
  for (const s of sa) {
    const by = cover(s, sb, tol);
    if (!by) { out.uncoveredA.push(`${s.e.from}-${s.e.to}`); continue; }
    for (const o of by) {
      const diffs = [];
      // A reducer may be walked the other way round: its two ODs are compared as a pair.
      const red = (m, e) => (e.ptr.reducer > 0 ? [[e.od, e.wall], [m.reducers[e.ptr.reducer - 1].od2, m.reducers[e.ptr.reducer - 1].wall2 || e.wall]].sort((x, y) => x[0] - y[0]).flat() : null);
      const ra = red(a, s.e); const rb = red(b, o.e);
      if (ra && rb) { if (ra.some((v, i) => !close(v, rb[i]))) diffs.push(`reducer ${ra.join('/')} vs ${rb.join('/')}`); }
      else if (!close(s.e.od, o.e.od)) diffs.push(`od ${s.e.od}/${o.e.od}`);
      for (const k of ['wall', 'ca', 'insul']) if (!close(s.e[k], o.e[k]) && !(ra && rb && k === 'wall')) diffs.push(`${k} ${s.e[k]}/${o.e[k]}`);
      for (let i = 0; i < 9; i++) {
        if (!close(s.e.temperatures[i], o.e.temperatures[i])) diffs.push(`T${i + 1} ${s.e.temperatures[i]}/${o.e.temperatures[i]}`);
        if (!close(s.e.pressures[i], o.e.pressures[i])) diffs.push(`P${i + 1} ${s.e.pressures[i]}/${o.e.pressures[i]}`);
      }
      if (s.e.materialNumber !== o.e.materialNumber) diffs.push(`material ${s.e.materialNumber}/${o.e.materialNumber}`);
      if (!close(s.e.fluidDensityKgM3, o.e.fluidDensityKgM3)) diffs.push(`fluid ${s.e.fluidDensityKgM3}/${o.e.fluidDensityKgM3}`);
      if (diffs.length) out.values.push(`${s.e.from}-${s.e.to}: ${diffs.join(', ')}`);
    }
  }
  for (const s of sb) if (!cover(s, sa, tol)) out.extraB.push(`${s.e.from}-${s.e.to}`);
  const pa = nodePositions(a); const pb = nodePositions(b);
  const txt = (p) => `${Math.round(p.x)},${Math.round(p.y)},${Math.round(p.z)}`;
  // Restraints by position (within tol), code, gap, friction and rigid or not.
  const tagOf = (r) => [Math.round(r.type), `gap ${Number(r.gap.toFixed(3))}`, `friction ${Number(r.friction.toFixed(3))}`, r.stiffness === 0 || r.stiffness >= 1e12 ? 'rigid' : `${r.stiffness} N/cm`].join(' ');
  const rlist = (m, pos) => m.restraints.flatMap((r) => r.slots).map((r) => ({ pts: [pos.get(r.node)], tag: tagOf(r) }));
  out.restraints = matchLists(rlist(a, pa), rlist(b, pb), tol);
  // Rigids by end positions and weight (N, within 0.05 or 1e-5 of it: the PSI weight has 3 decimals of kg).
  const rig = (m, pos) => m.elements.filter((e) => e.ptr.rigid > 0).map((e) => ({ pts: [pos.get(e.from), pos.get(e.to)], value: m.rigids[e.ptr.rigid - 1].weightN }));
  out.rigids = matchLists(rig(a, pa), rig(b, pb), tol, 0.05);
  out.rigidTypes = [a, b].map((m) => m.rigids.map((r) => r.type));
  // Bends by corner position and radius (0 is the long radius stage 2 writes out).
  const bend = (m, pos, long) => m.elements.filter((e) => e.ptr.bend > 0).map((e) => ({ pts: [pos.get(e.to)], value: m.bends[e.ptr.bend - 1].radius || long(e.od) }));
  const longRadius = { 60.3: 76.2, 88.9: 114.3, 114.3: 152.4, 168.3: 228.6, 219.1: 304.8, 273: 381, 323.9: 457.2, 355.6: 533.4 };
  out.bends = matchLists(bend(a, pa, (od) => longRadius[Number(od.toFixed(1))]), bend(b, pb, () => 0), tol, 0.05);
  // Reducers by the span that holds the record, and their angle.
  const red = (m, pos) => m.elements.filter((e) => e.ptr.reducer > 0).map((e) => ({ pts: [pos.get(e.from), pos.get(e.to)], value: m.reducers[e.ptr.reducer - 1].alpha }));
  out.reducers = matchLists(red(a, pa), red(b, pb), tol, 0.01);
  // SIF types and names by node position.
  const sif = (m, pos) => m.sifs.flatMap((r) => r.slots).filter((x) => pos.has(x.node)).map((x) => ({ pts: [pos.get(x.node)], tag: `SIF ${x.type}` }));
  out.sifs = matchLists(sif(a, pa), sif(b, pb), tol);
  const names = (m, pos) => { const seen = new Map(); for (const e of m.elements) { const n = e.ptr.nodename > 0 ? m.nodenames[e.ptr.nodename - 1] : null; if (n?.from) seen.set(e.from, n.from); if (n?.to) seen.set(e.to, n.to); } return [...seen].map(([node, name]) => ({ pts: [pos.get(node)], tag: name })); };
  const restrained = new Set(a.restraints.flatMap((r) => r.slots).map((r) => r.node));
  out.names = matchLists(names({ ...a, elements: a.elements }, pa).filter((x) => [...restrained].some((n) => pa.get(n) && dist(pa.get(n), x.pts[0]) <= tol)), names(b, pb), tol);
  out.text = txt;
  return out;
}

/** Match items of x to items of y: same tag, value within vtol, points within tol (in either order). */
function matchLists(x, y, tol, vtol = Infinity) {
  const used = new Set();
  const same = (p, q) => p.pts.length === q.pts.length && p.tag === q.tag && (vtol === Infinity || Math.abs(p.value - q.value) <= vtol)
    && (p.pts.every((pt, i) => dist(pt, q.pts[i]) <= tol) || (p.pts.length === 2 && dist(p.pts[0], q.pts[1]) <= tol && dist(p.pts[1], q.pts[0]) <= tol));
  const label = (p) => `${p.pts.map((q) => `${Math.round(q.x)},${Math.round(q.y)},${Math.round(q.z)}`).join('>')}${p.tag !== undefined ? `:${p.tag}` : ''}${p.value !== undefined ? `:${p.value.toFixed(1)}` : ''}`;
  const missing = [];
  for (const p of x) { const j = y.findIndex((q, k) => !used.has(k) && same(p, q)); if (j < 0) missing.push(label(p)); else used.add(j); }
  const extra = y.filter((_, k) => !used.has(k)).map(label);
  return { a: x.length, b: y.length, missing, extra };
}
