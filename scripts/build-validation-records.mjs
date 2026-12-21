#!/usr/bin/env node
// Builds the committed validation records: for every validation suite and case, a record PDF and a
// loadable project file, plus a manifest per calculation, under ValidationRecords/EngineeringCalculations/.
//   node scripts/build-validation-records.mjs [--revision <git sha>] [--only <calculationId>]
// The revision is written into each record; pass the commit the records were tested on.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calculateEngineering, getEngineeringCalculationDefinition } from '../converters/engineering-calculations/index.js';
import { VALIDATION_SUITES, buildValidationReport } from '../converters/engineering-calculations/validation/index.js';
import { VALIDATION_RECORDS_ROOT, buildCalcManifest, buildCaseRecordFiles } from '../converters/engineering-calculations/validation/records/index.js';
import { renderEngineeringSchematicPanel } from '../tabs/engineering-schematics/index.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function argValue(name) {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : null;
}

const loadFixture = async (fileName) => JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures', fileName), 'utf8'));

function schematicFor(definition, caseItem) {
  try {
    return renderEngineeringSchematicPanel(definition, caseItem.request?.inputs ?? {}, caseItem.request?.inputUnits ?? {}, null);
  } catch {
    return '';
  }
}

async function buildOne(calculationId, revision) {
  const report = await buildValidationReport(calculationId, { loadFixture, calculate: calculateEngineering });
  const definition = getEngineeringCalculationDefinition(calculationId);
  const dir = path.join(ROOT, VALIDATION_RECORDS_ROOT, calculationId);
  fs.mkdirSync(dir, { recursive: true });
  for (const caseItem of report.cases) {
    const files = buildCaseRecordFiles({ report, caseItem, definition, schematicSvg: schematicFor(definition, caseItem), revision });
    fs.writeFileSync(path.join(dir, files.pdfName), files.pdf);
    fs.writeFileSync(path.join(dir, files.projectName), files.projectJson);
  }
  fs.writeFileSync(path.join(dir, 'index.json'), `${JSON.stringify(buildCalcManifest(report, { revision }), null, 2)}\n`);
  return { calculationId, cases: report.cases.length, passed: report.summary.passedCases };
}

async function main() {
  const revision = argValue('--revision');
  const only = argValue('--only');
  const ids = VALIDATION_SUITES.map((suite) => suite.calculationId).filter((id) => !only || id === only);
  const results = [];
  for (const id of ids) results.push(await buildOne(id, revision));
  for (const r of results) console.log(`${r.calculationId}: ${r.passed}/${r.cases} cases pass, records written`);
  if (results.some((r) => r.passed !== r.cases)) process.exitCode = 1;
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
