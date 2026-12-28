#!/usr/bin/env node
/**
 * CL-A1 parity check: CL-A1's own FEA solvers against the fea-core CL-A1 bundle.
 *
 *   node converters/engineering-calculations/supports/cl-a1-fea-core/parity-check.mjs [--quick] [--check]
 *   node converters/engineering-calculations/supports/cl-a1-fea-core/parity-check.mjs --cl-a1-only --root <checkout> --out <file>
 *
 * Runs what the page runs when "Also solve on fea-core and compare" is ticked on
 * the FEA · all inputs tab: each case goes through All inputs (caseFromMaster), is
 * solved by CL-A1's own solver, then by fea-core's runClA1, and is compared by
 * fea-core-shadow.mjs (the same code the page uses).
 * Cases: every R50 FEA evidence case of the seven checks (embedded report), and
 * "Fill from R50" for every drawing size on each check it makes ready, with the
 * pressures and friction the page asks the user to type set to STUDY_INPUTS.
 * --quick: one case per check and joint model, two sizes (for the test file).
 * --check: compares with the committed receipt and exits 1 on any difference or
 *   any case that is not IDENTICAL, PASS, NEAR_ZERO, PATH_DIFFERS, NOT_CONVERGED or refused by both.
 * --cl-a1-only --root: CL-A1 result hashes only, from another checkout (main), to
 *   show CL-A1's own results are unchanged by this work. No fea-core needed.
 * The receipt holds no timings, so it is deterministic.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '../../../..');
const APP = 'converters/engineering-calculations/supports/cl-a1/';
const SOLVER_FILES = { annulus: ['continuum-fea.mjs', 'solveAnnulus'], split: ['split-continuum.mjs', 'solveSplit'], normal: ['contact-continuum.mjs', 'solveContact'], friction: ['friction-continuum.mjs', 'solveFriction'], vector: ['vector-friction.mjs', 'solveVector'], local: ['local-continuum.mjs', 'solveLocal'], joint: ['joint-continuum.mjs', 'solveJoint'] };

const arg = (argv, name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
const hash = (value) => createHash('sha256').update(JSON.stringify(value, (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v))).digest('hex').slice(0, 16);
const load = (root, file) => import(pathToFileURL(join(root, APP, file)).href);

export async function loadApp(root) {
  const solvers = {};
  for (const [id, [file, name]] of Object.entries(SOLVER_FILES)) solvers[id] = (await load(root, file))[name];
  return {
    solvers,
    fields: await load(root, 'fea-master-fields.mjs'),
    r50: await load(root, 'fea-master-r50.mjs'),
    history: await load(root, 'historical-preset.mjs'),
    source: await load(root, 'source-data.mjs'),
    html: readFileSync(join(root, APP, 'index.html'), 'utf8'),
  };
}

const block = (html, id) => html.match(new RegExp(`id="${id}">([\\s\\S]*?)</script>`))[1];
const blankBand = () => ({ sourcePopulationPending: true, geometry: {}, installation: { mode: 'closure' }, mu: null, splits: [[{}], [{}]] });

/**
 * Invented round numbers for this corpus only. The page has no built-in pressures or
 * friction; a user types them. These come from no calculation and recommend nothing.
 */
export const STUDY_INPUTS = Object.freeze({ mu: 0.35, pmin: 1.2, pmax: 2.5, pinstall: 5 });

function typeStudyInputs(state) {
  const { mu, ...pressures } = STUDY_INPUTS;
  for (const band of state.bands) { band.mu = mu; Object.assign(band.empirical, pressures); }
  return state;
}

function r50Design(app, db, nps) {
  const s = { schema: 'CL-A1.R02', serviceModel: 'empirical', inputPopulationMode: 'trial', assemblyBasis: 'drawing', source: {}, bands: [blankBand()], loads: {}, offset: [null, null, null], section: {}, welds: [], weldAllow: null };
  return app.history.applyAllHistory(s, db, { nps, blankBand }).ok ? typeStudyInputs(s) : null;
}

