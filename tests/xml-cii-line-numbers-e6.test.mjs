// E6 (Owner 1 Dec 2026, "Yes, build A"): "CII line number once per branch". The finished CII names each element's line
// number only where a branch run starts and leaves it empty after ("same as previous", as CAESAR II's own exports do);
// every other row is unchanged. Readers carry an empty line number forward from the element before.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ciiLineNumberText, EMPTY_LINE_NUMBER_ROW, writeCiiLineNumbersSameAsPrevious } from '../v045/converters/xml-cii-2019-standalone/cii-line-numbers.js';
import { CII_LINE_NUMBER_OPTION, CII_LINE_NUMBER_STORAGE_KEY, ciiLineNumberOncePerBranchOn, withCiiLineNumberOption } from '../v045/tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-line-number-switch.js';
import { parseFinalCiiRigidInventory } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-final-rigid-inventory.js';

// The writer's row 11 (xml_to_cii2019.py _element_line_number_field): 7 spaces, a 5-wide length, a space, the name.
const lineRow = (name) => `${' '.repeat(7)}${String(name.length).padStart(5)} ${name}`.padEnd(EMPTY_LINE_NUMBER_ROW.length);
const f = (v) => v.toFixed(6).padStart(13);
/** One 15-row ELEMENTS block, shaped as step 10 writes it (row 13: bend, RIGID pointer, ...). */
const element = (from, to, name, rigid = 0) => [
  [from, to, 100, 0, 0, 219.1].map(f).join(''), ...Array.from({ length: 8 }, () => [0, 0, 0, 0, 0, 0].map(f).join('')),
  EMPTY_LINE_NUMBER_ROW, lineRow(name), '             -1           -1',
  [0, rigid, 0, 0, 0, 0].map((v) => String(v).padStart(13)).join(''), [0, 0, 0, 0, 0, 0].map((v) => String(v).padStart(13)).join(''),
  [0, 0, 0].map((v) => String(v).padStart(13)).join('')];
const cii = (elements, rigid = 0, eol = '\n') => ['#$ VERSION', '    5.00000      11.0000        1256', '#$ CONTROL',
  [elements.length, 0, 0, 0, 0, 0].map((v) => String(v).padStart(13)).join(''), [0, rigid, 0, 0, 0, 0].map((v) => String(v).padStart(13)).join(''),
  [0, 0, 0, 0, 0, 0].map((v) => String(v).padStart(13)).join(''), [0, 0, 0, 0, 0, 0].map((v) => String(v).padStart(13)).join(''), '#$ ELEMENTS', ...elements.flat(), '#$ RIGID',
  ...Array.from({ length: rigid }, () => [12.5, 0, 0, 0, 0, 0].map(f).join('')), '#$ END', ''].join(eol);
const names = (text) => { const l = text.split(/\r?\n/), s = l.indexOf('#$ ELEMENTS'); const out = [];
  for (let i = s + 1; !l[i].startsWith('#$'); i += 15) out.push(ciiLineNumberText(l[i + 10])); return out; };
const carried = (list) => { let last = ''; return list.map((n) => (last = n || last)); };

test('E6: the line number stays where a branch run starts and is empty on the elements after it', () => {
  const before = cii([element(10, 20, '/A'), element(20, 30, '/A'), element(30, 40, '/A'),
    element(100, 110, '/B'), element(110, 120, '/B'), element(40, 50, '/A'), element(50, 60, '/A')]);
  const after = writeCiiLineNumbersSameAsPrevious(before);
  assert.equal(after.ok, true);
  assert.deepEqual(names(after.text), ['/A', '', '', '/B', '', '/A', '']);
  assert.deepEqual({ elements: after.elements, written: after.written, emptied: after.emptied }, { elements: 7, written: 3, emptied: 4 });
  // Carried forward, every element names today's line number.
  assert.deepEqual(carried(names(after.text)), names(before));
  // Only row 11 of the emptied elements changes; it is the writer's own empty row.
  const a = before.split('\n'), b = after.text.split('\n');
  const changed = a.flatMap((line, i) => (line === b[i] ? [] : [i]));
  assert.equal(changed.length, 4);
  for (const i of changed) assert.equal(b[i], EMPTY_LINE_NUMBER_ROW);
  assert.equal(a.length, b.length);
});

test('E6: a break in the chain starts a new run: the line number is written again, even for the same branch', () => {
  const after = writeCiiLineNumbersSameAsPrevious(cii([element(10, 20, '/A'), element(20, 30, '/A'), element(35, 45, '/A'), element(45, 55, '/A')]));
  assert.deepEqual(names(after.text), ['/A', '', '/A', '']);
});

