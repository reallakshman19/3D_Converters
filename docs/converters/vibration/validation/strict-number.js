// Audit F04: one canonical numeric parser for engineering values.
// Accepts finite JS numbers and strict decimal text (trimmed). Blank text,
// booleans, arrays, objects, NaN and +/-Infinity are never numbers, so they
// can never become a zero LOF. An explicit numeric zero stays zero.
const DECIMAL = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/u;

export function parseStrictFiniteNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text || !DECIMAL.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

export function parseStrictNonNegativeNumber(value) {
  const number = parseStrictFiniteNumber(value);
  return number !== null && number >= 0 ? number : null;
}
