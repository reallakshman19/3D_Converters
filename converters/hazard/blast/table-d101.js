// Drag pressure from side-on overpressure: DNV-RP-D101 Table 3-1 as copied in the owner's FPF1-HC-009 Rev C
// workbook (sheet "DNV-RP-D101 Table 3-1"). The workbook lists rows 2.8 and 3.0 bar above 1.6 to 2.6 bar; the
// points below are in ascending order. Linear interpolation between rows; no extrapolation above 4.0 bar.

export const DNV_RP_D101_TABLE_3_1_POINTS = Object.freeze([
  [0.0, 0.0], [0.2, 0.02], [0.4, 0.05], [0.6, 0.10], [0.8, 0.15], [1.0, 0.21], [1.2, 0.28], [1.4, 0.36],
  [1.6, 0.45], [1.8, 0.55], [2.0, 0.65], [2.2, 0.76], [2.4, 0.88], [2.6, 1.00], [2.8, 1.13], [3.0, 1.27],
  [3.2, 1.41], [3.4, 1.57], [3.6, 1.73], [3.8, 1.88], [4.0, 2.05],
].map(([overpressureBar, dragBar]) => Object.freeze({ overpressureBar, dragBar })));

export const DNV_RP_D101_MAX_OVERPRESSURE_BAR = 4.0;

export function interpolateDnvTable31DragBar(overpressureBar) {
  const po = Number(overpressureBar);
  if (!Number.isFinite(po) || po < 0) {
    return { ok: false, code: 'BLAST_INVALID_OVERPRESSURE', message: 'Overpressure must be 0 or more.' };
  }
  if (po > DNV_RP_D101_MAX_OVERPRESSURE_BAR) {
    return { ok: false, code: 'BLAST_OVERPRESSURE_ABOVE_TABLE', message: `Overpressure ${po} bar is above the 4.0 bar end of Table 3-1; enter the drag pressure instead.` };
  }
  const points = DNV_RP_D101_TABLE_3_1_POINTS;
  const i = Math.max(1, points.findIndex((p) => p.overpressureBar >= po - 1e-12));
  const lo = points[i - 1];
  const hi = points[i];
  const frac = (po - lo.overpressureBar) / (hi.overpressureBar - lo.overpressureBar);
  return { ok: true, dragBar: lo.dragBar + frac * (hi.dragBar - lo.dragBar), lowerPoint: lo, upperPoint: hi };
}
