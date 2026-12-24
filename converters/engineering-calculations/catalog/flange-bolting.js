// R4.2: flange bolting picker for the NC-3658.3 flange page. The user picks the class, NPS and series, and the
// bolt thread series; the page fills the bolt circle C, the bolt count and the root area of one bolt.
// The four built-in joint presets are separate and unchanged.
//
// Root area of one bolt: pi/4 (D - 1.299038 P)^2, at the root of the external thread, with the pitch P from
// the repo's ASME B1.1 thread table (bolt-thread-data.js, H28 1969 tables 2.8 and 2.13). This reproduces the
// UNC and TEMA root areas in PV Elite BoltData.txt (advanced_analysis commit 7bbf0f5) within 0.001 in2, and the
// workbook root areas of the built-in presets (3/4 in 0.302 in2, 1-1/8 in 0.693 in2, 2-3/4 in 4.62 in2).
import { FLANGE_BOLTING_CORRECTED_ROWS, FLANGE_BOLTING_ROWS, FLANGE_BOLTING_SOURCE } from './flange-bolting-data.js';
import { H28_1969, UN8_ROWS, UNC_ROWS } from './bolt-thread-data.js';

const IN_TO_MM = 25.4;
const IN2_TO_MM2 = 645.16;
const ROOT_FACTOR = 1.299038;
const SERIES_LABEL = Object.freeze({ 0: 'B16.5', 1: 'B16.47 Series A', 2: 'B16.47 Series B' });

export const FLANGE_THREAD_SERIES = Object.freeze([
  Object.freeze({ id: 'UNC', label: 'UNC coarse, all sizes' }),
  Object.freeze({ id: '8UN', label: '8UN for 1 in and larger, UNC below 1 in' }),
]);

const fraction = (value) => {
  const whole = Math.floor(value);
  const sixteenths = Math.round((value - whole) * 16);
  if (!sixteenths) return `${whole}`;
  let num = sixteenths; let den = 16;
  while (num % 2 === 0) { num /= 2; den /= 2; }
  return whole ? `${whole}-${num}/${den}` : `${num}/${den}`;
};

const rowKey = (cls, nps, series) => `${cls}|${nps}|${series}`;

// All offered rows by class, NPS order: the PV Elite rows, plus the corrected rows with their own sources.
function rowsByClass() {
  const byClass = new Map(Object.entries(FLANGE_BOLTING_ROWS).map(([cls, rows]) => [cls, rows.map((r) => ({ row: r, source: FLANGE_BOLTING_SOURCE }))]));
  for (const [cls, nps, series, bcd, count, dia, fileValue, sources] of FLANGE_BOLTING_CORRECTED_ROWS) {
    const source = `${sources.join('; ')} (the PV Elite file differs: ${fileValue})`;
    byClass.get(String(cls)).push({ row: [nps, series, bcd, count, dia], source });
  }
  for (const list of byClass.values()) list.sort((a, b) => a.row[1] - b.row[1] || a.row[0] - b.row[0]);
  return [...byClass.entries()].sort(([a], [b]) => Number(a) - Number(b));
}

const ROWS_BY_CLASS = rowsByClass();

export function listFlangeBoltingGroups() {
  return ROWS_BY_CLASS.map(([cls, rows]) => ({
    label: `Class ${cls}`,
    options: rows.map(({ row: [nps, series, bcd, count, dia] }) => ({
      id: rowKey(cls, nps, series),
      label: `Class ${cls} NPS ${fraction(nps)} (${SERIES_LABEL[series]}): ${count} x ${fraction(dia)} in on ${bcd} in`,
    })),
  }));
}

export function lookupFlangeBolting(key) {
  const [cls, nps, series] = String(key ?? '').split('|');
  const found = (ROWS_BY_CLASS.find(([c]) => c === cls)?.[1] ?? []).find(({ row: r }) => String(r[0]) === nps && String(r[1]) === series);
  if (!found) return null;
  const [npsValue, seriesValue, boltCircleIn, boltCount, boltDiameterIn] = found.row;
  return { pressureClass: Number(cls), nps: npsValue, series: SERIES_LABEL[seriesValue], boltCircleIn, boltCount, boltDiameterIn, source: found.source };
}

function threadPitch(threadSeries, diameterIn) {
  const unc = UNC_ROWS.find((r) => r[1] === diameterIn);
  if (threadSeries === 'UNC') return unc ? { tpi: unc[2], table: 'table 2.8 (UNC)' } : null;
  if (threadSeries !== '8UN') return null;
  if (diameterIn < 1) return unc ? { tpi: unc[2], table: 'table 2.8 (UNC, below 1 in)' } : null;
  const un8 = UN8_ROWS.find((r) => r[1] === diameterIn);
  return un8 ? { tpi: 8, table: 'table 2.13 (8UN)' } : null;
}

export function boltRootAreaIn2(threadSeries, diameterIn) {
  const pitch = threadPitch(threadSeries, diameterIn);
  if (!pitch) return null;
  return { areaIn2: (Math.PI / 4) * (diameterIn - ROOT_FACTOR / pitch.tpi) ** 2, tpi: pitch.tpi, table: pitch.table };
}

export function flangeBoltingSelector() {
  return { key: 'flangeBolting', label: 'B16.5 / B16.47 flange class, NPS and bolt thread (fills C, bolt count and root area)', groups: listFlangeBoltingGroups(), threads: FLANGE_THREAD_SERIES };
}

export function resolveFlangeBoltingPrefill({ flangeBolting, boltThreadSeries } = {}) {
  const row = lookupFlangeBolting(flangeBolting);
  if (!row) return { ok: false, message: 'Pick a flange class and NPS from the list.' };
  if (!FLANGE_THREAD_SERIES.some((t) => t.id === boltThreadSeries)) return { ok: false, message: 'Pick the bolt thread series (UNC or 8UN): the root area depends on it.' };
  const root = boltRootAreaIn2(boltThreadSeries, row.boltDiameterIn);
  if (!root) return { ok: false, message: `${fraction(row.boltDiameterIn)} in bolts have no ${boltThreadSeries} thread in the table. Pick 8UN, or type the root area.` };
  const name = `Class ${row.pressureClass} NPS ${fraction(row.nps)} (${row.series})`;
  const values = {
    boltCircleDiameter: Number((row.boltCircleIn * IN_TO_MM).toFixed(3)),
    boltCount: row.boltCount,
    boltRootArea: Number((root.areaIn2 * IN2_TO_MM2).toFixed(3)),
  };
  const fieldSources = {
    boltCircleDiameter: `${name} bolt circle ${row.boltCircleIn} in: ${row.source}`,
    boltCount: `${name} ${row.boltCount} bolts: ${row.source}`,
    boltRootArea: `${fraction(row.boltDiameterIn)} in - ${root.tpi} TPI root area pi/4 (D - 1.299038/n)^2 = ${root.areaIn2.toFixed(4)} in2; threads per inch from ${H28_1969} ${root.table}`,
  };
  return {
    ok: true,
    values,
    inputUnits: { boltCircleDiameter: 'mm', boltRootArea: 'mm2' },
    fieldSources,
    activeModes: { boltEntry: 'COUNT_TIMES_AREA' },
    clearKeys: ['totalBoltRootArea'],
    metadata: { source: `${name}, ${row.boltCount} x ${fraction(row.boltDiameterIn)} in ${boltThreadSeries}`, disclaimer: row.series === 'B16.5' ? 'Filled values stay open to edit.' : 'NC-3658.3 is written for B16.5 flanges; check that it applies to this B16.47 flange. Filled values stay open to edit.' },
  };
}
