// Validation suite: small-bore connections (VIB.SBC.SMALL_BORE), EI AVIFF 2nd edition Technical Module T3.
// Published: EI Appendix D.5 to D.8, one worked example per SBC type. Reference code: the Veridian .eit
// result for line 4. Hand: branches no example reaches (class 900 valves, Type 3 with a known main line,
// the Figure T3-4 lowest zone, Type 4 with different ends), worked from the EI tables in the case text.

const out = (key) => (result) => result.outputs[key];
const dom = (pick) => (result) => pick(result.evidence.domainResult);
const SCREENING = Object.freeze({ qualificationMode: 'screening' });
const EXACT = 1e-9;
// EI prints 0.49 x 1.42 as 0.696; the band is half a unit of that last decimal.
const PRINTED_3DP = 0.0005;

const lofRow = (label, expected, actual, tolerance = EXACT, note) => ({ label, unit: '', expected, actual, tolerance, ...(note ? { note } : {}) });

function publishedChecks(item) {
  const e = item.expected;
  const type = item.inputs.sbcType;
  if (type === 'TYPE_3') {
    return [
      lofRow('First span LOFGEOM(C), Flowchart T3-3', e.c, dom((r) => r.firstSpan.c)),
      lofRow('First span LOFGEOM(D), Figure T3-1 at 900/0.7 mm', e.d, dom((r) => r.firstSpan.d)),
      lofRow('First span LOFGEOM(E), Table T3-2 at 900 x 0.7 mm', e.e, dom((r) => r.firstSpan.e)),
      lofRow('First span SBC modifier', e.firstSpanModifier, dom((r) => r.firstSpan.modifier)),
      lofRow('Later spans LOFGEOM(F), Figure T3-3', e.f, dom((r) => r.subsequentSpans.f)),
      lofRow('Later spans SBC modifier', e.subsequentModifier, dom((r) => r.subsequentSpans.modifier)),
      lofRow('Overall SBC modifier (Flowchart T3-5)', e.sbcModifier, out('sbcModifier')),
      lofRow('SBC LOF', e.sbcLof, out('sbcLof')),
    ];
  }
  const rows = [];
  if (type === 'TYPE_4') {
    rows.push(
      lofRow('LOFGEOM(H), end H', e.lofGeomH, dom((r) => r.lofGeomH)),
      lofRow('LOFGEOM(I), end I', e.lofGeomI, dom((r) => r.lofGeomI)),
      lofRow('LOFGEOM(J), Figure T3-1 at 3000/0.7 mm', e.lofGeomJ, dom((r) => r.lofGeomJ)),
      lofRow('LOFGEOM(K), Table T3-3 at 3000 x 0.7 mm', e.lofGeomK, dom((r) => r.lofGeomK)),
    );
  }
  rows.push(
    lofRow('Geometry LOFGEOM', e.lofGeom, out('governingGeometryLof')),
    lofRow('Location LOFLOC (Flowchart T3-9)', e.lofLoc, out('governingLocationLof')),
    lofRow('SBC modifier = min(LOFGEOM, LOFLOC)', e.sbcModifier, out('sbcModifier')),
    lofRow('SBC LOF = min(1.42 x main line LOF, modifier)', e.sbcLof, out('sbcLof'), type === 'TYPE_2' ? PRINTED_3DP : EXACT,
      type === 'TYPE_2' ? 'EI prints 0.696 for 0.49 x 1.42 = 0.6958.' : undefined),
  );
  return rows;
}

function publishedCase(item) {
  return {
    id: item.id, label: item.label, basis: 'PUBLISHED', source: 'ei-guidelines', note: `${item.locator}. ${item.note}`,
    request: { inputs: item.inputs, options: SCREENING },
    checks: publishedChecks(item),
  };
}

function veridianCase(item) {
  return {
    id: item.id, label: item.label, basis: 'ORACLE', source: 'veridian-eit', note: item.note,
    request: { inputs: item.inputs, options: SCREENING },
    checks: [lofRow('SBC LOF', item.expectedLof, out('sbcLof'))],
  };
}

const HAND_BASE = Object.freeze({ valvePressureClass: '600', valveConfiguration: 'ONE_VALVE_OR_INTEGRAL_DBB' });

function handCase(id, label, note, inputs, checks) {
  return { id, label, basis: 'HAND', source: 'hand-ei-tables', note, request: { inputs, options: SCREENING }, checks };
}

