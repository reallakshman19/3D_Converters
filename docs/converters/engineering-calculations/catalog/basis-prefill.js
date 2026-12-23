// Basis-to-database prefill contract (roadmap R4.1).
//
// 1. The user picks the basis: a pipe size and schedule, a material and temperature, an orifice, a flange class.
// 2. The catalog fills the values that follow from that basis, and every value it fills names its source.
// 3. The user can overwrite any filled value; the overwritten field is then marked as the user's own.
// 4. Nothing is filled without a basis pick, and no engineering factor is filled from a guess.
//
// A resolver returns { ok, values, inputUnits, fieldSources, metadata }. fieldSources maps each filled key to a
// short source line, such as "ASME B36.10M, NPS 6 Sch 40". This module checks and merges that shape.

export const BASIS_PREFILL_CONTRACT_VERSION = 'EngineeringBasisPrefill.v1';

// Wall under-tolerance filled with a pipe size: the 12.5 % that the common pipe specifications allow.
export const MILL_TOLERANCE_SOURCE = 'Wall under-tolerance 12.5 % (ASTM A106 / A53 / A333; check your pipe specification)';

// Every key in `keys` gets `source`, unless the resolver already named a more specific one.
export function addFieldSources(fieldSources, keys, source) {
  for (const key of keys) fieldSources[key] ??= source;
  return fieldSources;
}

// Keys a prefill fills without naming a source. A resolver that passes the contract returns [].
export function unsourcedPrefillKeys(result) {
  if (!result?.ok) return [];
  const sources = result.fieldSources ?? {};
  return Object.keys(result.values ?? {}).filter((key) => !String(sources[key] ?? '').trim());
}

// Field-level record kept on the draft: key -> { source, basis }.
export function fieldSourceEntries(result, basisLabel) {
  const sources = result?.fieldSources ?? {};
  return Object.fromEntries(Object.keys(result?.values ?? {}).map((key) => [key, { source: sources[key] ?? '', basis: basisLabel }]));
}
