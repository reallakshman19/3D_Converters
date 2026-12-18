#!/usr/bin/env node
/**
 * PU-A1 parity check: the retired R10 solver against the page's fea-core solver.
 *
 *   node converters/engineering-calculations/supports/pu-a1-fea-core/parity-check.mjs [--check]
 *
 * PU-A1 runs fea-core as its only solver. R10, the solver it replaced, is kept
 * frozen in r10-reference.html (R10 as of commit 7673b3e) as a test oracle.
 *
 * Part 1, U-bolt path: for each case in parity-cases.json it runs R10's
 * RGSolver and the page's RGSolver (rg-worker-source, fea-core inside) and
 * compares them step by step with shadow-parity.js, the same fields and
 * limits as fea-core's own parity tests.
 *
 * Part 2, preload (PL) path: the page's PL worker (rg-worker-source +
 * pl-math-source + pl-coupled-source) against R10's (pl-worker-source +
 * pl-math-source + pl-coupled-source) for rigid and flexible members, four
 * seat options and the three preload modes; then the installed-state receipt
 * replayed in RG, unchanged and with a changed input: R10 and the page are
 * compared on the same R10 receipt (saved files keep working), and the
 * page's own receipt must replay too.
 *
 * Results go to parity-receipt.json. With --check it compares with the
 * committed receipt and exits 1 on any difference, or if any case's outcome
 * is not its expected one. The receipt holds no timings, so it is
 * deterministic; timings print to the console only.
 */
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = resolve(HERE, '../pu-a1-r10.html');
const REFERENCE = join(HERE, 'r10-reference.html');
const CASES = join(HERE, 'parity-cases.json');
const RECEIPT = join(HERE, 'parity-receipt.json');
const PRELOAD_FALSIFIERS = resolve(HERE, '../../../../agents/pu-a1-b5b-preload-falsifiers.mjs');
const Parity = createRequire(import.meta.url)('./shadow-parity.js');
const clone = (v) => JSON.parse(JSON.stringify(v));
const sha256 = (t) => createHash('sha256').update(t).digest('hex');

const scriptText = (html, id) => {
  const m = html.match(new RegExp(`<script[^>]*id="${id}"[^>]*>([\\s\\S]*?)</script>`));
  if (!m) throw new Error(`no script ${id}`);
  return m[1];
};

/** R10's workers from the frozen reference. */
export function loadReference(html) {
  const rg = new Function('self', 'structuredClone', `${scriptText(html, 'rg-worker-source')}\nreturn { RGSolver, PLReplay };`)({}, clone);
  const pl = new Function('self', 'structuredClone', `${scriptText(html, 'pl-worker-source')}\n${scriptText(html, 'pl-math-source')}\n${scriptText(html, 'pl-coupled-source')}\nreturn { PLCoupled };`)({}, clone);
  return { RGSolver: rg.RGSolver, PLCoupled: pl.PLCoupled };
}

/** The page's workers, composed as the page composes them (no DOM, no network). */
export function loadPage(html) {
  const rg = scriptText(html, 'rg-worker-source');
  const w = new Function('self', 'structuredClone', `${rg}\nreturn { RGSolver, FeaCorePuA1, PLReplay };`)({}, clone);
  const pl = new Function('self', 'structuredClone', `${rg}\n${scriptText(html, 'pl-math-source')}\n${scriptText(html, 'pl-coupled-source')}\nreturn { PLCoupled };`)({}, clone);
  return { ...w, PLCoupled: pl.PLCoupled };
}

/** Cases: the base fixture with dotted-path replacements. */
export function loadCases() {
  const spec = JSON.parse(readFileSync(CASES, 'utf8'));
  const base = JSON.parse(readFileSync(join(HERE, spec.base), 'utf8'));
  return spec.cases.map(({ id, group, patch, expect, note }) => {
    const c = structuredClone(base);
    applyPatch(c, patch);
    return { id, group, expect, note: note ?? null, patch, case: c };
  });
}

function applyPatch(c, patch, skip = () => false) {
  for (const [path, value] of Object.entries(patch)) {
    if (skip(path)) continue;
    const keys = path.split('.');
    keys.slice(0, -1).reduce((o, k) => o[k], c)[keys.at(-1)] = value;
  }
}

