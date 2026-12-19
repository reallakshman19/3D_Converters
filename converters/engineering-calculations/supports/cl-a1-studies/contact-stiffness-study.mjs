#!/usr/bin/env node
/**
 * CL-A1 contact stiffness study (study only; no default is changed).
 *
 *   node converters/engineering-calculations/supports/cl-a1-studies/contact-stiffness-study.mjs [--check]
 *
 * Takes every "Fill from R50" case of the three slip checks (bolt seating, twist slip, shift and
 * twist slip) exactly as All inputs sends it, and solves it with CL-A1's own unchanged solvers at
 * several normal penalty stiffness values kn. kn is a numerical setting, not a material property:
 * a result can be trusted only where it stops changing as kn grows. For each case the receipt holds
 * convergence and the key result at every kn, and the change of that result between neighbouring kn.
 * --check: compares with the committed receipt and exits 1 on any difference.
 * The receipt holds no timings, so it is deterministic.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadApp, corpus } from '../cl-a1-fea-core/parity-check.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '../../../..');
const OUT = join(HERE, 'contact-stiffness-study.json');
export const KN_LEVELS = [100, 300, 1000, 3000, 10000, 30000, 100000];
const SLIP = ['normal', 'friction', 'vector'];
const sum = (list) => list.reduce((s, x) => s + (Number.isFinite(x?.force) ? x.force : 0), 0);
const round = (v) => (Number.isFinite(v) ? Number(v.toPrecision(10)) : null);

/** The step at the largest absolute rotation of the history or path (the peak of the twist). */
function peakStep(result) {
  const steps = Array.isArray(result?.steps) ? result.steps : [];
  let best = null;
  for (const s of steps) if (!best || Math.abs(s.rotation ?? 0) > Math.abs(best.rotation ?? 0)) best = s;
  return best;
}

/** Convergence and the key result of one solve, in the units the solver reports. */
export function keyResult(check, result) {
  if (check === 'normal') {
    return { converged: result?.converged !== false, key: round(sum(result?.contact)), boltForce: round(sum(result?.bolts)), peakVM: round(result?.peakVM) };
  }
  const steps = Array.isArray(result?.steps) ? result.steps : [];
  const peak = peakStep(result);
  const ok = peak?.accepted !== false;
  return {
    converged: result?.converged !== false,
    accepted: steps.filter((s) => s.accepted !== false).length,
    steps: steps.length,
    key: ok ? round(peak?.torque) : null,
    normal: ok ? round(peak?.normal) : null,
    ...(check === 'vector' ? { axialForce: ok ? round(peak?.axialForce) : null } : {}),
  };
}

function solveAt(app, check, input, kn) {
  try {
    return keyResult(check, app.solvers[check]({ ...structuredClone(input), kn }));
  } catch (e) {
    return { converged: null, error: e.message };
  }
}

/** Relative change of the key result between neighbouring kn levels where both converged. */
export function changes(runs) {
  const out = [];
  for (let i = 1; i < runs.length; i++) {
    const a = runs[i - 1], b = runs[i];
    const both = a.converged && b.converged && Number.isFinite(a.key) && Number.isFinite(b.key);
    const scale = Math.max(Math.abs(a.key ?? 0), Math.abs(b.key ?? 0));
    out.push(both && scale > 0 ? round(Math.abs(b.key - a.key) / scale) : null);
  }
  return out;
}

function studyCase(app, [id, check, input]) {
  const runs = KN_LEVELS.map((kn) => ({ kn, ...solveAt(app, check, input, kn) }));
  return { id, check, trialKn: input.kn, runs, relativeChange: changes(runs) };
}

/** Tally of converged cases per kn, per check and in total. */
export function tally(rows) {
  return KN_LEVELS.map((kn, i) => {
    const per = Object.fromEntries(SLIP.map((c) => [c, rows.filter((r) => r.check === c && r.runs[i].converged).length]));
    return { kn, converged: rows.filter((r) => r.runs[i].converged).length, of: rows.length, ...per };
  });
}

const VALIDATORS = { annulus: ['continuum-fea.mjs', 'validateAnnulus'], split: ['split-continuum.mjs', 'validateSplit'], normal: ['contact-continuum.mjs', 'validateContact'], friction: ['friction-continuum.mjs', 'validateFriction'], vector: ['vector-friction.mjs', 'validateVector'], local: ['local-continuum.mjs', 'validateLocal'], joint: ['joint-geometry.mjs', 'validateJoint'] };

/** The same validators parity-check.mjs attaches, so the corpus holds the cases the page would run. */
async function withValidators(app) {
  const validators = {};
  for (const [id, [file, name]] of Object.entries(VALIDATORS)) {
    const fn = (await import(pathToFileURL(join(REPO, 'converters/engineering-calculations/supports/cl-a1', file)).href))[name];
    validators[id] = (c) => fn(c);
  }
  return { ...app, validators };
}

async function main() {
  const app = await withValidators(await loadApp(REPO));
  const cases = corpus(app).filter(([id, check]) => id.startsWith('r50-fill-') && SLIP.includes(check));
  const rows = cases.map((c) => studyCase(app, c));
  const receipt = { schema: 'CL-A1-contact-stiffness-study.v1', knLevels: KN_LEVELS, cases: rows.length, tally: tally(rows), rows };
  const text = `${JSON.stringify(receipt, null, 1)}\n`;
  for (const t of receipt.tally) console.log(`kn ${String(t.kn).padStart(6)}: ${t.converged}/${t.of} converge (normal ${t.normal}, friction ${t.friction}, vector ${t.vector})`);
  if (process.argv.includes('--check')) {
    const same = readFileSync(OUT, 'utf8') === text;
    console.log(same ? 'receipt matches' : 'receipt DIFFERS', OUT);
    process.exit(same ? 0 : 1);
  }
  writeFileSync(OUT, text);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
