// Step 10 has two "download-cii" controls: the Download CII row of Output Artifacts and the CII Preview's "Download .cii".
// The v045 binder bound only the first, so "Download .cii" did nothing (Owner "Yes, fix it", 2 Dec 2026). Both must download
// the same file through downloadArtifact (the CII with "CII line number once per branch" applied when the Run had it on).
import assert from 'node:assert/strict';
import test from 'node:test';
import { bindActionEvents } from '../v045/tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-events.js';
import { CII_LINE_NUMBERS_ONCE_PER_BRANCH, ciiDownloadText, EMPTY_LINE_NUMBER_ROW } from '../v045/converters/xml-cii-2019-standalone/cii-line-numbers.js';

/** A step 10 container: one control per [action, label]; querySelector gives the first match, as a browser does. */
function fakeContainer(controls) {
  const made = controls.map(([action, label]) => ({ dataset: { action }, label, listeners: [],
    addEventListener(type, fn) { if (type === 'click') this.listeners.push(fn); },
    click() { this.listeners.forEach((fn) => fn({ preventDefault() {}, target: this })); } }));
  const matching = (sel) => { const m = /^\[data-action="([^"]+)"\]$/.exec(sel); return m ? made.filter((c) => c.dataset.action === m[1]) : []; };
  return { controls: made, querySelector: (sel) => matching(sel)[0] || null, querySelectorAll: (sel) => matching(sel),
    addEventListener() {} };
}

/** Runs fn with the browser download calls recorded: [file name, text]. */
async function recordDownloads(fn) {
  const saved = { document: globalThis.document, create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  const blobs = []; const files = [];
  globalThis.document = { createElement: (tag) => ({ tag, click() { files.push(this.download); } }) };
  URL.createObjectURL = (blob) => { blobs.push(blob); return 'blob:test'; };
  URL.revokeObjectURL = () => {};
  try { fn(); } finally {
    if (saved.document === undefined) delete globalThis.document; else globalThis.document = saved.document;
    URL.createObjectURL = saved.create; URL.revokeObjectURL = saved.revoke;
  }
  return Promise.all(blobs.map(async (b, i) => [files[i], await b.text()]));
}

// A CII shaped as step 10 writes it (built as in xml-cii-line-numbers-e6.test.mjs): three elements on line "/A", so
// "once per branch" leaves the line number on the first only.
const f = (v) => v.toFixed(6).padStart(13);
const lineRow = (name) => `${' '.repeat(7)}${String(name.length).padStart(5)} ${name}`.padEnd(EMPTY_LINE_NUMBER_ROW.length);
const element = (from, to, name) => [
  [from, to, 100, 0, 0, 219.1].map(f).join(''), ...Array.from({ length: 8 }, () => [0, 0, 0, 0, 0, 0].map(f).join('')),
  EMPTY_LINE_NUMBER_ROW, lineRow(name), '             -1           -1',
  ...Array.from({ length: 2 }, () => [0, 0, 0, 0, 0, 0].map((v) => String(v).padStart(13)).join('')),
  [0, 0, 0].map((v) => String(v).padStart(13)).join('')];
const zeros = () => [0, 0, 0, 0, 0, 0].map((v) => String(v).padStart(13)).join('');
const ciiText = ['#$ VERSION', '    5.00000      11.0000        1256', '#$ CONTROL', [3, 0, 0, 0, 0, 0].map((v) => String(v).padStart(13)).join(''),
  zeros(), zeros(), zeros(), '#$ ELEMENTS', ...[element(10, 20, '/A'), element(20, 30, '/A'), element(30, 40, '/A')].flat(), '#$ END', ''].join('\n');

test('step 10: the CII preview "Download .cii" downloads the same CII as the Download CII row', async () => {
  for (const ciiLineNumbers of [undefined, CII_LINE_NUMBERS_ONCE_PER_BRANCH]) {
    const result = { ciiName: 'model.cii', ciiText, ...(ciiLineNumbers ? { ciiLineNumbers } : {}) };
    const container = fakeContainer([['download-cii', 'Download CII'], ['download-manifest', 'Download Run Manifest JSON'], ['download-cii', 'Download .cii']]);
    bindActionEvents(container, { current: { result, outputRunReadinessReport: { manifest: {} } } }, () => {});
    const [row, , preview] = container.controls;
    assert.equal(row.listeners.length, 1, 'Download CII bound once');
    assert.equal(preview.listeners.length, 1, 'Download .cii bound once');
    const fromRow = await recordDownloads(() => row.click());
    const fromPreview = await recordDownloads(() => preview.click());
    assert.deepEqual(fromPreview, fromRow);
    assert.deepEqual(fromRow, [['model.cii', ciiDownloadText(result)]]);
    if (ciiLineNumbers) assert.notEqual(fromRow[0][1], ciiText, 'the switch shortens the download');
  }
});

test('step 10: every Enriched, CII, Diagnostics and Run Manifest download control is bound', () => {
  const kinds = ['enriched', 'cii', 'diagnostics', 'manifest'];
  const container = fakeContainer(kinds.flatMap((k) => [[`download-${k}`, 'first'], [`download-${k}`, 'second']]));
  bindActionEvents(container, { current: { result: {} } }, () => {});
  assert.deepEqual(container.controls.map((c) => c.listeners.length), kinds.flatMap(() => [1, 1]));
});
