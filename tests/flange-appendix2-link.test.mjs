// R10.4 (ADV/FEA-15): the Appendix 2 flange check is reachable from the 3D_Converters catalogue
// as a link to the Advanced_Analysis flange page. No Appendix 2 kernel runs here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculateEngineering, listEngineeringCalculations, getEngineeringCalculationDefinition } from '../converters/engineering-calculations/index.js';
import { renderInputForm } from '../tabs/engineering-calculation-console-sections.js';

const ID = 'FLANGE.APPENDIX2.DESIGN';
const PAGE = 'https://reallakshman19.github.io/Advanced_Analysis/flange.html';
const RECORD = 'https://github.com/reallakshman19/Advanced_Analysis/blob/7bbf0f5caa2fe34c1cbfc4866dd89f838bc7fe61/docs/validation/flange-appendix2/index.md';

test('the catalogue lists the Appendix 2 flange link under the flange family, blocked here', () => {
  const row = listEngineeringCalculations().find((r) => r.id === ID);
  assert.ok(row, 'listed');
  const d = getEngineeringCalculationDefinition(ID);
  assert.equal(d.family, 'FLANGE');
  assert.equal(d.authority.calculationState, 'BLOCKED');
  assert.deepEqual([d.inputs, d.outputs, d.ui.executionModes], [[], [], []]);
  assert.deepEqual(d.ui.externalCalculator, { name: 'Advanced_Analysis flange page', url: PAGE, route: 'Appendix 2 hand calculation and bolted joint FEA', sourceUrl: RECORD });
});

test('running it returns no numbers and points to the flange page', () => {
  const r = calculateEngineering({ calculationId: ID, inputs: {} });
  assert.equal(r.ok, false);
  assert.equal(r.errors[0].code, 'ENGINEERING_METHOD_BLOCKED');
  assert.equal(Object.hasOwn(r, 'outputs'), false);
});

test('the banner links the flange page and its validation record', () => {
  const html = renderInputForm(getEngineeringCalculationDefinition(ID), { draft: { values: {} } });
  assert.ok(html.includes(`href="${PAGE}" target="_blank" rel="noopener noreferrer">Open Advanced_Analysis flange page</a>`));
  assert.ok(html.includes(`href="${RECORD}" target="_blank" rel="noopener noreferrer">Method and validation</a>`));
  assert.match(html, /Not calculated in 3D_Converters\. Calculate it in the Advanced_Analysis flange page/);
});

test('docs mirrors match', () => {
  for (const p of ['converters/engineering-calculations/linked-definitions.js', 'converters/engineering-calculations/default-registry.js', 'converters/engineering-calculations/index.js']) {
    assert.deepEqual(readFileSync(new URL('../docs/' + p, import.meta.url)), readFileSync(new URL('../' + p, import.meta.url)), p);
  }
});
