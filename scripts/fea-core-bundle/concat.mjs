/**
 * Dependency-free ES-module concatenator for the fea-core bundle.
 *
 * fea-core is plain ES modules with no third-party dependencies and only
 * three static forms: `import { a, b as c } from './x.js';`,
 * `export { a } from './x.js';` and `export function|const|class NAME`.
 * Anything else (default exports, `export let`, dynamic import, import.meta,
 * bare or node: specifiers, multi-line import lists) is refused, so the
 * output is never a guess about module semantics.
 *
 * Each module becomes one strict function scope that returns its frozen
 * exports; modules are emitted in dependency order from the entry. The same
 * input bytes always give the same output bytes (no timestamps, no paths
 * outside the package, stable order).
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { posix, resolve } from 'node:path';

const IMPORT = /^import \{([^}]*)\} from '(\.{1,2}\/[^']+\.js)';\s*$/;
const REEXPORT = /^export \{([^}]*)\} from '(\.{1,2}\/[^']+\.js)';\s*$/;
const DECLARATION = /^export (function|const|class) ([A-Za-z_$][\w$]*)/;
const IDENT = /^[A-Za-z_$][\w$]*$/;

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
export const gitBlob = (bytes) => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');

function parseNames(list, where) {
  return list.split(',').map((s) => s.trim()).filter(Boolean).map((item) => {
    const parts = item.split(/\s+as\s+/);
    if (parts.length > 2 || !parts.every((p) => IDENT.test(p))) throw new Error(`${where}: unsupported name list item "${item}"`);
    return [parts[0], parts[1] ?? parts[0]];
  });
}

function refuseUnsupported(line, where) {
  if (/\bimport\s*\(|\bimport\.meta\b/.test(line)) throw new Error(`${where}: dynamic import or import.meta is not supported`);
  if (/^(import|export)\b/.test(line)) throw new Error(`${where}: unsupported module statement "${line.trim()}"`);
}

/** Parses one module's text into body lines, imports, exports and re-exports. */
export function parseModule(path, text) {
  const imports = [];
  const reexports = [];
  const exportsList = [];
  const body = text.split('\n').map((line, n) => {
    const where = `${path}:${n + 1}`;
    let m = IMPORT.exec(line);
    if (m) { imports.push({ from: m[2], names: parseNames(m[1], where) }); return ''; }
    m = REEXPORT.exec(line);
    if (m) { reexports.push({ from: m[2], names: parseNames(m[1], where) }); return ''; }
    m = DECLARATION.exec(line);
    if (m) { exportsList.push(m[2]); return line.slice('export '.length); }
    refuseUnsupported(line, where);
    return line;
  });
  return { path, body: body.join('\n'), imports, reexports, exports: exportsList };
}

function resolveSpecifier(fromPath, specifier) {
  const target = posix.normalize(posix.join(posix.dirname(fromPath), specifier));
  if (target.startsWith('..')) throw new Error(`${fromPath}: import ${specifier} leaves the package`);
  return target;
}

/** Reads the module graph from the entry; returns modules in dependency order. */
export function collectGraph(packageDir, entry) {
  const order = [];
  const state = new Map();
  const visit = (path, chain) => {
    if (state.get(path) === 'done') return;
    if (state.get(path) === 'active') throw new Error(`Circular import: ${[...chain, path].join(' -> ')}`);
    state.set(path, 'active');
    const bytes = readFileSync(resolve(packageDir, path));
    const parsed = parseModule(path, bytes.toString('utf8'));
    for (const dep of [...parsed.imports, ...parsed.reexports]) {
      dep.path = resolveSpecifier(path, dep.from);
      visit(dep.path, [...chain, path]);
    }
    state.set(path, 'done');
    order.push({ ...parsed, bytes: bytes.length, sha256: sha256(bytes), gitBlob: gitBlob(bytes) });
  };
  visit(entry, []);
  return order;
}

function emitModule(mod, ids) {
  const id = ids.get(mod.path);
  const binds = mod.imports.map((imp) => {
    const pairs = imp.names.map(([from, local]) => (from === local ? from : `${from}: ${local}`));
    return `const { ${pairs.join(', ')} } = ${ids.get(imp.path)};`;
  });
  const passed = mod.reexports.flatMap((r) => r.names.map(([from, as]) => `${as}: ${ids.get(r.path)}.${from}`));
  return [
    `// ---- module ${mod.path} (sha256 ${mod.sha256})`,
    `const ${id} = (function () {`,
    "'use strict';",
    ...binds,
    mod.body,
    `return Object.freeze({ ${[...mod.exports, ...passed].join(', ')} });`,
    '})();',
  ].join('\n');
}

/** Checks that every imported name is exported by its module. */
function checkBindings(modules) {
  const exported = new Map(modules.map((m) => [m.path, new Set([...m.exports, ...m.reexports.flatMap((r) => r.names.map(([, as]) => as))])]));
  for (const m of modules) {
    for (const dep of [...m.imports, ...m.reexports]) {
      for (const [from] of dep.names) {
        if (!exported.get(dep.path).has(from)) throw new Error(`${m.path}: ${dep.path} does not export ${from}`);
      }
    }
  }
}

/** Concatenates the graph; returns the shared body and the entry's export names. */
export function concatenate(modules) {
  checkBindings(modules);
  const ids = new Map(modules.map((m, i) => [m.path, `__feaCoreModule${i}`]));
  const entry = modules.at(-1);
  const entryExports = [...entry.exports, ...entry.reexports.flatMap((r) => r.names.map(([, as]) => as))];
  const body = modules.map((m) => emitModule(m, ids)).join('\n');
  return { body, entryId: ids.get(entry.path), entryExports };
}
