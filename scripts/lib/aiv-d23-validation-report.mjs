// Builds an EngineeringValidationReport for the EI AVIFF D.2.3 AIV worked example, so it gets the same
// record PDF and project file as the engineering calcs. The AIV network calc runs live through
// scripts/run-aiv-d23-product-path-validation.mjs; only its comparisons with the published D.2.3 values
// become record rows (contract checks stay in the tests).

import { runAivD23ProductPathValidation } from '../run-aiv-d23-product-path-validation.mjs';
import { buildLoadedAivD23Benchmark } from '../../tabs/vibration-aiv-benchmarks.js';
import { serializeAivInputTable } from '../../tabs/vibration-aiv-input-model.js';
import { renderAivSourceToFittingSvg } from '../../tabs/engineering-schematics/vibration-schematic.js';

const UNITS = Object.freeze({ '01': 'dB', '02': 'dB', '03': 'dB', '04': 'dB', '05': 'dB', '10': 'cycles', '15': 'cycles', '16': 'cycles' });
const CASES = Object.freeze([
  { id: 'D23_SOURCES', label: 'D.2.3 sources: relief valve and recycle valve sound power', ids: ['01', '02', '03'], table: 'sources' },
  { id: 'D23_WELDOLET_01', label: 'D.2.3 first discontinuity: weldolet on the relief line', ids: ['04', '05', '06', '07', '08', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18'], table: 'assessments' },
  { id: 'D23_RELIEF_LINE', label: 'D.2.3 relief line result from the discontinuities entered', ids: ['20'], table: 'relationships' },
]);

function rowOf(check) {
  const band = Math.max(1, Math.abs(check.expected));
  const relative = Math.abs(check.expected) >= 1;
  return {
    label: check.label, unit: UNITS[check.id] ?? '', expected: check.expected, computed: check.actual, note: '',
    tolerance: check.tolerance / band,
    deviation: relative ? (check.actual - check.expected) / Math.abs(check.expected) : check.actual - check.expected,
    deviationKind: relative ? 'RELATIVE' : 'ABSOLUTE',
    pass: check.status === 'PASS',
  };
}

// One row per field, with its unit column folded in ("Mass Flow" + "Mass Flow Unit" -> 53482 kg/h).
function nativeInputs(table) {
  const row = table.rows[0];
  const value = (name) => row[table.header.indexOf(name)] ?? '';
  return table.header
    .filter((key) => !/ Unit$|Revision|Record ID|Reviewer|^Status$|^Source$/u.test(key) && value(key) !== '')
    .map((key) => {
      const unit = value(`${key} Unit`);
      return { key, nativeValue: value(key), nativeUnit: unit, canonicalValue: value(key), canonicalUnit: unit };
    });
}

// Step names only; the method text is in the calc basis, so no formula is restated here.
function analysisSteps(snapshot) {
  const t = snapshot.t26;
  const v = (value) => String(Number(Number(value).toPrecision(7)));
  const s = (label, formula, value, unit = '') => ({ label, formula, value, unit });
  return [
    s('Source PWL relief / recycle (after trim)', 'EI T2.6 source sound power', `${v(snapshot.reliefRawSourcePwlDb)} / ${v(snapshot.recycleEffectiveSourcePwlDb)}`, 'dB'),
    s('Attenuation to the weldolet / point PWL', 'EI T2.6 attenuation over the 0.8 m run', `${v(snapshot.attenuationDb)} / ${v(snapshot.firstDiscontinuityPointPwlDb)}`, 'dB'),
    s('Published A / S / B', 'EI D.2.3 values, entered as published', `${v(t.A)} / ${v(t.S)} / ${v(t.B)}`),
    s('Fatigue cycles N (log10 N)', 'EI T2.6 with the published errata', `${v(t.N)} (${v(t.log10N)})`, 'cycles'),
    s('Fitting modifiers FLM1 / FLM2', 'EI T2.6 fitting factors', `${v(t.FLM1)} / ${v(t.FLM2)}`),
    s('Loss factor Lf / LOF', 'EI T2.6', `${v(t.Lf)} / ${v(snapshot.firstDiscontinuityLof)}`),
  ];
}

export async function buildAivD23ValidationReport() {
  const receipt = runAivD23ProductPathValidation();
  const loaded = buildLoadedAivD23Benchmark();
  const byId = new Map(receipt.checks.map((check) => [check.id, check]));
  const cases = CASES.map((spec) => {
    const rows = spec.ids.map((id) => rowOf(byId.get(id)));
    const table = loaded.tables[spec.table];
    return {
      id: spec.id, label: spec.label, basis: 'PUBLISHED', sourceId: 'ei-d23', note: 'Run live through the AIV network calculation with the D.2.3 tables.',
      status: rows.every((row) => row.pass) ? 'PASS' : 'FAIL', rows, error: null,
      nativeInputs: nativeInputs(table), workbookRaw: null, analysisSteps: analysisSteps(receipt.resultSnapshot), loadable: false,
      request: { inputs: { [spec.table]: serializeAivInputTable(table) }, inputUnits: {} },
    };
  });
  const rows = cases.flatMap((item) => item.rows);
  const passed = cases.filter((item) => item.status === 'PASS').length;
  return {
    reportVersion: 'EngineeringValidationReport.v1', calculationId: 'VIB.AIV.ACOUSTIC',
    title: 'Acoustic-induced vibration (EI AVIFF T2.6), worked example D.2.3',
    summaryText: 'Source sound power, attenuation, fatigue cycles, fitting modifiers and LOF for the EI D.2.3 relief and recycle example, run through the AIV network calculation.',
    sources: [{ id: 'ei-d23', label: 'EI AVIFF Guidelines 2nd edition, Appendix D.2.3 (High frequency acoustic excitation)', detail: 'Owner-supplied EI worked examples, reallakshman19/Common at 1b31aeb9.', url: 'https://github.com/reallakshman19/Common/tree/1b31aeb9c63bd075465ad696bb8c19cba471cfb6' }],
    scope: {
      covered: ['Relief and recycle source PWL with a 30 dB low-noise trim', 'Attenuation to the first discontinuity and point PWL', 'Fatigue cycles, FLM1, FLM2, loss factor and LOF at the weldolet', 'Line result as the greatest discontinuity entered'],
      outOfScope: ['The full relief line LOF of 1.48 in D.2.3 needs every discontinuity on the line; only the first is entered, so the line result here is 0.29 and stays non-authoritative', 'Veridian .eit AIV values (0.29, 0.29, 1.48) are imported as legacy review evidence, not compared here', 'Screening authority for AIV (blocked until the discontinuity inventory is complete)'],
    },
    toleranceNote: 'Absolute bands from the published rounding: 0.05 dB for sound power, 0.001 dB attenuation, 0.0001 on log10 N and FLM2, 0.01 on Lf and LOF.',
    fixtures: [], status: passed === cases.length ? 'PASS' : 'FAIL',
    summary: { cases: cases.length, passedCases: passed, failedCases: cases.length - passed, checks: rows.length, passedChecks: rows.filter((row) => row.pass).length },
    cases,
  };
}

// The D.2.3 picture, labelled from the benchmark tables (relief source, its run and the weldolet).
export function aivD23Schematic() {
  const { tables } = buildLoadedAivD23Benchmark();
  const pick = (table, name) => table.rows[0][table.header.indexOf(name)];
  const src = tables.sources; const asm = tables.assessments; const rel = tables.relationships;
  return renderAivSourceToFittingSvg({
    source: 'Relief valve',
    flow: `${pick(src, 'Mass Flow')} ${pick(src, 'Mass Flow Unit')}`,
    pressure: `${pick(src, 'Upstream Pressure')} ${pick(src, 'Upstream Pressure Unit')}g`,
    distance: `${pick(rel, 'Physical Distance')} ${pick(rel, 'Physical Distance Unit')}`,
    main: `${pick(asm, 'Main Outside Diameter')} mm`,
    branch: `${pick(asm, 'Branch Outside Diameter')} mm`,
    fitting: 'Weldolet',
  });
}
