// Validation suite: cavitation and flashing (VIB.CAVITATION.FLASHING), EI AVIFF 2nd Ed. T2.9.
// No published worked example of T2.9 was found, so no case here is labelled PUBLISHED. Hand cases are worked from
// Flowchart T2-9 (printed p. 69); the liquid-table cases use CoolProp run outside the app.

const out = (key) => (result) => result.outputs[key];
const SCREENING = Object.freeze({ qualificationMode: 'screening' });
const RATIO_TOLERANCE = 1e-11;

const LABELS = Object.freeze({
  flUsed: ['FL used', ''],
  vapourPressurePa: ['Vapour pressure Pv', 'Pa'],
  deltaPa: ['Critical pressure drop delta', 'Pa'],
  pressureDropRatio: ['Drop ratio (P1 - P2) / delta', ''],
  lof: ['Main line LOF', ''],
});

function checksFor(expected, tolerance) {
  return Object.entries(expected).map(([key, value]) => {
    const [label, unit] = LABELS[key];
    return { label, unit, expected: value, actual: out(key), tolerance: key === 'lof' || key === 'flUsed' ? 1e-12 : tolerance };
  });
}

const fixtureCase = (item, basis, source, tolerance) => ({
  id: item.id, label: item.label, basis, source, note: [item.working ?? item.locator, item.note].filter(Boolean).join(' '),
  request: { inputs: item.inputs, inputUnits: item.inputUnits ?? {}, options: SCREENING },
  checks: checksFor(item.expected, tolerance),
});

const ABSOLUTE_BAR = Object.freeze({ upstreamPressurePa: 'bara', downstreamPressurePa: 'bara', vapourPressurePa: 'bara' });
const GLOBE = Object.freeze({ discontinuityType: 'VALVE', valveType: 'GLOBE', vapourPressureBasis: 'ENTERED', upstreamPressurePa: 10, downstreamPressurePa: 6, vapourPressurePa: 0.5 });
const without = (inputs, ...keys) => Object.fromEntries(Object.entries(inputs).filter(([key]) => !keys.includes(key)));
const refusal = (id, label, inputs, code, inputUnits = ABSOLUTE_BAR) => ({
  id, label, basis: 'REFUSAL', source: 'ei-t29', expectFailure: { code },
  request: { inputs, inputUnits: Object.fromEntries(Object.entries(inputUnits).filter(([key]) => key in inputs)), options: SCREENING },
});

function refusalCases() {
  const table = { ...without(GLOBE, 'vapourPressurePa'), vapourPressureBasis: 'LIQUID_TABLE', liquid: 'WATER' };
  return [
    refusal('REFUSE_NO_VALVE_TYPE', 'Refusal: valve chosen but no valve type', without(GLOBE, 'valveType'), 'INPUT_REQUIRED'),
    refusal('REFUSE_OTHER_VALVE_NO_FL', 'Refusal: valve type OTHER without a datasheet FL', { ...GLOBE, valveType: 'OTHER' }, 'INPUT_REQUIRED'),
    refusal('REFUSE_NO_PV', 'Refusal: entered Pv left blank', without(GLOBE, 'vapourPressurePa'), 'INPUT_REQUIRED'),
    refusal('REFUSE_NO_P2', 'Refusal: P2 left blank', without(GLOBE, 'downstreamPressurePa'), 'INPUT_REQUIRED'),
    refusal('REFUSE_TEMPERATURE_OUT_OF_TABLE', 'Refusal: water at 320 degC is above the end of the Pv table', { ...table, upstreamTemperatureC: 320 }, 'INPUT_INVALID'),
    refusal('REFUSE_P1_BELOW_PV', 'Refusal: P1 below Pv, the liquid already flashes upstream', { ...GLOBE, upstreamPressurePa: 0.49, downstreamPressurePa: 0.4 }, 'INPUT_INVALID'),
    refusal('REFUSE_GAUGE_PRESSURE', 'Refusal: gauge pressure given for P1', GLOBE, 'INPUT_UNIT_UNSUPPORTED', { ...ABSOLUTE_BAR, upstreamPressurePa: 'barg' }),
  ];
}

function buildCases(fixtures) {
  const { hand, liquidTable, eiRule } = fixtures.bench;
  return [
    ...hand.map((item) => fixtureCase(item, 'HAND', 'ei-t29', RATIO_TOLERANCE)),
    ...liquidTable.map((item) => fixtureCase(item, 'ORACLE', 'coolprop', item.pvTolerance)),
    fixtureCase(eiRule, 'HAND', 'ei-b5', RATIO_TOLERANCE),
    ...refusalCases(),
  ];
}

export const VIBRATION_CAVITATION_VALIDATION_SUITE = Object.freeze({
  calculationId: 'VIB.CAVITATION.FLASHING',
  title: 'Cavitation and flashing (EI AVIFF T2.9)',
  summary: 'Hand cases for every branch of Flowchart T2-9 and every EI valve type, the liquid Pv table against CoolProp, the EI B.5 rule and the refusals. No published worked example of T2.9 was found, so none is claimed.',
  fixtures: Object.freeze({ bench: 'cavitation-t29-benchmark-cases.json' }),
  sources: Object.freeze([
    { id: 'ei-t29', label: 'EI AVIFF Guidelines 2nd Ed. (2008), Flowchart T2-9 and the typical FL table, printed p. 69', detail: 'Method source. Expected values are worked by hand from it; EI prints no T2.9 example.' },
    { id: 'ei-b5', label: 'EI AVIFF Guidelines 2nd Ed. (2008), Appendix B.5, printed p. 157', detail: 'The rule that an oil, glycol or condensate line with no known Pv gets LOF 1. A rule, not a worked example.' },
    { id: 'coolprop', label: 'CoolProp 8.1.0 saturation pressures (water: IAPWS-95)', detail: 'Bell, Wronski, Quoilin, Lemort, Ind. Eng. Chem. Res. 2014, 53(6), 2498-2508, doi:10.1021/ie4033999. Run outside the app. The table in the app was generated with the same library, so these cases check the table and its interpolation, not CoolProp itself.' },
  ]),
  scope: Object.freeze({
    covered: ['Valve and restriction forms of delta', 'LOF 0, 0.7 and 1.0, with both limits met exactly', 'EI typical FL for ball, butterfly, globe and gate, and a datasheet FL', 'Pv from the liquid table, entered, or not known (EI B.5)', 'Refusals for blank inputs, gauge pressure, a temperature outside the table and P1 below Pv'],
    outOfScope: [
      'No published worked example: EI prints none for T2.9 and the Veridian report leaves the column blank. The hand cases show the flowchart is coded as printed, not that a third party got the same answer.',
      'Mixtures (crude, condensate, glycol solutions): the table holds pure liquids only.',
      'Whether the pressure drop is chosen correctly: P1, P2 and temperature come from the process data.',
      'Valve noise, erosion and trim damage.',
    ],
  }),
  toleranceNote: 'Hand cases: 1e-11 on the ratio, exact LOF. Liquid table: 1e-5 at table points (values are stored to 6 figures) and 1e-4 between points.',
  buildCases,
});
