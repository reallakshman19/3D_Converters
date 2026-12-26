// Keeps a mounted product workspace (AIV qualification, FIT screening) alive across
// console re-renders. The console rebuilds its HTML on every filter, view or
// validation-report change; without this, the workspace was destroyed and
// remounted each time and everything the user had typed into it was lost.
// The workspace is released only when another calculation or the family landing
// is opened, or when the tab itself is destroyed. A kept workspace that reads handoffs from the console
// (the AIV facility scenario handoff) gets the current ones through its updateHandoffs hook. FIT already
// receives its project handoffs as events on its host, which stays in the page.

export const PRODUCT_HOST_SELECTOR = '[data-aiv-qualification-host], [data-fit-workspace-host]';

/** Records the host and cleanup of a workspace that has finished mounting. */
export function recordMountedProduct(ctx, definitionId, host, destroy) {
  ctx.mountedProduct = { definitionId, host, destroy: destroy || null };
  ctx.productDestroy = destroy || null;
}

/** Returns the mounted workspace when the next render keeps the same calculation. */
export function keepableProduct(ctx, state) {
  const kept = ctx.mountedProduct;
  if (!kept || state.familyLanding) return null;
  return kept.definitionId === ctx.definition?.id ? kept : null;
}

/** Destroys whatever workspace is mounted or loading. */
export function releaseProduct(ctx) {
  try { ctx.productDestroy?.(); } catch (err) { console.warn('Engineering product cleanup failed', err); }
  ctx.productDestroy = null;
  ctx.mountedProduct = null;
}

/**
 * Puts the kept workspace back in place of the new placeholder. When the new HTML has
 * no placeholder (the AIV validation report is open), the workspace stays detached and
 * returns when the placeholder does.
 */
export function restoreProduct(container, kept) {
  const placeholder = container.querySelector(PRODUCT_HOST_SELECTOR);
  if (placeholder && placeholder !== kept.host) placeholder.replaceWith(kept.host);
  return Boolean(placeholder);
}

/** The console's current handoffs, for a kept workspace's updateHandoffs hook. */
export function consoleHandoffs(state) {
  return {
    facilityScenarioHandoff: state.facilityScenarioHandoff ?? null,
    facilityScenarioHandoffStatus: state.facilityScenarioHandoffStatus ?? null,
    facilityScenarioHandoffErrorCode: state.facilityScenarioHandoffErrorCode ?? null,
    projectEvidenceHandoff: state.projectEvidenceHandoff ?? null,
    projectLifecycleHandoff: state.projectLifecycleHandoff ?? null,
  };
}

/** Passes the console's current handoffs into the mounted workspace, when it takes them. */
export function pushHandoffs(ctx, state) {
  const update = ctx.mountedProduct?.destroy?.updateHandoffs;
  if (typeof update !== 'function') return false;
  try { update(consoleHandoffs(state)); } catch (err) { console.warn('Engineering product handoff update failed', err); }
  return true;
}
