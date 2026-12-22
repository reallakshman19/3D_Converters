// One entry point for the datasheet bar: the calc's own selectors, with the piping class
// picker (R9.1) first wherever a calc takes pipe geometry.
import { listCatalogSelectors as listOwnSelectors, resolveCatalogPrefill as resolveOwnPrefill } from './prefill-presets.js';
import { PIPING_CLASS_CALC_IDS, pipingClassSelector, resolvePipingClassPrefill } from './piping-class-prefill.js';

export function listCatalogSelectors(calculationId) {
  const own = listOwnSelectors(calculationId);
  return PIPING_CLASS_CALC_IDS.includes(calculationId) ? [pipingClassSelector(calculationId), ...own] : own;
}

export function resolveCatalogPrefill(calculationId, selection = {}) {
  if (selection?.pipingClass !== undefined) return resolvePipingClassPrefill(calculationId, selection);
  return resolveOwnPrefill(calculationId, selection);
}
