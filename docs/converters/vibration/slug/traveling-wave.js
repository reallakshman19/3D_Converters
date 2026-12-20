// Multi-bend traveling slug trapezoidal time-history generator (Slugflow Time History master - Rev A.xls).
function positive(val) {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : NaN;
}

function resolveBendForce(bend, baseCsaMm2, baseVelMS, baseSlugLenM, slugDensityKgM3) {
  const odMm = positive(bend.outsideDiameterMm);
  const wtMm = positive(bend.wallThicknessMm);
  const radiusMm = positive(bend.bendRadiusMm);
  const angleDeg = positive(bend.bendAngleDeg);
  const dintMm = odMm - 2 * wtMm;
  if (!(dintMm > 0) || !(angleDeg > 0 && angleDeg <= 180)) {
    return { ok: false, code: 'SLUG_INVALID_BEND_GEOMETRY', message: `Bend ${bend.bendNo ?? bend.nodeNo}: invalid pipe OD/WT/angle.` };
  }
  const csaMm2 = (Math.PI / 4) * (dintMm ** 2);
  const velMS = baseVelMS * (baseCsaMm2 / csaMm2);
  const slugLenM = baseSlugLenM * (baseCsaMm2 / csaMm2);
  const halfAngleRad = (Math.PI / 180) * (angleDeg / 2);
  const totalForceN = 2 * (csaMm2 / 1e6) * slugDensityKgM3 * (velMS ** 2) * Math.sin(halfAngleRad);
  const bhRad = (Math.PI / 180) * ((180 - angleDeg) / 2);
  const f1N = totalForceN * Math.sin(bhRad);
  const f2N = totalForceN * Math.cos(bhRad);
  const tangentLenMm = radiusMm * Math.tan(halfAngleRad);
  const rampMs = (Math.PI * 2 * radiusMm * (angleDeg / 360)) / velMS;
  const rawFullMs = (slugLenM / velMS) * 1000 - rampMs;
  const fullLoadMs = Math.max(0, rawFullMs);
  return {
    ok: true,
    bendNo: bend.bendNo ?? 1,
    nodeNo: String(bend.nodeNo ?? bend.bendNo ?? '120'),
    outsideDiameterMm: odMm,
    wallThicknessMm: wtMm,
    tanToTanMm: bend.tanToTanMm === null || bend.tanToTanMm === undefined || bend.tanToTanMm === '' ? null : Number(bend.tanToTanMm),
    bendRadiusMm: radiusMm,
    bendAngleDeg: angleDeg,
    csaMm2,
    velocityMS: velMS,
    effectiveSlugLengthM: slugLenM,
    tangentLengthMm: tangentLenMm,
    totalForceN,
    comp1ForceN: f1N,
    comp2ForceN: f2N,
    rampTimeMs: rampMs,
    fullLoadTimeMs: fullLoadMs,
    shortSlugClipped: rawFullMs < 0,
  };
}

export function calculateTravelingSlugTimeHistory({
  initialSlugVelocityMS,
  baseOutsideDiameterMm,
  baseWallThicknessMm,
  slugDensityKgM3,
  slugLengthM,
  bends = [],
} = {}) {
  const v0 = positive(initialSlugVelocityMS);
  const d0 = positive(baseOutsideDiameterMm);
  const t0 = positive(baseWallThicknessMm);
  const rho = positive(slugDensityKgM3);
  const l0 = positive(slugLengthM);
  const dint0 = d0 - 2 * t0;
  if (!Number.isFinite(v0) || !(dint0 > 0) || !Number.isFinite(rho) || !Number.isFinite(l0)) {
    return Object.freeze({ ok: false, errors: [{ code: 'SLUG_INVALID_BASE_INPUT', message: 'Base velocity, OD/WT, density, and slug length must be strictly positive.' }] });
  }
  if (!Array.isArray(bends) || bends.length === 0) {
    return Object.freeze({ ok: false, errors: [{ code: 'SLUG_BENDS_REQUIRED', message: 'At least one bend definition is required.' }] });
  }
  const baseCsaMm2 = (Math.PI / 4) * (dint0 ** 2);
  const rows = [];
  for (let idx = 0; idx < bends.length; idx += 1) {
    const geom = resolveBendForce(bends[idx], baseCsaMm2, v0, l0, rho);
    if (!geom.ok) return Object.freeze({ ok: false, errors: [geom] });
    const prev = rows[idx - 1];
    const tn1 = idx === 0
      ? 0
      : prev.tn2Ms + ((geom.tanToTanMm ?? 0) - prev.tangentLengthMm - geom.tangentLengthMm) / geom.velocityMS;
    const tn2 = tn1 + geom.rampTimeMs;
    const tn3 = tn2 + geom.fullLoadTimeMs;
    const tn4 = tn3 + geom.rampTimeMs;
    rows.push(Object.freeze({
      ...geom,
      tn1Ms: tn1,
      tn2Ms: tn2,
      tn3Ms: tn3,
      tn4Ms: tn4,
      pointsMsForceN: Object.freeze([
        Object.freeze({ tMs: tn1, forceN: 0 }),
        Object.freeze({ tMs: tn2, forceN: geom.totalForceN }),
        Object.freeze({ tMs: tn3, forceN: geom.totalForceN }),
        Object.freeze({ tMs: tn4, forceN: 0 }),
      ]),
    }));
  }
  const maxForceN = rows.reduce((m, r) => Math.max(m, r.totalForceN), 0);
  const totalSpanMs = rows.reduce((m, r) => Math.max(m, r.tn4Ms), 0);
  return Object.freeze({
    ok: true,
    method: 'TRAVELING_SLUG_TIME_HISTORY',
    baseCsaMm2,
    bends: Object.freeze(rows),
    maxTotalForceN: maxForceN,
    maxTotalForceKn: maxForceN / 1000,
    totalDurationMs: totalSpanMs,
  });
}
