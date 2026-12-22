// R9.3: Young's modulus lookup. Built-in public tables first, plus one optional table the user imports
// (for example their own copy of ASME B31.3 Table C-6). No value is extrapolated.
import { BUILT_IN_MODULUS_MATERIALS } from './elastic-modulus-data.js';

const IMPORT_PREFIX = 'IMPORT|';
let importedTable = null;

// `table` is the result of parseModulusTable(), or null to go back to the built-in tables only.
export function setImportedModulusTable(table) {
  importedTable = table?.ok ? table : null;
  return importedTable;
}

export function listModulusGroups() {
  const option = (m, key) => ({ id: key, label: m.label, minC: m.minC, maxC: m.maxC });
  const groups = [{ id: 'BUILT_IN', label: 'Built in: NIST and ORNL reports', options: BUILT_IN_MODULUS_MATERIALS.map((m) => option(m, m.key)) }];
  if (importedTable) groups.push({ id: 'IMPORT', label: `Imported: ${importedTable.source}`, options: importedTable.materials.map((m) => option(m, IMPORT_PREFIX + m.label)) });
  return groups;
}

function findMaterial(key) {
  if (!String(key).startsWith(IMPORT_PREFIX)) return BUILT_IN_MODULUS_MATERIALS.find((m) => m.key === key) ?? null;
  const found = importedTable?.materials.find((m) => IMPORT_PREFIX + m.label === key);
  return found ? { ...found, imported: true, source: `${importedTable.source}, imported from ${importedTable.fileName}` } : null;
}

function fromFit(fit, temperatureC) {
  const rise = temperatureC - fit.referenceC;
  return fit.e0GPa * Math.exp(-0.5 * (rise / fit.e3) ** fit.e1 - 0.5 * (rise / fit.e4) ** fit.e2);
}

function fromRows(rows, temperatureC) {
  const upper = Math.max(1, rows.findIndex(([t]) => t >= temperatureC));
  const [[t0, e0], [t1, e1]] = [rows[upper - 1], rows[upper]];
  return e0 + (e1 - e0) * (temperatureC - t0) / (t1 - t0);
}

export function lookupElasticModulus(key, temperatureC) {
  const material = findMaterial(key);
  if (!material) return { ok: false, message: key ? 'That material is not in the loaded modulus tables. Pick it again.' : 'Pick a material for the elastic modulus.' };
  const text = String(temperatureC ?? '').trim();
  const t = Number(text);
  if (!text || !Number.isFinite(t)) return { ok: false, message: 'Enter the metal temperature in °C for the elastic modulus.' };
  // The 1e-9 only absorbs unit-conversion noise in an imported °F table.
  if (t < material.minC - 1e-9 || t > material.maxC + 1e-9) {
    return { ok: false, message: `${material.label}: the table covers ${formatC(material.minC)} to ${formatC(material.maxC)} °C, so ${t} °C is not filled. Type the modulus instead.` };
  }
  return { ok: true, label: material.label, imported: Boolean(material.imported), source: material.source, temperatureC: t, modulusGPa: material.fit ? fromFit(material.fit, t) : fromRows(material.rows, t) };
}

export const formatC = (value) => String(Number(value.toFixed(1)));
