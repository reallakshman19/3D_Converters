// R9.6: bolt thread sizes and pitches, transcribed from the U.S. National Bureau of Standards screw-thread
// handbook (public, nvlpubs.nist.gov). H28 publishes the ASME B1.1 (then USAS B1.1) unified series and the
// ISO metric series of ISO 261. Only size and pitch are stored; bolt-threads.js computes the rest.
export const H28_1969 = 'NBS Handbook H28 (1969) Part I';
export const H28_1957_III = 'NBS Handbook H28 (1957) Part III';

// [nominal size in inches, threads per inch]
export const UNC_ROWS = Object.freeze([
  ['1/4', 0.25, 20], ['5/16', 0.3125, 18], ['3/8', 0.375, 16], ['7/16', 0.4375, 14], ['1/2', 0.5, 13],
  ['9/16', 0.5625, 12], ['5/8', 0.625, 11], ['3/4', 0.75, 10], ['7/8', 0.875, 9], ['1', 1, 8],
  ['1-1/8', 1.125, 7], ['1-1/4', 1.25, 7], ['1-3/8', 1.375, 6], ['1-1/2', 1.5, 6], ['1-3/4', 1.75, 5],
  ['2', 2, 4.5], ['2-1/4', 2.25, 4.5], ['2-1/2', 2.5, 4], ['2-3/4', 2.75, 4], ['3', 3, 4],
  ['3-1/4', 3.25, 4], ['3-1/2', 3.5, 4], ['3-3/4', 3.75, 4], ['4', 4, 4],
].map(Object.freeze));

// 8 threads per inch throughout. The 1/16-inch steps of the table's secondary column are left out: they are
// not flange bolt sizes.
export const UN8_ROWS = Object.freeze([
  ['1', 1], ['1-1/8', 1.125], ['1-1/4', 1.25], ['1-3/8', 1.375], ['1-1/2', 1.5], ['1-5/8', 1.625], ['1-3/4', 1.75],
  ['1-7/8', 1.875], ['2', 2], ['2-1/8', 2.125], ['2-1/4', 2.25], ['2-3/8', 2.375], ['2-1/2', 2.5], ['2-5/8', 2.625],
  ['2-3/4', 2.75], ['2-7/8', 2.875], ['3', 3], ['3-1/8', 3.125], ['3-1/4', 3.25], ['3-3/8', 3.375], ['3-1/2', 3.5],
  ['3-5/8', 3.625], ['3-3/4', 3.75], ['3-7/8', 3.875], ['4', 4], ['4-1/4', 4.25], ['4-1/2', 4.5], ['4-3/4', 4.75],
  ['5', 5], ['5-1/4', 5.25], ['5-1/2', 5.5], ['5-3/4', 5.75], ['6', 6],
].map(([label, size]) => Object.freeze([label, size, 8])));

// [nominal size in mm, coarse pitch in mm]: primary and secondary sizes from M6. The table gives no coarse
// pitch above M68.
export const METRIC_COARSE_ROWS = Object.freeze([
  [6, 1], [8, 1.25], [10, 1.5], [12, 1.75], [14, 2], [16, 2], [18, 2.5], [20, 2.5], [22, 2.5], [24, 3], [27, 3],
  [30, 3.5], [33, 3.5], [36, 4], [39, 4], [42, 4.5], [45, 4.5], [48, 5], [52, 5], [56, 5.5], [60, 5.5], [64, 6], [68, 6],
].map(Object.freeze));
