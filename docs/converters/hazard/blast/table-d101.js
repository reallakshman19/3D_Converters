// DNV-RP-D101 Table 3-1 (Explosion Overpressure vs Dynamic Drag Pressure) and pulse helpers.
// Source basis: FPF1-HC-009.C.Blast Pressures.xlsm ('DNV-RP-D101 Table 3-1'), sorted monotonically by PO.

export const DNV_RP_D101_TABLE_3_1_POINTS = Object.freeze([
  Object.freeze({ overpressureBar: 0.0, dynamicDragBar: 0.0 }),
  Object.freeze({ overpressureBar: 0.2, dynamicDragBar: 0.02 }),
  Object.freeze({ overpressureBar: 0.4, dynamicDragBar: 0.05 }),
  Object.freeze({ overpressureBar: 0.6, dynamicDragBar: 0.10 }),
  Object.freeze({ overpressureBar: 0.8, dynamicDragBar: 0.15 }),
  Object.freeze({ overpressureBar: 1.0, dynamicDragBar: 0.21 }),
  Object.freeze({ overpressureBar: 1.2, dynamicDragBar: 0.28 }),
  Object.freeze({ overpressureBar: 1.4, dynamicDragBar: 0.36 }),
  Object.freeze({ overpressureBar: 1.6, dynamicDragBar: 0.45 }),
  Object.freeze({ overpressureBar: 1.8, dynamicDragBar: 0.55 }),
  Object.freeze({ overpressureBar: 2.0, dynamicDragBar: 0.65 }),
  Object.freeze({ overpressureBar: 2.2, dynamicDragBar: 0.76 }),
  Object.freeze({ overpressureBar: 2.4, dynamicDragBar: 0.88 }),
  Object.freeze({ overpressureBar: 2.6, dynamicDragBar: 1.00 }),
  Object.freeze({ overpressureBar: 2.8, dynamicDragBar: 1.13 }),
  Object.freeze({ overpressureBar: 3.0, dynamicDragBar: 1.27 }),
  Object.freeze({ overpressureBar: 3.2, dynamicDragBar: 1.41 }),
  Object.freeze({ overpressureBar: 3.4, dynamicDragBar: 1.57 }),
  Object.freeze({ overpressureBar: 3.6, dynamicDragBar: 1.73 }),
  Object.freeze({ overpressureBar: 3.8, dynamicDragBar: 1.88 }),
  Object.freeze({ overpressureBar: 4.0, dynamicDragBar: 2.05 }),
]);

export const DNV_RP_D101_MAX_OVERPRESSURE_BAR = 4.0;
export const BLAST_DEFAULT_FDLF = 1.25;
export const BLAST_DEFAULT_CD = 1.0;
export const BLAST_DEFAULT_WIND_REF_KN_M2 = 10.0;
export const BLAST_SMALL_OD_THRESHOLD_MM = 300;

export function interpolateDnvTable31DragBar(overpressureBar) {
  const po = Number(overpressureBar);
  if (!Number.isFinite(po) || po < 0) {
    return {
      ok: false,
      code: 'BLAST_INVALID_OVERPRESSURE',
      message: 'Overpressure must be a finite non-negative number (bar).',
    };
  }
  if (po > DNV_RP_D101_MAX_OVERPRESSURE_BAR) {
    return {
      ok: false,
      code: 'BLAST_OVERPRESSURE_OUT_OF_D101_RANGE',
      message: `Overpressure ${po} bar exceeds DNV-RP-D101 Table 3-1 upper bound (${DNV_RP_D101_MAX_OVERPRESSURE_BAR} bar); supply explicit CFD dynamic drag pressure instead of extrapolating.`,
    };
  }
  if (po === 0) return { ok: true, dynamicDragBar: 0, lowerPoint: DNV_RP_D101_TABLE_3_1_POINTS[0], upperPoint: DNV_RP_D101_TABLE_3_1_POINTS[1] };
  for (let i = 0; i < DNV_RP_D101_TABLE_3_1_POINTS.length - 1; i += 1) {
    const lo = DNV_RP_D101_TABLE_3_1_POINTS[i];
    const hi = DNV_RP_D101_TABLE_3_1_POINTS[i + 1];
    if (po <= hi.overpressureBar + 1e-12) {
      const span = hi.overpressureBar - lo.overpressureBar;
      const frac = span > 0 ? (po - lo.overpressureBar) / span : 0;
      const dynamicDragBar = lo.dynamicDragBar + frac * (hi.dynamicDragBar - lo.dynamicDragBar);
      return { ok: true, dynamicDragBar, lowerPoint: lo, upperPoint: hi };
    }
  }
  const last = DNV_RP_D101_TABLE_3_1_POINTS[DNV_RP_D101_TABLE_3_1_POINTS.length - 1];
  return { ok: true, dynamicDragBar: last.dynamicDragBar, lowerPoint: last, upperPoint: last };
}

export function computeTriangularPulseDlfEnvelope(tdS, naturalPeriodS) {
  const td = Number(tdS);
  const tn = Number(naturalPeriodS);
  if (!Number.isFinite(td) || td <= 0 || !Number.isFinite(tn) || tn <= 0) {
    return null;
  }
  const ratio = td / tn;
  if (ratio > 3) {
    return { ratioTdTn: ratio, recommendedFdlf: 1.25, basis: 'DNV_RP_D101_SEC_3_11_2_6_TD_GT_3' };
  }
  const riseFactor = Math.min(2.0, Math.max(0.4, Math.PI * ratio));
  return {
    ratioTdTn: ratio,
    recommendedFdlf: Math.max(1.25, Number(riseFactor.toFixed(4))),
    basis: 'TRIANGULAR_PULSE_SCREENING_CAP_2_0',
  };
}

export function computeTriangularSpecificImpulseKpaS(peakPressureBar, durationS) {
  const pBar = Number(peakPressureBar);
  const td = Number(durationS);
  if (!Number.isFinite(pBar) || pBar <= 0 || !Number.isFinite(td) || td <= 0) return null;
  return 0.5 * (pBar * 100) * td;
}
