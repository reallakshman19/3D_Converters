import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateEngineering, getEngineeringCalculationDefinition, resolveCatalogPrefill } from '../converters/engineering-calculations/index.js';
import { AIV_DEFAULT_ASSUMPTION_PROFILE } from '../converters/vibration/aiv/aiv-assumption-profile.js';
import { parseAivAssessmentCsv } from '../converters/vibration/aiv/assessment-csv.js';
import { parseAivSourceAssessmentCsv } from '../converters/vibration/aiv/source-assessment-csv.js';
import { parseAivSourceCsv } from '../converters/vibration/aiv/source-csv.js';
import { buildEngineeringConsoleRequest, createEngineeringConsoleDraft } from '../tabs/engineering-calculation-console-model.js';
import { renderInputForm, renderResults } from '../tabs/engineering-calculation-console-sections.js';
import { applyPatchToDraft } from '../tabs/engineering-console-prefill-state.js';
import { hasEngineeringSchematic, renderEngineeringSchematicPanel } from '../tabs/engineering-schematics/index.js';
import { spreadLabels } from '../tabs/engineering-schematics/b313-schematic.js';
import { buildLoadedAivD23Benchmark } from '../tabs/vibration-aiv-benchmarks.js';
import { renderAivDrawingCardHtml } from '../tabs/vibration-aiv-drawing-view.js';
import { serializeAivInputTable } from '../tabs/vibration-aiv-input-model.js';

const B313 = {
  designPressure: 5, outsideDiameter: 168.275, corrosionAllowance: 3, mechanicalAllowance: 0, erosionAllowance: 0, otherAllowance: 0,
  negativeMillTolerance: { basis: 'percent', value: 12.5 },
};
// Entered numbers only: the checks are that the drawing repeats them and shows whatever the calc returned.
const CASES = {
  'PIPE.B313.THICKNESS': { inputs: { ...B313, allowableStress: 137.9, qualityFactorE: 1, weldStrengthReductionW: 1, coefficientY: 0.4, providedNominalThickness: 7.112 }, shows: [/P = 5 MPa/u, /D = 168\.2[78] mm/u, /mill 12\.5 %/u, /Provided wall PASS/u] },
  'PIPE.B313.MATERIAL_DESIGN': { mode: 'screening', inputs: { ...B313, materialId: 'CS-A106-B', manufacturingRoute: 'SEAMLESS', designTemperature: 20, nps: 6, dimensionStandard: 'B36.10M' }, shows: [/Material CS-A106-B/u, /T = 20 C/u, /c = 3 mm/u, /Selected wall/u] },
  'BOLT.PRELOAD_TORQUE.SHORT_FORM': { units: { tensileStressArea: 'mm2', referenceStress: 'MPa', nominalDiameter: 'mm' }, inputs: { tensileStressArea: 245, referenceStress: 640, preloadFraction: 0.7, nominalDiameter: 20, nutFactorMin: 0.15, nutFactor: 0.2, nutFactorMax: 0.25 }, shows: [/d = 20 mm/u, /Stress area = 245 mm2/u, /K = 0\.15 \/ 0\.2 \/ 0\.25/u, /T = 439\.04 N\*m/u] },
  'BOLT.TORQUE.DETAILED_FRICTION': { units: { preload: 'kN', nominalDiameter: 'mm', pitchDiameter: 'mm', lead: 'mm', bearingFrictionRadius: 'mm' }, inputs: { preload: 100, nominalDiameter: 20, pitchDiameter: 18.376, lead: 2.5, threadHalfAngleDeg: 30, threadFrictionCoefficient: 0.12, bearingFrictionCoefficient: 0.12, bearingFrictionRadius: 13 }, shows: [/Preload 100 kN/u, /Lead = 2\.5 mm, half-angle 30 deg/u, /radius 13 mm/u, /Total torque/u] },
  'BOLT.STRENGTH.INSTALLATION_AXIAL_TORSION': { units: { preload: 'kN', tensileStressArea: 'mm2', stressSectionDiameter: 'mm', referenceStress: 'MPa' }, inputs: { preload: 100, tensileStressArea: 245, threadTorque: 170, stressSectionDiameter: 17.66, referenceStress: 640 }, shows: [/Thread torque = 170 N\*m/u, /Reference stress = 640 MPa/u, /within the reference/u] },
  'ESTIMATION.WEIGHT.EMPIRICAL': { inputs: { target: 'RF/RTJ KG', typeDesc: 'Flanged Gate Valve', rating: 300, ns: 5, approach: 'A2' }, shows: [/Flanged Gate Valve/u, /Class 300, NPS 5/u, /RF \/ RTJ ends/u, /About [\d.]+ kg/u] },
};

