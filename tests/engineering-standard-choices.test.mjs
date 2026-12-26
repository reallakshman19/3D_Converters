import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { calculateEngineering, getEngineeringCalculationDefinition, getStandardChoices, listStandardChoiceFields, resolveCatalogPrefill } from '../converters/engineering-calculations/index.js';
import { normalizePipeDimensionStandard } from '../converters/pipe-wall-master/pipe-wall-master.js';
import { buildEngineeringConsoleRequest, createEngineeringConsoleDraft } from '../tabs/engineering-calculation-console-model.js';
import { renderInputForm } from '../tabs/engineering-calculation-console-sections.js';
import { handleEnhancedConsoleInput } from '../tabs/engineering-console-actions.js';
import { selectedChoice } from '../tabs/engineering-console-choice-field.js';
import { plainResultText } from '../tabs/engineering-console-plain-result.js';
import { applyPatchToDraft, applyValidationPresetToState } from '../tabs/engineering-console-prefill-state.js';

const SLUG = getEngineeringCalculationDefinition('VIB.SLUG.TIME_HISTORY');
const THICKNESS = getEngineeringCalculationDefinition('PIPE.B313.THICKNESS');
const DESIGN = getEngineeringCalculationDefinition('PIPE.B313.MATERIAL_DESIGN');
const { ithacaElbow } = JSON.parse(await readFile(new URL('./fixtures/slug-benchmark-cases.json', import.meta.url), 'utf8'));

const newState = (definition) => ({ draft: createEngineeringConsoleDraft(definition), editorErrors: [], inputModes: {} });
function choose(definition, state, key, value) {
  let renders = 0;
  const target = { dataset: { choiceFor: key }, value };
  handleEnhancedConsoleInput(target, { state, definition, container: null, eventType: 'input', render: () => { renders += 1; } });
  handleEnhancedConsoleInput(target, { state, definition, container: null, eventType: 'change', render: () => { renders += 1; } });
  assert.equal(renders, 1);
}
const typedHidden = (html, key) => new RegExp(`data-choice-typed="${key}" hidden`, 'u').test(html);

test('R9.4: every choice names its source, and its field exists on the calc', () => {
  const fields = listStandardChoiceFields();
  assert.equal(fields.length, 8);
  for (const { calculationId, fieldKey } of fields) {
    const spec = getStandardChoices(calculationId, fieldKey);
    assert.ok(spec.source.length > 10 && spec.options.length > 0, fieldKey);
    assert.ok(getEngineeringCalculationDefinition(calculationId).inputs.some((input) => input.key === fieldKey), fieldKey);
  }
  assert.deepEqual(getStandardChoices(SLUG.id, 'elbowAngleDeg').options.map((item) => item.value), [45, 90, 180]);
});

test('R10.17: the blast drag coefficient offers the DNVGL-RP-D101 value with its source, picks nothing for the user and keeps Other', () => {
  const blast = getEngineeringCalculationDefinition('HAZARD.BLAST.SCREENING');
  const spec = getStandardChoices(blast.id, 'dragCoefficient');
  assert.match(spec.source, /DNVGL-RP-D101 \(July 2017\) 3\.11\.2\.5, which follows API RP 2FB/u);
  assert.deepEqual(spec.options.map((item) => item.value), [1]);
  assert.equal(spec.other, true);
  const field = blast.inputs.find((i) => i.key === 'dragCoefficient');
  assert.equal(field.type, 'number');
  assert.match(field.help, /recommends 1\.0 for blast loads on piping, following API RP 2FB/u);
  assert.match(blast.inputs.find((i) => i.key === 'fdlf').help, /3\.11\.2\.6: without a dynamic or modal analysis, a conservative 1\.5 to 2\.0/u);
  const state = newState(blast);
  assert.equal(state.draft.values.dragCoefficient ?? '', '', 'no value is filled until the user picks');
  choose(blast, state, 'dragCoefficient', '0');
  assert.equal(Number(state.draft.values.dragCoefficient), 1);
});

test('R9.4: no choice is made for the user, and a blank angle is still refused', () => {
  const state = newState(SLUG);
  const html = renderInputForm(SLUG, state);
  assert.match(html, /<option value="" selected>Select…<\/option><option value="0">45 degrees/u);
  assert.ok(typedHidden(html, 'elbowAngleDeg'));
  assert.equal(state.draft.values.elbowAngleDeg, '');
  const { elbowAngleDeg, ...inputs } = ithacaElbow.inputs;
  const result = calculateEngineering({ calculationId: SLUG.id, inputs, inputUnits: ithacaElbow.inputUnits, options: { qualificationMode: 'benchmark' } });
  assert.equal(elbowAngleDeg, 78);
  assert.equal(result.errors[0].code, 'INPUT_REQUIRED');
});

