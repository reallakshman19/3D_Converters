// On-screen formatting of result rows (R10.13.12 and R10.13.13). Display only: the
// exported and stored outputs keep full precision and their original keys.

const SIGNIFICANT_DIGITS = 6;

// Bracketed label endings that are units and may move to the Unit column. Anything else in
// brackets (a formula, a note, a symbol) stays in the label.
export const LABEL_UNITS = Object.freeze(new Set([
  'mm', 'm', 'in', 'ft', 'mm²', 'mm2', 'm²', 'm/s', 'm³/s', 'kg', 'kg/s', 'kg/m³', 'N', 'kN', 'N/mm', 'kN/m', 'N/m',
  'N·m', 'N.m', 'Nm', 'kN·m', 'kN.m', 'Pa', 'kPa', 'MPa', 'GPa', 'bar', 'barg', 'bara', 'psi', 'psig', 'ksi', 'Hz',
  'rad/s', 's', 'ms', 'min', 'h', 'deg', '°', '°C', 'C', 'K', '%', 'dB', 'J', 'kJ', 'W', 'kW', 'J/(kmol K)', 'lbf', 'lbf·ft',
]));

// Unit written at the end of an output key, longest first, with the unit it stands for.
const KEY_UNIT_SUFFIXES = Object.freeze([
  ['KnPerM', 'kN/m'], ['NPerMm', 'N/mm'], ['MPa', 'MPa'], ['Mpa', 'MPa'], ['Kpa', 'kPa'], ['KPa', 'kPa'],
  ['Bar', 'bar'], ['Mm', 'mm'], ['Hz', 'Hz'], ['Deg', 'deg'], ['Percent', '%'], ['Pct', '%'], ['Kg', 'kg'],
]);

/** A number shown to six significant figures with trailing zeros dropped; other values as given. */
export function displayNumber(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || Number.isInteger(value)) return value;
  return Number(value.toPrecision(SIGNIFICANT_DIGITS));
}

function splitKeyUnit(key) {
  const text = String(key ?? '');
  for (const [suffix, unit] of KEY_UNIT_SUFFIXES) {
    if (text.length > suffix.length && text.endsWith(suffix)) return { stem: text.slice(0, -suffix.length), unit };
  }
  return { stem: text, unit: '' };
}

function sentenceFromCamel(stem) {
  const words = stem.replace(/([a-z0-9])([A-Z])/gu, '$1 $2').replace(/_/gu, ' ').trim().split(/\s+/u)
    .map((word) => (word.length === 1 || word === word.toUpperCase() ? word : word.toLowerCase())).join(' ');
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : '';
}

/**
 * Label and unit for one result row. Uses the output's own label and unit when the
 * definition gives them; a unit written in brackets at the end of the label moves to the
 * unit column; an output with no label gets one built from its key.
 */
export function outputLabelAndUnit(key, outputDefinition) {
  const declaredUnit = outputDefinition?.canonicalUnit && outputDefinition.canonicalUnit !== 'dimensionless' ? outputDefinition.canonicalUnit : '';
  const label = outputDefinition?.label;
  if (label) {
    const bracket = /^(.*\S)\s*\(([^()]+)\)\s*$/u.exec(label);
    if (!declaredUnit && bracket && LABEL_UNITS.has(bracket[2].trim())) return { label: bracket[1], unit: bracket[2].trim() };
    return { label, unit: declaredUnit };
  }
  const { stem, unit } = splitKeyUnit(key);
  return { label: sentenceFromCamel(stem) || String(key ?? ''), unit: declaredUnit || unit };
}
