#!/usr/bin/env node
// Compare two node --test TAP outputs (base branch, PR head) and list failures that are new in the head.
// Usage: node scripts/ci/compare-test-failures.mjs <base.tap> <head.tap> [--files-out <path>] [--summary <path>]
// Exit 1 when the head has failing tests that pass (or do not exist) on the base; 0 otherwise.
import fs from 'node:fs';

function failures(tapText) {
  const lines = tapText.split('\n');
  const found = new Map();
  for (let i = 0; i < lines.length; i += 1) {
    const match = /^\s*not ok \d+ - (.*)$/u.exec(lines[i]);
    if (!match) continue;
    const name = match[1].replace(/\s+#\s*(SKIP|TODO).*$/u, '').trim();
    let file = null;
    for (let j = i + 1; j < Math.min(lines.length, i + 12); j += 1) {
      const loc = /location: '([^']+?\.test\.mjs):\d+:\d+'/u.exec(lines[j]);
      if (loc) { file = loc[1].replace(/^.*?(tests\/)/u, '$1'); break; }
    }
    if (!found.has(name)) found.set(name, file);
  }
  return found;
}

function argValue(flag) {
  const index = process.argv.indexOf(flag);
  return index > 0 ? process.argv[index + 1] : null;
}

const [basePath, headPath] = process.argv.slice(2, 4);
if (!basePath || !headPath) {
  console.error('usage: compare-test-failures.mjs <base.tap> <head.tap> [--files-out path] [--summary path]');
  process.exit(2);
}
const base = failures(fs.readFileSync(basePath, 'utf8'));
const head = failures(fs.readFileSync(headPath, 'utf8'));
const added = [...head.entries()].filter(([name]) => !base.has(name));
const fixed = [...base.keys()].filter((name) => !head.has(name));

const report = [
  `Base failures: ${base.size}. Head failures: ${head.size}.`,
  `New in head: ${added.length}.`,
  ...added.map(([name, file]) => `  + ${name}${file ? ` (${file})` : ''}`),
  `Fixed in head: ${fixed.length}.`,
  ...fixed.map((name) => `  - ${name}`),
].join('\n');
console.log(report);

const filesOut = argValue('--files-out');
if (filesOut) fs.writeFileSync(filesOut, [...new Set(added.map(([, file]) => file).filter(Boolean))].join('\n'));
const summary = argValue('--summary');
if (summary) fs.appendFileSync(summary, `\n\`\`\`\n${report}\n\`\`\`\n`);
process.exit(added.length ? 1 : 0);