test('E6: the first element is always written; an element the writer left empty carries nothing over it', () => {
  const after = writeCiiLineNumbersSameAsPrevious(cii([element(10, 20, '/A'), element(20, 30, ''), element(30, 40, '/A'), element(40, 50, '/A')]));
  // Element 3 follows an unnamed one: it names /A again, so a reader never takes /A across the unnamed element by mistake.
  assert.deepEqual(names(after.text), ['/A', '', '/A', '']);
  assert.equal(after.written, 2);
  assert.equal(after.emptied, 1);
});

test('E6: CRLF files keep their line ends; running the pass twice changes nothing more', () => {
  const before = cii([element(10, 20, '/A'), element(20, 30, '/A'), element(30, 40, '/A')], 0, '\r\n');
  const once = writeCiiLineNumbersSameAsPrevious(before);
  assert.equal(once.text.split('\r\n').length, before.split('\r\n').length);
  assert.ok(!/[^\r]\n/.test(once.text), 'every line ends with CRLF');
  assert.deepEqual(names(once.text), ['/A', '', '']);
  assert.equal(writeCiiLineNumbersSameAsPrevious(once.text).text, once.text);
});

test('E6: a file without a whole ELEMENTS section is left as it is', () => {
  assert.deepEqual(writeCiiLineNumbersSameAsPrevious('#$ VERSION\n').ok, false);
  const broken = cii([element(10, 20, '/A')]).replace('             -1           -1\n', '');
  const out = writeCiiLineNumbersSameAsPrevious(broken);
  assert.equal(out.ok, false);
  assert.equal(out.text, broken);
  assert.match(out.error, /not a multiple of 15/);
});

test('E6: the rigid inventory reads an empty line number as the previous element\'s branch', () => {
  const full = cii([element(10, 20, '/A', 1), element(20, 30, '/A'), element(100, 110, '/B'), element(110, 120, '/B', 2)], 2);
  const once = writeCiiLineNumbersSameAsPrevious(full).text;
  assert.notEqual(once, full);
  const a = parseFinalCiiRigidInventory(full), b = parseFinalCiiRigidInventory(once);
  // RIGID 2 sits on the second /B element, whose line number is now empty: it still names /B.
  assert.deepEqual(b.rows.map((r) => r.linkedElements.map((e) => e.branchName)), [['/A'], ['/B']]);
  assert.deepEqual(b, a);
});

test('E6: the switch is off unless turned on in this browser, and sets the engine option only when on', () => {
  const store = (value) => ({ getItem: (k) => (k === CII_LINE_NUMBER_STORAGE_KEY ? value : null) });
  assert.equal(ciiLineNumberOncePerBranchOn(undefined), false);
  assert.equal(ciiLineNumberOncePerBranchOn(null), false);
  assert.equal(ciiLineNumberOncePerBranchOn(store(null)), false);
  assert.equal(ciiLineNumberOncePerBranchOn(store('on')), true);
  assert.equal(ciiLineNumberOncePerBranchOn({ getItem() { throw new Error('blocked'); } }), false);
  assert.deepEqual(withCiiLineNumberOption({ outputMode: 'both' }, store('on')), { outputMode: 'both', ciiLineNumbers: CII_LINE_NUMBER_OPTION });
  assert.deepEqual(withCiiLineNumberOption({ outputMode: 'both', ciiLineNumbers: CII_LINE_NUMBER_OPTION }, store(null)), { outputMode: 'both' });
});

test('E6: the restraint audit\'s CII reader reads an empty line number as the previous element\'s branch', async () => {
  const { parseCiiEngineeringFields } = await import('../tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-propagation-proof.mjs');
  const full = cii([element(10, 20, '/A', 1), element(20, 30, '/A'), element(100, 110, '/B'), element(110, 120, '/B', 2)], 2);
  const once = writeCiiLineNumbersSameAsPrevious(full).text;
  const a = parseCiiEngineeringFields(full), b = parseCiiEngineeringFields(once);
  assert.deepEqual(b.elements.map((e) => e.branch), ['/A', '/A', '/B', '/B']);
  assert.deepEqual(b, a);
  // An empty line number on the very first element names nothing to carry: refused as before.
  const lines = full.split('\n'), first = lines.indexOf('#$ ELEMENTS') + 11;
  lines[first] = EMPTY_LINE_NUMBER_ROW;
  assert.throws(() => parseCiiEngineeringFields(lines.join('\n')), /CII_ELEMENT_BRANCH_MISSING/);
});
