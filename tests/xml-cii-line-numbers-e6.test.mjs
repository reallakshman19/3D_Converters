// E6 (Owner 1 Dec 2026): "CII line number once per branch". The CII files downloaded for CAESAR II name each element's line
// number only where a branch run starts and leave it empty after ("same as previous", as CAESAR II's own exports do);
// every other row is unchanged. PR 450 review round 1 (Owner "Yes, repair with B"): the app's own CII (result.ciiText)
// keeps the line number on every element, so its checks, fingerprints, replays and preview read it as before.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { ciiDownloadText, CII_LINE_NUMBERS_ONCE_PER_BRANCH, ciiLineNumberText, EMPTY_LINE_NUMBER_ROW, writeCiiLineNumbersSameAsPrevious } from '../v045/converters/xml-cii-2019-standalone/cii-line-numbers.js';
import { appendCiiLineNumberSwitch, CII_LINE_NUMBER_BLOCKED_NOTE, CII_LINE_NUMBER_OPTION, CII_LINE_NUMBER_STORAGE_KEY, ciiLineNumberOncePerBranchOn, saveCiiLineNumberSwitch, withCiiLineNumberOption } from '../v045/tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-line-number-switch.js';
import { parseFinalCiiRigidInventory } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-final-rigid-inventory.js';
import { parseCiiEngineeringFields } from '../tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-propagation-proof.mjs';
import { modeABatchArtifactValue } from '../v045/tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-mode-a-panel-core.js';
import { collectModeASuccessfulCiiFiles } from '../tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-mode-a-cii-zip.js';
import { downloadArtifact } from '../v045/tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-events.js';

