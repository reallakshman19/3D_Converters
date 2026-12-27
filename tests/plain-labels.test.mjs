import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_ENGINEERING_CALCULATION_DEFINITIONS as definitions } from '../converters/engineering-calculations/default-registry.js';
import { canExecuteEngineeringCalculation, createEngineeringConsoleDraft, isEngineeringCalculationExecutable } from '../tabs/engineering-calculation-console-model.js';
import { renderEngineeringCalculationConsoleHtml } from '../tabs/engineering-calculation-console-view.js';
import { renderBasis, renderResults } from '../tabs/engineering-calculation-console-sections.js';
import { basisCheckSentence, effectiveQualificationMode, plainLimitNote } from '../tabs/engineering-console-plain-labels.js';

// R10.15 (owner, Dec 26: "when you can remove 'qualified', 'screen only' etc"). Display only:
// no status pills or run-mode choice on the pages; the registry states stay as they were.

const byId = (id) => definitions.find((d) => d.id === id);
const families = [...new Set(definitions.map((d) => d.family))].map((id) => ({ id, label: id, count: definitions.filter((d) => d.family === id).length }));
const stateFor = (definition) => ({
  selectedFamily: definition.family, selectedId: definition.id, selectedCategory: 'ALL', familyLanding: null,
  draft: createEngineeringConsoleDraft(definition), mode: 'single', qualificationMode: 'strict', activeView: 'results',
  editorErrors: [], validation: null, resolution: null, result: null, batchText: '[]', validationEntry: null,
});

test('each calculation runs in its declared mode, otherwise strict', () => {
  assert.equal(effectiveQualificationMode(byId('HAZARD.BLAST.SCREENING')), 'screening');
  assert.equal(effectiveQualificationMode(byId('PIPE.B313.CH9.WALL_STATE')), 'benchmark');
  assert.equal(effectiveQualificationMode(byId('PIPE.B313.THICKNESS')), 'strict');
});

test('every runnable calculation can press Calculate without choosing a mode (R10.13.10)', () => {
  const runnable = definitions.filter(isEngineeringCalculationExecutable);
  assert.ok(runnable.length >= 30);
  for (const definition of runnable) assert.equal(canExecuteEngineeringCalculation(definition, effectiveQualificationMode(definition)), true, definition.id);
});

test('the blast page enables Calculate even though the old default mode was strict', () => {
  const blast = byId('HAZARD.BLAST.SCREENING');
  const html = renderEngineeringCalculationConsoleHtml({ definitions, families, definition: blast, state: stateFor(blast) });
  assert.match(html, /data-action="calculate" >Calculate/u);
  assert.doesNotMatch(html, /data-qualification-mode/u);
});

test('the list and header show no status pills; blocked entries say they are not available here', () => {
  const blast = byId('HAZARD.BLAST.SCREENING');
  const html = renderEngineeringCalculationConsoleHtml({ definitions, families, definition: blast, state: { ...stateFor(blast), selectedCategory: 'ALL' } });
  assert.doesNotMatch(html, /engineering-console-pill/u);
  assert.doesNotMatch(html, />(?:SCREENING|BENCHMARK_ONLY|IMPLEMENTED|QUALIFIED|BOUNDED SCREENING)</u);
  assert.doesNotMatch(html, /SCREENING ONLY/u);
  const trunnion = byId('SUPPORT.TRUNNION.LOCAL_STRESS');
  const blocked = renderEngineeringCalculationConsoleHtml({ definitions, families, definition: trunnion, state: stateFor(trunnion) });
  assert.match(blocked, /Not available here/u);
  assert.match(blocked, /Execution blocked\./u);
  assert.match(blocked, /LAFEA-Empirical-WRC/u);
});

test('limits that change how a result may be used stay, in plain words', () => {
  assert.match(plainLimitNote(byId('PIPE.THERMOWELL.SCOPE')), /frequency, stress and pressure checks are not run here/u);
  assert.match(plainLimitNote(byId('VIB.AIV.ACOUSTIC')), /candidate only/u);
  assert.equal(plainLimitNote(byId('HAZARD.BLAST.SCREENING')), '');
});

test('the Basis tab says what the result was checked against and what it does not cover', () => {
  const material = byId('PIPE.B313.MATERIAL_DESIGN');
  assert.match(basisCheckSentence(material), /^Checked against: One published tube calculation/u);
  assert.match(basisCheckSentence(material), /Not covered: /u);
  assert.match(renderBasis(material, null), /What the result was checked against/u);
  assert.doesNotMatch(renderBasis(material, null), /Method state|Qualification issue|Lifecycle/u);
  assert.match(basisCheckSentence(byId('SUPPORT.TRUNNION.LOCAL_STRESS')), /No benchmark cases are held here/u);
});

