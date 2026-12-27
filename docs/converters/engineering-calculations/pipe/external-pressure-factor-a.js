// Factor A (Fig. G) by public buckling formulas, geometry only. Basis: EXTERNAL_PRESSURE_UG28_BASIS.md.
//
//   long cylinder  A = 1.1 (t/Do)²
//   short cylinder the LOWER of
//     Windenburg–Trilling  A = 1.21 (t/Do)^1.5 / ((1 − ν²)^0.75 (L/Do − 0.45 (t/Do)^0.5))
//     von Mises            simply supported ends, hydrostatic pressure, lowest number of lobes n ≥ 2:
//       Pc/E = 2T / (n² − 1 + x/2) · [ 1/(n²/x + 1)² + T²/(3(1 − ν²)) (n² − 1 + x)² ],  T = t/Do, x = (π/(2 L/Do))²
//       A = Pc·Do / (2·t·E)
//   A = min(0.1, max(long, short)); Do/t < 4: A = min(0.1, 1.1/(Do/t)²).
//
// The von Mises curve has a peak wherever the lobe number changes. Table G runs below those peaks, so each peak is
// bridged by the straight line that touches the curve on both sides on log–log axes (the lower convex envelope).

const POISSON = 0.3;
const LOBES_MAX = 200;
const SAMPLES = 600;

export const FACTOR_A_MAX = 0.1;
export const FACTOR_A_L_DO_MIN = 0.05;
export const FACTOR_A_L_DO_MAX = 50;

function vonMisesFactorAForLobes(thicknessRatio, x, lobes) {
  const m = lobes * lobes;
  const membrane = 1 / (m / x + 1) ** 2;
  const bending = (thicknessRatio ** 2 / (3 * (1 - POISSON ** 2))) * (m - 1 + x) ** 2;
  return (membrane + bending) / (m - 1 + x / 2);
}

/** Factor A from the von Mises pressure at the lobe number that gives the lowest pressure; no bridging, no 0.1 cap. */
export function vonMisesFactorA(diameterRatio, lengthRatio) {
  const x = (Math.PI / (2 * lengthRatio)) ** 2;
  let lowest = Infinity;
  for (let lobes = 2; lobes <= LOBES_MAX; lobes += 1) {
    const value = vonMisesFactorAForLobes(1 / diameterRatio, x, lobes);
    if (value >= lowest) break; // one minimum over the lobe number
    lowest = value;
  }
  return lowest;
}

function dropPeaks(points) {
  const kept = [];
  for (const p of points) {
    while (kept.length > 1) {
      const [a, b] = kept.slice(-2);
      if ((b[1] - a[1]) * (p[0] - a[0]) < (p[1] - a[1]) * (b[0] - a[0])) break;
      kept.pop();
    }
    kept.push(p);
  }
  return kept;
}

/** The von Mises curve over L/Do 0.05 … 50 with the peaks between lobe numbers bridged, read at one L/Do. */
export function bridgedVonMisesFactorA(diameterRatio, lengthRatio) {
  const low = Math.log(FACTOR_A_L_DO_MIN);
  const step = (Math.log(FACTOR_A_L_DO_MAX) - low) / (SAMPLES - 1);
  const curve = Array.from({ length: SAMPLES }, (_, i) => {
    const logLength = low + i * step;
    return [logLength, Math.log(vonMisesFactorA(diameterRatio, Math.exp(logLength)))];
  });
  const line = dropPeaks(curve);
  const at = Math.min(line[line.length - 1][0], Math.max(line[0][0], Math.log(lengthRatio)));
  const next = Math.max(1, line.findIndex((p) => p[0] >= at));
  const [a, b] = [line[next - 1], line[next]];
  return Math.exp(a[1] + ((b[1] - a[1]) * (at - a[0])) / (b[0] - a[0]));
}

/** Windenburg–Trilling short-cylinder value; Infinity where the length term is not positive. */
export function windenburgTrillingFactorA(diameterRatio, lengthRatio) {
  const T = 1 / diameterRatio;
  const lengthTerm = lengthRatio - 0.45 * Math.sqrt(T);
  return lengthTerm > 0 ? (1.21 * T ** 1.5) / ((1 - POISSON ** 2) ** 0.75 * lengthTerm) : Infinity;
}

/** Factor A by formula for Do/t up to 1000. `basis` names the line that governs. */
export function factorAByFormula(diameterRatio, lengthRatio) {
  const result = (raw, basis) => ({ factorA: Math.min(FACTOR_A_MAX, raw), basis, capped: raw > FACTOR_A_MAX });
  if (diameterRatio < 4) return result(1.1 / diameterRatio ** 2, 'UG28_C2_DO_T_BELOW_4');
  const longA = 1.1 * (1 / diameterRatio) ** 2;
  const lDo = Math.min(FACTOR_A_L_DO_MAX, Math.max(FACTOR_A_L_DO_MIN, lengthRatio));
  const wt = windenburgTrillingFactorA(diameterRatio, lDo);
  const vm = bridgedVonMisesFactorA(diameterRatio, lDo);
  const shortA = Math.min(wt, vm);
  if (longA >= shortA) return result(longA, 'LONG_CYLINDER');
  return result(shortA, vm < wt ? 'VON_MISES_LOWEST_LOBE' : 'WINDENBURG_TRILLING_SHORT');
}