/** The parity corpus: [id, check, case] through All inputs, as the page sends it. */
export function corpus(app, { quick = false } = {}) {
  const F = app.fields;
  const report = JSON.parse(block(app.html, 'embedded-empirical-fea-report'));
  const seen = new Set();
  const cases = [];
  for (const f of report.cases.filter((x) => F.CHECK_MAPS[x.module])) {
    const key = f.module + (f.input.model ?? '') + (f.input.bearingIntegration ?? '');
    if (quick && seen.has(key)) continue;
    seen.add(key);
    cases.push([f.id, f.module, F.caseFromMaster(f.module, F.masterFromCase(f.module, f.input))]);
  }
  const db = app.source.parseSource(block(app.html, 'embedded-source-library'));
  const sizes = app.history.historicalSizes(db);
  for (const nps of quick ? [sizes[0], 8] : sizes) {
    const design = r50Design(app, db, nps);
    const filled = design && app.r50.r50Master(design);
    if (!filled?.ok) { cases.push([`r50-fill-nps-${nps}`, null, null]); continue; }
    for (const [id] of F.CHECKS) {
      const c = F.caseFromMaster(id, filled.values);
      if (!app.solvers[id] || validate(app, id, c).length) continue;
      cases.push([`r50-fill-nps-${nps}-${id}`, id, c]);
    }
  }
  return cases;
}

function validate(app, id, c) {
  const names = { annulus: 'validateAnnulus', split: 'validateSplit', normal: 'validateContact', friction: 'validateFriction', vector: 'validateVector', local: 'validateLocal', joint: 'validateJoint' };
  return app.validators[id](c, names[id]);
}

function attempt(fn) {
  try { return { result: fn() }; } catch (e) { return { error: e.message }; }
}

async function runCase(app, shadow, engine, [id, check, input]) {
  if (!check) return { id, check: null, verdict: 'NOT_FILLED' };
  const own = attempt(() => app.solvers[check](structuredClone(input)));
  const row = { id, check, clA1: own.error ? { error: own.error } : { hash: hash(own.result) } };
  if (!engine) return row;
  const fea = attempt(() => engine.runClA1(shadow.FEA_CORE_SOLVER[check], structuredClone(input)));
  const rec = shadow.shadowRecord(check, input, own.error ? { error: own.error } : own.result, fea.error ? { error: fea.error } : fea.result, engine.BUNDLE);
  if (own.error && !fea.error) rec.verdict = 'CL_A1_ONLY_REFUSED';
  const { verdict, convergence, values, identical, mismatches, pathDifferences, maxRelativeDifference, listed } = rec;
  return { ...row, solver: rec.solver, verdict, convergence, values, identical, mismatches, pathDifferences, maxRelativeDifference, listed };
}

async function main() {
  const argv = process.argv.slice(2);
  const root = resolve(arg(argv, '--root') ?? REPO);
  const clA1Only = argv.includes('--cl-a1-only');
  const quick = argv.includes('--quick');
  const app = await loadApp(root);
  app.validators = {};
  for (const [id, [file]] of Object.entries(SOLVER_FILES)) {
    const mod = id === 'joint' ? await load(root, 'joint-geometry.mjs') : await load(root, file);
    app.validators[id] = (c, name) => mod[name](c);
  }
  const shadow = clA1Only ? null : await load(REPO, 'fea-core-shadow.mjs');
  const engine = clA1Only ? null : (await load(REPO, 'fea-core-shadow-engine.mjs')).FeaCoreClA1;
  const rows = [];
  for (const c of corpus(app, { quick })) {
    const t = performance.now();
    rows.push(await runCase(app, shadow, engine, c));
    const r = rows.at(-1);
    console.log(`${r.id.padEnd(34)} ${String(r.check).padEnd(8)} ${r.verdict ?? r.clA1.hash ?? r.clA1.error} ${((performance.now() - t) / 1000).toFixed(1)} s`);
  }
  const tally = {};
  for (const r of rows) tally[r.verdict ?? 'CL_A1_ONLY'] = (tally[r.verdict ?? 'CL_A1_ONLY'] ?? 0) + 1;
  const receipt = { schema: 'CL-A1-fea-core-parity-receipt.v1', engine: engine?.BUNDLE ?? null, corpus: quick ? 'quick' : 'full', cases: rows.length, tally, rows };
  const text = `${JSON.stringify(receipt, null, 1)}\n`;
  const out = arg(argv, '--out') ?? join(HERE, quick ? 'parity-receipt-quick.json' : 'parity-receipt.json');
  if (argv.includes('--check')) {
    const bad = rows.filter((r) => !['IDENTICAL', 'PASS', 'NEAR_ZERO', 'PATH_DIFFERS', 'NOT_CONVERGED', 'BOTH_REFUSED'].includes(r.verdict));
    const same = readFileSync(out, 'utf8') === text;
    console.log(`${same ? 'receipt matches' : 'receipt DIFFERS from'} ${out}; ${bad.length} case(s) not IDENTICAL, PASS, NEAR_ZERO, PATH_DIFFERS, NOT_CONVERGED or refused by both.`);
    process.exit(same && !bad.length ? 0 : 1);
  }
  writeFileSync(out, text);
  console.log('tally', tally, '->', out);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
