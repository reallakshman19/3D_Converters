import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  calculateEngineering,
  getEngineeringCalculationDefinition,
} from '../converters/engineering-calculations/index.js';
import {
  buildValidationReport,
  getValidationReportCasePreset,
} from '../converters/engineering-calculations/validation/index.js';
import { renderValidationPanel } from '../tabs/engineering-calculation-validation-view.js';
import {
  buildEngineeringConsoleRequest,
  createEngineeringConsoleDraft,
} from '../tabs/engineering-calculation-console-model.js';
import { applyValidationPresetToState } from '../tabs/engineering-console-prefill-state.js';
import { withinTolerance } from '../converters/engineering-calculations/validation/runner.js';

const loadFixture = async (fileName) => JSON.parse(readFileSync(new URL(`./fixtures/${fileName}`, import.meta.url), 'utf8'));

const SUITE_IDS = [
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

test('F4: every validation report exposes Inputs, Analysis Steps, Load preset, CSV/Print buttons & native-unit parity', async () => {
  for (const id of SUITE_IDS) {
    const report = await buildValidationReport(id, { loadFixture, calculate: calculateEngineering });
    const firstLoadable = report.cases.find((c) => c.loadable && c.status === 'PASS');
    assert.ok(firstLoadable, `${id} missing loadable benchmark case`);
    assert.ok(firstLoadable.nativeInputs.length > 0, `${id} missing nativeInputs ledger`);
    assert.ok(firstLoadable.analysisSteps.length > 0, `${id} missing analysisSteps ledger`);

    const preset = getValidationReportCasePreset(report, firstLoadable.id);
    assert.ok(preset?.inputs, `${id} preset extraction failed`);
    const def = getEngineeringCalculationDefinition(id);
    const state = { draft: createEngineeringConsoleDraft(def), inputModes: {}, editorErrors: [] };
    assert.equal(applyValidationPresetToState(state, def, preset), true);

    const built = buildEngineeringConsoleRequest(def, state.draft, { executionMode: 'single', qualificationMode: 'strict' });
    assert.equal(built.ok, true, `${id} preset UI request failed: ${JSON.stringify(built.errors)}`);
    const res = calculateEngineering(built.request);
    assert.equal(res.ok, true, `${id} UI preset re-run failed`);

    // Assert every numeric output row matches the benchmark report within its recorded tolerance
    const reRun = await buildValidationReport(id, {
      loadFixture,
      calculate: () => res,
    });
    const reRunCase = reRun.cases.find((c) => c.id === firstLoadable.id);
    for (let i = 0; i < firstLoadable.rows.length; i += 1) {
      const orig = firstLoadable.rows[i];
      const uiRow = reRunCase.rows[i];
      if (typeof orig.computed === 'number' && typeof uiRow.computed === 'number') {
        assert.equal(withinTolerance(uiRow.computed, orig.computed, Math.max(orig.tolerance ?? 1e-6, 1e-9)), true, `${id} ${orig.label}: UI=${uiRow.computed} vs bench=${orig.computed}`);
      } else {
        assert.equal(uiRow.computed, orig.computed);
      }
    }

    const panelHtml = renderValidationPanel({ status: 'ready', report }, 'ALL');
    assert.match(panelHtml, /1\. Inputs \(Workbook Native &amp; Normalized SI\)/);
    assert.match(panelHtml, /2\. Analysis \(Equations &amp; Intermediates\)/);
    assert.match(panelHtml, /3\. Result Parity \(XLSX \/ Source Expected vs UI Computed\)/);
    assert.match(panelHtml, /data-action="load-validation-case"/);
    assert.match(panelHtml, /data-action="export-validation-csv"/);
    assert.match(panelHtml, /data-action="print-validation-ledger"/);
  }
});
