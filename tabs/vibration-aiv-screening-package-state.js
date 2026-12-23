import { isAivLineageCurrent } from './vibration-aiv-engineering-revision.js';

// A screening package exists once a screening run succeeded on a readiness envelope.
// It stays exportable after later edits, labelled STALE_RESULT (audit F12: stale results never block export).
export function hasAivScreeningPackageState(state = {}) {
  return Boolean(state?.screeningResult?.ok && state.readinessEnvelope);
}

export function isAivCurrentScreeningPackageState(state = {}) {
  return hasAivScreeningPackageState(state) && isAivLineageCurrent(state, 'screening');
}

export function aivScreeningPackageCurrency(state = {}) {
  if (!hasAivScreeningPackageState(state)) return null;
  return isAivCurrentScreeningPackageState(state) ? 'CURRENT_RESULT' : 'STALE_RESULT';
}

export function buildAivScreeningPackageInputFromState(state = {}) {
  if (!hasAivScreeningPackageState(state)) return null;
  const envelope = state.readinessEnvelope;
  return Object.freeze({
    result: state.screeningResult.evidence.domainResult,
    sources: envelope.sources,
    assessments: envelope.assessments,
    relationships: envelope.sourceAssessments,
    topology: envelope.exchange,
    assumptionProfile: state.assumptionProfile,
    assumptionResolution: state.assumptionResolution,
    flareNetwork: state.flareNetworkActive ? state.flareNetwork : null,
    generatedInputSet: state.flareNetworkActive ? state.generatedInputSet : null,
    eitImportEvidence: state.eitImport?.evidence ?? null,
    inventoryCompletenessAttestations: state.inventoryCompletenessAttestations ?? [],
    engineeringInputRevision: state.inputRevision,
    resultCurrency: aivScreeningPackageCurrency(state),
  });
}
