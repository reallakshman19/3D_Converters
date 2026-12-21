// Renders a validation record model as a PDF: 01 Inputs (with the schematic), 02 Calculation, 03 Results.
// Pattern follows the PipeComponentData pipe-span benchmark records: input, calculation and result compared
// against an independent source, with the tested revision on every page.

import { A4, createPdfDocument } from './pdf-writer.js';
import { drawSvgOnPage } from './svg-to-pdf.js';
import {
  CONTENT_BOTTOM, CONTENT_TOP, INK, PAGE_MARGIN, QUIET, RULE,
  bulletList, ensureSpace, heading, paragraph, table,
} from './record-layout.js';

const CONTENT_WIDTH = A4.width - 2 * PAGE_MARGIN;
const STATUS_COLOR = (value) => (value === 'PASS' ? '#15803d' : value === 'FAIL' ? '#b91c1c' : INK);

function pageChrome(page, model, section, pageNo) {
  page.rect(0, 0, A4.width, 60, { fill: '#153c57' });
  page.text(PAGE_MARGIN, 24, '3D_CONVERTERS / ENGINEERING VALIDATION RECORD', { size: 8, bold: true, color: '#cbd5e1' });
  page.text(A4.width - PAGE_MARGIN, 24, `${model.calculationId} | ${model.caseId}`, { size: 8, color: '#cbd5e1', anchor: 'end' });
  page.text(PAGE_MARGIN, 46, `${section} — ${model.caseLabel}`.slice(0, 110), { size: 12, bold: true, color: '#ffffff' });
  page.line(PAGE_MARGIN, CONTENT_BOTTOM + 14, A4.width - PAGE_MARGIN, CONTENT_BOTTOM + 14, { color: RULE, width: 0.5 });
  const rev = String(model.revision ?? '');
  const revision = rev ? `Tested: ${/^[0-9a-f]{12,40}$/u.test(rev) ? rev.slice(0, 12) : rev}` : 'Tested revision not recorded';
  page.text(PAGE_MARGIN, CONTENT_BOTTOM + 28, `Benchmark comparison only; no design authority or code compliance. ${revision}`, { size: 7.5, color: QUIET });
  page.text(A4.width - PAGE_MARGIN, CONTENT_BOTTOM + 28, `page ${pageNo}`, { size: 7.5, color: QUIET, anchor: 'end' });
}

function createCursor(doc, model, section, counter) {
  const cursor = { width: A4.width, y: CONTENT_TOP, page: null };
  cursor.newPage = () => {
    counter.n += 1;
    const page = doc.addPage();
    pageChrome(page, model, section, counter.n);
    return page;
  };
  cursor.page = cursor.newPage();
  return cursor;
}

function metaBlock(cursor, model) {
  const lines = [
    ['Calculation', `${model.title} (${model.calculationId})`],
    ['Case', `${model.caseId} — ${model.caseLabel}`],
    ['Basis', model.basisLabel],
    ['Source', [model.source.label, model.source.detail].filter(Boolean).join(' — ')],
    ...(model.source.url ? [['Source link', model.source.url]] : []),
    ['Status', `${model.status} · ${model.passedChecks} of ${model.rows.length} checks match`],
  ];
  table(cursor, [{ title: 'Item', width: 90, bold: true }, { title: 'Record', width: CONTENT_WIDTH - 90 }], lines, { size: 8.5 });
}

function inputsPage(doc, model, counter) {
  const cursor = createCursor(doc, model, '01 Inputs', counter);
  metaBlock(cursor, model);
  if (model.note) paragraph(cursor, `Note: ${model.note}`, { size: 8.5, color: QUIET });
  heading(cursor, 'Inputs as entered and as the engine uses them');
  if (model.inputs.length) {
    table(cursor, [{ title: 'Field', width: 190 }, { title: 'As entered', width: 160 }, { title: 'Canonical (SI)', width: CONTENT_WIDTH - 350 }],
      model.inputs.map((row) => [row.label === row.key ? row.label : `${row.label} (${row.key})`, row.asEntered, row.canonical]));
  } else paragraph(cursor, 'No inputs were recorded for this case.', { color: QUIET });
  if (model.schematicSvg) {
    const h = (CONTENT_WIDTH * 310) / 540;
    ensureSpace(cursor, h + 30);
    heading(cursor, 'Illustration (drawn from these inputs)');
    drawSvgOnPage(cursor.page, model.schematicSvg, { x: PAGE_MARGIN, y: cursor.y, w: CONTENT_WIDTH });
    cursor.y += h + 8;
  }
}

function calculationPage(doc, model, counter) {
  const cursor = createCursor(doc, model, '02 Calculation', counter);
  if (model.summaryText) paragraph(cursor, model.summaryText, { size: 9.5 });
  heading(cursor, 'Calculation steps and intermediate values from the app');
  if (model.steps.length) {
    table(cursor, [{ title: 'Step or quantity', width: 170 }, { title: 'Formula', width: 210 }, { title: 'App value', width: CONTENT_WIDTH - 380 }],
      model.steps.map((s) => [s.label, s.formula, s.value]));
  } else paragraph(cursor, 'This calculation publishes no intermediate trace; the checks on page 03 compare its outputs directly.', { color: QUIET });
  if (model.toleranceNote) { heading(cursor, 'Tolerances'); paragraph(cursor, model.toleranceNote, { size: 9 }); }
}

function resultsPage(doc, model, counter) {
  const cursor = createCursor(doc, model, '03 Results', counter);
  paragraph(cursor, `${model.passedChecks} of ${model.rows.length} checks match the independent source. Case status: ${model.status}.`, { size: 10, bold: true, color: STATUS_COLOR(model.status) });
  if (model.error) paragraph(cursor, `Engine message: ${model.error}`, { size: 9, color: '#b91c1c' });
  const widths = [150, 40, 70, 70, 58, 50, CONTENT_WIDTH - 438];
  table(cursor, ['Quantity', 'Unit', 'Source value', 'App value', 'Difference', 'Tolerance', 'Status'].map((title, i) => ({ title, width: widths[i], status: i === 6 })),
    model.rows.map((r) => [r.note ? `${r.label} (${r.note})` : r.label, r.unit, r.expected, r.computed, r.deviation, r.tolerance, r.status]),
    { statusColor: STATUS_COLOR });
  if (model.scope.covered.length) { heading(cursor, 'Covered by this calculation'); bulletList(cursor, model.scope.covered); }
  if (model.scope.outOfScope.length) { heading(cursor, 'Not covered'); bulletList(cursor, model.scope.outOfScope); }
  paragraph(cursor, 'This record compares the app with an independent source. It does not establish design approval or code compliance.', { size: 8.5, color: QUIET });
}

export function buildCaseRecordPdf(model) {
  const doc = createPdfDocument({ title: `${model.calculationId} ${model.caseId} validation record` });
  const counter = { n: 0 };
  inputsPage(doc, model, counter);
  calculationPage(doc, model, counter);
  resultsPage(doc, model, counter);
  return doc.toBytes();
}
