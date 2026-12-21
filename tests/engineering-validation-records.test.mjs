import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calculateEngineering, getEngineeringCalculationDefinition } from '../converters/engineering-calculations/index.js';
import { VALIDATION_SUITES, buildValidationReport, getValidationReportCasePreset } from '../converters/engineering-calculations/validation/index.js';
import {
  VALIDATION_RECORDS_ROOT,
  buildCalcManifest,
  buildCaseRecordFiles,
  extractSchematicSvg,
} from '../converters/engineering-calculations/validation/records/index.js';
import { createPdfDocument, toWinAnsiCodes } from '../converters/engineering-calculations/validation/records/pdf-writer.js';
import { drawSvgOnPage, pathToSubpaths } from '../converters/engineering-calculations/validation/records/svg-to-pdf.js';
import { renderEngineeringSchematicPanel } from '../tabs/engineering-schematics/index.js';
import { handleValidationRecordAction, projectFileToPreset, renderValidationRecordButtons } from '../tabs/engineering-calculation-validation-records.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const loadFixture = async (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures', name), 'utf8'));
const latin1 = (bytes) => Buffer.from(bytes).toString('latin1');
const pdfEscaped = (text) => String(text).replace(/[()\\]/gu, '\\$&');
const reports = new Map();

async function reportFor(calculationId) {
  if (!reports.has(calculationId)) reports.set(calculationId, await buildValidationReport(calculationId, { loadFixture, calculate: calculateEngineering }));
  return reports.get(calculationId);
}

function filesFor(report, caseItem, revision) {
  const definition = getEngineeringCalculationDefinition(report.calculationId);
  const schematic = renderEngineeringSchematicPanel(definition, caseItem.request?.inputs ?? {}, caseItem.request?.inputUnits ?? {}, null);
  return buildCaseRecordFiles({ report, caseItem, definition, schematicSvg: schematic, revision });
}

test('PDF writer: header, cross-reference offsets and trailer are valid', () => {
  const doc = createPdfDocument({ title: 'T' });
  doc.addPage().text(40, 60, 'Hello (world) \\ test');
  const pdf = latin1(doc.toBytes());
  assert.ok(pdf.startsWith('%PDF-1.4\n'));
  assert.ok(pdf.endsWith('%%EOF\n'));
  const xrefAt = Number(pdf.match(/startxref\n(\d+)/u)[1]);
  assert.equal(pdf.slice(xrefAt, xrefAt + 4), 'xref');
  const offsets = [...pdf.slice(xrefAt).matchAll(/^(\d{10}) 00000 n $/gmu)].map((m) => Number(m[1]));
  offsets.forEach((offset, i) => assert.ok(pdf.slice(offset).startsWith(`${i + 1} 0 obj`), `object ${i + 1} offset`));
  assert.match(pdf, /\(Hello \\\(world\\\) \\\\ test\) Tj/u);
});

test('PDF text encoding keeps Latin-1 and spells out symbols Helvetica lacks', () => {
  assert.deepEqual(toWinAnsiCodes('é±'), [0xe9, 0xb1]);
  const spelled = String.fromCharCode(...toWinAnsiCodes('π Δ ≤'));
  assert.equal(spelled, 'pi Delta <=');
});

test('SVG paths: absolute, relative, H/V and arcs become point lists', () => {
  const [sp] = pathToSubpaths('M 10 10 h 20 v 5 L 0 0 Z');
  assert.deepEqual(sp.points, [[10, 10], [30, 10], [30, 15], [0, 0]]);
  assert.equal(sp.closed, true);
  const [arc] = pathToSubpaths('M 0 0 A 10 10 0 0 1 20 0');
  const last = arc.points.at(-1);
  assert.ok(Math.abs(last[0] - 20) < 1e-9 && Math.abs(last[1]) < 1e-9);
});

test('SVG lines are drawn at their own coordinates (x1/y1/x2/y2 are read)', () => {
  const doc = createPdfDocument();
  const page = doc.addPage();
  drawSvgOnPage(page, '<svg viewBox="0 0 100 50"><line x1="10" y1="20" x2="90" y2="20" stroke="#38bdf8"/></svg>', { x: 0, y: 0, w: 100 });
  const ops = page.ops.join('\n');
  assert.match(ops, /10 821\.89 m 90 821\.89 l S/u);
  assert.equal(extractSchematicSvg('<section><h4>x</h4><svg viewBox="0 0 1 1"><rect/></svg></section>'), '<svg viewBox="0 0 1 1"><rect/></svg>');
});

