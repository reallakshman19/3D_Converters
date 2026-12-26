// Passes a changed facility scenario handoff into an AIV workspace that stays mounted (roadmap R10.13.1).
// Since PR 567 the console keeps the AIV workspace across re-renders so typed data survives; before that,
// every re-render remounted it and picked up the newest handoff from the roadmap panel. A handoff that changes
// while the workspace stays open is now applied here: the workspace state takes the new handoff, status and
// error code, and readiness and results are cleared, because they were checked or run against the old
// facility link. Typed line, source and path data is not touched.

/** Returns the three handoff fields as the workspace keeps them. */
export function aivFacilityHandoffFields(source = {}) {
  return {
    facilityScenarioHandoff: source.facilityScenarioHandoff ?? null,
    facilityScenarioHandoffStatus: source.facilityScenarioHandoffStatus ?? null,
    facilityScenarioHandoffErrorCode: source.facilityScenarioHandoffErrorCode ?? null,
  };
}

// The roadmap panel may build a new handoff object for every publish, so compare by content:
// an equal handoff in a new object must not clear readiness and results.
function sameValue(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  try { return JSON.stringify(a) === JSON.stringify(b); } catch { return false; }
}

/** True when any of the three fields differs, by content, from what the workspace holds. */
export function aivFacilityHandoffChanged(state, next) {
  const fields = aivFacilityHandoffFields(next);
  return Object.keys(fields).some((key) => !sameValue(state[key], fields[key]));
}

/**
 * Applies a new handoff to the workspace state. clearReadiness drops readiness and results only.
 * Returns true when something changed (the caller then re-renders).
 */
export function applyAivFacilityHandoff(state, next, { clearReadiness } = {}) {
  if (!state || state.destroyed || !aivFacilityHandoffChanged(state, next)) return false;
  const fields = aivFacilityHandoffFields(next);
  Object.assign(state, fields, { facilityLinkIntent: fields.facilityScenarioHandoffStatus !== null });
  clearReadiness?.();
  return true;
}
