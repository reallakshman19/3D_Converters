// Validation suite: thermowell geometry scope (VIB.THERMOWELL.SCOPE), ASME PTC 19.3 TW-2016 Tables 4-1-1 and 4-2-1
// as published in WIKA IN 00.15 (08/2025) p. 8. No published worked example of a scope check was found, so the
// PUBLISHED cases put a thermowell exactly on the published limits; HAND cases are worked from the same table.

const SCREENING = Object.freeze({ qualificationMode: 'screening' });
const EXACT = 1e-9;
const LABELS = Object.freeze({
  outsideScopeCount: ['Limits outside the scope', ''],
  wallMm: ['Minimum wall (B - d) / 2', 'mm'],
  aspectRatio: ['Aspect ratio L / B', ''],
  taperRatio: ['Taper or step ratio B / A', ''],
  boreRatio: ['Bore ratio d / B', ''],
  stepLengthRatio: ['Step length ratio Ls / L', ''],
});
const KEYS = Object.keys(LABELS);
const tw = (shankType, L, A, B, d, extra = {}) => ({ shankType, insertionLengthMm: L, ...(A === null ? {} : { rootDiameterMm: A }), tipDiameterMm: B, boreDiameterMm: d, ...extra });

const scopeCase = (id, label, basis, source, inputs, expected, note) => ({
  id, label, basis, source, note,
  request: { inputs, inputUnits: {}, options: SCREENING },
  checks: KEYS.filter((k) => k in expected).map((k) => ({ label: LABELS[k][0], unit: LABELS[k][1], expected: expected[k], actual: (r) => r.outputs[k], tolerance: EXACT })),
});
const refusal = (id, label, inputs, code) => ({ id, label, basis: 'REFUSAL', source: 'wika-in0015', expectFailure: { code }, request: { inputs, inputUnits: {}, options: SCREENING } });
const ok = (wallMm, aspectRatio, taperRatio, boreRatio, stepLengthRatio, outsideScopeCount = 0) => ({ wallMm, aspectRatio, taperRatio, boreRatio, outsideScopeCount, ...(stepLengthRatio === undefined ? {} : { stepLengthRatio }) });

function publishedCases() {
  return [
    scopeCase('PUB_TAPERED_LOWER_LIMITS', 'Tapered well on the published L min, L/B min, d max and B/A min', 'PUBLISHED', 'wika-in0015',
      tw('TAPERED', 63.5, 31.75 / 0.58, 31.75, 20.9), ok(5.425, 2, 0.58, 0.6583, null), 'L 63.5 mm, L/B 2, d 20.9 mm and B/A 0.58 exactly.'),
    scopeCase('PUB_TAPERED_UPPER_LIMITS', 'Tapered well on the published L max, B min, d min and B/A max', 'PUBLISHED', 'wika-in0015',
      tw('TAPERED', 609.6, 9.2, 9.2, 3.175), ok(3.012, 66.2609, 1, 0.3451, null), 'L 609.6 mm, B 9.2 mm, d 3.175 mm and B/A 1 exactly.'),
    scopeCase('PUB_STEPPED_LOWER_LIMITS', 'Stepped well on the published L min, d min, B/A min at B 12.7 and Ls/L 0', 'PUBLISHED', 'wika-in0015',
      tw('STEPPED', 127, 25.4, 12.7, 6.1, { stepLengthMm: 0 }), ok(3.3, 10, 0.5, 0.4803, 0), 'L 127 mm, d 6.1 mm, B/A 0.5 and Ls/L 0 exactly.'),
    scopeCase('PUB_STEPPED_UPPER_LIMITS', 'Stepped well on the published L max, d max, B/A max at B 22.2 and Ls/L max', 'PUBLISHED', 'wika-in0015',
      tw('STEPPED', 609.6, 22.2 / 0.875, 22.2, 6.7, { stepLengthMm: 365.76 }), ok(7.75, 27.4595, 0.875, 0.3018, 0.6), 'L 609.6 mm, d 6.7 mm, B/A 0.875 and Ls/L 0.6 exactly.'),
  ];
}

