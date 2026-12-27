// Display-only number text for CL-A1 result tables. Stored values are unchanged.
// Seven significant figures, then en-US grouping (at most three decimals).
// A value that rounds to zero is shown as 0, never "-0" (for example an overlap
// area of sum(plates) - union that comes out as -0 or -1e-13 from round-off).
export function formatTableNumber(v) {
  const text = Number(v.toPrecision(7)).toLocaleString('en-US');
  return text === '-0' ? '0' : text;
}
