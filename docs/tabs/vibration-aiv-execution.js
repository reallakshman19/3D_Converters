import {
  AIV_DEFAULT_ASSUMPTION_PROFILE,
  resolveAivWorkingTablesWithAssumptions,
} from '../converters/vibration/aiv/aiv-assumption-profile.js';
import { executeAivWithFacilityScenarioCustody } from '../converters/vibration/aiv/aiv-facility-execution.js';
import { buildAivBlockedResultSet } from '../converters/vibration/aiv/aiv-result-contracts.js';
import {
  beginAivAsyncOperation,
  cancelAivAsyncOperations,
  finishAivAsyncOperation,
  isAivAsyncOperationCurrent,
  isAivLineageCurrent,
} from './vibration-aiv-engineering-revision.js';
import { addAivInputRow, serializeAivInputTable } from './vibration-aiv-input-model.js';
import { isAivScreeningReady } from './vibration-aiv-screening-gate.js';
import { buildAivEngineeringScreeningRequest } from './vibration-aiv-screening-request.js';
import { buildAivScreeningPackageInputFromState } from './vibration-aiv-screening-package-state.js';
import {
  clearCurrentAivScreeningSession,
  publishCurrentAivScreeningSession,
} from './vibration-aiv-screening-session.js';
import { buildAivD23ValidatedExportPackage } from './vibration-aiv-validation-records.js';

function ensureAssumableRows(state) {
  if (state.flareNetworkActive) return state.tables;
  return {
    sources: state.tables.sources.rows.length ? state.tables.sources : addAivInputRow(state.tables.sources),
    assessments: state.tables.assessments.rows.length ? state.tables.assessments : addAivInputRow(state.tables.assessments),
    relationships: state.tables.relationships.rows.length ? state.tables.relationships : addAivInputRow(state.tables.relationships),
  };
}

// No example or placeholder value stands in for a line's own data: each blank
// required cell is asked for by table, row and column.
const TABLE_LABELS = Object.freeze({ sources: 'Sources', assessments: 'Assessments', relationships: 'Source-assessment links' });

export function assertAivRequiredInputsEntered(assumptionResolution) {
  const blanks = assumptionResolution?.requiredInputs ?? [];
  if (!blanks.length) return;
  const cells = blanks.map((item) => `${TABLE_LABELS[item.tableKind] ?? item.tableKind} row ${item.rowIndex + 1} ${item.column}`).join(', ');
  const error = new Error(`Enter each line's own data (pick the pipe size and schedule, or type the values with their units); no example or placeholder values are used. Still blank: ${cells}.`);
  error.code = 'AIV_REQUIRED_INPUT_BLANK';
  throw error;
}

function topologyFormat(state, formats) {
  if (state.topologyInput.format === 'FLARE_NETWORK') return formats.FLARE_NETWORK;
  if (state.topologyInput.format === 'PARSED_EXCHANGE') return formats.PARSED_EXCHANGE;
  return formats.XLSX;
}

function commitReadiness(state, readinessEnvelope, assumptionResolution) {
  state.assumptionResolution = assumptionResolution;
  state.readinessEnvelope = Object.freeze({
    ...readinessEnvelope,
    assumptionResolution,
  });
  state.resultSet = buildAivBlockedResultSet(state.readinessEnvelope);
  state.selectedRowKey = state.readinessEnvelope.readiness.rows[0]?.rowKey ?? null;
}

