// R9.6: thread geometry from the stored size and pitch, by the formulas the sources print.
//   Pitch diameter  E  = D - 0.64952 P        (0.75 H below the major diameter, H28 1969 Part I table 2.1)
//   Lead            L  = P                    (single-start thread, H28 1969 Part I par. 3.4)
//   Stress area, inch    As = pi/4 (D - 0.9743 P)^2   (H28 1969 Part I appendix A5, steel up to 180,000 psi)
//   Stress area, metric  As = pi/4 (D - 0.9382 P)^2   (Sandia SAND2008-0371 eq. 37, after Bickford)
import { H28_1957_III, H28_1969, METRIC_COARSE_ROWS, UN8_ROWS, UNC_ROWS } from './bolt-thread-data.js';

const SANDIA = 'Sandia National Laboratories SAND2008-0371 eq. 37';
const INCH_STRESS_FACTOR = 0.9743;
const METRIC_STRESS_FACTOR = 0.9382;
const PITCH_DIAMETER_FACTOR = 0.64952;
export const THREAD_HALF_ANGLE_DEG = 30;

const inchRow = (series) => ([label, size, tpi]) => Object.freeze({
  key: `${series}|${label}`, label: series === '8UN' ? `${label} in - 8UN` : `${label} in - ${tpi} ${series}`, size, pitch: 1 / tpi,
});
const metricRow = ([size, pitch]) => Object.freeze({ key: `METRIC|M${size}`, label: `M${size} x ${pitch}`, size, pitch });

export const BOLT_THREAD_SERIES = Object.freeze([
  { id: 'UNC', label: 'UNC coarse (ASME B1.1)', standard: 'ASME B1.1', unit: 'in', source: `${H28_1969} table 2.8`, rows: UNC_ROWS.map(inchRow('UNC')) },
  { id: '8UN', label: '8UN, 8 threads per inch (ASME B1.1)', standard: 'ASME B1.1', unit: 'in', source: `${H28_1969} table 2.13`, rows: UN8_ROWS.map(inchRow('8UN')) },
  { id: 'METRIC', label: 'ISO metric coarse (ISO 261)', standard: 'ISO 261 coarse', unit: 'mm', source: `${H28_1957_III} table 14.1`, rows: METRIC_COARSE_ROWS.map(metricRow) },
].map((s) => Object.freeze({ ...s, rows: Object.freeze(s.rows) })));

const ROWS = new Map(BOLT_THREAD_SERIES.flatMap((series) => series.rows.map((row) => [row.key, { series, row }])));

function threadSources(series) {
  const metric = series.unit === 'mm';
  const area = metric ? `${SANDIA}, As = pi/4 (D - 0.9382 P)^2` : `${H28_1969} appendix A5, As = pi/4 (D - 0.9743/n)^2`;
  return {
    nominalDiameter: `Size from ${series.source}`,
    pitchDiameter: `Basic pitch diameter D - 0.64952 P (${H28_1969} table 2.1); pitch from ${series.source}`,
    lead: `Single-start thread, lead = pitch (${H28_1969} par. 3.4); pitch from ${series.source}`,
    halfAngle: metric ? `60° ISO profile (${H28_1957_III} figure 14.3)` : `60° unified thread (${H28_1969} table 2.1)`,
    stressArea: `${area}; pitch from ${series.source}`,
    stressDiameter: `Diameter of the circle whose area is the tensile stress area, the d_S that VDI 2230 Part 1 (2003) uses for tightening torsion; ${area}`,
  };
}

export function lookupBoltThread(key) {
  const found = ROWS.get(String(key ?? ''));
  if (!found) return { ok: false, message: 'Pick a bolt size and thread first.' };
  const { series, row } = found;
  const factor = series.unit === 'mm' ? METRIC_STRESS_FACTOR : INCH_STRESS_FACTOR;
  const stressDiameter = row.size - factor * row.pitch;
  return {
    ok: true, key: row.key, label: row.label, standard: series.standard, lengthUnit: series.unit, areaUnit: `${series.unit}2`,
    nominalDiameter: row.size,
    pitchDiameter: row.size - PITCH_DIAMETER_FACTOR * row.pitch,
    lead: row.pitch,
    halfAngle: THREAD_HALF_ANGLE_DEG,
    stressDiameter,
    stressArea: (Math.PI / 4) * stressDiameter ** 2,
    sources: threadSources(series),
  };
}