// The writer's row 11 (xml_to_cii2019.py _element_line_number_field): 7 spaces, a 5-wide length, a space, the name.
const lineRow = (name) => (name ? `${' '.repeat(7)}${String(name.length).padStart(5)} ${name}`.padEnd(EMPTY_LINE_NUMBER_ROW.length) : EMPTY_LINE_NUMBER_ROW);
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
const names = (text) => { const l = text.split(/\r?\n/), s = l.findIndex((x) => /^#\$\s*ELEMENTS/.test(x)); const out = [];
  for (let i = s + 1; i + 10 < l.length && !l[i].startsWith('#$') && l[i].trim(); i += 15) out.push(ciiLineNumberText(l[i + 10])); return out; };
const carried = (list) => { let last = ''; return list.map((n) => (last = n || last)); };
const twoBranches = () => cii([element(10, 20, '/A', 1), element(20, 30, '/A'), element(100, 110, '/B'), element(110, 120, '/B', 2)], 2);
const onResult = (ciiText) => ({ ok: true, ciiText, ciiName: 'm.cii', ciiLineNumbers: CII_LINE_NUMBERS_ONCE_PER_BRANCH });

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

test('E6: header spellings, ELEMENTS as the last section, blank lines before END, E-notation and run-together nodes', () => {
  const body = (r0a, r0b) => [...element(10, 20, '/A').map((l, i) => (i ? l : r0a)), ...element(20, 30, '/A').map((l, i) => (i ? l : r0b))];
  const plain = body(element(10, 20, '/A')[0], element(20, 30, '/A')[0]);
  for (const header of ['#$ ELEMENTS   ', '#$ELEMENTS', '#$\tELEMENTS']) {
    const out = writeCiiLineNumbersSameAsPrevious(['#$ CONTROL', header, ...plain].join('\n'));
    assert.equal(out.ok, true, header);
    assert.deepEqual(names(out.text), ['/A', ''], header);
  }
  const blanks = writeCiiLineNumbersSameAsPrevious(['#$ ELEMENTS', ...plain, '', '', '#$ END'].join('\r\n'));
  assert.deepEqual([blanks.ok, names(blanks.text)], [true, ['/A', '']]);
  const eNotation = writeCiiLineNumbersSameAsPrevious(['#$ ELEMENTS', ...body('  1.00000E+01  2.00000E+01', '  20.0000  30.0000')].join('\n'));
  assert.deepEqual(names(eNotation.text), ['/A', '']);
  // Node numbers over 6 digits run the FROM and TO fields together: no chain is read, so the name is kept (the safe side).
  const merged = writeCiiLineNumbersSameAsPrevious(['#$ ELEMENTS', ...body('1000000.0000002000000.000000', '2000000.0000003000000.000000')].join('\n'));
  assert.deepEqual(names(merged.text), ['/A', '/A']);
});

test('E6: the download text is the result\'s own CII unless its Run had the switch on', () => {
  const full = twoBranches();
  // Off (no flag, an InputXML run, or a failed run): the same value as today, even when there is no CII.
  for (const result of [{ ciiText: full }, { ciiText: full, ciiLineNumbers: 'something-else' }, {}, null, undefined, { ciiText: '' }])
    assert.equal(ciiDownloadText(result), result?.ciiText);
  const on = onResult(full);
  const text = ciiDownloadText(on);
  assert.deepEqual(names(text), ['/A', '', '/B', '']);
  assert.equal(text, writeCiiLineNumbersSameAsPrevious(full).text);
  assert.equal(on.ciiText, full, 'the result keeps its full CII');
  // A CII the pass cannot read is given in full, as today.
  const broken = full.replace('             -1           -1\n', '');
  assert.equal(ciiDownloadText(onResult(broken)), broken);
});

test('E6: Download CII gives CAESAR II the CII with the switch applied; off gives today\'s file byte for byte', async () => {
  const saved = { document: globalThis.document, create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  const got = [];
  globalThis.document = { createElement: () => ({ click() { got.at(-1).name = this.download; } }) };
  URL.createObjectURL = (blob) => { got.push({ blob }); return 'blob:e6'; };
  URL.revokeObjectURL = () => {};
  try {
    const full = twoBranches();
    for (const result of [{ ok: true, ciiText: full, ciiName: 'm.cii' }, onResult(full)])
      downloadArtifact({ result, outputRunReadinessReport: { manifest: {} } }, 'cii');
    const [off, on] = await Promise.all(got.map((x) => x.blob.text()));
    assert.equal(off, full);
    assert.equal(on, writeCiiLineNumbersSameAsPrevious(full).text);
    assert.deepEqual(got.map((x) => x.name), ['m.cii', 'm.cii']);
  } finally {
    if (saved.document === undefined) delete globalThis.document; else globalThis.document = saved.document;
    URL.createObjectURL = saved.create;
    URL.revokeObjectURL = saved.revoke;
  }
});

test('E6: Mode A downloads (one row, and the ZIP of all CII files) apply the switch per Run', () => {
  const full = twoBranches();
  const batch = { sources: [
    { sourceId: 's1', alias: 'one', fileName: 'one.xml', status: 'SUCCEEDED', result: onResult(full) },
    { sourceId: 's2', alias: 'two', fileName: 'two.xml', status: 'SUCCEEDED', result: { ok: true, ciiText: full, ciiName: 'two.cii' } }] };
  const short = writeCiiLineNumbersSameAsPrevious(full).text;
  assert.equal(modeABatchArtifactValue(batch, 's1', 'cii').text, short);
  assert.equal(modeABatchArtifactValue(batch, 's2', 'cii').text, full);
  assert.deepEqual(collectModeASuccessfulCiiFiles(batch).map((x) => x.content), [short, full]);
  assert.equal(batch.sources[0].result.ciiText, full, 'the Run keeps its full CII');
});

test('E6: the app\'s own CII readers are as on main: an unnamed branch still reads as unnamed (review N1)', () => {
  // The switch never reaches the app's own CII; these pin main's readings on a CII whose writer left a line number empty.
  const named = twoBranches();
  assert.deepEqual(parseCiiEngineeringFields(named).elements.map((e) => e.branch), ['/A', '/A', '/B', '/B']);
  assert.deepEqual(parseFinalCiiRigidInventory(named).rows.map((r) => r.linkedElements.map((e) => e.branchName)), [['/A'], ['/B']]);
  const unnamed = cii([element(10, 20, '/A'), element(20, 30, '/A'), element(500, 510, '', 1)], 1);
  assert.deepEqual(parseFinalCiiRigidInventory(unnamed).rows[0].linkedElements.map((e) => e.branchName), ['']);
  assert.deepEqual(parseCiiEngineeringFields(unnamed).elements.map((e) => e.branch), ['/A', '/A', ' ']);
  assert.deepEqual(parseCiiEngineeringFields(cii([element(500, 510, ''), element(10, 20, '/A')])).elements.map((e) => e.branch), [' ', '/A']);
});

test('E6: the engine only records the switch on an XML Run; the service keeps it with the Run and the sidecar names the downloaded CII', () => {
  // The engine needs Pyodide (the 7-model browser run checks it end to end); here its wiring is read from the source.
  const engine = fs.readFileSync(new URL('../v045/converters/xml-cii-2019-standalone/engine.js', import.meta.url), 'utf8');
  assert.match(engine, /if \(sourceKind === 'xml' && normalizedJob\.options\?\.ciiLineNumbers === CII_LINE_NUMBERS_ONCE_PER_BRANCH\) \{/);
  assert.match(engine, /ciiLineNumbers = CII_LINE_NUMBERS_ONCE_PER_BRANCH;/);
  assert.match(engine, /\.\.\.\(ciiLineNumbers \? \{ ciiLineNumbers \} : \{\}\),/);
  assert.doesNotMatch(engine, /ciiText = lined\./, 'the engine never rewrites its CII');
  const service = fs.readFileSync(new URL('../v045/tabs/xml-cii-2019-standalone/xml-cii-workflow-service.js', import.meta.url), 'utf8');
  assert.match(service, /options: withCiiLineNumberOption\(factedJob\.options\) \};/);
  assert.match(service, /cii: \{ name: ciiName, sha256: await ciiSha256\(ciiDownloadText\(result\)\) \}/);
  assert.equal((service.match(/ciiSha256\(result\.ciiText\)/g) || []).length, 0);
});

test('E6: the workflow result keeps the Run\'s switch for the downloads (and nothing else under that name)', async () => {
  const { normalizeWorkflowResult } = await import('../v045/tabs/xml-cii-2019-standalone/xml-cii-workflow-types.js');
  const full = twoBranches();
  const kept = normalizeWorkflowResult({ ok: true, ciiText: full, ciiName: 'm.cii', ciiLineNumbers: CII_LINE_NUMBERS_ONCE_PER_BRANCH });
  assert.equal(kept.ciiLineNumbers, CII_LINE_NUMBERS_ONCE_PER_BRANCH);
  assert.equal(kept.ciiText, full);
  assert.equal(ciiDownloadText(kept), writeCiiLineNumbersSameAsPrevious(full).text);
  for (const value of [undefined, null, 'on', true]) assert.equal('ciiLineNumbers' in normalizeWorkflowResult({ ok: true, ciiText: full, ciiLineNumbers: value }), false);
});

test('E6: the switch is off unless turned on in this browser, and sets the engine option only when on', () => {
  const store = (value) => ({ getItem: (k) => (k === CII_LINE_NUMBER_STORAGE_KEY ? value : null) });
  assert.equal(CII_LINE_NUMBER_OPTION, CII_LINE_NUMBERS_ONCE_PER_BRANCH);
  assert.equal(ciiLineNumberOncePerBranchOn(undefined), false);
  assert.equal(ciiLineNumberOncePerBranchOn(null), false);
  assert.equal(ciiLineNumberOncePerBranchOn(store(null)), false);
  assert.equal(ciiLineNumberOncePerBranchOn(store('on')), true);
  assert.equal(ciiLineNumberOncePerBranchOn({ getItem() { throw new Error('blocked'); } }), false);
  assert.deepEqual(withCiiLineNumberOption({ outputMode: 'both' }, store('on')), { outputMode: 'both', ciiLineNumbers: CII_LINE_NUMBER_OPTION });
  assert.deepEqual(withCiiLineNumberOption({ outputMode: 'both', ciiLineNumbers: CII_LINE_NUMBER_OPTION }, store(null)), { outputMode: 'both' });
});

/** A small stand-in for the page (the switch uses label, input and span elements). */
function fakePage() {
  const make = (tag) => {
    const el = { tag, dataset: {}, style: {}, children: [], listeners: {}, textContent: '', checked: false,
      append(...xs) { for (const x of xs) el.children.push(typeof x === 'string' ? { textContent: x } : x); },
      appendChild(x) { el.children.push(x); return x; },
      addEventListener(type, fn) { el.listeners[type] = fn; },
      querySelector(sel) { return sel === '[data-cii-line-number-switch]' ? el.children.find((c) => c.dataset?.ciiLineNumberSwitch) || null : null; } };
    return el;
  };
  return { document: { createElement: make, createTextNode: (t) => ({ textContent: t }) }, actions: make('div') };
}

test('E6: the switch is added once, and tells you when the browser cannot keep it on (review N3)', () => {
  const saved = globalThis.document;
  const page = fakePage();
  globalThis.document = page.document;
  try {
    const memory = new Map();
    const store = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k) };
    const label = appendCiiLineNumberSwitch(page.actions, store);
    assert.equal(appendCiiLineNumberSwitch(page.actions, store), null, 'not added twice');
    assert.equal(page.actions.children.length, 1);
    const [box, , note] = label.children;
    assert.equal(box.checked, false, 'off by default');
    box.checked = true; box.listeners.change();
    assert.deepEqual([box.checked, memory.get(CII_LINE_NUMBER_STORAGE_KEY), note.textContent], [true, 'on', '']);
    box.checked = false; box.listeners.change();
    assert.deepEqual([box.checked, memory.has(CII_LINE_NUMBER_STORAGE_KEY), note.textContent], [false, false, '']);
    // Blocked storage: the box goes back to off (what the Run will use) and says why.
    const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
    const page2 = fakePage();
    const [box2, , note2] = appendCiiLineNumberSwitch(page2.actions, blocked).children;
    box2.checked = true; box2.listeners.change();
    assert.deepEqual([box2.checked, note2.textContent], [false, CII_LINE_NUMBER_BLOCKED_NOTE]);
    assert.equal(saveCiiLineNumberSwitch(true, blocked), false);
    assert.equal(saveCiiLineNumberSwitch(false, blocked), true, 'off needs no storage');
  } finally {
    if (saved === undefined) delete globalThis.document; else globalThis.document = saved;
  }
});

