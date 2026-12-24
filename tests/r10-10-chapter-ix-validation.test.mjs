import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateEngineering, getEngineeringCalculationDefinition } from '../converters/engineering-calculations/index.js';
import { VALIDATION_SUITES, buildValidationReport } from '../converters/engineering-calculations/validation/index.js';
import { PIPE_B313_CH9_VALIDATION_SUITES } from '../converters/engineering-calculations/validation/suites/pipe-b313-chapter-ix.js';
import { hasEngineeringSchematic, renderEngineeringSchematicPanel } from '../tabs/engineering-schematics/index.js';

const CH9_IDS = [
  'PIPE.B313.CH9.STRAIGHT_PRESSURE', 'PIPE.B313.CH9.STRAIGHT_PRESSURE_REVIEW',
  'PIPE.B313.CH9.WALL_STATE', 'PIPE.B313.CH9.WALL_STATE_REVIEW',
  'PIPE.B313.CH9.FATIGUE_USER_CALCULATED', 'PIPE.B313.CH9.FATIGUE_USER_REVIEW',
];

test('R10.10: each Chapter IX page has a registered validation suite', () => {
  assert.deepEqual(PIPE_B313_CH9_VALIDATION_SUITES.map((s) => s.calculationId), CH9_IDS);
  for (const id of CH9_IDS) assert.ok(VALIDATION_SUITES.some((s) => s.calculationId === id), id);
});

for (const id of CH9_IDS) {
  test(`R10.10: ${id} suite passes every case`, async () => {
    const report = await buildValidationReport(id, { calculate: calculateEngineering, loadFixture: async () => ({}) });
    assert.equal(report.summary.failedCases, 0, JSON.stringify(report.cases.filter((c) => c.status !== 'PASS').map((c) => c.id)));
    assert.ok(report.summary.cases >= 3);
    assert.ok(report.cases.some((c) => c.basis === 'REFUSAL'), 'has a refusal case');
    assert.ok(report.cases.every((c) => c.basis !== 'PUBLISHED'), 'the 2023-edition published example stays out');
  });
}

test('R10.10: the fatigue cases carry a 2025-edition basis', () => {
  const suite = PIPE_B313_CH9_VALIDATION_SUITES.find((s) => s.calculationId === 'PIPE.B313.CH9.FATIGUE_USER_CALCULATED');
  const editions = suite.buildCases({}).flatMap((c) => c.request.inputs.externalResults ?? []).map((r) => r.calculationBasis.edition);
  assert.ok(editions.length > 0);
  assert.ok(editions.every((e) => e === '2025'));
});

const fontSizes = (svg) => [...svg.matchAll(/font-size="([0-9.]+)"/gu)].map((m) => Number(m[1]));
function assertDrawable(svg, id) {
  assert.match(svg, /<svg[^>]+viewBox="0 0 540 310"/u, id);
  assert.ok(fontSizes(svg).every((size) => size >= 14), `${id} text under 14 px`);
  assert.doesNotMatch(svg, /NaN|undefined|Infinity|null/u, id);
  const body = svg.slice(svg.indexOf('</defs>'));
  for (const tag of new Set([...body.matchAll(/<([a-z]+)/gu)].map((m) => m[1]))) {
    assert.ok(['rect', 'line', 'polygon', 'polyline', 'text'].includes(tag), `${id} uses <${tag}>`);
  }
}

for (const suite of PIPE_B313_CH9_VALIDATION_SUITES) {
  test(`R10.10: ${suite.calculationId} draws blank, typed and calculated states`, () => {
    const id = suite.calculationId;
    assert.equal(hasEngineeringSchematic(id), true);
    const def = getEngineeringCalculationDefinition(id);
    const blank = renderEngineeringSchematicPanel(def, {}, {}, null);
    assertDrawable(blank, id);
    assert.match(blank, /Incomplete \/ awaiting inputs/u);
    for (const c of suite.buildCases({}).filter((item) => item.basis === 'HAND')) {
      const typed = renderEngineeringSchematicPanel(def, c.request.inputs, {}, null);
      assertDrawable(typed, `${id} ${c.id} typed`);
      assert.doesNotMatch(typed, /Incomplete \/ awaiting inputs/u, `${id} ${c.id}`);
      const result = calculateEngineering({ calculationId: id, inputs: c.request.inputs, options: c.request.options ?? {} });
      assert.equal(result.ok, true, `${id} ${c.id}`);
      assertDrawable(renderEngineeringSchematicPanel(def, c.request.inputs, {}, result), `${id} ${c.id} live`);
    }
  });
}

test('R10.10: drawings say when the wall or the usage fails', () => {
  const sp = PIPE_B313_CH9_VALIDATION_SUITES[0].buildCases({}).find((c) => c.id === 'HAND_SP_PROVIDED_FAIL');
  const wall = calculateEngineering({ calculationId: 'PIPE.B313.CH9.STRAIGHT_PRESSURE', ...sp.request });
  const def = getEngineeringCalculationDefinition('PIPE.B313.CH9.STRAIGHT_PRESSURE');
  assert.match(renderEngineeringSchematicPanel(def, sp.request.inputs, {}, wall), /badge warn">Static check FAIL/u);
  const fat = PIPE_B313_CH9_VALIDATION_SUITES[4].buildCases({}).find((c) => c.id === 'HAND_FAT_OVER_UNITY');
  const usage = calculateEngineering({ calculationId: 'PIPE.B313.CH9.FATIGUE_USER_CALCULATED', ...fat.request });
  const fdef = getEngineeringCalculationDefinition('PIPE.B313.CH9.FATIGUE_USER_CALCULATED');
  assert.match(renderEngineeringSchematicPanel(fdef, fat.request.inputs, {}, usage), /badge warn">Usage 1\.250 above 1/u);
});
