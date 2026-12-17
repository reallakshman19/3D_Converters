#!/usr/bin/env node
/**
 * PU-A1 parity check: R10's built-in solver against the fea-core bundle.
 *
 *   node converters/engineering-calculations/supports/pu-a1-fea-core/parity-check.mjs [--check]
 *
 * Runs exactly what the page's worker runs when "Shadow parity check on
 * fea-core" is ticked: the rg-worker-source script, the inlined fea-core
 * bundle and the shadow-parity source, all read from pu-a1-r10.html and
 * evaluated together. For each case in parity-cases.json it runs R10, then
 * RGFeaCoreParity.shadow(), and records the outcome in parity-receipt.json.
 * With --check it compares with the committed receipt and exits 1 on any
 * difference, on any case whose outcome is not its expected one, or if the
 * shadow run changed the R10 result.
 *
 * The receipt holds no timings, so it is deterministic; timings print to
 * the console only.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = resolve(HERE, '../pu-a1-r10.html');
const CASES = join(HERE, 'parity-cases.json');
const RECEIPT = join(HERE, 'parity-receipt.json');

const scriptText = (html, id) => {
  const m = html.match(new RegExp(`<script[^>]*id="${id}"[^>]*>([\\s\\S]*?)</script>`));
  if (!m) throw new Error(`pu-a1-r10.html has no script ${id}`);
  return m[1];
};

/** The page's worker composition, evaluated as one script (no DOM, no network). */
export function loadWorker(html) {
  const source = [scriptText(html, 'rg-worker-source'), scriptText(html, 'fea-core-pu-a1-bundle'), scriptText(html, 'rg-fea-core-shadow-source')].join('\n');
  return new Function('self', `${source}\nreturn { RGSolver, FeaCorePuA1, RGFeaCoreParity };`)({});
}

/** Cases: the base fixture with dotted-path replacements. */
export function loadCases() {
  const spec = JSON.parse(readFileSync(CASES, 'utf8'));
  const base = JSON.parse(readFileSync(join(HERE, spec.base), 'utf8'));
  return spec.cases.map(({ id, group, patch, expect, note }) => {
    const c = structuredClone(base);
    for (const [path, value] of Object.entries(patch)) {
      const keys = path.split('.');
      const owner = keys.slice(0, -1).reduce((o, k) => o[k], c);
      owner[keys.at(-1)] = value;
    }
    return { id, group, expect, note: note ?? null, case: c };
  });
}

function runCase(w, item) {
  const t0 = performance.now();
  const r10 = w.RGSolver.run(structuredClone(item.case));
  const t1 = performance.now();
  const before = JSON.stringify(r10);
  const parity = w.RGFeaCoreParity.shadow(item.case, r10, {});
  const t2 = performance.now();
  return { r10Unchanged: JSON.stringify(r10) === before, parity, ms: { r10: t1 - t0, feaCore: t2 - t1 } };
}

/* Falsifiers: copies of a passing fea-core result, each changed just past one
   limit, must FAIL. Shows the comparison can see the differences it claims to. */
const FALSIFIERS = [
  ['leg force 2e-3 N off at step 5', (r) => { r.steps[5].leg_N = r.steps[5].leg_N.map((v, i) => (i ? v : v + 2e-3)); }],
  ['rotation 2e-6 deg off at the last step', (r) => { r.steps.at(-1).theta_deg += 2e-6; }],
  ['seat state flipped at step 3', (r) => { r.steps[3].seatOpen = r.steps[3].seatOpen.map((v, i) => (i ? v : !v)); }],
  ['stage renamed at step 0', (r) => { r.steps[0].stage = 'Renamed'; }],
  ['one accepted step missing', (r) => { r.steps.pop(); }],
  ['one cutback more', (r) => { r.cutbacks += 1; }],
];

/* Seat falsifiers, on a coupled seat case: the seat's own displacement and
   force are compared too. */
const SEAT_FALSIFIER_CASE = 'seat-coupled-balanced';
const SEAT_FALSIFIERS = [
  ['seat displacement 2e-6 mm off at step 5', (r) => { r.steps[5].seatFeedback.displacement_mm = r.steps[5].seatFeedback.displacement_mm.map((v, i) => (i ? v : v + 2e-6)); }],
  ['seat force 2e-3 N off at step 5', (r) => { r.steps[5].seatFeedback.force_N = r.steps[5].seatFeedback.force_N.map((v, i) => (i ? v : v + 2e-3)); }],
  ['seat reported inactive at step 5', (r) => { r.steps[5].seatFeedback = { active: false, reason: 'falsifier' }; }],
];