export function createAivExecutionActions({ state, render, downloadText }) {
  function clearReadiness() {
    cancelAivAsyncOperations(state);
    clearCurrentAivScreeningSession();
    state.readinessState = null;
    state.screeningState = null;
    state.readinessEnvelope = null;
    state.resultSet = null;
    state.screeningResult = null;
    state.scenarioExecutionPlan = null;
    state.selectedRowKey = null;
    state.assumptionResolution = null;
    state.assumptionAcceptance = null;
  }

  async function checkReadiness() {
    if (state.busy || !state.topologyInput) return;
    const operation = beginAivAsyncOperation(state, 'readiness');
    state.busy = true;
    state.error = null;
    state.screeningResult = null;
    state.scenarioExecutionPlan = null;
    clearCurrentAivScreeningSession();
    render();
    try {
      const { AIV_TOPOLOGY_INPUT_FORMAT, buildAivReadinessFromTables } = await import(
        '../converters/vibration/aiv/aiv-readiness-tables.js?v=aiv-readiness-6'
      );
      if (!isAivAsyncOperationCurrent(state, 'readiness', operation)) return;
      const tables = ensureAssumableRows(state);
      const assumptionResolution = resolveAivWorkingTablesWithAssumptions(tables, state.assumptionProfile);
      assertAivRequiredInputsEntered(assumptionResolution);
      const readinessEnvelope = buildAivReadinessFromTables({
        topology: {
          format: topologyFormat(state, AIV_TOPOLOGY_INPUT_FORMAT),
          data: state.topologyInput.data,
          sourceFileName: state.topologyInput.sourceFileName,
        },
        sourceCsv: serializeAivInputTable(assumptionResolution.tables.sources),
        assessmentCsv: serializeAivInputTable(assumptionResolution.tables.assessments),
        sourceAssessmentCsv: serializeAivInputTable(assumptionResolution.tables.relationships),
      });
      if (!isAivAsyncOperationCurrent(state, 'readiness', operation)) return;
      commitReadiness(state, readinessEnvelope, assumptionResolution);
      finishAivAsyncOperation(state, 'readiness', operation, true);
    } catch (error) {
      if (!isAivAsyncOperationCurrent(state, 'readiness', operation)) return;
      clearReadiness();
      state.error = `${error?.code ? `${error.code}: ` : ''}${String(error?.message || error)}`;
    } finally { finishAivAsyncOperation(state, 'readiness', operation); state.busy = false; render(); }
  }

  async function runScreening() {
    if (state.busy || !isAivScreeningReady(state)) return;
    const operation = beginAivAsyncOperation(state, 'screening');
    state.busy = true;
    state.error = null;
    render();
    try {
      const request = buildAivEngineeringScreeningRequest({
        readinessEnvelope: state.readinessEnvelope,
        assumptionProfile: state.assumptionProfile,
        inventoryCompletenessAttestations: state.inventoryCompletenessAttestations ?? [],
        engineeringInputRevision: state.inputRevision,
      });
      const { calculateEngineering } = await import('../converters/engineering-calculations/index.js?v=aiv-screening-2');
      if (!isAivAsyncOperationCurrent(state, 'screening', operation)) return;
      const executed = executeAivWithFacilityScenarioCustody({
        facilityLinkIntent: state.facilityLinkIntent,
        facilityScenarioHandoff: state.facilityScenarioHandoff,
        facilityScenarioHandoffStatus: state.facilityScenarioHandoffStatus,
        facilityScenarioHandoffErrorCode: state.facilityScenarioHandoffErrorCode,
        readinessEnvelope: state.readinessEnvelope,
        request,
        calculate: calculateEngineering,
      });
      const { result, scenarioExecutionPlan } = executed;
      state.scenarioExecutionPlan = scenarioExecutionPlan;
      if (!result.ok) {
        const message = result.errors?.map((item) => `${item.code}: ${item.message}`).join('; ')
          || 'AIV screening calculation failed.';
        throw new Error(message);
      }
      if (!isAivAsyncOperationCurrent(state, 'screening', operation)) return;
      state.screeningResult = result;
      publishCurrentAivScreeningSession(result, {
        inputRevision: state.inputRevision,
        scenarioExecutionPlan,
      });
      finishAivAsyncOperation(state, 'screening', operation, true);
    } catch (error) {
      if (isAivAsyncOperationCurrent(state, 'screening', operation)) {
        state.screeningResult = null;
        state.scenarioExecutionPlan = null;
        clearCurrentAivScreeningSession();
        state.error = `${error?.code ? `${error.code}: ` : ''}${String(error?.message || error)}`;
      }
    } finally {
      finishAivAsyncOperation(state, 'screening', operation);
      state.busy = false;
      render();
    }
  }

  function exportValidatedBenchmark() {
    if (!state.benchmark.loaded || state.benchmark.loaded.modified || state.assumptionProfileModified) {
      state.error = 'AIV_D23_VALIDATION_NOT_APPLICABLE: Reload the controlled EI D.2.3 benchmark/default assumptions before exporting its validated result package.';
      render();
      return;
    }
    const payload = buildAivD23ValidatedExportPackage({
      assumptionProfile: state.assumptionProfile ?? AIV_DEFAULT_ASSUMPTION_PROFILE,
      benchmarkModified: false,
    });
    downloadText(`${JSON.stringify(payload, null, 2)}\n`, 'aiv-d23-validated-benchmark-package.json', 'application/json;charset=utf-8');
  }

  // allowStale: the JSON result export stays available after edits, labelled STALE_RESULT (audit F12).
  // The EI .eit export keeps requiring a current run, because Veridian would read it as current.
  async function buildScreeningPackage({ allowStale = false } = {}) {
    const input = buildAivScreeningPackageInputFromState(state);
    if (!input) return null;
    const { buildAivScreeningExportPackage } = await import('../converters/vibration/aiv/aiv-screening-export.js?v=aiv-screening-export-3');
    if (!allowStale && !isAivLineageCurrent(state, 'screening')) return null;
    return buildAivScreeningExportPackage(input);
  }

  async function exportScreeningResult() {
    const payload = await buildScreeningPackage({ allowStale: true });
    if (!payload) return;
    const fileName = payload.historicalExport ? 'aiv-screening-result-STALE.json' : 'aiv-screening-result.json';
    downloadText(`${JSON.stringify(payload, null, 2)}\n`, fileName, 'application/json;charset=utf-8');
  }

  async function exportEit() {
    const screeningPackage = await buildScreeningPackage();
    if (!screeningPackage) return;
    try {
      const { serializeAivEitExport } = await import('../converters/vibration/aiv/aiv-eit-export.js?v=aiv-screening-export-2');
      if (!isAivLineageCurrent(state, 'screening')) return;
      const title = state.eitImport?.title || (state.flareNetworkActive
        ? (state.flareNetwork?.networkId || 'AIV Flare Network')
        : (state.topologyInput?.sourceFileName || 'AIV Screening Export'));
      const text = serializeAivEitExport({ screeningPackage, title });
      downloadText(text, 'aiv-screening-result.eit', 'application/json;charset=utf-8');
    } catch (error) {
      state.error = `${error?.code ? `${error.code}: ` : ''}${String(error?.message || error)}`;
      render();
    }
  }

  return Object.freeze({
    clearReadiness,
    checkReadiness,
    runScreening,
    exportValidatedBenchmark,
    exportScreeningResult,
    exportEit,
  });
}