function handCases() {
  return [
    handCase('HAND_T1_CLASS_1500', 'Hand case: Type 1, sockolet with one class 1500 valve',
      'Scores: sockolet 1.0, 150 mm 0.1, one valve at class 900 or above 0.9 (C.1.2), Sch 80 0.5, 3/4" 0.8; mean 0.66. LOFLOC: tee 0.9 and Sch 80 0.5, mean 0.7. SBC LOF = min(0.4 x 1.42, 0.66) = 0.568.',
      { ...HAND_BASE, sbcType: 'TYPE_1', fittingKey: 'SOCKOLET', valvePressureClass: '1500', branchLengthMm: 150, parentSchedule: '80', sbcMinDiameterIn: '0.75', mainLineStatus: 'QUALIFIED_ASSESSED', mainLineLof: 0.4, mainLineSourceRef: 'hand case', locationKey: 'TEE' },
      [lofRow('Geometry LOFGEOM', 0.66, out('governingGeometryLof')), lofRow('Location LOFLOC', 0.7, out('governingLocationLof')), lofRow('SBC LOF', 0.568, out('sbcLof'))]),
    handCase('HAND_T3_KNOWN_MAIN_LINE', 'Hand case: Type 3 with a known main line LOF 0.5 (LOFLOC = 1)',
      'Flowchart T3-9 sets LOFLOC = 1 for a connection with a later span. First span 1500 mm, no mass, weldolet (0.7), 1": '
        + 'D from Figure T3-2 at 2.14 m is 0.2, E from Table T3-2 at 1.05 m (< 1.1) is 0.7. Later span without mass 4000 mm: Figure T3-4 at 1" gives 0.6. '
        + 'Modifier 0.7; SBC LOF = min(0.5 x 1.42, 0.7) = 0.7.',
      { ...HAND_BASE, sbcType: 'TYPE_3', fittingKey: 'WELDOLET', parentSchedule: '40', sbcMinDiameterIn: '1',
        firstSpanHasUnsupportedMass: false, firstSpanLengthMm: 1500, noSubsequentMassSpans: true, subsequentNoMassSpanMm: 4000,
        mainLineStatus: 'QUALIFIED_ASSESSED', mainLineLof: 0.5, mainLineSourceRef: 'hand case' },
      [lofRow('First span LOFLOC', 1, dom((r) => r.firstSpan.lofLoc)), lofRow('First span LOFGEOM(D)', 0.2, dom((r) => r.firstSpan.d)),
        lofRow('First span LOFGEOM(E)', 0.7, dom((r) => r.firstSpan.e)), lofRow('Later spans LOFGEOM(G)', 0.6, dom((r) => r.subsequentSpans.g)),
        lofRow('SBC LOF', 0.7, out('sbcLof'))]),
    handCase('HAND_T3_FIG_T3_4_LOWEST_ZONE', 'Hand case: Type 3, later span in the lowest zone of Figure T3-4 (0.3)',
      'Set-on (0.55), 1/2", first span 2000 mm without mass: D at 3.64 m in Figure T3-2 is 0.6, E at 1.1 m against 0.8 m is 0.2. Later span without mass 1500 mm is below the 1.8 m curve: Figure T3-4 labels that zone 0.3. Modifier max(0.6, 0.3) = 0.6; main line unknown, so SBC LOF 0.6.',
      { ...HAND_BASE, sbcType: 'TYPE_3', fittingKey: 'SET_ON', parentSchedule: '40', sbcMinDiameterIn: '0.5', firstSpanHasUnsupportedMass: false, firstSpanLengthMm: 2000, noSubsequentMassSpans: true, subsequentNoMassSpanMm: 1500, mainLineStatus: 'UNKNOWN_OR_STANDALONE_CONSERVATIVE' },
      [lofRow('First span LOFGEOM(D)', 0.6, dom((r) => r.firstSpan.d)), lofRow('Later spans LOFGEOM(G)', 0.3, dom((r) => r.subsequentSpans.g)), lofRow('SBC LOF', 0.6, out('sbcLof'))]),
    handCase('HAND_T4_DIFFERENT_ENDS', 'Hand case: Type 4, 1-1/4" with a weldolet and a sockolet end',
      'End H: weldolet 0.9, 300 mm 0.3, flange only 0.2, Sch 40 0.7, 1-1/4" scored as 1" 0.7; mean 0.56. End I: '
        + 'sockolet 1.0, 0.3, 0.2, Sch 80 0.5, 0.7; mean 0.54. Smaller fitting span factor 0.65 (C.1.5): '
        + 'J at 0.92 m in Figure T3-1 is 0.2; K at 0.39 m against 1.7 m in Table T3-3 is 0.7. LOFLOC: valve/Sch 40 0.8, mid span/Sch 80 0.6, the larger 0.8. '
        + 'SBC LOF = min(0.6 x 1.42, 0.7) = 0.7.',
      { sbcType: 'TYPE_4', valvePressureClass: '300', valveConfiguration: 'FLANGE_ONLY', fittingKey: 'WELDOLET',
        parentSchedule: '40', sbcMinDiameterIn: '1.25', legHLengthMm: 300, legILengthMm: 300, overallSpanMm: 600,
        locationKey: 'VALVE', mainLineStatus: 'QUALIFIED_ASSESSED', mainLineLof: 0.6, mainLineSourceRef: 'hand case',
        endIFittingKey: 'SOCKOLET', endIParentSchedule: '80', endILocationKey: 'MID_SPAN', endIMainLineLof: 0.6 },
      [lofRow('LOFGEOM(H)', 0.56, dom((r) => r.lofGeomH)), lofRow('LOFGEOM(I)', 0.54, dom((r) => r.lofGeomI)),
        lofRow('LOFGEOM(J)', 0.2, dom((r) => r.lofGeomJ)), lofRow('LOFGEOM(K)', 0.7, dom((r) => r.lofGeomK)),
        lofRow('Location LOFLOC', 0.8, out('governingLocationLof')), lofRow('SBC LOF', 0.7, out('sbcLof'))]),
  ];
}