function falsifierRecords(w, item, falsifiers) {
  const r10 = w.RGSolver.run(structuredClone(item.case));
  const fea = w.FeaCorePuA1.runUBolt(structuredClone(item.case), { screens: w.RGFeaCoreParity.r10Screens(w.RGSolver, item.case) });
  const clean = w.RGFeaCoreParity.compareRuns(item.case, r10, fea).status;
  return [{ change: 'none (control)', expected: 'PASS', status: clean }, ...falsifiers.map(([change, edit]) => {
    const copy = structuredClone(fea);
    edit(copy);
    return { change, expected: 'FAIL', status: w.RGFeaCoreParity.compareRuns(item.case, r10, copy).status };
  })];
}

function caseRecord(item, run) {
  const p = run.parity;
  return {
    id: item.id,
    group: item.group,
    expected: item.expect,
    note: item.note,
    status: p.status,
    reason: p.reason ?? null,
    r10ResultUnchangedByShadow: run.r10Unchanged,
    summary: p.summary ?? null,
    maxDifference: p.maxDifference ?? null,
    firstMismatches: p.firstMismatches ?? [],
  };
}

function receiptOf(html, w, records, falsifiers, seatFalsifiers) {
  const manifest = JSON.parse(scriptText(html, 'fea-core-pu-a1-manifest'));
  const failed = records.filter((r) => r.status !== r.expected || !r.r10ResultUnchangedByShadow).map((r) => r.id);
  if (falsifiers.some((f) => f.status !== f.expected)) failed.push('falsifiers');
  if (seatFalsifiers.results.some((f) => f.status !== f.expected)) failed.push('seat falsifiers');
  return {
    schema: 'PU-A1-fea-core-parity-receipt.v1',
    authority: 'R10 built-in solver is the reference and stays the result of record. Oracle class: implementation-coupled equivalence; not physical validation.',
    app: { path: 'converters/engineering-calculations/supports/pu-a1-r10.html', r10WorkerSha256: createHash('sha256').update(scriptText(html, 'rg-worker-source')).digest('hex') },
    engine: { bundle: w.FeaCorePuA1.BUNDLE, adapter: w.FeaCorePuA1.UBOLT_ADAPTER, classicSha256: manifest.outputs.classic.sha256 },
    stepFields: w.RGFeaCoreParity.STEP_FIELDS,
    exactFields: w.RGFeaCoreParity.EXACT,
    result: failed.length ? 'FAIL' : 'PASS',
    failedCases: failed,
    cases: records,
    falsifiers: { case: 'history-base', results: falsifiers },
    seatFalsifiers,
  };
}

function main() {
  const check = process.argv.includes('--check');
  const html = readFileSync(APP, 'utf8');
  const w = loadWorker(html);
  const records = loadCases().map((item) => {
    const run = runCase(w, item);
    console.log(`${item.id.padEnd(36)} ${run.parity.status.padEnd(14)} R10 ${run.ms.r10.toFixed(0)} ms, fea-core ${run.ms.feaCore.toFixed(0)} ms`);
    return caseRecord(item, run);
  });
  const cases = loadCases();
  const falsifiers = falsifierRecords(w, cases[0], FALSIFIERS);
  const seatCase = cases.find((c) => c.id === SEAT_FALSIFIER_CASE);
  const seatFalsifiers = { case: SEAT_FALSIFIER_CASE, results: falsifierRecords(w, seatCase, SEAT_FALSIFIERS) };
  const receipt = receiptOf(html, w, records, falsifiers, seatFalsifiers);
  const text = `${JSON.stringify(receipt, null, 2)}\n`;
  if (check) {
    if (readFileSync(RECEIPT, 'utf8') !== text) { console.error('parity-receipt.json differs from a fresh run.'); process.exit(1); }
  } else writeFileSync(RECEIPT, text);
  console.log(`PU-A1 fea-core parity ${receipt.result}: ${records.length} cases${receipt.failedCases.length ? `; failed ${receipt.failedCases.join(', ')}` : ''}`);
  if (receipt.result !== 'PASS') process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
