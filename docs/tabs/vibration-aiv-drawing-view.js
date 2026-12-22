import { renderAivScreeningSvg } from './engineering-schematics/aiv-schematic.js';
import { renderPlainResult, renderStepBreakdown } from './engineering-console-plain-result.js';

const AIV_ID = 'VIB.AIV.ACOUSTIC';

function rowsByHeader(table) {
  return (table?.rows ?? []).map((row) => Object.fromEntries(table.header.map((name, k) => [name, row[k]])));
}

// The working tables, or the ones with the visible assumptions filled in once readiness has been checked.
export function aivDrawingTables(state = {}) {
  const tables = state.assumptionResolution?.tables ?? state.tables ?? {};
  return {
    sources: rowsByHeader(tables.sources),
    assessments: rowsByHeader(tables.assessments),
    relationships: rowsByHeader(tables.relationships),
  };
}

export function renderAivDrawingCardHtml(state = {}) {
  const result = state.screeningResult ?? null;
  return `<section class="aivq-card" data-aiv-drawing="true">${renderAivScreeningSvg(aivDrawingTables(state), result)}${renderPlainResult(AIV_ID, result)}${renderStepBreakdown(AIV_ID, result)}</section>`;
}
