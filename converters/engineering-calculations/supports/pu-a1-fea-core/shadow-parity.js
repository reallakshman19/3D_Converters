/* PU-A1 R10 to fea-core shadow parity (classic worker script).
   Inlined into pu-a1-r10.html by scripts/build-fea-core-bundle.mjs and
   appended to the R10 worker after rg-worker-source and the fea-core bundle
   only when "Shadow parity check on fea-core" is ticked.
   Authority: R10's built-in solver stays the result of record. fea-core runs
   the same case through the PU-A1 adapter with R10's own design screens and
   is compared step by step; nothing in the R10 result is replaced.
   Oracle class: implementation-coupled equivalence (fea-core's adapter was
   ported from R10). Agreement shows the two solvers give the same path; it is
   not physical validation. */
const RGFeaCoreParity = (() => {
  const SCHEMA = 'PU-A1-fea-core-shadow-parity.v1';
  const AUTHORITY = 'R10 built-in solver remains the result of record; fea-core is a shadow comparison only.';
  // Same fields and limits as fea-core's own full-model and seat parity tests (Advanced_Analysis PRs 247 and 248).
  const STEP_FIELDS = ['stage', 'payload_kN', 'vertical_kN', 'commandTorque_Nmm', 'theta_deg', 'tx', 'ty', 'leg_N', 'rawLeg_N', 'guideForce_N', 'seatOpen', 'guideSide', 'seatGap_mm', 'guideOffset_mm', 'draw_mm', 'active', 'slipping', 'frictionSlipping', 'maxStress_MPa', 'memberStress_MPa', 'upper_Nmm', 'lower_Nmm', 'actuator_Nmm', 'work_Nmm', 'energy_Nmm', 'dissipation_Nmm', 'forceError_N', 'momentError_Nmm'];
  const EXACT = ['stage', 'seatOpen', 'guideSide', 'active', 'slipping', 'frictionSlipping'];
  const BASE_TOLERANCE = {
    payload_kN: ['rel', 1e-12], vertical_kN: ['rel', 1e-12], commandTorque_Nmm: ['rel', 1e-12],
    theta_deg: ['abs', 1e-6, 'force'], tx: ['abs', 1e-6, 'force'], ty: ['abs', 1e-6, 'force'], seatGap_mm: ['abs', 1e-6, 'force'], guideOffset_mm: ['abs', 1e-6, 'force'], draw_mm: ['abs', 1e-6, 'force'],
    leg_N: ['abs', 1e-3, 'force'], rawLeg_N: ['abs', 1e-3, 'force'], guideForce_N: ['abs', 1e-3, 'force'], forceError_N: ['abs', 1e-3, 'force'],
    maxStress_MPa: ['abs', 1e-4, 'force'], memberStress_MPa: ['abs', 1e-4, 'force'],
    upper_Nmm: ['abs', 0.1, 'force'], lower_Nmm: ['abs', 0.1, 'force'], actuator_Nmm: ['abs', 0.1, 'force'], momentError_Nmm: ['abs', 0.1, 'force'],
    work_Nmm: ['abs', 1e-5, 'force'], energy_Nmm: ['abs', 1e-5, 'force'], dissipation_Nmm: ['abs', 1e-5, 'force'],
  };
  // Coupled seat (fea-core 0.4.0): seat displacement and force per leg.
  const SEAT_TOLERANCE = { 'seatFeedback.displacement_mm': ['abs', 1e-6, 'force'], 'seatFeedback.force_N': ['abs', 1e-3, 'force'] };
  const REFERENCE_FORCE_TOL = 1e-3;
  const MAX_LISTED = 10;

  /* Both solvers stop Newton at the entered force tolerance, so limits that
     follow from residual size scale with forceTol above the 1e-3 N basis. */
  function tolerances(c) {
    const f = Math.max(1, (c?.analysis?.forceTol ?? REFERENCE_FORCE_TOL) / REFERENCE_FORCE_TOL);
    return Object.fromEntries(Object.entries({ ...BASE_TOLERANCE, ...SEAT_TOLERANCE }).map(([k, [kind, tol, scale]]) => [k, [kind, scale ? tol * f : tol]]));
  }

  /** Reason the case cannot be compared on this engine version, or null. */
  function notComparable(c, r10, historyOptions) {
    if (historyOptions?.pauseAfter || historyOptions?.resume) return 'Paused or resumed checkpoint paths are not compared in shadow mode; run without a pause.';
    if (r10?.installedReplay?.ok) return 'R10 used the installed-state replay receipt, which the fea-core adapter does not support.';
    return null;
  }

  function limitFor([kind, tol], expected) {
    return kind === 'rel' ? tol * Math.max(1, Math.abs(expected)) : tol;
  }

  function compareValue(acc, where, field, r10Value, feaValue, tol) {
    if (EXACT.includes(field)) {
      acc.values++;
      if (JSON.stringify(r10Value) !== JSON.stringify(feaValue)) acc.mismatch({ ...where, field, r10: r10Value, feaCore: feaValue, difference: null, limit: 'exact' });
      return;
    }
    const a = [r10Value].flat();
    const b = [feaValue].flat();
    if (a.length !== b.length) { acc.mismatch({ ...where, field, r10: r10Value, feaCore: feaValue, difference: null, limit: 'same length' }); return; }
    a.forEach((v, i) => {
      acc.values++;
      const d = Math.abs(v - b[i]);
      const limit = limitFor(tol[field], v);
      acc.max[field] = Math.max(acc.max[field] ?? 0, Number.isFinite(d) ? d : Infinity);
      if (!(d <= limit)) acc.mismatch({ ...where, field: a.length > 1 ? `${field}[${i}]` : field, r10: v, feaCore: b[i], difference: d, limit });
    });
  }

  function accumulator() {
    const acc = { values: 0, count: 0, max: {}, listed: [] };
    acc.mismatch = (m) => { acc.count++; if (acc.listed.length < MAX_LISTED) acc.listed.push(m); };
    return acc;
  }

  function compareHeaders(acc, r10, fea) {
    for (const k of ['status', 'cutbacks']) {
      acc.values++;
      if (r10[k] !== fea[k]) acc.mismatch({ step: null, stage: null, field: k, r10: r10[k], feaCore: fea[k], difference: null, limit: 'exact' });
    }
    acc.values++;
    if (r10.steps.length !== fea.steps.length) acc.mismatch({ step: null, stage: null, field: 'acceptedSteps', r10: r10.steps.length, feaCore: fea.steps.length, difference: null, limit: 'exact' });
  }

  /* Coupled seat: the seat's own displacement and force per leg, when either
     side has an active seat (R10 keeps them in sectionAudit.seatFeedback). */
  function compareSeat(acc, where, r10Step, feaStep, tol) {
    const a = r10Step.sectionAudit?.seatFeedback;
    const b = feaStep.seatFeedback;
    if (!a?.active && !b?.active) return;
    if (!a?.active || !b?.active) { acc.mismatch({ ...where, field: 'seatFeedback.active', r10: !!a?.active, feaCore: !!b?.active, difference: null, limit: 'exact' }); return; }
    for (const k of ['displacement_mm', 'force_N']) compareValue(acc, where, `seatFeedback.${k}`, a[k], b[k], tol);
  }

  function compareEnergy(acc, r10, fea, tol) {
    if (!r10.energy && !fea.energy) return;
    if (!r10.energy || !fea.energy) { acc.mismatch({ step: null, stage: 'service', field: 'energy', r10: r10.energy, feaCore: fea.energy, difference: null, limit: 'both present' }); return; }
    for (const k of ['work', 'recoverable', 'dissipation']) compareValue(acc, { step: null, stage: 'service energy' }, `energy.${k}`, r10.energy[k], fea.energy[k], { ...tol, [`energy.${k}`]: tol.work_Nmm });
  }

  /** Compares an R10 result with a fea-core adapter result for case c. */
  function compareRuns(c, r10, fea) {
    const tol = tolerances(c);
    const acc = accumulator();
    compareHeaders(acc, r10, fea);
    const n = Math.min(r10.steps.length, fea.steps.length);
    for (let i = 0; i < n; i++) {
      const where = { step: i, stage: r10.steps[i].stage };
      for (const field of STEP_FIELDS) compareValue(acc, where, field, r10.steps[i][field], fea.steps[i][field], tol);
      compareSeat(acc, where, r10.steps[i], fea.steps[i], tol);
    }
    compareEnergy(acc, r10, fea, tol);
    return {
      status: acc.count ? 'FAIL' : 'PASS',
      summary: { r10Status: r10.status, feaCoreStatus: fea.status, r10Steps: r10.steps.length, feaCoreSteps: fea.steps.length, r10Cutbacks: r10.cutbacks, feaCoreCutbacks: fea.cutbacks, stepsCompared: n, valuesCompared: acc.values, mismatches: acc.count },
      maxDifference: acc.max,
      firstMismatches: acc.listed,
      tolerances: tol,
    };
  }

  function engineIdentity(bundle) {
    const b = bundle ?? (typeof FeaCorePuA1 === 'object' ? FeaCorePuA1 : null);
    return b ? { bundle: b.BUNDLE, adapter: b.UBOLT_ADAPTER ?? null } : null;
  }

  /** Screens hook: R10's own section and carrier screens on fea-core states.
      With a progressive seat, fea-core's seat profiles go in too, so R10's
      terminal biaxial screen sees the same seat moments. */
  function r10Screens(solver, c) {
    return (v) => ({ sectionAudit: solver.sectionChecks(c, v.mesh, v, v.ends, v.memberElements, v.elements, v.memberRest, v.seatProfiles ?? null), carrierAudit: solver.carrierAudit(c, v.contacts) });
  }

  /** Runs fea-core beside an R10 result. Never throws; never changes r10. */
  function shadow(c, r10, historyOptions, env = {}) {
    const bundle = env.bundle ?? (typeof FeaCorePuA1 === 'object' ? FeaCorePuA1 : null);
    const solver = env.solver ?? (typeof RGSolver === 'object' ? RGSolver : null);
    const base = { schema: SCHEMA, authority: AUTHORITY, engine: engineIdentity(bundle) };
    const reason = !bundle || !solver ? 'fea-core bundle or R10 solver not loaded in this worker.' : notComparable(c, r10, historyOptions);
    if (reason) return { ...base, status: 'NOT_COMPARABLE', reason };
    try {
      const fea = bundle.runUBolt(structuredClone(c), { screens: r10Screens(solver, c) });
      return { ...base, ...compareRuns(c, r10, fea), feaCoreWarnings: fea.warnings };
    } catch (err) {
      return { ...base, status: 'ERROR', reason: `fea-core run failed: ${String(err && err.message || err)}` };
    }
  }

  return Object.freeze({ SCHEMA, STEP_FIELDS, EXACT, tolerances, notComparable, compareRuns, r10Screens, shadow });
})();

/* Worker entry: same R10 call and messages as rg-worker-source, then the
   shadow comparison is attached as result.feaCoreParity. */
if (typeof self === 'object' && self && typeof RGSolver === 'object' && typeof postMessage === 'function') {
  self.onmessage = (e) => {
    const { case: c, inputHash, revision, historyOptions } = e.data;
    let result;
    try {
      result = RGSolver.run(c, (p) => postMessage({ progress: p, inputHash, revision }), historyOptions || {});
    } catch (err) {
      postMessage({ result: { status: 'Calculation error — inputs retained', warnings: [String(err)], steps: [] }, inputHash, revision });
      return;
    }
    postMessage({ progress: { stage: 'fea-core shadow parity run', accepted: result.steps?.length ?? 0, cutbacks: result.cutbacks ?? 0 }, inputHash, revision });
    result.feaCoreParity = RGFeaCoreParity.shadow(c, result, historyOptions || {});
    postMessage({ result, inputHash, revision });
  };
}