test('every benchmark case gives a record PDF and a project file that loads the same inputs', async () => {
  for (const suite of VALIDATION_SUITES) {
    const report = await reportFor(suite.calculationId);
    for (const caseItem of report.cases) {
      const files = filesFor(report, caseItem, 'test-rev');
      const pdf = latin1(files.pdf);
      assert.ok(pdf.startsWith('%PDF-1.4'), `${caseItem.id} pdf header`);
      assert.ok(pdf.includes(pdfEscaped(caseItem.id)), `${caseItem.id} named in pdf`);
      const statuses = (pdf.match(/\((PASS|FAIL)\) Tj/gu) ?? []).length;
      assert.ok(statuses >= caseItem.rows.length, `${caseItem.id}: one status per result row`);
      const project = JSON.parse(files.projectJson);
      assert.equal(project.caseId, caseItem.id);
      assert.equal(project.designAuthority, false);
      const preset = getValidationReportCasePreset(report, caseItem.id);
      if (preset) assert.deepEqual(project.request.inputs, JSON.parse(JSON.stringify(preset.inputs)), `${caseItem.id} project inputs`);
    }
  }
});

test('a failing benchmark row prints FAIL in its record (falsifier)', async () => {
  const report = structuredClone(await reportFor('RELIEF.GAS.REACTION_FORCE'));
  const caseItem = report.cases[0];
  caseItem.status = 'FAIL';
  caseItem.rows[0] = { ...caseItem.rows[0], computed: caseItem.rows[0].expected * 2, deviation: 1, pass: false };
  const pdf = latin1(filesFor(report, caseItem, 'test-rev').pdf);
  assert.match(pdf, /\(FAIL\) Tj/u);
  assert.match(pdf, /Case status: FAIL/u);
});

test('committed records under ValidationRecords match a fresh build (stale records fail here)', async () => {
  for (const suite of VALIDATION_SUITES) {
    const dir = path.join(ROOT, VALIDATION_RECORDS_ROOT, suite.calculationId);
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
    const report = await reportFor(suite.calculationId);
    assert.deepEqual(manifest, JSON.parse(JSON.stringify(buildCalcManifest(report, { revision: manifest.testedRevision }))), `${suite.calculationId} manifest`);
    for (const caseItem of report.cases) {
      const files = filesFor(report, caseItem, manifest.testedRevision);
      assert.ok(Buffer.from(files.pdf).equals(fs.readFileSync(path.join(dir, files.pdfName))), `${caseItem.id} pdf is current`);
      assert.equal(fs.readFileSync(path.join(dir, files.projectName), 'utf8'), files.projectJson, `${caseItem.id} project is current`);
    }
  }
});

test('record icons: three buttons per case and the project download uses the case file name', async () => {
  const report = await reportFor('RELIEF.GAS.REACTION_FORCE');
  const caseItem = report.cases[0];
  const html = renderValidationRecordButtons(caseItem);
  for (const action of ['view-validation-record', 'download-validation-record', 'download-validation-project']) assert.ok(html.includes(`data-action="${action}"`));
  const clicked = [];
  const doc = { createElement: () => ({ click() { clicked.push(this.download); } }) };
  const handled = handleValidationRecordAction({ dataset: { action: 'download-validation-project', validationRecordCase: caseItem.id } }, {
    definition: getEngineeringCalculationDefinition(report.calculationId), report, doc,
  });
  assert.equal(handled, true);
  assert.deepEqual(clicked, [`${caseItem.id}.project.json`]);
  assert.equal(handleValidationRecordAction({ dataset: { action: 'other' } }, { report, doc }), false);
});

test('a downloaded project file loads back as a preset; a file for another calc is refused', async () => {
  const report = await reportFor('RELIEF.GAS.REACTION_FORCE');
  const caseItem = report.cases[0];
  const project = JSON.parse(filesFor(report, caseItem, null).projectJson);
  const outcome = projectFileToPreset(project, report.calculationId);
  assert.equal(outcome.ok, true);
  assert.deepEqual(outcome.preset.inputs, JSON.parse(JSON.stringify(caseItem.request.inputs)));
  assert.deepEqual(outcome.preset.inputUnits, caseItem.request.inputUnits ?? {});
  assert.equal(projectFileToPreset(project, 'PIPE.BRANCH.REINFORCEMENT').ok, false);
  assert.equal(projectFileToPreset({ schema: 'other' }, report.calculationId).ok, false);
});
