// E6 (Owner 1 Dec 2026): "Same as previous" for the CII line number, as CAESAR II writes it.
// CAESAR II's own exports write an element's line number (row 11 of its 15-row ELEMENTS block) only where it changes and
// leave it empty on the elements after it; a reader carries the last one written forward (XCU's transfer does the same,
// u3b_core.carry_line_numbers). Step 10's writer writes it on every element. Behind its own switch (off by default), this
// pass changes nothing else: every number stays in full.
// Review round 1 of PR 450 (Owner "Yes, repair with B"): the app keeps its own CII with the line number on every element
// (its checks, fingerprints, replays and preview read it); only the CII files that leave the app for CAESAR II get this
// pass (ciiDownloadText below).
// The line number is kept on the first element of each branch run: when it names another branch than the element
// before, or the chain breaks (this element does not start at the previous one's TO node), so an element never takes its
// line number from another branch.

/** The writer's row for an empty line number (xml_to_cii2019.py ELEMENT_BLOCK_LONG_ZERO_LINE, = _element_line_number_field('')). */
export const EMPTY_LINE_NUMBER_ROW = `${' '.repeat(11)}0${' '.repeat(501)}`;

/** The line number a row 11 names ('' when empty): a 5-wide length after 7 spaces, a space, then the text. */
export function ciiLineNumberText(row) {
  const raw = String(row ?? '').replace(/\r$/, '');
  if (raw.length < 12 || raw.slice(0, 7).trim() || !/^\s*\d+$/.test(raw.slice(7, 12))) return '';
  const size = Number(raw.slice(7, 12).trim());
  if (!Number.isSafeInteger(size) || size <= 0) return '';
  if (raw[12] !== ' ') return '';
  return raw.slice(13, 13 + size);
}

const fromTo = (row) => String(row ?? '').trim().split(/\s+/).slice(0, 2).map(Number);

/**
 * Empties each element's line number that repeats the previous element's in the same chain.
 * @param {string} ciiText the finished CII
 * @returns {{ ok: boolean, text: string, elements: number, written: number, emptied: number, error?: string }}
 */
export function writeCiiLineNumbersSameAsPrevious(ciiText) {
  const text = String(ciiText ?? '');
  const lines = text.split('\n');
  const start = lines.findIndex((line) => /^#\$\s*ELEMENTS\s*\r?$/.test(line));
  if (start < 0) return { ok: false, text, elements: 0, written: 0, emptied: 0, error: 'no ELEMENTS section' };
  let end = lines.findIndex((line, i) => i > start && /^#\$/.test(line));
  if (end < 0) end = lines.length;
  while (end > start + 1 && !lines[end - 1].replace(/\r$/, '').trim()) end -= 1;
  const rows = end - start - 1;
  if (rows % 15 !== 0) return { ok: false, text, elements: 0, written: 0, emptied: 0, error: `ELEMENTS has ${rows} rows, not a multiple of 15` };
  let carried = '';
  let previousTo = null;
  let written = 0;
  let emptied = 0;
  for (let first = start + 1; first < end; first += 15) {
    const [from, to] = fromTo(lines[first]);
    const at = first + 10;
    const name = ciiLineNumberText(lines[at]);
    const sameRun = previousTo !== null && Number.isFinite(from) && from === previousTo;
    if (name && name === carried && sameRun) {
      const eol = lines[at].endsWith('\r') ? '\r' : '';
      lines[at] = EMPTY_LINE_NUMBER_ROW + eol;
      emptied += 1;
    } else if (name) {
      written += 1;
      carried = name;
    } else {
      // An element the writer already left empty (no branch name) names nothing to carry: a later element of a named
      // branch keeps its line number.
      carried = '';
    }
    previousTo = Number.isFinite(to) ? to : null;
  }
  return { ok: true, text: lines.join('\n'), elements: rows / 15, written, emptied };
}

/** The value a step 10 result carries (result.ciiLineNumbers) when its Run had the switch on (engine.js sets it). */
export const CII_LINE_NUMBERS_ONCE_PER_BRANCH = 'first-of-branch';

/**
 * The CII text a download gives CAESAR II for a step 10 result: result.ciiText unchanged (the same value, even when
 * missing) unless the Run had the switch on; then the line number only where a branch run starts. A CII the pass cannot
 * read is given in full, as today.
 */
export function ciiDownloadText(result) {
  const text = result?.ciiText;
  if (result?.ciiLineNumbers !== CII_LINE_NUMBERS_ONCE_PER_BRANCH || typeof text !== 'string' || !text) return text;
  const lined = writeCiiLineNumbersSameAsPrevious(text);
  return lined.ok ? lined.text : text;
}
