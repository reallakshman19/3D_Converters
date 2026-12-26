import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

// R10.15 review (Dec 26): a quote slip in tabs/vibration-aiv-qualification-tab.js made the module
// fail to parse, so the AIV page could not open, and no test imported that file. This walks every
// module the calculations console can load, the AIV and FIT workspaces it imports on demand included,
// and syntax-checks each one in tabs/ and in its docs/ copy.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENTRIES = ['tabs/engineering-workspace-tab.js', 'tabs/engineering-calculations-tab.js', 'tabs/vibration-aiv-qualification-tab.js', 'tabs/vibration-integrity-tab.js'];
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"]([^'"]+)['"]/gu;

function localImports(file) {
  const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
  return [...text.matchAll(SPECIFIER)].map((m) => m[1].split('?')[0])
    .filter((spec) => spec.startsWith('.'))
    .map((spec) => path.relative(ROOT, path.resolve(path.dirname(path.join(ROOT, file)), spec)))
    .filter((rel) => /\.m?js$/u.test(rel) && fs.existsSync(path.join(ROOT, rel)));
}

function consoleModules() {
  const seen = new Set();
  const queue = [...ENTRIES];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    queue.push(...localImports(file));
  }
  return [...seen].sort();
}

function syntaxError(file) {
  const run = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: fs.readFileSync(path.join(ROOT, file)), encoding: 'utf8' });
  return run.status === 0 ? null : (run.stderr.split('\n').find((line) => /Error/u.test(line)) || 'parse failed');
}

test('every module the calculations console can load parses, in tabs/ and in its docs/ copy', () => {
  const modules = consoleModules();
  assert.ok(modules.length > 100, `walked ${modules.length} modules`);
  assert.ok(modules.includes('tabs/vibration-aiv-qualification-tab.js'));
  const failures = [];
  for (const file of modules) {
    for (const copy of [file, path.join('docs', file)]) {
      if (!fs.existsSync(path.join(ROOT, copy))) continue;
      const error = syntaxError(copy);
      if (error) failures.push(`${copy}: ${error}`);
    }
  }
  assert.deepEqual(failures, []);
});