const run = (id, spec) => calculateEngineering({ calculationId: id, inputs: spec.inputs, inputUnits: spec.units ?? {}, options: { qualificationMode: spec.mode ?? 'strict' } });
const fontSizes = (svg) => [...svg.matchAll(/font-size="([0-9.]+)"/gu)].map((m) => Number(m[1]));

function assertDrawable(svg, id) {
  assert.match(svg, /<svg[^>]+viewBox="0 0 540 310"/u, id);
  assert.ok(fontSizes(svg).every((size) => size >= 14), `${id} text under 14 px`);
  assert.doesNotMatch(svg, /NaN|undefined|Infinity|null/u, id);
  const body = svg.slice(svg.indexOf('</defs>'));
  const tags = new Set([...body.matchAll(/<([a-z]+)/gu)].map((m) => m[1]));
  for (const tag of tags) assert.ok(['rect', 'line', 'polygon', 'polyline', 'text'].includes(tag), `${id} uses <${tag}>`);
}

for (const [id, spec] of Object.entries(CASES)) {
  test(`R9.5: ${id} draws blank, typed and calculated states`, () => {
    assert.equal(hasEngineeringSchematic(id), true);
    const def = getEngineeringCalculationDefinition(id);
    const blank = renderEngineeringSchematicPanel(def, {}, {}, null);
    assertDrawable(blank, id);
    assert.match(blank, /Incomplete \/ awaiting inputs/u);
    const typed = renderEngineeringSchematicPanel(def, spec.inputs, spec.units ?? {}, null);
    assertDrawable(typed, id);
    assert.doesNotMatch(typed, /Incomplete \/ awaiting inputs/u);
    const result = run(id, spec);
    assert.equal(result.ok, true, JSON.stringify(result.errors));
    const live = renderEngineeringSchematicPanel(def, spec.inputs, spec.units ?? {}, result);
    assertDrawable(live, id);
    for (const pattern of spec.shows) assert.match(live, pattern);
  });

  test(`R9.5: ${id} shows a plain result line and its steps on the Results tab`, () => {
    const html = renderResults(run(id, spec), null, getEngineeringCalculationDefinition(id));
    assert.match(html, new RegExp(`data-plain-result="${id.replaceAll('.', '\\.')}"`, 'u'));
    assert.match(html, /Step by step/u);
    assert.doesNotMatch(html, /NaN|undefined|<strong>—/u);
  });
}