// E6 follow-up (PR 450 re-review notes, Owner "Yes, do the batch", 2 Dec 2026).
test('E6: step 10 shows the switch under "Engine reads UXML", and its tooltip says what it leaves alone', () => {
  // The app's step 10 is the v045 binder, reached through the v055 seam.
  const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const seam = read('../tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-v055-seam.js');
  assert.match(seam, /import \{ bindAdaptedWorkflowEvents as bindV045Events \} from '\.\.\/\.\.\/\.\.\/v045\/tabs\/xml-cii-2019-standalone\/ui-adapted\/xml-cii-adapted-events-mode-a-consolidated-review-v2\.js/);
  // ...and calls it (PR 451 review: the import alone was checked), from the step 10 shell.
  assert.match(seam, /export function bindV045WorkflowEvents\(container, viewRef, render\) \{\s*const result = bindV045Events\(container, viewRef, render\);/);
  const shell = read('../tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-workflow-shell-mode-a-easy-bulk-v6.js');
  assert.match(shell, /if \(v045Phase\) \{[^}]*bindV045WorkflowEvents\(container, v045Ref, render\);\s*\} else \{/);
  const binder = read('../v045/tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-events-mode-a-consolidated-review-v2.js');
  assert.match(binder, /^import \{ appendCiiLineNumberSwitch \} from '\.\/xml-cii-line-number-switch\.js';/m);
  assert.match(binder, /appendUxmlRouteSwitch\(actions\);\s*appendEngineUxmlSwitch\(actions\);\s*appendCiiLineNumberSwitch\(actions\);/);
  assert.equal((binder.match(/appendCiiLineNumberSwitch\(/g) || []).length, 1, 'added in one place');
  const saved = globalThis.document;
  const page = fakePage();
  globalThis.document = page.document;
  try {
    const label = appendCiiLineNumberSwitch(page.actions, null);
    assert.equal(label.children[1].textContent, 'CII line number once per branch');
    assert.match(label.title, /^Off \(default\)/);
    assert.match(label.title, /CII files of the weight tools \(the property editor's revised CII, the source weight review's original and re-extracted CII\)/);
    assert.match(label.title, /A change applies from the next Run\.$/);
  } finally {
    if (saved === undefined) delete globalThis.document; else globalThis.document = saved;
  }
});

test('E6: the engine records the switch only when the pass could read the CII; otherwise the Run has no flag', () => {
  const engine = fs.readFileSync(new URL('../v045/converters/xml-cii-2019-standalone/engine.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const block = engine.match(/if \(sourceKind === 'xml' && normalizedJob\.options\?\.ciiLineNumbers === CII_LINE_NUMBERS_ONCE_PER_BRANCH\) \{([\s\S]*?)\n {6}\}\n/);
  assert.ok(block, 'the E6 block');
  assert.match(block[1], /const lined = writeCiiLineNumbersSameAsPrevious\(ciiText\);\s*if \(lined\.ok\) \{\s*ciiLineNumbers = CII_LINE_NUMBERS_ONCE_PER_BRANCH;/);
  assert.match(block[1], /\} else stdout\.push\(`CII line numbers: on every element as before \(\$\{lined\.error\}\)\.`\);$/);
  assert.equal((engine.match(/(?<!let )\bciiLineNumbers = /g) || []).length, 1, 'set in one place only');
  assert.match(engine, /let ciiLineNumbers = null;/);
  // What that branch sees: a CII the pass cannot read gives ok false, so no flag and the downloads stay full.
  const broken = twoBranches().replace('             -1           -1\n', '');
  assert.equal(writeCiiLineNumbersSameAsPrevious(broken).ok, false);
  assert.equal(writeCiiLineNumbersSameAsPrevious(twoBranches()).ok, true);
});

test('E6: a line-number row is read only in the writer\'s layout (7 spaces, 5-wide length, one space, the name)', () => {
  const row = (lead, size, gap, name) => `${lead}${size}${gap}${name}`.padEnd(EMPTY_LINE_NUMBER_ROW.length);
  assert.equal(ciiLineNumberText(row('       ', '    2', ' ', '/A')), '/A');
  assert.equal(ciiLineNumberText(row('       ', '    2', ' ', '/A') + '\r'), '/A');
  assert.equal(ciiLineNumberText(EMPTY_LINE_NUMBER_ROW), '');
  // Not the writer's layout: read as no line number, so the pass never empties it.
  for (const bad of [row('       ', '    2', 'X', '/A'), row('       ', '    2', '', '/A'), row('      x', '    2', ' ', '/A'),
    row('       ', '   -2', ' ', '/A'), row('       ', '    0', ' ', '/A'), row('       ', '  2.0', ' ', '/A'), '       ', '', null, undefined])
    assert.equal(ciiLineNumberText(bad), '', JSON.stringify(bad));
  // The length counts the name exactly, spaces inside included.
  assert.equal(ciiLineNumberText(row('       ', '    6', ' ', '/A B C')), '/A B C');
  assert.equal(ciiLineNumberText(row('       ', '    2', ' ', '/A B C')), '/A');
  // In a file: an element whose row has no space after the length keeps its row; the next same-branch element is not emptied.
  const odd = (from, to) => element(from, to, '/A').map((l, i) => (i === 10 ? row('       ', '    2', 'X', '/A') : l));
  const out = writeCiiLineNumbersSameAsPrevious(cii([element(10, 20, '/A'), odd(20, 30), element(30, 40, '/A')]));
  assert.deepEqual(out.text.split('\n').filter((l, i, all) => i > all.indexOf('#$ ELEMENTS') && (i - all.indexOf('#$ ELEMENTS') - 1) % 15 === 10).map(ciiLineNumberText), ['/A', '', '/A']);
  assert.equal(out.emptied, 0);
});
