// R9.3: reads a modulus table the user prepared as CSV, for example from their own copy of ASME B31.3 Table C-6.
// The file stays in the user's browser. Nothing from a paid standard is stored in this repository.
import { convertEngineeringUnit } from '../units.js';

export const MODULUS_CSV_TEMPLATE = [
  '# Elastic modulus table. Replace each <...>, add one row per material, leave a cell empty where the table has no value.',
  '# Put a name in double quotes if it contains a comma.',
  'source,<standard, edition and table>',
  'temperature unit,<C or F>',
  'modulus unit,<GPa, MPa, ksi, Msi or psi>',
  'material,<temperature 1>,<temperature 2>,<temperature 3>',
  '<material name>,<modulus 1>,<modulus 2>,<modulus 3>',
  '',
].join('\r\n');

const TO_GPA = Object.freeze({ gpa: ['GPa', 1], mpa: ['MPa', 1], psi: ['psi', 1], ksi: ['ksi', 1], msi: ['ksi', 1000] });
// Wider than any metal. It catches a table read in the wrong unit; it is not a design limit.
const PLAUSIBLE_GPA = Object.freeze([1, 1000]);
const fail = (message) => ({ ok: false, message });

function splitCsvLine(line) {
  const cells = [...line.matchAll(/(?:"((?:[^"]|"")*)"|([^,]*))(?:,|$)/g)].map((m) => (m[1] !== undefined ? m[1].replaceAll('""', '"') : m[2]).trim());
  while (cells.length && cells.at(-1) === '') cells.pop();
  return cells;
}

const toCelsius = (value, unit) => (unit === 'F' ? (value - 32) / 1.8 : value);
const isNumber = (cell) => cell !== '' && Number.isFinite(Number(cell));

function readHeader(lines) {
  const start = lines.findIndex((cells) => cells[0].toLowerCase() === 'material');
  if (start < 0) return fail('No "material" row with the temperatures was found.');
  const meta = Object.fromEntries(lines.slice(0, start).map(([key, ...rest]) => [key.toLowerCase(), rest.join(', ')]));
  const temperatureUnit = String(meta['temperature unit'] ?? '').replace('°', '').toUpperCase();
  const modulusUnit = TO_GPA[String(meta['modulus unit'] ?? '').toLowerCase()];
  if (!meta.source || meta.source.startsWith('<')) return fail('The "source" row is empty. Name the standard, edition and table.');
  if (!['C', 'F'].includes(temperatureUnit)) return fail('The "temperature unit" row must be C or F.');
  if (!modulusUnit) return fail('The "modulus unit" row must be GPa, MPa, ksi, Msi or psi.');
  const cells = lines[start].slice(1);
  if (cells.length < 2 || !cells.every(isNumber)) return fail('The "material" row needs at least two temperatures, all numbers.');
  const temperatures = cells.map((cell) => toCelsius(Number(cell), temperatureUnit));
  if (temperatures.some((t, i) => i > 0 && t <= temperatures[i - 1])) return fail('The temperatures must rise from left to right.');
  return { ok: true, source: meta.source, modulusUnit, temperatures, body: lines.slice(start + 1) };
}

function readMaterial([label, ...cells], { temperatures, modulusUnit: [unit, scale] }) {
  if (!label) return fail('A row has no material name.');
  if (cells.length > temperatures.length) return fail(`${label}: more values than temperatures. Quote a name that contains a comma.`);
  const filled = cells.map((cell, i) => [i, cell]).filter(([, cell]) => cell !== '');
  const bad = filled.find(([, cell]) => !isNumber(cell));
  if (bad) return fail(`${label}: "${bad[1]}" is not a number.`);
  if (filled.length < 2) return fail(`${label}: needs at least two values.`);
  if (filled.at(-1)[0] - filled[0][0] !== filled.length - 1) return fail(`${label}: empty cell between two values.`);
  const rows = filled.map(([i, cell]) => [temperatures[i], convertEngineeringUnit(Number(cell) * scale, 'modulus', unit, 'GPa')]);
  const odd = rows.find(([, e]) => e < PLAUSIBLE_GPA[0] || e > PLAUSIBLE_GPA[1]);
  if (odd) return fail(`${label}: a value reads as ${Number(odd[1].toPrecision(4))} GPa. Check the "modulus unit" row.`);
  return { ok: true, label, minC: rows[0][0], maxC: rows.at(-1)[0], rows };
}

// Returns { ok, source, fileName, materials } or { ok: false, message }. One bad row rejects the whole file.
export function parseModulusTable(text, fileName = 'the CSV file') {
  const lines = String(text ?? '').replace(/^\uFEFF/, '').split(/\r?\n/).filter((line) => line.trim() && !line.startsWith('#')).map(splitCsvLine).filter((cells) => cells.length);
  const header = readHeader(lines);
  if (!header.ok) return header;
  const materials = header.body.map((cells) => readMaterial(cells, header));
  const failed = materials.find((m) => !m.ok);
  if (failed) return failed;
  if (!materials.length) return fail('The file has no material rows.');
  const labels = materials.map((m) => m.label);
  const twice = labels.find((label, i) => labels.indexOf(label) !== i);
  if (twice) return fail(`${twice}: listed twice.`);
  return { ok: true, source: header.source, fileName, materials };
}
