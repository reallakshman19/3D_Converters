// Typed S, E, W and Y for the B31.3 material design calc (owner, 28 Dec 2026: missing data is manual input).
// The material table holds six materials at five temperatures. At any other temperature the user types the
// factors here, with their source. The older JSON field (factorOverrides) still works for saved requests.
import { createEngineeringCalculationError } from '../contracts.js';

const FACTORS = Object.freeze([
  { key: 'allowableStress', symbol: 'S', aliases: ['S', 'allowableStressMPa'] },
  { key: 'qualityFactorE', symbol: 'E', aliases: ['E', 'qualityFactorE'] },
  { key: 'weldStrengthReductionW', symbol: 'W', aliases: ['W', 'weldStrengthReductionW'] },
  { key: 'coefficientY', symbol: 'Y', aliases: ['Y', 'coefficientY'] },
]);

const REPLACES = 'Leave blank to use the material table. A typed value replaces the table value.';
const field = (key, label, help, extra) => Object.freeze({ key, label, type: 'number', required: false, help: `${help} ${REPLACES}`, ...extra });
const ratio = Object.freeze({ quantity: 'dimensionless', canonicalUnit: null, max: 1 });

export const B313_TYPED_FACTOR_FIELDS = Object.freeze([
  field('allowableStress', 'Allowable stress S, typed', 'B31.3 Table A-1 at design temperature.', { quantity: 'stress', canonicalUnit: 'MPa', minExclusive: 0 }),
  field('qualityFactorE', 'Quality factor E, typed', 'B31.3 Table A-1A or A-1B.', { ...ratio, minExclusive: 0 }),
  field('weldStrengthReductionW', 'Weld strength reduction W, typed', 'B31.3 302.3.5(e).', { ...ratio, minExclusive: 0 }),
  field('coefficientY', 'Coefficient Y, typed', 'B31.3 Table 304.1.1.', { ...ratio, min: 0 }),
  Object.freeze({ key: 'typedFactorSource', label: 'Where the typed factors come from', type: 'string', required: false, help: 'Code, edition and table, or your project document.' }),
]);

const typedRows = (input) => FACTORS.filter(({ key }) => input[key] !== undefined && input[key] !== null && input[key] !== '');

/** The factorOverrides object for the domain call: the JSON field plus the typed fields. */
export function mergeTypedFactors(input) {
  const typed = typedRows(input);
  if (!typed.length) return input.factorOverrides;
  return { ...(input.factorOverrides ?? {}), ...Object.fromEntries(typed.map(({ key, symbol }) => [symbol, input[key]])) };
}

/** One error per factor given both as a typed field and in the JSON field, so neither wins silently. */
export function typedFactorErrors(input) {
  const json = input.factorOverrides ?? {};
  return typedRows(input).filter(({ aliases }) => aliases.some((name) => json[name] !== undefined)).map(({ key, symbol }) => (
    createEngineeringCalculationError('TYPED_FACTOR_GIVEN_TWICE', `${symbol} is typed in its own field and again in Factor overrides. Keep one.`, {}, key)
  ));
}

/** Adds what to do next when the table has no value at this temperature. */
export function withTypedFactorHint(result) {
  if (result?.code !== 'B313_FACTOR_DATA_INCOMPLETE') return result;
  const missing = (result.details?.missing ?? []).join(', ');
  return { ...result, message: `The material table has no ${missing || 'complete set of factors'} at this temperature. Type ${missing ? 'them' : 'the factors'} in the typed S, E, W and Y fields, with their source.` };
}

/** Says which factors were typed and where they come from. */
export function typedFactorWarnings(input) {
  const typed = typedRows(input);
  if (!typed.length) return [];
  const symbols = typed.map(({ symbol }) => symbol).join(', ');
  const source = input.typedFactorSource?.trim();
  return [source
    ? { code: 'B313_TYPED_FACTORS_USED', message: `Typed by you and used in place of the material table: ${symbols}. Source: ${source}.` }
    : { code: 'B313_TYPED_FACTOR_SOURCE_NOT_STATED', message: `Typed by you and used in place of the material table: ${symbols}. Fill in "Where the typed factors come from" so the record shows the source.` }];
}

/** Provenance entry for typed factors, or nothing when none was typed. */
export function typedFactorProvenance(input) {
  const typed = typedRows(input);
  return typed.length ? { typedFactors: { symbols: typed.map(({ symbol }) => symbol), source: input.typedFactorSource?.trim() || null } } : {};
}
