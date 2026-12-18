// Round-trip helpers for the UXML <-> CII tests: run the XML->CII(2019) engine on a PSI XML,
// and compare two CII models by geometry (node numbers differ between the two files).
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const G = 9.80665;
// XML->CII(2019) as the app runs it writes rigid weights as kg x 10 (labelled N).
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
 * Returns counts of what does not match; `values` lists element value differences.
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
      const red = (m, e) => (e.ptr.reducer > 0 ? [e.od, m.reducers[e.ptr.reducer - 1].od2].sort((x, y) => x - y) : null);
      const ra = red(a, s.e); const rb = red(b, o.e);
      if (ra && rb) { if (!close(ra[0], rb[0]) || !close(ra[1], rb[1])) diffs.push(`reducer ${ra.join('/')} vs ${rb.join('/')}`); }
      else if (!close(s.e.od, o.e.od)) diffs.push(`od ${s.e.od}/${o.e.od}`);
      for (const k of ['wall', 'ca', 'insul']) if (!close(s.e[k], o.e[k]) && !(ra && rb && k === 'wall')) diffs.push(`${k} ${s.e[k]}/${o.e[k]}`);
      if (!close(s.e.temperatures[0], o.e.temperatures[0])) diffs.push(`T1 ${s.e.temperatures[0]}/${o.e.temperatures[0]}`);
      if (!close(s.e.pressures[0], o.e.pressures[0])) diffs.push(`P1 ${s.e.pressures[0]}/${o.e.pressures[0]}`);
      if (!close(s.e.fluidDensityKgM3, o.e.fluidDensityKgM3)) diffs.push(`fluid ${s.e.fluidDensityKgM3}/${o.e.fluidDensityKgM3}`);
      if (diffs.length) out.values.push(`${s.e.from}-${s.e.to}: ${diffs.join(', ')}`);
    }
  }
  for (const s of sb) if (!cover(s, sa, tol)) out.extraB.push(`${s.e.from}-${s.e.to}`);
  const pa = nodePositions(a); const pb = nodePositions(b);
  const txt = (p) => `${Math.round(p.x)},${Math.round(p.y)},${Math.round(p.z)}`;
  // Restraints by position (within tol) and code.
  const rlist = (m, pos) => m.restraints.flatMap((r) => r.slots).map((s) => ({ pts: [pos.get(s.node)], tag: Math.round(s.type) }));
  out.restraints = matchLists(rlist(a, pa), rlist(b, pb), tol);
  // Rigids by end positions; weight b = weight a x engine factor / g (within 0.5 N).
  const rig = (m, pos, scale) => m.elements.filter((e) => e.ptr.rigid > 0).map((e) => ({ pts: [pos.get(e.from), pos.get(e.to)], value: m.rigids[e.ptr.rigid - 1].weightN * scale }));
  out.rigids = matchLists(rig(a, pa, ENGINE_WEIGHT_FACTOR / G), rig(b, pb, 1), tol, 0.5);
  // Bends by corner position.
  const bend = (m, pos) => m.elements.filter((e) => e.ptr.bend > 0).map((e) => ({ pts: [pos.get(e.to)] }));
  out.bends = matchLists(bend(a, pa), bend(b, pb), tol);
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
