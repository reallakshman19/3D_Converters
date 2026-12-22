import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PIPING_CLASS_CALC_IDS,
  calculateEngineering,
  getEngineeringCalculationDefinition,
  listCatalogSelectors,
  listPipingClasses,
  resolveCatalogPrefill,
  setPipingClassRows,
  unsourcedPrefillKeys,
} from '../converters/engineering-calculations/index.js';
import { renderPrefillBar } from '../tabs/engineering-console-datasheet-bar.js';
import { loadPipingClassMaster } from '../tabs/engineering-console-piping-class-control.js';

const ROWS = JSON.parse(readFileSync(new URL('../docs/Masters/Piping_class_master.json', import.meta.url), 'utf8'));

test('R9.1: before the master loads, each pipe calc shows a load button and a pick is refused', () => {
  setPipingClassRows([]);
  const bar = renderPrefillBar(getEngineeringCalculationDefinition('PIPE.B313.THICKNESS'), {});
  assert.match(bar, /data-action="load-piping-classes"/u);
  assert.equal(resolveCatalogPrefill('PIPE.B313.THICKNESS', { pipingClass: '11000', nps: '6' }).ok, false);
});

test('R9.1: the master loads every class, and every pipe calc offers the class picker first', () => {
  const count = setPipingClassRows(ROWS);
  assert.ok(count > 500, `${count} classes`);
  for (const id of PIPING_CLASS_CALC_IDS) {
    assert.ok(getEngineeringCalculationDefinition(id), id);
    assert.equal(listCatalogSelectors(id)[0].key, 'pipingClass', id);
  }
  const c11000 = listPipingClasses().find((c) => c.id === '11000');
  assert.ok(c11000.sizes.includes('2'));
});

test('R9.1: class 11000 NPS 2 fills OD, wall, CA and the seamless under-tolerance for B31.3 thickness', () => {
  setPipingClassRows(ROWS);
  const r = resolveCatalogPrefill('PIPE.B313.THICKNESS', { pipingClass: '11000', nps: '2' });
  assert.equal(r.ok, true, r.message);
  assert.equal(r.values.outsideDiameter, 60.325, 'exact OD: 2.375 in x 25.4');
  assert.equal(r.values.providedNominalThickness, 3.9116);
  assert.equal(r.values.corrosionAllowance, 1);
  assert.deepEqual(r.values.negativeMillTolerance, { basis: 'percent', value: 12.5 });
  assert.match(r.fieldSources.providedNominalThickness, /Piping class 11000 \(ASTM A106-B/u);
  assert.equal('designPressure' in r.values, false);
  assert.deepEqual(unsourcedPrefillKeys(r), []);
});

test('R9.1: a class with two pipes for one size lists both, and each fills its own row', () => {
  setPipingClassRows(ROWS);
  const sizes = listPipingClasses().find((c) => c.id === '11000').sizes.filter((s) => s.startsWith('6:'));
  assert.equal(sizes.length, 2, sizes.join());
  const erw = resolveCatalogPrefill('PIPE.B313.MATERIAL_DESIGN', { pipingClass: '11000', nps: sizes.find((s) => /5L/u.test(s)) });
  assert.equal(erw.ok, true);
  assert.equal('materialId' in erw.values, false, 'API 5L-B is not in the B31.3 material master');
  assert.equal('negativeMillTolerance' in erw.values, false, 'the 12.5 % source does not cover ERW 5L');
  const smls = resolveCatalogPrefill('PIPE.B313.MATERIAL_DESIGN', { pipingClass: '11000', nps: sizes.find((s) => /A106/u.test(s)) });
  assert.equal(smls.values.materialId, 'CS-A106-B');
});

test('R9.1: welded A671 pipe gets no 12.5 % under-tolerance (falsifier)', () => {
  setPipingClassRows(ROWS);
  const r = resolveCatalogPrefill('PIPE.EXTERNAL_PRESSURE.CHECK', { pipingClass: '11001-KS', nps: '16: ASTM A671-CC65 cl 22' });
  assert.equal(r.ok, true, r.message);
  assert.equal('millTolerancePercent' in r.values, false);
  assert.match(r.metadata.source, /No under-tolerance/u);
});

test('R9.1: branch reinforcement fills the header or the branch as picked', () => {
  setPipingClassRows(ROWS);
  const h = resolveCatalogPrefill('PIPE.BRANCH.REINFORCEMENT', { pipingClass: '11000', nps: '2', role: 'header' });
  const b = resolveCatalogPrefill('PIPE.BRANCH.REINFORCEMENT', { pipingClass: '11000', nps: '2', role: 'branch' });
  assert.equal(h.values.headerNominalThickness, 3.9116);
  assert.equal(b.values.branchCorrosionAllowance, 1);
  assert.equal('headerOutsideDiameter' in b.values, false);
});

test('R9.1: class geometry plus a material pick runs B31.3 thickness to the hand value', () => {
  setPipingClassRows(ROWS);
  const cls = resolveCatalogPrefill('PIPE.B313.THICKNESS', { pipingClass: '11000', nps: '2' });
  const mat = resolveCatalogPrefill('PIPE.B313.THICKNESS', { materialId: 'CS-A106-B', manufacturingRoute: 'SEAMLESS', temperatureC: 20 });
  const inputs = { ...cls.values, ...mat.values, mechanicalAllowance: 0, erosionAllowance: 0, otherAllowance: 0, designPressure: 5 };
  delete inputs.providedNominalThickness;
  const out = calculateEngineering({ calculationId: 'PIPE.B313.THICKNESS', inputs, inputUnits: { ...cls.inputUnits, ...mat.inputUnits, designPressure: 'MPa' } });
  assert.equal(out.ok, true, JSON.stringify(out.errors));
  const t = (5 * 60.325) / (2 * (137.8951 + 5 * 0.4));
  assert.ok(Math.abs(out.outputs.pressureDesignThicknessMm - t) < 1e-5);
});

test('R9.1: slug gets the bore from the class wall, blast gets the OD only', () => {
  setPipingClassRows(ROWS);
  const slug = resolveCatalogPrefill('VIB.SLUG.TIME_HISTORY', { pipingClass: '11000', nps: '2' });
  assert.equal(slug.values.insideDiameterMm, Number((60.325 - 2 * 3.9116).toFixed(4)));
  const blast = resolveCatalogPrefill('HAZARD.BLAST.SCREENING', { pipingClass: '11000', nps: '2' });
  assert.deepEqual(Object.keys(blast.values), ['pipeOutsideDiameterMm']);
});

test('R9.1: the loader reads the master and reports a failed fetch', async () => {
  const ok = await loadPipingClassMaster(async () => ({ ok: true, json: async () => ROWS }));
  assert.equal(ok.ok, true);
  const bad = await loadPipingClassMaster(async () => ({ ok: false, status: 404 }));
  assert.equal(bad.ok, false);
  assert.match(bad.message, /404/u);
  setPipingClassRows(ROWS);
  const bar = renderPrefillBar(getEngineeringCalculationDefinition('PIPE.BRANCH.REINFORCEMENT'), { catalogSelections: { pipingClass: { pipingClass: '11000' } } });
  assert.match(bar, /data-catalog-param="pipingClass"/u);
  assert.match(bar, /NPS 2</u);
});
