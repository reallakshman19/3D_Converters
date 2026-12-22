// R9.3: Young's modulus against metal temperature from two public US government reports, copied as printed.
// NIST TN 1907 gives a fitted equation; ORNL-5377 prints tables [temperature C, modulus GPa].
export const NIST_TN_1907 = 'NIST Technical Note 1907 (2016) eq. 2.2 and table 2-2, https://nvlpubs.nist.gov/nistpubs/TechnicalNotes/NIST.TN.1907.pdf';
export const ORNL_5377 = 'ORNL-5377 (Oak Ridge National Laboratory), https://www.osti.gov/servlets/purl/6216499';

// E(T) = E0 exp(-(1/2)(dT/e3)^e1 - (1/2)(dT/e4)^e2), dT = T - 20 C. The report finds the curve very similar to the
// ASME 2004 recommendation up to 600 C, so the table stops there although the fit used data to 725 C.
export const CARBON_STEEL_FIT = Object.freeze({ e0GPa: 206.0, e1: 3.768, e2: 1.0, e3: 639, e4: 1650, referenceC: 20, maxC: 600 });

// Table 7, static column (LVDT gauges), heat 9T2796, ASTM A 240.
const TYPE_304 = [[24, 196.3], [38, 195.1], [66, 192.7], [93, 190.4], [121, 188.0], [149, 185.6], [177, 183.2], [204, 180.8],
  [232, 178.4], [260, 176.0], [288, 173.6], [316, 171.1], [343, 168.7], [371, 166.2], [399, 163.8], [427, 161.3], [454, 158.9],
  [482, 156.4], [510, 153.9], [538, 151.4], [566, 148.9], [593, 146.5], [621, 144.0], [649, 141.5], [677, 139.0], [704, 136.5],
  [732, 134.0], [760, 131.5], [788, 128.9], [816, 126.4], [843, 123.9], [871, 121.4]];
// Table 6, static column (LVDT gauges), heat 20017, ASTM A 387 grade 22.
const CR_2_25 = [[24, 207.5], [38, 206.9], [66, 205.8], [93, 204.5], [121, 203.2], [149, 201.8], [177, 200.2], [204, 198.5],
  [232, 196.7], [260, 194.8], [288, 192.7], [316, 190.4], [343, 188.0], [371, 185.4], [399, 182.6], [427, 179.6], [454, 176.4],
  [482, 173.0], [510, 169.4], [538, 165.5], [566, 161.4], [593, 157.1], [621, 152.5], [649, 147.6], [677, 142.4], [704, 137.0],
  [732, 131.3]];
// Table 8, dynamic column, heat 8092297, ASTM A 240.
const TYPE_316 = [[24, 198.2], [38, 197.1], [66, 194.9], [93, 192.7], [121, 190.4], [149, 188.2], [177, 185.9], [204, 183.7],
  [232, 181.4], [260, 179.1], [288, 176.8], [316, 174.5], [343, 172.2], [371, 169.9], [399, 167.5], [427, 165.3], [454, 163.0],
  [482, 160.7], [510, 158.4], [538, 156.2], [566, 154.0], [593, 151.8], [621, 149.6], [649, 147.4], [677, 145.3], [704, 143.2],
  [732, 141.1], [760, 139.1], [788, 137.1], [816, 135.1], [843, 133.2], [871, 131.3]];
// Table 9, dynamic column, heat HH6758A, ASTM B 409.
const ALLOY_800H = [[24, 194.3], [38, 193.3], [66, 191.3], [93, 189.4], [121, 187.6], [149, 185.6], [177, 183.7], [204, 181.9],
  [232, 180.0], [260, 178.2], [288, 176.3], [316, 174.6], [343, 172.6], [371, 170.8], [399, 169.0], [427, 167.1], [454, 165.3],
  [482, 163.5], [510, 161.6], [538, 159.7], [566, 157.9], [593, 156.0], [621, 154.2], [649, 152.2], [677, 150.4], [704, 148.4],
  [732, 146.4], [760, 144.5], [788, 142.5], [816, 140.5], [843, 138.4], [871, 136.4], [899, 134.3]];

const ornl = (key, label, table, method, rows) => Object.freeze({
  key, label, minC: rows[0][0], maxC: rows.at(-1)[0], rows: Object.freeze(rows.map(Object.freeze)), source: `${ORNL_5377}, table ${table}, ${method} measurement on one heat`,
});

export const BUILT_IN_MODULUS_MATERIALS = Object.freeze([
  Object.freeze({ key: 'CARBON_STEEL', label: 'Carbon steel (structural steel fit)', minC: CARBON_STEEL_FIT.referenceC, maxC: CARBON_STEEL_FIT.maxC, fit: CARBON_STEEL_FIT, source: `${NIST_TN_1907}, ordinary structural steel` }),
  ornl('CR_MO_2_25', '2-1/4Cr-1Mo (grade 22)', 6, 'static', CR_2_25),
  ornl('TYPE_304', 'Type 304 stainless', 7, 'static', TYPE_304),
  ornl('TYPE_316', 'Type 316 stainless', 8, 'dynamic', TYPE_316),
  ornl('ALLOY_800H', 'Alloy 800H', 9, 'dynamic', ALLOY_800H),
]);