function handCases() {
  return [
    scopeCase('HAND_TAPERED_IN_SCOPE', 'Tapered 200 mm well, A 26, B 19, d 6.6', 'HAND', 'wika-in0015', tw('TAPERED', 200, 26, 19, 6.6), ok(6.2, 10.5263, 0.7308, 0.3474, null)),
    scopeCase('HAND_STRAIGHT_IN_SCOPE', 'Straight 150 mm well, B 16, d 6.6', 'HAND', 'wika-in0015', tw('STRAIGHT', 150, null, 16, 6.6), ok(4.7, 9.375, 1, 0.4125, null)),
    scopeCase('HAND_STEPPED_IN_SCOPE', 'Stepped 250 mm well, A 22.2, B 12.7, d 6.6, Ls 100', 'HAND', 'wika-in0015', tw('STEPPED', 250, 22.2, 12.7, 6.6, { stepLengthMm: 100 }), ok(3.05, 19.685, 0.5721, 0.5197, 0.4)),
    scopeCase('HAND_THIN_WALL', 'Tapered well with a 2.7 mm wall, below the 3 mm minimum', 'HAND', 'wika-in0015', tw('TAPERED', 200, 20, 12, 6.6), ok(2.7, 16.6667, 0.6, 0.55, null, 1)),
    scopeCase('HAND_TOO_SHORT', 'Tapered 40 mm well, below L 63.5 mm', 'HAND', 'wika-in0015', tw('TAPERED', 40, 26, 19, 6.6), ok(6.2, 2.1053, 0.7308, 0.3474, null, 1)),
    scopeCase('HAND_LONG_STEP', 'Stepped well with Ls/L 0.75, above 0.6', 'HAND', 'wika-in0015', tw('STEPPED', 200, 22.2, 12.7, 6.6, { stepLengthMm: 150 }), ok(3.05, 15.748, 0.5721, 0.5197, 0.75, 1)),
    scopeCase('HAND_LONG_ONE_PIECE', 'Tapered 700 mm one-piece well, permitted above 609.6 mm', 'HAND', 'wika-in0015', tw('TAPERED', 700, 30, 22, 6.6, { onePieceDesign: 'YES' }), ok(7.7, 31.8182, 0.7333, 0.3, null)),
    scopeCase('HAND_LONG_WELDED', 'Tapered 700 mm welded well, outside the scope', 'HAND', 'wika-in0015', tw('TAPERED', 700, 30, 22, 6.6, { onePieceDesign: 'NO' }), ok(7.7, 31.8182, 0.7333, 0.3, null, 1)),
  ];
}

function refusalCases() {
  const base = tw('TAPERED', 200, 26, 19, 6.6);
  return [
    refusal('REFUSE_NO_SHANK', 'Refusal: shank type left blank', { ...base, shankType: undefined }, 'INPUT_REQUIRED'),
    refusal('REFUSE_BORE_NOT_SMALLER', 'Refusal: bore not smaller than the tip', { ...base, boreDiameterMm: 19 }, 'INPUT_INVALID'),
    refusal('REFUSE_STEPPED_NO_STEP', 'Refusal: stepped well with no step length', { ...base, shankType: 'STEPPED' }, 'INPUT_REQUIRED'),
  ];
}

export const VIBRATION_THERMOWELL_VALIDATION_SUITE = Object.freeze({
  calculationId: 'VIB.THERMOWELL.SCOPE',
  title: 'Thermowell geometry scope (ASME PTC 19.3 TW-2016)',
  summary: 'Thermowells placed exactly on the published scope limits, hand cases inside and outside the scope, and refusals. The PTC 19.3 TW frequency, stress and pressure checks are not part of this calc.',
  fixtures: Object.freeze({}),
  sources: Object.freeze([
    { id: 'wika-in0015', label: 'WIKA data sheet IN 00.15, edition 08/2025, page 8', detail: 'Design specifications per ASME PTC 19.3 TW-2016 Tables 4-1-1 and 4-2-1, with the one-piece note for L above 609.6 mm.', url: 'https://www.wika.com/media/Technical-information/English/ds_in0015_en_co.pdf' },
  ]),
  scope: Object.freeze({
    covered: ['Every tapered, straight and stepped limit on WIKA IN 00.15 p. 8, met exactly at both ends', 'Wall, aspect, taper or step, bore and step-length ratios', 'The one-piece rule above 609.6 mm', 'Refusals for blank or impossible geometry'],
    outOfScope: [
      'No published worked example of a PTC 19.3 TW scope check was found; the PUBLISHED cases check the transcribed limits at their bounds.',
      'The PTC 19.3 TW wake frequency, steady and dynamic stress and pressure checks: they need the standard, which the owner has not supplied.',
      'Support collars, which WIKA IN 00.15 p. 4 places outside the PTC 19.3 TW scope.',
    ],
  }),
  toleranceNote: 'Outputs are rounded to 4 places (wall to 3) before comparison; comparison 1e-9.',
  buildCases: () => [...publishedCases(), ...handCases(), ...refusalCases()],
});
