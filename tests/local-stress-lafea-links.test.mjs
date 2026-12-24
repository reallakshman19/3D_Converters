// R10.3 (roadmap R5.4): the three local stress placeholders link to LAFEA-Empirical-WRC,
// where those calculations are built and validated. 3D_Converters runs no kernel for them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PENDING_ENGINEERING_CALCULATION_DEFINITIONS } from '../converters/engineering-calculations/pending-definitions.js';
import { renderInputForm } from '../tabs/engineering-calculation-console-sections.js';

const APP = 'https://reallakshman19.github.io/LAFEA-Empirical-WRC/#EMPIRICAL';
const README = 'https://github.com/reallakshman19/LAFEA-Empirical-WRC/blob/1f5da0e90ddb5d52999b0b50f2c155df40063d6f/README.md#';
const expected = {
  'PIPE.SHELL_INDENTATION': ['Bare pipe on a bearing', 'bare-pipe-on-a-bearing'],
  'SUPPORT.TRUNNION.LOCAL_STRESS': ['Pipe trunnion', 'pipe-trunnion-calculator'],
  'SUPPORT.WELDED_SHOE.CHECK': ['Pipe shoe', 'pipe-shoe-calculator'],
};
const byId = new Map(PENDING_ENGINEERING_CALCULATION_DEFINITIONS.map((d) => [d.id, d]));

test('each local stress placeholder names its LAFEA-Empirical-WRC calculator and source', () => {
  for (const [id, [subview, anchor]] of Object.entries(expected)) {
    const ext = byId.get(id)?.ui?.externalCalculator;
    assert.deepEqual(ext, { name: 'LAFEA-Empirical-WRC', url: APP, route: `Empirical tab, then ${subview}`, sourceUrl: README + anchor }, id);
    assert.match(byId.get(id).ui.blockedReason, new RegExp(`Calculate it in LAFEA-Empirical-WRC \\(Empirical tab, then ${subview}\\)\\.$`));
  }
});

test('the placeholders stay blocked: no kernel, no inputs, no outputs in 3D_Converters', () => {
  for (const id of Object.keys(expected)) {
    const d = byId.get(id);
    assert.equal(d.authority.calculationState, 'BLOCKED');
    assert.deepEqual([d.inputs, d.outputs, d.ui.executionModes], [[], [], []]);
    const r = d.calculate({});
    assert.equal(r.ok, false);
    assert.equal(r.errors[0].code, 'ENGINEERING_METHOD_BLOCKED');
  }
});

test('the blocked banner shows the app link and the method link, opening in a new tab', () => {
  const html = renderInputForm(byId.get('SUPPORT.TRUNNION.LOCAL_STRESS'), { draft: { values: {} } });
  assert.match(html, /<strong>Execution blocked\.<\/strong>/);
  assert.ok(html.includes(`href="${APP}" target="_blank" rel="noopener noreferrer">Open LAFEA-Empirical-WRC</a>`));
  assert.ok(html.includes(`href="${README}pipe-trunnion-calculator" target="_blank" rel="noopener noreferrer">Method and validation</a>`));
});

test('docs mirrors match', () => {
  for (const p of ['converters/engineering-calculations/pending-definitions.js', 'tabs/engineering-calculation-console-sections.js']) {
    assert.deepEqual(readFileSync(new URL('../docs/' + p, import.meta.url)), readFileSync(new URL('../' + p, import.meta.url)), p);
  }
});
