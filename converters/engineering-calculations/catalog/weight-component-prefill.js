// R4.3: empirical weight picker. The weight target, component type, rating and size come
// from the frozen empirical model and the built-in weight master, so the user picks them
// from dropdowns instead of typing a component name that the model may not know.
import { EMPIRICAL_WEIGHT_MODEL, listEmpiricalWeightSandboxOptions } from '../../empirical-weight/index.js';

export const WEIGHT_CALC_ID = 'ESTIMATION.WEIGHT.EMPIRICAL';
const SOURCE = `Empirical weight model (master commit ${String(EMPIRICAL_WEIGHT_MODEL.sourceMasterCommit).slice(0, 8)}) and the weight master docs/Masters/wtValveweights.json`;

export function weightComponentSelector(saved = {}) {
  const options = listEmpiricalWeightSandboxOptions({ target: saved.target, typeDesc: saved.typeDesc, rating: saved.rating });
  return { key: 'weightComponent', label: 'Component, rating and size (empirical model and weight master)', weightOptions: options };
}

export function resolveWeightComponentPrefill({ target, typeDesc, rating, ns } = {}) {
  const options = listEmpiricalWeightSandboxOptions({ target, typeDesc, rating });
  if (!options.targets.includes(target)) return { ok: false, message: `Weight target ${target} is not in the empirical model.` };
  if (!options.types.includes(typeDesc)) return { ok: false, message: `${typeDesc} is not a component the model or master covers for ${target}.` };
  const numericRating = Number(rating);
  if (!options.ratings.includes(numericRating)) return { ok: false, message: `Class ${rating} is not covered for ${typeDesc}.` };
  const values = { target, typeDesc, rating: numericRating };
  const numericNs = Number(ns);
  if (ns !== undefined && ns !== '') {
    if (!options.sizes.includes(numericNs)) return { ok: false, message: `NPS ${ns} is not in the weight master for ${typeDesc} Class ${rating}.` };
    values.ns = numericNs;
  }
  const fieldSources = Object.fromEntries(Object.keys(values).map((k) => [k, SOURCE]));
  const note = `${typeDesc}, Class ${numericRating}${values.ns ? `, NPS ${values.ns}` : ''} (${target})`;
  const disclaimer = values.ns ? 'Size from the weight master.' : 'No master sizes for this pick: type the nominal size.';
  return { ok: true, values, inputUnits: {}, fieldSources, clearKeys: values.ns ? ['dn'] : [], metadata: { source: note, disclaimer } };
}