test('R9.4: a listed angle reaches the calc as a number, with its source shown', () => {
  const state = newState(SLUG);
  choose(SLUG, state, 'elbowAngleDeg', '1');
  assert.equal(state.draft.values.elbowAngleDeg, '90');
  assert.match(renderInputForm(SLUG, state), /Filled from: ASME B16\.9/u);
  state.draft.values.mode = 'SINGLE_ELBOW_MOMENTUM';
  assert.strictEqual(buildEngineeringConsoleRequest(SLUG, state.draft).request.inputs.elbowAngleDeg, 90);
});

test('R9.4: Other clears the angle and opens the typed field', () => {
  const state = newState(SLUG);
  choose(SLUG, state, 'elbowAngleDeg', '1');
  choose(SLUG, state, 'elbowAngleDeg', 'other');
  assert.equal(state.draft.values.elbowAngleDeg, '');
  assert.equal(state.draft.fieldSources.elbowAngleDeg, undefined);
  const html = renderInputForm(SLUG, state);
  assert.match(html, /<option value="other" selected>/u);
  assert.ok(!typedHidden(html, 'elbowAngleDeg'));
});

test('R9.4: the ITHACA 78 degree case loads as Other and still matches the workbook', () => {
  const state = newState(SLUG);
  applyValidationPresetToState(state, SLUG, { inputs: ithacaElbow.inputs, inputUnits: ithacaElbow.inputUnits, caseId: ithacaElbow.id });
  const html = renderInputForm(SLUG, state);
  assert.match(html, /<option value="other" selected>/u);
  assert.match(html, /data-field="elbowAngleDeg" value="78"/u);
  const built = buildEngineeringConsoleRequest(SLUG, state.draft, { qualificationMode: 'benchmark' });
  assert.strictEqual(built.request.inputs.elbowAngleDeg, 78);
  const direct = calculateEngineering({ calculationId: SLUG.id, inputs: ithacaElbow.inputs, inputUnits: ithacaElbow.inputUnits, options: { qualificationMode: 'benchmark' } });
  const page = calculateEngineering(built.request);
  assert.equal(page.ok, true, JSON.stringify(page.errors));
  assert.deepEqual(page.outputs, direct.outputs);
  assert.match(plainResultText(SLUG.id, page), /^The slug pushes the elbow with [\d.]+ kN/u);
});

test('R9.4: mill tolerance is one pick instead of JSON, and Other opens the JSON editor', () => {
  for (const definition of [THICKNESS, DESIGN]) {
    const state = newState(definition);
    choose(definition, state, 'negativeMillTolerance', '0');
    assert.deepEqual(JSON.parse(state.draft.values.negativeMillTolerance), { basis: 'percent', value: 12.5 });
    assert.ok(typedHidden(renderInputForm(definition, state), 'negativeMillTolerance'));
    applyPatchToDraft(state, definition, { values: { negativeMillTolerance: { basis: 'absolute', value: 0.3, unit: 'mm' } } });
    assert.ok(!typedHidden(renderInputForm(definition, state), 'negativeMillTolerance'));
  }
});

test('R9.4: a pipe size pick shows as the matching choices', () => {
  const state = newState(DESIGN);
  applyPatchToDraft(state, DESIGN, resolveCatalogPrefill(DESIGN.id, { nps: '6', schedule: '40' }));
  const pick = (key) => selectedChoice(getStandardChoices(DESIGN.id, key), state.draft.values[key]);
  assert.equal(pick('negativeMillTolerance'), '0');
  assert.equal(pick('dimensionStandard'), '0');
});

test('R9.4: every listed material, family, route and standard is one the method accepts', () => {
  const base = { designPressure: 5, outsideDiameter: 168.275, corrosionAllowance: 3, mechanicalAllowance: 0, erosionAllowance: 0, otherAllowance: 0, negativeMillTolerance: { basis: 'percent', value: 12.5 }, designTemperature: 20, manufacturingRoute: 'SEAMLESS', nps: 6, dimensionStandard: 'ASME B36.10M' };
  const run = (inputs) => calculateEngineering({ calculationId: DESIGN.id, inputs: { ...base, ...inputs }, options: { qualificationMode: 'screening' } });
  const values = (key) => getStandardChoices(DESIGN.id, key).options.map((item) => item.value);
  for (const materialId of values('materialId')) assert.equal(run({ materialId }).ok, true, materialId);
  for (const manufacturingRoute of values('manufacturingRoute')) assert.equal(run({ materialId: 'SS-A312-TP304', manufacturingRoute, selectPipeWall: false }).ok, true, manufacturingRoute);
  for (const materialFamily of values('materialFamily')) assert.notEqual(run({ materialFamily }).errors?.[0]?.details?.domainCode, 'MATERIAL_IDENTITY_NOT_FOUND', materialFamily);
  for (const standard of values('dimensionStandard')) assert.equal(normalizePipeDimensionStandard(standard), standard);
});

test('R9.4: a value outside the list is kept and shown typed, never replaced', () => {
  const state = newState(DESIGN);
  state.draft.values.dimensionStandard = 'B36.10M';
  const html = renderInputForm(DESIGN, state);
  assert.match(html, /data-field="dimensionStandard" value="B36\.10M"/u);
  assert.ok(!typedHidden(html, 'dimensionStandard'));
});
