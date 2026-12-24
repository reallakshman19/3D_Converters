// One entry point for the datasheet bar: the calc's own selectors, with the piping class
// picker (R9.1) first wherever a calc takes pipe geometry and the fluid picker (R9.2) last
// wherever it takes fluid properties. The elastic modulus picker (R9.3) follows on surge and UG-28.
import { listCatalogSelectors as listOwnSelectors, resolveCatalogPrefill as resolveOwnPrefill } from './prefill-presets.js';
import { PIPING_CLASS_CALC_IDS, pipingClassSelector, resolvePipingClassPrefill } from './piping-class-prefill.js';
import { FLUID_CALC_IDS, fluidSelector, resolveFluidPrefill } from './fluid-prefill.js';
import { BOLT_CALC_IDS, boltThreadSelector, resolveBoltThreadPrefill } from './bolt-prefill.js';
import { MODULUS_CALC_IDS, elasticModulusSelector, resolveModulusPrefill } from './modulus-prefill.js';
import { resolveFlangeBoltingPrefill } from './flange-bolting.js';
import { WEIGHT_CALC_ID, resolveWeightComponentPrefill, weightComponentSelector } from './weight-component-prefill.js';

export function listCatalogSelectors(calculationId, saved = {}) {
  if (BOLT_CALC_IDS.includes(calculationId)) return [boltThreadSelector(calculationId)];
  if (calculationId === WEIGHT_CALC_ID) return [weightComponentSelector(saved.weightComponent)];
  const own = [...listOwnSelectors(calculationId), ...(FLUID_CALC_IDS.includes(calculationId) ? [fluidSelector(calculationId)] : []), ...(MODULUS_CALC_IDS.includes(calculationId) ? [elasticModulusSelector()] : [])];
  return PIPING_CLASS_CALC_IDS.includes(calculationId) ? [pipingClassSelector(calculationId), ...own] : own;
}

export function resolveCatalogPrefill(calculationId, selection = {}) {
  if (selection?.pipingClass !== undefined) return resolvePipingClassPrefill(calculationId, selection);
  if (selection?.fluidKey !== undefined) return resolveFluidPrefill(calculationId, selection);
  if (selection?.boltThread !== undefined) return resolveBoltThreadPrefill(calculationId, selection);
  if (selection?.flangeBolting !== undefined) return resolveFlangeBoltingPrefill(selection);
  if (selection?.modulusMaterial !== undefined) return resolveModulusPrefill(calculationId, selection);
  if (calculationId === WEIGHT_CALC_ID) return resolveWeightComponentPrefill(selection);
  return resolveOwnPrefill(calculationId, selection);
}
