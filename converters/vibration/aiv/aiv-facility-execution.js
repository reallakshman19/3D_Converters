import { buildAivFacilityScenarioExecutionPlan } from './aiv-facility-scenario-plan.js';

function executionError(code, message) {
  const error = new Error(message);
  error.name = 'AivFacilityExecutionError';
  error.code = code;
  return error;
}

export function executeAivWithFacilityScenarioCustody({
  facilityLinkIntent = false,
  facilityScenarioHandoff = null,
  facilityScenarioHandoffStatus = null,
  facilityScenarioHandoffErrorCode = null,
  readinessEnvelope,
  request,
  calculate,
} = {}) {
  if (typeof calculate !== 'function') {
    throw executionError('AIV_FACILITY_CALCULATOR_REQUIRED', 'calculate must be a function.');
  }
  // Audit F12: a non-current facility handoff no longer blocks the calculation.
  // The run proceeds as a standalone snapshot and is not attributed to facility
  // coverage (no scenario execution plan) until a CURRENT handoff is linked.
  const linkedCurrent = facilityLinkIntent
    && facilityScenarioHandoffStatus === 'CURRENT' && Boolean(facilityScenarioHandoff);
  const scenarioExecutionPlan = linkedCurrent
    ? buildAivFacilityScenarioExecutionPlan({ handoff: facilityScenarioHandoff, readinessEnvelope })
    : null;
  const result = calculate(request);
  const facilityAttribution = linkedCurrent ? 'FACILITY_LINKED_CURRENT'
    : facilityLinkIntent ? 'NOT_ATTRIBUTED_HANDOFF_NOT_CURRENT' : 'STANDALONE';
  return Object.freeze({
    result,
    scenarioExecutionPlan,
    facilityAttribution,
    facilityAttributionReason: linkedCurrent || !facilityLinkIntent ? null
      : (facilityScenarioHandoffErrorCode || `HANDOFF_${facilityScenarioHandoffStatus ?? 'UNKNOWN'}`),
  });
}
