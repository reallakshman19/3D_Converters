// Multi-bend travelling slug: trapezoidal force pulse at each bend (Slugflow time history master workbook, Rev A form).
// Bend force F = 2 rho A v^2 sin(theta/2); velocity and slug length follow continuity (v A and L A constant).
// Ramp = bend arc length / v; plateau = L / v - ramp; the front reaches the next bend after the straight between tangent points.
function positive(val) {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : NaN;
}

function resolveBendForce(bend, index, baseCsaMm2, baseVelMS, baseSlugLenM, slugDensityKgM3) {
  const bendNo = bend.bendNo ?? index + 1;
  const odMm = positive(bend.outsideDiameterMm);
  const wtMm = positive(bend.wallThicknessMm);
  const radiusMm = positive(bend.bendRadiusMm);
  const angleDeg = positive(bend.bendAngleDeg);
  const dintMm = odMm - 2 * wtMm;
  if (!(dintMm > 0) || !(angleDeg > 0 && angleDeg <= 180) || !Number.isFinite(radiusMm)) {
    return { ok: false, code: 'SLUG_INVALID_BEND_GEOMETRY', message: `Bend ${bendNo}: OD, wall, bend radius and angle (0 to 180 deg) must be positive, with OD above twice the wall.` };
  }
  const csaMm2 = (Math.PI / 4) * (dintMm ** 2);
  const velMS = baseVelMS * (baseCsaMm2 / csaMm2);
  const slugLenM = baseSlugLenM * (baseCsaMm2 / csaMm2);
  const halfAngleRad = (Math.PI / 180) * (angleDeg / 2);
  const totalForceN = 2 * (csaMm2 / 1e6) * slugDensityKgM3 * (velMS ** 2) * Math.sin(halfAngleRad);
  const bhRad = (Math.PI / 180) * ((180 - angleDeg) / 2);
  const rampTimeMs = (Math.PI * 2 * radiusMm * (angleDeg / 360)) / velMS;
  const rawFullMs = (slugLenM / velMS) * 1000 - rampTimeMs;
  return {
    ok: true,
    bendNo,
    nodeNo: String(bend.nodeNo ?? bendNo),
    outsideDiameterMm: odMm,
    wallThicknessMm: wtMm,
    tanToTanMm: bend.tanToTanMm === null || bend.tanToTanMm === undefined || bend.tanToTanMm === '' ? null : Number(bend.tanToTanMm),
    bendRadiusMm: radiusMm,
    bendAngleDeg: angleDeg,
    csaMm2,
    velocityMS: velMS,
    effectiveSlugLengthM: slugLenM,
    tangentLengthMm: radiusMm * Math.tan(halfAngleRad),
    totalForceN,
    comp1ForceN: totalForceN * Math.sin(bhRad),
    comp2ForceN: totalForceN * Math.cos(bhRad),
    rampTimeMs,
    fullLoadTimeMs: Math.max(0, rawFullMs),
    shortSlugClipped: rawFullMs < 0,
  };
}

function straightBetween(geom, prev) {
  if (!prev) return { ok: true, mm: 0 };
  if (!(geom.tanToTanMm > 0)) {
    return { ok: false, code: 'SLUG_TAN_TO_TAN_REQUIRED', message: `Bend ${geom.bendNo}: enter the tangent-to-tangent length from the previous bend.` };
  }
  const mm = geom.tanToTanMm - prev.tangentLengthMm - geom.tangentLengthMm;
  if (mm < 0) {
    return { ok: false, code: 'SLUG_BENDS_OVERLAP', message: `Bend ${geom.bendNo}: tangent-to-tangent ${geom.tanToTanMm} mm is shorter than the two bend tangents.` };
  }
  return { ok: true, mm };
}

function buildTimedBendRow(geom, prev, straightMm) {
  const tn1 = !prev ? 0 : prev.tn2Ms + straightMm / geom.velocityMS;
  const tn2 = tn1 + geom.rampTimeMs;
  const tn3 = tn2 + geom.fullLoadTimeMs;
  const tn4 = tn3 + geom.rampTimeMs;
  return Object.freeze({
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
  });
}

export function calculateTravelingSlugTimeHistory({
  initialSlugVelocityMS, baseOutsideDiameterMm, baseWallThicknessMm, slugDensityKgM3, slugLengthM, bends = [],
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
    const geom = resolveBendForce(bends[idx], idx, baseCsaMm2, v0, l0, rho);
    if (!geom.ok) return Object.freeze({ ok: false, errors: [geom] });
    const straight = straightBetween(geom, rows[idx - 1]);
    if (!straight.ok) return Object.freeze({ ok: false, errors: [straight] });
    rows.push(buildTimedBendRow(geom, rows[idx - 1], straight.mm));
  }
  const maxTotalForceN = rows.reduce((m, r) => Math.max(m, r.totalForceN), 0);
  const totalDurationMs = rows.reduce((m, r) => Math.max(m, r.tn4Ms), 0);
  return Object.freeze({
    ok: true,
    method: 'TRAVELING_SLUG_TIME_HISTORY',
    baseCsaMm2,
    bends: Object.freeze(rows),
    maxTotalForceN,
    maxTotalForceKn: maxTotalForceN / 1000,
    totalDurationMs,
  });
}
