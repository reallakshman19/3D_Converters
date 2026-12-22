// Validation suite: mechanical excitation (VIB.MECHANICAL.EXCITATION), EI AVIFF 2nd Ed. T2.3.
// Published: EI Appendix D.2.4. Reference code: the Veridian .eit results. Hand cases read the other rows of
// Table T2-3 and the two rules around it (printed p. 54).

const out = (key) => (result) => result.outputs[key];
const SCREENING = Object.freeze({ qualificationMode: 'screening' });
const EXACT = 1e-12;

const LABELS = Object.freeze({
  lof: 'Mechanical excitation LOF',
  lofBeforeReduction: 'Highest LOF before the reduction',
  governingSource: 'Governing source',
});

function checksFor(item) {
  const machines = (item.expectedMachineLof ?? []).map((expected, k) => ({
    label: `Machine ${k + 1} LOF`, unit: '', expected, actual: (result) => result.intermediates.items[k].lof, tolerance: EXACT,
  }));
  return [...machines, ...Object.entries(item.expected).map(([key, expected]) => ({ label: LABELS[key], unit: '', expected, actual: out(key), tolerance: EXACT }))];
}

const fixtureCase = (item, basis, source) => ({
  id: item.id, label: item.label, basis, source, note: item.locator ?? item.working,
  request: { inputs: item.inputs, inputUnits: item.inputUnits ?? {}, options: SCREENING },
  checks: checksFor(item),
});

const refusal = (id, label, inputs, code) => ({
  id, label, basis: 'REFUSAL', source: 'ei-t23', expectFailure: { code },
  request: { inputs, inputUnits: 'skidMaxLengthM' in inputs ? { distanceToMachineM: 'm', skidMaxLengthM: 'm' } : {}, options: SCREENING },
});

function refusalCases() {
  const attached = { pipeLocation: 'ATTACHED_TO_MACHINE' };
  return [
    refusal('REFUSE_NO_LOCATION', 'Refusal: where the pipe is left blank', { machine1: 'CENTRIFUGAL_PUMP' }, 'INPUT_REQUIRED'),
    refusal('REFUSE_NO_MACHINE', 'Refusal: attached to a machine, but no machine chosen', attached, 'INPUT_REQUIRED'),
    refusal('REFUSE_RECIP_ANALYSIS_BLANK', 'Refusal: reciprocating machine, dynamic analysis left blank', { ...attached, machine1: 'RECIPROCATING_OR_PD_COMPRESSOR_OR_PUMP' }, 'INPUT_REQUIRED'),
    refusal('REFUSE_GAS_ENGINE_REDUCTION', 'Refusal: reduction asked for a gas engine, which T2.3.2 does not name', { ...attached, machine1: 'GAS_ENGINE', dynamicAnalysis: 'DONE_NO_COINCIDENCE' }, 'INPUT_INVALID'),
    refusal('REFUSE_SHARED_SUPPORTS_BLANK', 'Refusal: shared supports only, adjacent LOF left blank', { pipeLocation: 'SHARED_SUPPORTS_ONLY' }, 'INPUT_REQUIRED'),
    refusal('REFUSE_ADJACENT_BELOW_LIMIT', 'Refusal: adjacent LOF 0.49, below the 0.5 the table counts', { pipeLocation: 'SHARED_SUPPORTS_ONLY', adjacentPipeworkLof: 0.49 }, 'INPUT_OUTSIDE_APPLICABILITY'),
    refusal('REFUSE_BEYOND_SKID_LENGTH', 'Refusal: onshore pipe 12 m away, skid 10 m long', { pipeLocation: 'ONSHORE_NEAR_MACHINE', machine1: 'CENTRIFUGAL_PUMP', distanceToMachineM: 12, skidMaxLengthM: 10 }, 'INPUT_OUTSIDE_APPLICABILITY'),
  ];
}

function buildCases(fixtures) {
  const { published, veridian, hand } = fixtures.bench;
  return [
    fixtureCase(published, 'PUBLISHED', 'ei-d24'),
    fixtureCase(veridian, 'ORACLE', 'veridian-eit'),
    ...hand.map((item) => fixtureCase(item, 'HAND', 'ei-t23')),
    ...refusalCases(),
  ];
}

export const VIBRATION_MECHANICAL_VALIDATION_SUITE = Object.freeze({
  calculationId: 'VIB.MECHANICAL.EXCITATION',
  title: 'Mechanical excitation (EI AVIFF T2.3)',
  summary: 'The one published EI example (D.2.4), the Veridian results for the same compressor, and hand readings of every other row and rule of Table T2-3.',
  fixtures: Object.freeze({ bench: 'mechanical-t23-benchmark-cases.json' }),
  sources: Object.freeze([
    { id: 'ei-d24', label: 'EI AVIFF Guidelines 2nd Ed. (2008), Appendix D.2.4, printed p. 185', detail: 'Published example: electric motor driven centrifugal compressor.' },
    { id: 'veridian-eit', label: 'Energy-Institute-AVIFF---Worked-Examples.eit (Veridian)', detail: 'mex and mex_data of lines 3, 4, 5 and 7, git blob aaf3afe2. Separate software, but the same EI example plant as D.2.4.', url: 'https://github.com/reallakshman19/Common/tree/1b31aeb9c63bd075465ad696bb8c19cba471cfb6' },
    { id: 'ei-t23', label: 'EI AVIFF Guidelines 2nd Ed. (2008), T2.3 and Table T2-3, printed p. 54', detail: 'Method source. Hand cases read the table and its two rules directly.' },
  ]),
  scope: Object.freeze({
    covered: ['All nine machine rows of Table T2-3, with the highest LOF governing', 'The reduction to 0.4 after a dynamic analysis, for the machines T2.3.2 names', 'The LOF passed over from a line on shared supports, with the 0.5 limit met exactly', 'All four pipe locations, with the skid-length radius met exactly', 'Refusals for blank inputs and for cases outside the table'],
    outOfScope: [
      'Only the motor and centrifugal compressor rows have a published example. The other rows are HAND: they show the table is coded as printed.',
      'Pulsation from reciprocating and PD machines (EI T2.4), which is a separate mechanism.',
      'The dynamic analysis itself (EI TM-09): the reduction rests on the user statement.',
      'Measured vibration, resonance and support stiffness: EI T2.3 does not use them.',
    ],
  }),
  toleranceNote: 'Exact: every value is a table value or a copied input, so no rounding is involved.',
  buildCases,
});