function compareCase(r10, page, item) {
  const t0 = performance.now();
  const a = r10.RGSolver.run(structuredClone(item.case));
  const t1 = performance.now();
  const b = page.RGSolver.run(structuredClone(item.case));
  const t2 = performance.now();
  return { parity: Parity.compareRuns(item.case, a, b), ms: { r10: t1 - t0, page: t2 - t1 } };
}

/* Falsifiers: copies of a passing page result, each changed just past one
   limit, must FAIL. Shows the comparison can see the differences it claims to. */
const FALSIFIERS = [
  ['leg force 2e-3 N off at step 5', (r) => { r.steps[5].leg_N = r.steps[5].leg_N.map((v, i) => (i ? v : v + 2e-3)); }],
  ['rotation 2e-6 deg off at the last step', (r) => { r.steps.at(-1).theta_deg += 2e-6; }],
  ['seat state flipped at step 3', (r) => { r.steps[3].seatOpen = r.steps[3].seatOpen.map((v, i) => (i ? v : !v)); }],
  ['stage renamed at step 0', (r) => { r.steps[0].stage = 'Renamed'; }],
  ['one accepted step missing', (r) => { r.steps.pop(); }],
  ['one cutback more', (r) => { r.cutbacks += 1; }],
];
const SEAT_FALSIFIER_CASE = 'seat-coupled-balanced';
const seat = (s) => s.sectionAudit.seatFeedback;
const SEAT_FALSIFIERS = [
  ['seat displacement 2e-6 mm off at step 5', (r) => { seat(r.steps[5]).displacement_mm = seat(r.steps[5]).displacement_mm.map((v, i) => (i ? v : v + 2e-6)); }],
  ['seat force 2e-3 N off at step 5', (r) => { seat(r.steps[5]).force_N = seat(r.steps[5]).force_N.map((v, i) => (i ? v : v + 2e-3)); }],
  ['seat reported inactive at step 5', (r) => { r.steps[5].sectionAudit.seatFeedback = { active: false, reason: 'falsifier' }; }],
];

function falsifierRecords(r10, page, item, falsifiers) {
  const a = r10.RGSolver.run(structuredClone(item.case));
  const b = page.RGSolver.run(structuredClone(item.case));
  return [{ change: 'none (control)', expected: 'PASS', status: Parity.compareRuns(item.case, a, b).status }, ...falsifiers.map(([change, edit]) => {
    const copy = structuredClone(b);
    edit(copy);
    return { change, expected: 'FAIL', status: Parity.compareRuns(item.case, a, copy).status };
  })];
}

function caseRecord(item, p) {
  return {
    id: item.id,
    group: item.group,
    expected: item.expect,
    note: item.note,
    status: p.status,
    summary: p.summary,
    maxDifference: p.maxDifference,
    firstMismatches: p.firstMismatches,
  };
}

/* ---- Part 2: preload (PL) path ----------------------------------------- */

/* PL result fields compared, with the same kind of limits as the RG steps. */
const PL_EXACT = ['termination', 'completed', 'strengthExceeded', 'cutbacks', 'kind'];
const PL_TOLERANCE = { F: 1e-3, F0: 1e-3, target: 1e-3, angle: 1e-6, dx: 1e-6, initialDraw: 1e-6, finalDraw: 1e-6, torque: 0.1, maxStress: 1e-4, targetError_pct: 1e-6 };
const RECEIPT_TOLERANCE = { forces: 1e-3 };

function maxAbs(a, b) {
  if (JSON.stringify(a) === JSON.stringify(b)) return 0; // includes both null (unknown preload)
  const x = [a].flat(Infinity), y = [b].flat(Infinity);
  if (x.some((v) => typeof v !== 'number') || y.some((v) => typeof v !== 'number')) return Infinity;
  if (x.length !== y.length) return Infinity;
  return x.reduce((m, v, i) => Math.max(m, Math.abs(v - y[i])), 0);
}

