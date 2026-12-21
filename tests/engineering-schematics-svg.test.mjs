import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateEngineering,
  getEngineeringCalculationDefinition,
  getStarterSeedForDefinition,
} from '../converters/engineering-calculations/index.js';
import { createEngineeringConsoleDraft } from '../tabs/engineering-calculation-console-model.js';
import { renderEngineeringCalculationConsoleHtml } from '../tabs/engineering-calculation-console-view.js';
import {
  hasEngineeringSchematic,
  renderEngineeringSchematicPanel,
} from '../tabs/engineering-schematics/index.js';

const TEN_BENCHMARK_IDS = [
  'PIPE.BRANCH.REINFORCEMENT',
  'PIPE.EXTERNAL_PRESSURE.CHECK',
  'RELIEF.GAS.REACTION_FORCE',
  'RELIEF.LIQUID.REACTION_FORCE',
  'EQUIP.API610.NOZZLE_LOADS',
  'EQUIP.API617.LOAD_CHECK',
  'EQUIP.NEMA_SM23.LOAD_CHECK',
  'FLANGE.GRE.CHECK',
  'FLANGE.LEAKAGE.CHECK',
  'FLANGE.RATED_LOAD.UG44B',
];

function extractFontSizes(svgHtml) {
  return [...svgHtml.matchAll(/font-size="([0-9.]+)"/g)].map((m) => Number(m[1]));
}

test('F6: all 10 calculators render W3C SVG schematics with >=14px typography and XSS escaping', () => {
  for (const id of TEN_BENCHMARK_IDS) {
    assert.equal(hasEngineeringSchematic(id), true, `missing schematic for ${id}`);
    const def = getEngineeringCalculationDefinition(id);
    const blankSvg = renderEngineeringSchematicPanel(def, {}, {}, null);
    assert.match(blankSvg, /<svg[^>]+viewBox="0 0 540 310"/);
    assert.match(blankSvg, /Incomplete \/ awaiting inputs/);
    const blankSizes = extractFontSizes(blankSvg);
    assert.ok(blankSizes.length > 0 && blankSizes.every((sz) => sz >= 14), `${id} text must be >= 14px`);

    const seed = getStarterSeedForDefinition(id);
    const res = calculateEngineering({ calculationId: id, inputs: seed.values, inputUnits: seed.inputUnits });
    assert.equal(res.ok, true);
    const liveSvg = renderEngineeringSchematicPanel(def, seed.values, seed.inputUnits, res);
    assert.doesNotMatch(liveSvg, /Incomplete \/ awaiting inputs/);
    const liveSizes = extractFontSizes(liveSvg);
    assert.ok(liveSizes.every((sz) => sz >= 14));
  }

  const xssDef = getEngineeringCalculationDefinition('PIPE.BRANCH.REINFORCEMENT');
  const xssSvg = renderEngineeringSchematicPanel(xssDef, { headerOutsideDiameter: '<script>alert(1)</script>' }, {});
  assert.doesNotMatch(xssSvg, /<script>/i);

  const ugDef = getEngineeringCalculationDefinition('FLANGE.RATED_LOAD.UG44B');
  const ugSvg = renderEngineeringSchematicPanel(ugDef, {
    ratedPressure: 4000, designPressure: 1000, gasketReactionDiameter: 0.1,
    bendingMoment: 14726, openingAxialForce: 0,
  }, { bendingMoment: 'N*m', openingAxialForce: 'N', ratedPressure: 'kPa', designPressure: 'kPa' });
  assert.match(ugSvg, /Moment ME = 1\.473e\+4 N\*m/);
  assert.doesNotMatch(ugSvg, /kN\*m/);

  const compSvg = renderEngineeringSchematicPanel(ugDef, {
    ratedPressure: 4000, designPressure: 1000, gasketReactionDiameter: 0.1,
    bendingMoment: '', openingAxialForce: '', flangeAxis: '+X', forceX: '2500', momentY: '4200',
  }, { forceX: 'N', momentY: 'N*m', ratedPressure: 'kPa', designPressure: 'kPa' });
  assert.match(compSvg, /Axial FE = 2500 N \| Moment ME = 4200 N\*m/);
});

test('F3: category filters, collapsible sidebar, and legacy state defaults render safely', () => {
  const def = getEngineeringCalculationDefinition('PIPE.BRANCH.REINFORCEMENT');
  const legacyState = {
    selectedFamily: 'PIPE',
    selectedId: def.id,
    familyLanding: null,
    draft: createEngineeringConsoleDraft(def),
    mode: 'single',
    qualificationMode: 'strict',
    activeView: 'results',
    editorErrors: [],
    validation: null,
    resolution: null,
    result: null,
    batchText: '[]',
    batchResult: null,
    batchError: null,
  };
  const html = renderEngineeringCalculationConsoleHtml({
    definitions: [def],
    families: [{ id: 'PIPE', label: 'Pipe & Pressure', count: 1 }],
    definition: def,
    state: legacyState,
  });
  assert.match(html, /data-action="filter-category"/);
  assert.match(html, /data-action="toggle-sidebar"/);
  assert.match(html, /data-action="apply-starter-seed"/);
  assert.match(html, /data-calc-datasheet="PIPE\.BRANCH\.REINFORCEMENT"/);
});