test('results show no qualification, design authority or code compliance cards', () => {
  const html = renderResults({ ok: true, outputs: { x: 1 }, checks: [{ id: 'C', status: 'PASS', authority: 'BENCHMARK_ONLY' }], assessment: { status: 'PASS', codeCompliance: false }, qualification: { effective: 'SCREENING', designAuthority: false }, execution: { executionId: 'e1' } }, null, byId('HAZARD.BLAST.SCREENING'));
  assert.doesNotMatch(html, /<small>(?:Qualification|Design authority|Code compliance|Governing eligible)<\/small>/u);
  assert.doesNotMatch(html, /Code-compliant|YES<\/strong>/u);
});

test('registry states are unchanged: nothing is promoted and nothing reads as code compliant', () => {
  const blast = byId('HAZARD.BLAST.SCREENING');
  assert.equal(blast.authority.qualificationState, 'SCREENING');
  assert.equal(blast.authority.codeCompliance, false);
  assert.equal(blast.ui.requiredQualificationMode, 'screening');
  for (const definition of definitions) assert.notEqual(definition.authority?.codeCompliance, true, definition.id);
});

// R10.18 (owner, 27 Dec: "its ok use it, add rider"): the note now carries the rider in place of
// "confirm them before use"; the source, the 1.2 % S comparison and the unchecked E, W, Y stay.
test('the B31.3 pages say where the picker factors come from, that E, W and Y are unchecked, and carry the rider', () => {
  for (const id of ['PIPE.B313.MATERIAL_DESIGN', 'PIPE.B313.THICKNESS']) {
    const note = plainLimitNote(byId(id));
    assert.match(note, /this app's own table for six materials at 20, 80, 120, 300 and 420 °C/u);
    assert.match(note, /ASME B31\.3-2022 Table A-1 and is within 1\.2 %/u);
    assert.match(note, /E, W and Y were not compared with a Code edition/u);
    assert.match(note, /owner\u2019s B31\.3 2016\/2018 basis, supplied on 11 Aug 2026\. They have not been checked against B31\.3-2024\./u);
  }
});

test('B31.3 material design: a picked material with no typed factors calculates in the page run mode (owner, Dec 26)', async () => {
  const { buildValidatedRequest } = await import('../tabs/engineering-console-batch-audit.js');
  const { calculateEngineering } = await import('../converters/engineering-calculations/index.js');
  const material = byId('PIPE.B313.MATERIAL_DESIGN');
  assert.equal(effectiveQualificationMode(material), 'screening');
  assert.equal(material.ui?.requiredQualificationMode, undefined); // registry entry unchanged
  const seed = {
    materialId: 'CS-A106-B', designTemperature: 120, manufacturingRoute: 'SEAMLESS', designPressure: 5.11, outsideDiameter: 273,
    corrosionAllowance: 6, mechanicalAllowance: 0, erosionAllowance: 0, otherAllowance: 0,
    negativeMillTolerance: { basis: 'percent', value: 12.5 }, dn: 250, dimensionStandard: 'ASME B36.10M',
  };
  const run = (qualificationMode) => {
    const state = { draft: createEngineeringConsoleDraft(material, seed), mode: 'single', qualificationMode };
    const built = buildValidatedRequest(state, material);
    assert.equal(built.ok, true, JSON.stringify(built.errors));
    return calculateEngineering(built.request);
  };
  const page = run(effectiveQualificationMode(material));
  assert.equal(page.ok, true, JSON.stringify(page.errors));
  assert.ok(page.outputs.allowableStressMPa > 0);
  assert.notEqual(page.intermediates.factorSources.S.authority, 'CALLER_OVERRIDE');
  const strict = run('strict');
  assert.equal(strict.ok, false);
  assert.equal(strict.errors[0].code, 'B313_FACTOR_DATA_INCOMPLETE');
});

test('R10.15b: shown limitation lines use plain words, keep real limits and leave the registry text alone', async () => {
  const { DEFAULT_ENGINEERING_CALCULATION_DEFINITIONS } = await import('../converters/engineering-calculations/default-registry.js');
  const { plainLimitation, plainLimitations } = await import('../tabs/engineering-console-plain-limits.js');
  for (const definition of DEFAULT_ENGINEERING_CALCULATION_DEFINITIONS) {
    for (const line of plainLimitations(definition.applicability?.limitations)) {
      assert.doesNotMatch(line.replace(/qualified-pressure/giu, ''), /authorit|qualif|screening only|designAuthority|governed|fail-closed|benchmark-only/iu, `${definition.id}: ${line}`);
    }
  }
  assert.equal(plainLimitation('Screening only; designAuthority=false.'), null);
  assert.match(plainLimitation('Outside diameter 219.1 mm < Dext < 273 mm remains excluded and fail-closed.'), /between 219\.1 mm and 273 mm are excluded/u);
  assert.match(plainLimitation('Liquid valve closure applies only for Tclose <= 30 s and Lup <= 100 m.'), /Tclose <= 30 s/u);
  const fit = DEFAULT_ENGINEERING_CALCULATION_DEFINITIONS.find((d) => d.id === 'VIB.FIV.FLOW_TURBULENCE');
  assert.ok(fit.applicability.limitations.some((line) => /designAuthority=false/u.test(line)), 'registry text is unchanged');
});

test('R10.13.11: a unit label with nested brackets drops the dimensionless note', async () => {
  const { fieldQuantityNote } = await import('../tabs/engineering-console-plain-labels.js');
  assert.equal(fieldQuantityNote({ quantity: 'dimensionless', label: 'Universal gas constant R (J/(kmol K))' }), '');
  assert.equal(fieldQuantityNote({ quantity: 'dimensionless', label: 'Drag coefficient Cd' }), 'dimensionless');
  assert.equal(fieldQuantityNote({ quantity: 'pressure', label: 'Drag pressure' }), 'pressure');
});

test('R10.13.14: a discipline filter that leaves out the open calculation says so and keeps it open', () => {
  const blast = byId('HAZARD.BLAST.SCREENING');
  const other = families.find((family) => family.id !== blast.family);
  const html = renderEngineeringCalculationConsoleHtml({ definitions, families, definition: blast, state: { ...stateFor(blast), selectedCategory: other.id } });
  assert.match(html, /data-filter-note/u);
  assert.match(html, /stays open with what you entered/u);
  const all = renderEngineeringCalculationConsoleHtml({ definitions, families, definition: blast, state: stateFor(blast) });
  assert.doesNotMatch(all, /data-filter-note/u);
});

test('R10.13.12/13: result rows are rounded for display and get a label and unit from the key', async () => {
  const { displayNumber, outputLabelAndUnit } = await import('../tabs/engineering-console-output-format.js');
  assert.equal(displayNumber(0.07500000000000001), 0.075);
  assert.equal(displayNumber(137.89514586336722), 137.895);
  assert.equal(displayNumber(4), 4);
  assert.deepEqual(outputLabelAndUnit('allowableStressMPa', null), { label: 'Allowable stress', unit: 'MPa' });
  assert.deepEqual(outputLabelAndUnit('qualityFactorE', null), { label: 'Quality factor E', unit: '' });
  assert.deepEqual(outputLabelAndUnit('lineLoadKnPerM', { label: 'Line load (kN/m)', canonicalUnit: 'dimensionless' }), { label: 'Line load', unit: 'kN/m' });
  assert.deepEqual(outputLabelAndUnit('dragPressureBar', { label: 'Drag pressure used', canonicalUnit: 'bar' }), { label: 'Drag pressure used', unit: 'bar' });
});

test('R10.13.13 review: only a real unit moves to the Unit column; formulas and notes stay in the label', async () => {
  const { DEFAULT_ENGINEERING_CALCULATION_DEFINITIONS } = await import('../converters/engineering-calculations/default-registry.js');
  const { LABEL_UNITS, outputLabelAndUnit } = await import('../tabs/engineering-console-output-format.js');
  const keyUnits = new Set(['kN/m', 'N/mm', 'MPa', 'kPa', 'bar', 'mm', 'Hz', 'deg', '%', 'kg']);
  for (const definition of DEFAULT_ENGINEERING_CALCULATION_DEFINITIONS) {
    for (const output of definition.outputs || []) {
      const shown = outputLabelAndUnit(output.key, output);
      const declared = output.canonicalUnit && output.canonicalUnit !== 'dimensionless' ? output.canonicalUnit : '';
      assert.ok(!shown.unit || shown.unit === declared || LABEL_UNITS.has(shown.unit) || (!output.label && keyUnits.has(shown.unit)), `${definition.id} ${output.key}: unit ${shown.unit}`);
      if (output.label && shown.label !== output.label) assert.equal(`${shown.label} (${shown.unit})`, output.label, `${definition.id} ${output.key}`);
    }
  }
  assert.deepEqual(outputLabelAndUnit('ratio', { label: 'A1 / (A2 + A3 + A4)', canonicalUnit: 'dimensionless' }), { label: 'A1 / (A2 + A3 + A4)', unit: '' });
  assert.deepEqual(outputLabelAndUnit('lof', { label: 'Main line LOF (LOF 0.3 or more)' }), { label: 'Main line LOF (LOF 0.3 or more)', unit: '' });
});

test('R10.15b review: the UG-44(b) limitation reads as one plain sentence', async () => {
  const { plainLimitation } = await import('../tabs/engineering-console-plain-limits.js');
  assert.equal(
    plainLimitation('Flange pressure-temperature rating, moment factor FM and gasket reaction diameter G are entered by the user; no value is defaulted and no governed master-data lookup is used. Workbook values are shown as hints only.'),
    'Flange pressure-temperature rating, moment factor FM and gasket reaction diameter G are entered by the user; no value is defaulted and nothing is looked up from a master. Workbook values are shown as hints only.',
  );
});
