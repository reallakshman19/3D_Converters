import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { importWithRetry, isLoadFailure, LOAD_RETRY_DELAYS_MS } from '../core/load-retry.js';

const missing = () => new TypeError('Failed to fetch dynamically imported module: https://site/a.js');
/** A load that fails `times` times; `waits` records the pauses instead of sitting them out. */
function flaky(times, error = missing) {
  const seen = { calls: 0, waits: [] };
  const load = async () => { seen.calls += 1; if (seen.calls <= times) throw error(); return 'module'; };
  return { seen, load, options: { wait: async (ms) => { seen.waits.push(ms); } } };
}

test('a file that arrives at once is loaded once, without a pause', async () => {
  const { seen, load, options } = flaky(0);
  assert.equal(await importWithRetry(load, options), 'module');
  assert.deepEqual(seen, { calls: 1, waits: [] });
});

test('a missing file is asked for again until it arrives', async () => {
  const { seen, load, options } = flaky(2);
  assert.equal(await importWithRetry(load, options), 'module');
  assert.deepEqual(seen, { calls: 3, waits: LOAD_RETRY_DELAYS_MS.slice(0, 2) });
});

test('a file that never arrives ends with a message that says what to do and names the file', async () => {
  const { seen, load, options } = flaky(99);
  await assert.rejects(importWithRetry(load, options), /did not arrive after 4 tries\. Reload the page.*https:\/\/site\/a\.js/);
  assert.deepEqual(seen, { calls: 4, waits: [...LOAD_RETRY_DELAYS_MS] });
});

test('an error in the code itself is passed on at once, unchanged', async () => {
  const broken = new TypeError("Cannot read properties of undefined (reading 'x')");
  const { seen, load, options } = flaky(99, () => broken);
  await assert.rejects(importWithRetry(load, options), (error) => error === broken);
  assert.deepEqual(seen, { calls: 1, waits: [] });
});

test('the wording of Chrome, Firefox and Safari is recognised', () => {
  assert.ok(isLoadFailure(missing()));
  assert.ok(isLoadFailure(new TypeError('error loading dynamically imported module: https://site/a.js')));
  assert.ok(isLoadFailure(new TypeError('Importing a module script failed.')));
  assert.ok(!isLoadFailure(new SyntaxError("The requested module './b.js' does not provide an export named 'c'")));
  assert.ok(!isLoadFailure(null));
});

test('docs/ holds the same files', () => {
  const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  for (const path of ['index.html', 'main-rhbg-fitguard.js', 'core/load-retry.js', 'core/app.js', 'core/engineering-tabs-extension.js', 'tabs/model-converters-tab.js']) {
    assert.equal(read('docs/' + path), read(path), path);
  }
});