function comparePl(a, b) {
  const mismatches = [];
  const max = {};
  for (const k of PL_EXACT) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) mismatches.push({ field: k, r10: a[k], page: b[k] });
  if (a.steps.length !== b.steps.length) mismatches.push({ field: 'steps', r10: a.steps.length, page: b.steps.length });
  for (const [k, tol] of Object.entries(PL_TOLERANCE)) {
    max[k] = maxAbs(a[k], b[k]);
    if (!(max[k] <= tol)) mismatches.push({ field: k, r10: a[k], page: b[k], difference: max[k], limit: tol });
  }
  max['installedState.forces'] = maxAbs(a.installedState?.forces, b.installedState?.forces);
  if (!(max['installedState.forces'] <= RECEIPT_TOLERANCE.forces)) mismatches.push({ field: 'installedState.forces', difference: max['installedState.forces'], limit: RECEIPT_TOLERANCE.forces });
  return { status: mismatches.length ? 'FAIL' : 'PASS', maxDifference: max, mismatches: mismatches.slice(0, 10) };
}

/* The b5b preload falsifier's own configuration and case builders, read from
   that file so the PL matrix stays the one it audits. */
function preloadBuilders(html) {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
  const src = (id) => scripts.find((s) => s[1].includes(`id="${id}"`))[2];
  const A = new Function('self', `${src('worker-source')};return {DATA}`)({});
  const falsifier = readFileSync(PRELOAD_FALSIFIERS, 'utf8').split('\n');
  const cfg = new Function('x', 'A', `${falsifier.find((l) => l.includes('function cfg(wall,pressure,bc)'))};return cfg`)(A.DATA.initial, A);
  const seedLine = html.split('\n').find((l) => l.includes("const seed=()=>({schemaVersion:'PL-R01'"));
  const base = new Function(`${seedLine.slice(seedLine.indexOf('const seed='))};return seed()`)();
  const mk = new Function('clone', 'base', 'rg', 'mode', falsifier.find((l) => l.includes('const c={...clone(base)')).trim().replace(/^const c=/, 'return '));
  return { cfg, base, mk };
}

const SEAT_TEMPLATES = { coupled: 'seat-coupled-balanced', progressive: 'seat-progressive-level', ring: 'coupled-ring' };

function preloadRecords(r10, page, html, cases) {
  const { cfg, base, mk } = preloadBuilders(html);
  const rows = [];
  for (const model of ['Rigid reference', 'Flexible beam']) {
    for (const seatOption of ['none', 'coupled', 'progressive', 'ring']) {
      const rg = cfg(5, 0, 'Both restrained');
      rg.geometry.memberModel = model;
      rg.analysis.segments = 12;
      rg.analysis.steps = 4;
      rg.loads.payload = 0.05;
      if (seatOption !== 'none') applyPatch(rg, cases.find((c) => c.id === SEAT_TEMPLATES[seatOption]).patch, (p) => p.startsWith('analysis.'));
      const label = `${model} | seat ${seatOption}`;
      let receipts = null;
      for (const mode of ['target', 'turn', 'unknown']) {
        const c = mk(clone, base, rg, mode);
        const a = r10.PLCoupled.run(clone(c));
        const b = page.PLCoupled.run(clone(c));
        rows.push({ path: `${label} | preload ${mode}`, ...comparePl(a, b) });
        if (mode === 'target') receipts = { r10: a.installedState, page: b.installedState };
      }
      for (const changed of [false, true]) {
        const q = (receipt) => {
          const v = clone(rg);
          v.preload.left_N = receipt.forces[0];
          v.preload.right_N = receipt.forces[1];
          v.preload.installFriction = receipt.installFriction;
          v.portProvenance = { preloadTransfer: { installedState: clone(receipt) } };
          if (changed) v.geometry.carrierWall = 6;
          return v;
        };
        const a = r10.RGSolver.run(q(receipts.r10));
        const b = page.RGSolver.run(q(receipts.page));
        const cross = page.RGSolver.run(q(receipts.r10));
        /* Same R10 receipt into both solvers, so the comparison is of the solvers;
           the two PL runs' receipts differ by round-off (about 1e-8 N). */
        const parity = Parity.compareRuns(q(receipts.r10), a, cross);
        const replay = { r10: a.installedReplay?.ok ?? null, page: b.installedReplay?.ok ?? null, r10ReceiptOnPage: cross.installedReplay?.ok ?? null };
        const expectedOk = !changed;
        const ok = parity.status === 'PASS' && replay.r10 === expectedOk && replay.page === expectedOk && replay.r10ReceiptOnPage === expectedOk;
        rows.push({ path: `${label} | RG replay of installed state, ${changed ? 'input changed' : 'unchanged'}`, status: ok ? 'PASS' : 'FAIL', replay, maxDifference: parity.maxDifference, mismatches: parity.firstMismatches });
      }
    }
  }
  return rows;
}

