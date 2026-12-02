// Step 10 has two "download-cii" controls: the Download CII row of Output Artifacts and the CII Preview's "Download .cii".
// The v045 binder bound only the first, so "Download .cii" did nothing (Owner "Yes, fix it", 2 Dec 2026). Both must download
// the same file through downloadArtifact (the CII with "CII line number once per branch" applied when the Run had it on).
import assert from 'node:assert/strict';
import test from 'node:test';
import { bindActionEvents } from '../v045/tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-events.js';
import { CII_LINE_NUMBERS_ONCE_PER_BRANCH, ciiDownloadText, EMPTY_LINE_NUMBER_ROW } from '../v045/converters/xml-cii-2019-standalone/cii-line-numbers.js';
import { sourceWeightOriginalCiiName } from '../v045/tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-source-weight-review.js';
import { installFakeDom } from './helpers/step10-dom.mjs';
import fs from 'node:fs';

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

// PR 452 review notes (Owner "Yes, do the batch", 2 Dec 2026): the same check on step 10 as the app draws it
// (renderStandaloneOutputRunPanel) and wires it (the v055 seam, then the whole v045 binder chain).
// Run with no phase and with the Run phase (activePhaseId 'run' goes through Mode A's shared ref, as in the app).
for (const activePhaseId of [undefined, 'run']) {
  test(`step 10 as the app draws and wires it (phase ${activePhaseId || 'none'}): each CII button gets one handler and downloads the current CII`, async () => {
    const dom = installFakeDom();
    const saved = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
    const files = [];
    URL.createObjectURL = (blob) => { files.push({ blob }); return 'blob:test'; };
    URL.revokeObjectURL = () => {};
    try {
      const { renderStandaloneOutputRunPanel } = await import('../v045/tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-output-run.js');
      const { bindV045WorkflowEvents } = await import('../tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-v055-seam.js');
      const result = { ok: true, ciiName: 'model.cii', ciiText, ciiLineNumbers: CII_LINE_NUMBERS_ONCE_PER_BRANCH,
        enrichedName: 'model.xml', enrichedText: '<model/>', diagnostics: {} };
      const phase = activePhaseId ? { activePhaseId } : {};
      const viewRef = { current: { ...phase, result } };
      const card = document.createElement('div');
      document.body.appendChild(card);
      renderStandaloneOutputRunPanel(card, viewRef, () => {});
      const ciiButtons = () => card.querySelectorAll('[data-action="download-cii"]');
      assert.deepEqual(ciiButtons().map((b) => [b.textContent, b.disabled]), [['Download CII', false], ['Download .cii', false]]);
      bindV045WorkflowEvents(card, viewRef, () => {});
      // Look the buttons up again after wiring: a binder may replace a control (as the chain does for Run).
      const buttons = ciiButtons();
      assert.deepEqual(buttons.map((b) => [b.textContent, (b.listeners.click || []).length]),
        [['Download CII', 1], ['Download .cii', 1]], 'one handler each, on the buttons in the page');
      const createElement = document.createElement;
      document.createElement = (tag) => { const node = createElement(tag); if (tag === 'a') node.click = function () { files.at(-1).name = this.download; }; return node; };
      const [row, preview] = buttons;
      row.click();
      preview.click();
      // A new Run result: the button downloads it, not the result it was wired with.
      viewRef.current = { ...phase, result: { ...result, ciiText: ciiText.replace('/A', '/B'), ciiLineNumbers: undefined } };
      preview.click();
      const got = await Promise.all(files.map(async (f) => [f.name, await f.blob.text()]));
      assert.deepEqual(got, [['model.cii', ciiDownloadText(result)], ['model.cii', ciiDownloadText(result)],
        ['model.cii', ciiText.replace('/A', '/B')]]);
      assert.notEqual(ciiDownloadText(result), ciiText, 'the downloads above are the shortened CII');
    } finally {
      URL.createObjectURL = saved.create; URL.revokeObjectURL = saved.revoke;
      dom.restore();
    }
  });
}

test('source weight review: "Original CII" has its own file name, never the step 10 CII name', () => {
  assert.equal(sourceWeightOriginalCiiName({ ciiName: 'GLRD-1000-PI-01_xml_to_cii2019_standalone.cii' }),
    'GLRD-1000-PI-01_xml_to_cii2019_standalone_original.cii');
  assert.equal(sourceWeightOriginalCiiName({ ciiName: 'A.CII' }), 'A_original.cii');
  assert.equal(sourceWeightOriginalCiiName({ ciiName: 'model' }), 'model_original.cii');
  assert.equal(sourceWeightOriginalCiiName({}), 'model_original.cii');
  assert.equal(sourceWeightOriginalCiiName(null), 'model_original.cii');
  const source = fs.readFileSync(new URL('../v045/tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-source-weight-review.js', import.meta.url), 'utf8');
  assert.match(source, /downloads\.originalCii\.addEventListener\('click',\(\)=>\{\s*if\(session&&current\(\)===result\)download\(sourceWeightOriginalCiiName\(result\),\s*session\.custody\.originalCii,/);
});
