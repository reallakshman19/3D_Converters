// R9.6: minimum yield (0.2 % offset, room temperature) by bolt grade and nominal diameter band.
// Collected by the owner's source search of 2026-12-22 and handed to this work with the source of each row.
// A plain table name means the row was read in the standard itself; a reprint names the supplier's site.
const reprint = (table, site) => `${table}, supplier reprint at ${site}`;
const A193_22 = 'ASTM A193/A193M-22 table 2';
const A193M_22 = 'ASTM A193/A193M-22 table 3';
const A320_10 = 'ASTM A320/A320M-10 table 1';
const CHART = reprint('ASTM A193/A193M table 2', 'flangeboltchart.com');
const TORQBOLT = reprint('ASTM A193/A193M table 3', 'astma193.com');
const BOLTPORT = reprint('ASTM A193/A193M table 3', 'a193gradeb16.com');
const FSRAK = `${reprint('ASTM A193/A193M', 'fsrak.com')}; ASTM A320/A320M-10 prints the same value for this grade`;
const CHART_320 = reprint('ASTM A320/A320M table 1', 'flangeboltchart.com');
const ISO_898 = 'ISO 898-1:2013 table 3';

// Bands are [over, up to and including, minimum yield, source]. No upper limit is Infinity ("all diameters").
const grade = (key, label, inchKsi, metricMPa) => Object.freeze({ key, label, bands: Object.freeze({ in: Object.freeze(inchKsi), mm: Object.freeze(metricMPa) }) });

const A193 = [
  grade('A193-B7', 'A193 B7', [[0, 2.5, 105, A193_22], [2.5, 4, 95, A193_22], [4, 7, 75, CHART]],
    [[0, 64, 720, A193M_22], [64, 100, 655, A193M_22], [100, 180, 515, A193M_22]]),
  grade('A193-B7M', 'A193 B7M', [[0, 4, 80, CHART], [4, 7, 75, CHART]], [[0, 100, 550, TORQBOLT], [100, 180, 515, TORQBOLT]]),
  grade('A193-B16', 'A193 B16', [[0, 2.5, 105, CHART], [2.5, 4, 95, CHART], [4, 8, 85, A193_22]],
    [[0, 64, 725, BOLTPORT], [64, 100, 655, BOLTPORT], [100, 180, 585, BOLTPORT]]),
  grade('A193-B8-1', 'A193 B8 class 1', [[0, Infinity, 30, CHART]], [[0, Infinity, 205, FSRAK]]),
  grade('A193-B8M-1', 'A193 B8M class 1', [[0, Infinity, 30, CHART]], [[0, Infinity, 205, FSRAK]]),
  grade('A193-B8-2', 'A193 B8 class 2', [[0, 0.75, 100, A193_22], [0.75, 1, 80, CHART], [1, 1.25, 65, CHART], [1.25, 1.5, 50, CHART]],
    [[0, 20, 690, 'ASTM A193/A193M-08b table 3'], [20, 24, 550, TORQBOLT], [24, 30, 450, TORQBOLT], [30, 36, 345, TORQBOLT]]),
  grade('A193-B8M-2', 'A193 B8M class 2', [[0, 0.75, 95, A193_22], [0.75, 1, 80, A193_22], [1, 1.25, 65, CHART], [1.25, 1.5, 50, CHART]],
    [[0, 20, 655, TORQBOLT], [20, 24, 550, TORQBOLT], [24, 30, 450, TORQBOLT], [30, 36, 345, TORQBOLT]]),
];
// Metric bands without a dependable source (L7M, L43, most of class 2) are left out, so those picks are refused.
const A320 = [
  grade('A320-L7', 'A320 L7', [[0, 2.5, 105, A320_10]], [[0, 65, 725, A320_10]]),
  grade('A320-L7M', 'A320 L7M', [[0, 2.5, 80, A320_10]], []),
  grade('A320-L43', 'A320 L43', [[0, 4, 105, CHART_320]], []),
  grade('A320-B8-1', 'A320 B8 class 1', [[0, Infinity, 30, A320_10]], [[0, Infinity, 205, A320_10]]),
  grade('A320-B8M-1', 'A320 B8M class 1', [[0, Infinity, 30, A320_10]], [[0, Infinity, 205, A320_10]]),
  grade('A320-B8-2', 'A320 B8 class 2', [[0, 0.75, 100, CHART_320], [0.75, 1, 80, CHART_320], [1, 1.25, 65, CHART_320], [1.25, 1.5, 50, CHART_320]],
    [[20, 25, 550, reprint('ASTM A320/A320M', 'autusbolts.com')]]),
  grade('A320-B8M-2', 'A320 B8M class 2', [[0, 0.75, 95, A320_10], [0.75, 1, 80, CHART_320], [1, 1.25, 65, CHART_320], [1.25, 1.5, 50, CHART_320]],
    [[0, 20, 655, A320_10]]),
];
const ISO = [
  grade('ISO-8.8', 'Class 8.8', [], [[0, 16, 640, ISO_898], [16, 39, 660, ISO_898]]),
  grade('ISO-10.9', 'Class 10.9', [], [[0, 39, 940, ISO_898]]),
  grade('ISO-12.9', 'Class 12.9', [], [[0, 39, 1100, ISO_898]]),
];

export const BOLT_GRADE_GROUPS = Object.freeze([
  Object.freeze({ label: 'ASTM A193', grades: Object.freeze(A193) }),
  Object.freeze({ label: 'ASTM A320, low temperature', grades: Object.freeze(A320) }),
  Object.freeze({ label: 'ISO 898-1, metric to M39', grades: Object.freeze(ISO) }),
]);