function receiptOf(html, refHtml, page, records, falsifiers, seatFalsifiers, preload) {
  const manifest = JSON.parse(scriptText(html, 'fea-core-pu-a1-manifest'));
  const failed = records.filter((r) => r.status !== r.expected).map((r) => r.id);
  if (falsifiers.some((f) => f.status !== f.expected)) failed.push('falsifiers');
  if (seatFalsifiers.results.some((f) => f.status !== f.expected)) failed.push('seat falsifiers');
  for (const r of preload) if (r.status !== 'PASS') failed.push(`preload: ${r.path}`);
  return {
    schema: 'PU-A1-fea-core-parity-receipt.v2',
    authority: 'fea-core is the PU-A1 solver of record. R10 (frozen copy of commit 7673b3e) is the reference it is compared with. Oracle class: implementation-coupled equivalence; not physical validation.',
    app: { path: 'converters/engineering-calculations/supports/pu-a1-r10.html', workerSha256: sha256(scriptText(html, 'rg-worker-source')) },
    reference: {
      path: 'converters/engineering-calculations/supports/pu-a1-fea-core/r10-reference.html',
      commit: '7673b3e',
      sha256: Object.fromEntries(['rg-worker-source', 'pl-worker-source', 'pl-math-source', 'pl-coupled-source'].map((id) => [id, sha256(scriptText(refHtml, id))])),
    },
    engine: { bundle: page.FeaCorePuA1.BUNDLE, adapter: page.FeaCorePuA1.UBOLT_ADAPTER, classicSha256: manifest.outputs.classic.sha256 },
    stepFields: Parity.STEP_FIELDS,
    exactFields: Parity.EXACT,
    preloadFields: { exact: PL_EXACT, tolerance: PL_TOLERANCE, installedStateForces_N: RECEIPT_TOLERANCE.forces },
    result: failed.length ? 'FAIL' : 'PASS',
    failedCases: failed,
    cases: records,
    falsifiers: { case: 'history-base', results: falsifiers },
    seatFalsifiers,
    preload,
  };
}

function main() {
  const check = process.argv.includes('--check');
  const html = readFileSync(APP, 'utf8');
  const refHtml = readFileSync(REFERENCE, 'utf8');
  const r10 = loadReference(refHtml);
  const page = loadPage(html);
  const cases = loadCases();
  const records = cases.map((item) => {
    const run = compareCase(r10, page, item);
    console.log(`${item.id.padEnd(36)} ${run.parity.status.padEnd(6)} R10 ${run.ms.r10.toFixed(0)} ms, fea-core page ${run.ms.page.toFixed(0)} ms`);
    return caseRecord(item, run.parity);
  });
  const falsifiers = falsifierRecords(r10, page, cases[0], FALSIFIERS);
  const seatFalsifiers = { case: SEAT_FALSIFIER_CASE, results: falsifierRecords(r10, page, cases.find((c) => c.id === SEAT_FALSIFIER_CASE), SEAT_FALSIFIERS) };
  const preload = preloadRecords(r10, page, html, cases);
  for (const r of preload) console.log(`${r.status.padEnd(6)} ${r.path}`);
  const receipt = receiptOf(html, refHtml, page, records, falsifiers, seatFalsifiers, preload);
  const text = `${JSON.stringify(receipt, null, 2)}\n`;
  if (check) {
    if (readFileSync(RECEIPT, 'utf8') !== text) { console.error('parity-receipt.json differs from a fresh run.'); process.exit(1); }
  } else writeFileSync(RECEIPT, text);
  console.log(`PU-A1 R10 vs fea-core parity ${receipt.result}: ${records.length} cases, ${preload.length} preload paths${receipt.failedCases.length ? `; failed ${receipt.failedCases.join(', ')}` : ''}`);
  if (receipt.result !== 'PASS') process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
