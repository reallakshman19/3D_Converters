// Step breakdowns for the B31.3 wall, bolt, empirical weight and AIV calcs. Every value is read from the
// result; nothing is worked out again here except a unit change (Pa to MPa). The formatter passes in its own
// { step, fmtVal }, so this file does not import it back.

const mpa = (pa) => (Number.isFinite(pa) ? pa / 1e6 : undefined);
const joiner = (fmtVal) => (...values) => values.map(fmtVal).join(' / ');

function toleranceFormula(fmtVal, tol) {
  if (!tol) return 'T = tm plus the mill under-tolerance';
  return tol.basis === 'percent' ? `T = tm / (1 - ${fmtVal(tol.percent)} / 100)` : `T = tm + ${fmtVal(tol.absoluteMm)}`;
}

function wallSteps({ step, fmtVal }, o, tolerance) {
  return [
    step('Pressure design thickness t', 't = P·D / (2·(S·E·W + P·Y))', o.pressureDesignThicknessMm, 'mm'),
    step('Allowances added c', 'c = corrosion + mechanical + erosion + other', o.totalAllowanceMm, 'mm'),
    step('Required minimum wall tm', 'tm = t + c', o.requiredMinimumThicknessMm, 'mm'),
    step('Required nominal wall T', toleranceFormula(fmtVal, tolerance), o.requiredNominalThicknessMm, 'mm'),
  ];
}

function b313ThicknessAnalysis(kit, o = {}, i = {}) {
  const { step, fmtVal } = kit;
  const pair = joiner(fmtVal);
  if (o.providedNominalThicknessMm === undefined) return wallSteps(kit, o, i.manufacturingTolerance);
  return [
    ...wallSteps(kit, o, i.manufacturingTolerance),
    step('Provided wall, thinnest as made', 'Provided nominal wall less the mill under-tolerance', pair(o.providedNominalThicknessMm, o.minimumAsManufacturedThicknessMm), 'mm'),
    step('Margin / utilization', 'Thinnest as made less tm / tm over thinnest as made', pair(o.marginMm, o.utilization), 'mm / -'),
  ];
}

// Which of the named factors the user typed (as a field or as JSON) instead of the material table.
function typedNote(sources, symbols) {
  const typed = symbols.filter((symbol) => sources?.[symbol]?.authority === 'CALLER_OVERRIDE');
  if (!typed.length) return '';
  return typed.length === symbols.length ? 'Typed by the user' : `; ${typed.join(' and ')} typed by the user`;
}

const factorBasis = (table, note) => (note.startsWith(';') ? `${table}${note}` : note || table);

function b313MaterialAnalysis(kit, o = {}, i = {}, d = {}) {
  const { step, fmtVal } = kit;
  const pair = joiner(fmtVal);
  const selected = o.selectedNominalWallMm === undefined || o.selectedNominalWallMm === null ? []
    : [step('Selected wall / schedule', 'First standard wall that meets T', pair(o.selectedNominalWallMm, o.selectedSchedule), 'mm / -')];
  return [
    step('Allowable stress S', factorBasis('Material master at the design temperature', typedNote(i.factorSources, ['S'])), o.allowableStressMPa, 'MPa'),
    step('Factors E / W / Y', factorBasis('Material master for the route and temperature', typedNote(i.factorSources, ['E', 'W', 'Y'])), pair(o.qualityFactorE, o.weldStrengthReductionW, o.coefficientY)),
    ...wallSteps(kit, { ...o, totalAllowanceMm: d.calculation?.totalAllowanceMm }, d.calculation?.manufacturingTolerance),
    ...selected,
  ];
}

function boltShortFormAnalysis(kit, o = {}, i = {}) {
  const { step, fmtVal } = kit;
  const pair = joiner(fmtVal);
  const k = i.nutFactors ?? {};
  return [
    step('Target bolt stress', 'Preload share × reference stress', mpa(o.targetReferenceStress), 'MPa'),
    step('Target preload F', 'F = target stress × tensile stress area', o.targetPreload, 'N'),
    step('Torque at K min / nominal / max', `T = K·F·d with K = ${pair(k.min, k.nominal, k.max)}`, pair(o.torqueMin, o.torqueNominal, o.torqueMax), 'N·m'),
    step('Bolt stress / share of reference', 'F / As, then over the reference stress', pair(mpa(o.tensileStress), o.utilization), 'MPa / -'),
  ];
}