test('R9.5: a failed wall and an overstressed bolt say so in the drawing and the result line', () => {
  const thk = { ...CASES['PIPE.B313.THICKNESS'], inputs: { ...CASES['PIPE.B313.THICKNESS'].inputs, designPressure: 12 } };
  const wall = run('PIPE.B313.THICKNESS', thk);
  assert.equal(wall.outputs.pass, false);
  assert.match(renderEngineeringSchematicPanel(getEngineeringCalculationDefinition('PIPE.B313.THICKNESS'), thk.inputs, {}, wall), /badge warn">Provided wall FAIL/u);
  assert.match(renderResults(wall, null, getEngineeringCalculationDefinition('PIPE.B313.THICKNESS')), /does not pass/u);
  const id = 'BOLT.STRENGTH.INSTALLATION_AXIAL_TORSION';
  const bolt = { ...CASES[id], inputs: { ...CASES[id].inputs, preload: 160 } };
  const over = run(id, bolt);
  assert.match(renderEngineeringSchematicPanel(getEngineeringCalculationDefinition(id), bolt.inputs, bolt.units, over), /badge warn">[\d.]+ % used, over the reference/u);
});

test('R9.5: no result line or steps are shown for a refused calc, and typed text is escaped', () => {
  const id = 'ESTIMATION.WEIGHT.EMPIRICAL';
  const refused = run(id, { inputs: { ...CASES[id].inputs, typeDesc: 'Not a type' } });
  assert.equal(refused.ok, false);
  assert.doesNotMatch(renderResults(refused, null, getEngineeringCalculationDefinition(id)), /data-plain-result|Step by step/u);
  assert.doesNotMatch(renderEngineeringSchematicPanel(getEngineeringCalculationDefinition(id), { typeDesc: '<script>x</script>' }, {}), /<script/u);
});

test('R9.5: a pipe size pick puts readable mill tolerance JSON in the field and the calc runs from the page', () => {
  const def = getEngineeringCalculationDefinition('PIPE.B313.THICKNESS');
  const state = { draft: createEngineeringConsoleDraft(def), editorErrors: [], inputModes: {} };
  applyPatchToDraft(state, def, resolveCatalogPrefill(def.id, { nps: '6', schedule: '40' }));
  assert.deepEqual(JSON.parse(state.draft.values.negativeMillTolerance), { basis: 'percent', value: 12.5 });
  assert.match(renderInputForm(def, { ...state, result: null }), /mill 12\.5 %/u);
  Object.assign(state.draft.values, { designPressure: '5', allowableStress: '137.9', qualityFactorE: '1', weldStrengthReductionW: '1', coefficientY: '0.4', corrosionAllowance: '3', mechanicalAllowance: '0', erosionAllowance: '0', otherAllowance: '0' });
  const built = buildEngineeringConsoleRequest(def, state.draft);
  assert.equal(built.ok, true, JSON.stringify(built.errors));
  assert.equal(calculateEngineering(built.request).ok, true);
});

test('R9.5: a blank B31.3 allowance is shown as unknown, never as 0', () => {
  for (const id of ['PIPE.B313.THICKNESS', 'PIPE.B313.MATERIAL_DESIGN']) {
    const def = getEngineeringCalculationDefinition(id);
    const svg = renderEngineeringSchematicPanel(def, { ...CASES[id].inputs, erosionAllowance: '' }, {}, null);
    assert.match(svg, /c = \?/u, id);
    assert.match(svg, /Incomplete \/ awaiting inputs/u, id);
    assert.equal(run(id, { ...CASES[id], inputs: { ...CASES[id].inputs, erosionAllowance: undefined } }).ok, false, id);
  }
});

test('R9.5: stacked wall labels never sit on top of each other', () => {
  assert.deepEqual(spreadLabels([250, 245, 100]), [250, 232, 100]);
});

function aivD23State() {
  const loaded = buildLoadedAivD23Benchmark();
  const csv = (kind) => serializeAivInputTable(loaded.tables[kind]);
  const result = calculateEngineering({
    calculationId: 'VIB.AIV.ACOUSTIC',
    inputs: { sources: parseAivSourceCsv(csv('sources')), assessments: parseAivAssessmentCsv(csv('assessments')), relationships: parseAivSourceAssessmentCsv(csv('relationships')), topology: loaded.topology, assumptionProfile: AIV_DEFAULT_ASSUMPTION_PROFILE },
    options: { qualificationMode: 'screening' },
  });
  return { tables: loaded.tables, screeningResult: result };
}

test('R9.5: the AIV page draws the source, distance and weld, then the highest LOF once screened', () => {
  assertDrawable(renderAivDrawingCardHtml({}), 'AIV blank');
  assert.match(renderAivDrawingCardHtml({}), /Incomplete \/ awaiting inputs/u);
  const state = aivD23State();
  const typed = renderAivDrawingCardHtml({ tables: state.tables });
  for (const pattern of [/relief valve/u, /W = 53482 kg\/h/u, /Distance 0\.8 m/u, /weldolet/u, /Main 168\.3 mm, wall 7\.11 mm/u]) assert.match(typed, pattern);
  assert.doesNotMatch(typed, /Step by step/u);
  const screened = renderAivDrawingCardHtml(state);
  assert.match(screened, /Highest LOF 0\.29/u); // EI D.2.3 published LOF at the first discontinuity
  assert.match(screened, /Step by step/u);
});