function refusalCases() {
  return [
    {
      id: 'REFUSE_FIT_ONLY_MAIN_LINE', label: 'Refused: main line LOF taken from FIT alone', basis: 'REFUSAL', source: 'ei-guidelines',
      note: 'EI T3.1 needs the main-line assessment; a FIT LOF alone is not one.',
      request: { inputs: { ...HAND_BASE, sbcType: 'TYPE_1', fittingKey: 'WELDOLET', branchLengthMm: 300, parentSchedule: '40', sbcMinDiameterIn: '1', mainLineStatus: 'FIT_LOF_ONLY' }, options: SCREENING },
      expectFailure: { code: 'INPUT_INVALID' },
    },
    {
      id: 'REFUSE_NO_TYPE', label: 'Refused: SBC type left blank', basis: 'REFUSAL', source: 'ei-guidelines',
      note: 'The type comes from Flowchart T3-1 and is picked by the engineer; nothing guesses it.',
      request: { inputs: { ...HAND_BASE, fittingKey: 'WELDOLET', branchLengthMm: 300, parentSchedule: '40', sbcMinDiameterIn: '1', mainLineStatus: 'UNKNOWN_OR_STANDALONE_CONSERVATIVE' }, options: SCREENING },
      expectFailure: { code: 'INPUT_REQUIRED' },
    },
  ];
}

export const VIBRATION_SBC_VALIDATION_SUITE = Object.freeze({
  calculationId: 'VIB.SBC.SMALL_BORE',
  title: 'Small-bore connections (EI AVIFF T3)',
  summary: 'Geometry, location and SBC LOF for Types 1 to 4 against EI worked examples D.5 to D.8 and the Veridian result, with hand cases for the branches the examples do not reach.',
  fixtures: Object.freeze({ bench: 'sbc-t3-benchmark-cases.json' }),
  sources: Object.freeze([
    { id: 'ei-guidelines', label: 'EI AVIFF Guidelines 2nd edition, T3 and Appendix D.5 to D.8', detail: 'Owner-supplied guidelines PDF, git blob 9d3eccc5, reallakshman19/Common at 1b31aeb9.', url: 'https://github.com/reallakshman19/Common/tree/1b31aeb9c63bd075465ad696bb8c19cba471cfb6' },
    { id: 'veridian-eit', label: 'Energy-Institute-AVIFF---Worked-Examples.eit (Veridian)', detail: 'Line 4 sbc_data at full precision, git blob aaf3afe2.', url: 'https://github.com/reallakshman19/Common/tree/1b31aeb9c63bd075465ad696bb8c19cba471cfb6' },
    { id: 'hand-ei-tables', label: 'Hand cases from the EI T3 tables', detail: 'Scores from Flowcharts T3-3 and T3-9, Tables T3-1 to T3-3 and Figures T3-1 to T3-4; each step is written in the case note.' },
  ]),
  scope: Object.freeze({
    covered: ['Type 1 (T3-2)', 'Type 2 (T3-4)', 'Type 3 first and later spans (T3-5 to T3-7)', 'Type 4 (T3-8)', 'Location (T3-9) incl. the Type 3 and unknown main line rules', 'Class 900 and above valve scores (C.1.2)', 'Refusal of a FIT-only main line and of a blank type'],
    outOfScope: [
      'EI D.7 reads LOFGEOM(G) = 0.2 from Figure T3-4, whose lowest zone is labelled 0.3. The figure governs here; that row is not compared and D.7 still gives 0.7.',
      'Veridian holds one SBC result (line 4, the D.5 tapping); Types 2 to 4 have EI examples and hand cases only.',
      'Natural frequency checks for tonal excitation and the 300 Hz rule are advisories (EI T3.1), not calculated.',
    ],
  }),
  toleranceNote: 'Scores and LOFs are sums and products of EI table values, so 1e-9; the one EI value printed after rounding (D.6, 0.696) gets half a unit of its last decimal.',
  buildCases: (fixtures) => [
    ...fixtures.bench.published.map(publishedCase),
    ...fixtures.bench.veridian.map(veridianCase),
    ...handCases(),
    ...refusalCases(),
  ],
});