function boltDetailedFrictionAnalysis(kit, o = {}, i = {}) {
  const { step } = kit;
  return [
    step('Thread slope tan λ', 'lead / (π·d2)', i.geometry?.tanHelixAngle),
    step('Thread friction on the flank', 'μt / cos(half-angle)', i.friction?.threadFrictionSecant),
    step('Torque that stretches the bolt', 'F·lead / (2π)', o.pitchTorque, 'N·m'),
    step('Thread torque', 'F·d2/2·(tan λ + μt/cos α) / (1 − tan λ·μt/cos α)', o.threadTorque, 'N·m'),
    step('Friction under the nut', 'F·μb·rb', o.bearingTorque, 'N·m'),
    step('Total torque', 'Thread torque + friction under the nut', o.totalTorque, 'N·m'),
    step('Same as a nut factor K', 'T / (F·d)', o.effectiveNutFactor),
  ];
}

function boltInstallationAnalysis(kit, o = {}) {
  const { step } = kit;
  return [
    step('Tension from the preload', 'σ = F / As', mpa(o.axialStress), 'MPa'),
    step('Twist shear from the thread torque', 'τ = 16·T / (π·d³)', mpa(o.torsionalShearStress), 'MPa'),
    step('Combined stress', 'σvm = √(σ² + 3·τ²)', mpa(o.vonMisesStress), 'MPa'),
    step('Share of the reference stress', 'σvm / reference stress', o.utilization),
  ];
}

function empiricalWeightAnalysis(kit, o = {}) {
  const { step, fmtVal } = kit;
  const pair = joiner(fmtVal);
  const p = o.predictions;
  const w = o.effectiveWeights;
  const blend = p ? [
    step('Size equation / other ratings / size-rating grid', 'Three predictions for this size and rating', pair(p.band, p.ratio, p.cross), 'kg'),
    step('Blend weights', 'Tuned stack weights, scaled to add to 1', pair(w?.band, w?.ratio, w?.cross)),
  ] : [];
  return [
    step('Method used', 'Exact master cell, else matrix blend, else size equation', o.approach),
    ...blend,
    step('Estimated weight', p ? 'exp(Σ weight·ln(prediction))' : `Model ${fmtVal(o.modelId)}`, o.weightKg, 'kg'),
  ];
}

function aivAnalysis(kit, o = {}) {
  const { step, fmtVal } = kit;
  const pair = joiner(fmtVal);
  const rows = o.assessmentResults ?? [];
  const top = rows.reduce((best, row) => (!best || row.lof > best.lof ? row : best), null);
  if (!top) return [];
  const t = top.t26Intermediates ?? {};
  const sources = top.sourceContributionsAtPoint ?? [];
  return [
    step('Discontinuity with the highest LOF', `Of ${rows.length} assessed`, `${top.assessmentCanonicalId} (${top.caseId})`),
    step('Sound power at the valve', 'EI T2.6 source sound power, after trim', pair(...sources.map((s) => s.effectiveSourcePwlDb)), 'dB'),
    step('Loss along the pipe', 'EI T2.6 attenuation over the distance', pair(...sources.map((s) => s.attenuationDb)), 'dB'),
    step('Sound power at the weld', 'All sources at the point added together', top.combinedPointPwlDb, 'dB'),
    step('A / S / B', 'EI Flowchart T2-6 from Dext/T and the sound power at the weld', pair(t.A, t.S, t.B)),
    step('Cycles to failure N', 'EI T2.6 fatigue fit, before the fitting factors', t.N, 'cycles'),
    step('Fitting factors FLM1 / FLM2', 'EI T2.6', pair(t.FLM1, t.FLM2)),
    step('Loss factor Lf / LOF', 'EI T2.6', pair(t.Lf, top.lof)),
  ];
}

const ANALYSES = Object.freeze({
  'PIPE.B313.THICKNESS': b313ThicknessAnalysis,
  'PIPE.B313.MATERIAL_DESIGN': b313MaterialAnalysis,
  'BOLT.PRELOAD_TORQUE.SHORT_FORM': boltShortFormAnalysis,
  'BOLT.TORQUE.DETAILED_FRICTION': boltDetailedFrictionAnalysis,
  'BOLT.STRENGTH.INSTALLATION_AXIAL_TORSION': boltInstallationAnalysis,
  'ESTIMATION.WEIGHT.EMPIRICAL': empiricalWeightAnalysis,
  'VIB.AIV.ACOUSTIC': aivAnalysis,
});

export function pipeBoltWeightAnalyzers(kit) {
  return Object.fromEntries(Object.entries(ANALYSES).map(([id, analyse]) => [id, (o, i, d) => analyse(kit, o, i, d)]));
}
