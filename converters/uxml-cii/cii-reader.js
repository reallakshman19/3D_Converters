/**
 * CAESAR II neutral file v11 or compact AVEVA PSI 4.5 -> a plain model.
 *
 * Parameters: the CII text.
 * Outputs: { version, izup, units, control, elements, bends, rigids, restraints, sifs,
 *   nodenames, reducers, coords, issues } where each element carries its node pair,
 *   deltas, section, process values and its auxiliary records (by pointer). Values are
 *   converted from the file's unit labels to mm, N, kPa, C, kg/m3 and N/cm.
 * Layout (as XML->CII(2019) writes it and CAESAR reads it):
 *   - numeric rows: 2 spaces then fields of 13 characters (first field 15 wide);
 *   - an element is 15 lines: 9 rows of reals (53), a text row, the line-number text row,
 *     a node-reference row and 3 rows of pointers into the auxiliary sections;
 *   - CONTROL: 6 + 6 counts, then 5 counts and the vertical axis flag (0: Y up, 1: Z up), then the
 *     equipment count on row 4;
 *   - auxiliary records: BEND 3 lines, RIGID 1, RESTRANT 24 (6 slots of 4 lines),
 *     SIF&TEES 10 (2 slots of 5 lines), REDUCERS 1, NODENAME 1.
 * Fallback: none. Anything unreadable, a count that does not match CONTROL, a pointer to a
 *   missing record, or a record no element points to is an error issue; data this reader does not carry (loads,
 *   nozzles, flanges, equipment checks, allowables, tee pads) is a warning issue naming what is
 *   not carried.
 */

import { expandPsi2014Sections } from './cii-psi2014-layout.js';

export const CII_READER_SCHEMA = 'cii-reader/v1';

const ELEMENT_LINES = 15;
const RECORD_LINES = Object.freeze({ BEND: 3, RIGID: 1, RESTRANT: 24, 'SIF&TEES': 10, REDUCERS: 1, NODENAME: 1 });
// CONTROL counts: [row, column] of each section's record count.
const CONTROL_FIELDS = Object.freeze({
  ELEMENTS: [0, 0], NOZZLES: [0, 1], HANGERS: [0, 2], NODENAME: [0, 3], REDUCERS: [0, 4], FLANGES: [0, 5],
  BEND: [1, 0], RIGID: [1, 1], EXPJT: [1, 2], RESTRANT: [1, 3], DISPLMNT: [1, 4], FORCMNT: [1, 5],
  UNIFORM: [2, 0], WIND: [2, 1], OFFSETS: [2, 2], ALLOWBLS: [2, 3], 'SIF&TEES': [2, 4],
  EQUIPMNT: [3, 0],
});
const IZUP_FIELD = Object.freeze([2, 5]); // vertical axis: 0 Y up, 1 Z up
// Element pointers (element lines 13-15): [row, column, section the pointer counts into].
const POINTERS = Object.freeze({
  bend: [0, 0, 'BEND'], rigid: [0, 1, 'RIGID'], expjt: [0, 2, 'EXPJT'], restraint: [0, 3, 'RESTRANT'], displacement: [0, 4, 'DISPLMNT'], force: [0, 5, 'FORCMNT'],
  uniform: [1, 0, 'UNIFORM'], wind: [1, 1, 'WIND'], offsets: [1, 2, 'OFFSETS'], allowables: [1, 3, 'ALLOWBLS'], sif: [1, 4, 'SIF&TEES'], nodename: [1, 5, 'NODENAME'],
  reducer: [2, 0, 'REDUCERS'], flange: [2, 1, 'FLANGES'], equipment: [2, 2, 'EQUIPMNT'],
});
// Records carried into the UXML: one that no element points to would be lost, so it is an error
// (a lost name is only a warning).
const MUST_BE_USED = Object.freeze(['bend', 'rigid', 'restraint', 'sif', 'reducer']);
// What this reader does not carry: blocks (changes the model) or warns (load or code data).
const NOT_CARRIED = Object.freeze({
  EXPJT: ['error', 'CII_EXPANSION_JOINT_NOT_SUPPORTED', 'expansion joints'],
  HANGERS: ['error', 'CII_HANGER_NOT_SUPPORTED', 'spring hangers'],
  OFFSETS: ['error', 'CII_OFFSETS_NOT_SUPPORTED', 'element offsets'],
  NOZZLES: ['warning', 'CII_NOT_CARRIED', 'nozzle flexibility data'],
  FLANGES: ['warning', 'CII_NOT_CARRIED', 'flange leakage data'],
  DISPLMNT: ['warning', 'CII_NOT_CARRIED', 'imposed displacements'],
  FORCMNT: ['warning', 'CII_NOT_CARRIED', 'imposed forces and moments'],
  UNIFORM: ['warning', 'CII_NOT_CARRIED', 'uniform loads'],
  WIND: ['warning', 'CII_NOT_CARRIED', 'wind and wave data'],
  ALLOWBLS: ['warning', 'CII_NOT_CARRIED', 'code allowables'],
  EQUIPMNT: ['warning', 'CII_NOT_CARRIED', 'equipment check data'],
});
// UNITS: 22 factors (English -> file unit) and their labels (label index = factor index + 2).
// Each quantity read is converted by its label to mm, N, kPa, C, kg/m3 or N/cm, and the label
// is checked against the factor: factor * (target per file unit) must equal the English
// -> target constant, so a label that disagrees with its factor blocks.
const QUANTITIES = Object.freeze({
  length: { factor: 0, english: 25.4, table: { 'MM': 1, 'CM': 10, 'M': 1000, 'IN': 25.4, 'FT': 304.8 } },
  force: { factor: 1, english: 4.44822, table: { 'N': 1, 'KN': 1000, 'LB': 4.44822 } },
  pressure: { factor: 8, english: 6.89476, table: { 'KPA': 1, 'MPA': 1000, 'BAR': 100, 'BARS': 100, 'PA': 0.001, 'PSI': 6.89476, 'LB/SQ.IN': 6.89476, 'KG/SQ.CM': 98.0665 } },
  insulationDensity: { factor: 11, english: 27679.9, table: { 'KG/CU.CM': 1e6, 'KG/CU.M': 1, 'LB/CU.IN': 27679.9, 'LB/CU.FT': 16.0185 } },
  fluidDensity: { factor: 12, english: 27679.9, table: { 'KG/CU.CM': 1e6, 'KG/CU.M': 1, 'LB/CU.IN': 27679.9, 'LB/CU.FT': 16.0185 } },
  stiffness: { factor: 13, english: 1.75127, table: { 'N/CM': 1, 'N/MM': 10, 'KN/M': 10, 'N/M': 0.01, 'LB/IN': 1.75127 } },
  compoundLength: { factor: 19, english: 25.4, table: { 'MM': 1, 'CM': 10, 'M': 1000, 'IN': 25.4, 'FT': 304.8 } },
  diameter: { factor: 20, english: 25.4, table: { 'MM': 1, 'CM': 10, 'M': 1000, 'IN': 25.4, 'FT': 304.8 } },
  wall: { factor: 21, english: 25.4, table: { 'MM': 1, 'CM': 10, 'M': 1000, 'IN': 25.4, 'FT': 304.8 } },
});
// Temperature: the two factors (degrees per F, offset) each label must come with.
const TEMPERATURE_FACTORS = Object.freeze({ C: [5 / 9, -160 / 9], F: [1, 0] });
const FACTOR_TOL = 0.005;
const OFFSET_TOL = 0.05;
// CAESAR's "not set" markers: -1.0101 in a gap or friction, 9999.99 in the SIF&TEES tail.
const isUnset = (v) => Math.abs(v + 1.0101) < 1e-4;
const SIF_UNSET = 9999.99;
/** "kg./cu.cm." -> "KG/CU.CM", "N./cm." -> "N/CM", "mm." -> "MM", "bars" -> "BARS". */
function unitKey(label) {
  return String(label || '').toUpperCase().replace(/\s+/g, '').replace(/\.\//g, '/').replace(/\.+$/, '').replace(/^KG\.(?=CU)/, 'KG/');
}

function field(line, index) {
  const start = index === 0 ? 0 : 15 + (index - 1) * 13;
  const end = index === 0 ? 15 : start + 13;
  return line.slice(start, end).trim();
}
function toNumber(token) {
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)([EeDd][+-]?\d+)?$/.test(token)) return NaN;
  return Number(token.replace(/[Dd]/, 'E'));
}

export function readCiiVersion(text) {
  const header = /^#\$ +VERSION[ \t]*\r?\n([^\r\n]*)/m.exec(String(text ?? '').slice(0, 512));
  return header ? toNumber(field(header[1], 1)) : NaN;
}

/** Split into sections; each value is the payload lines (CR removed). */
function splitSections(text) {
  const order = [];
  const sections = {};
  let current = null;
  for (const line of String(text ?? '').replace(/\r/g, '').split('\n')) {
    const m = /^#\$ +([A-Z0-9&_]+)\s*$/.exec(line);
    if (m) {
      current = m[1];
      if (sections[current]) return { order, sections, duplicate: current };
      order.push(current);
      sections[current] = [];
    } else if (current) sections[current].push(line);
  }
  for (const name of order) {
    const lines = sections[name];
    while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
  }
  return { order, sections };
}

export function readCii(text) {
  const issues = [];
  const issue = (severity, code, message, context = {}) => issues.push({ severity, code, message, ...context });
  const model = { schema: CII_READER_SCHEMA, version: null, izup: 0, units: null, control: {}, elements: [], bends: [], rigids: [], restraints: [], sifs: [], nodenames: [], reducers: [], coords: [], issues };
  let { sections, duplicate } = splitSections(text);
  if (duplicate) { issue('error', 'CII_SECTION_REPEATED', `Section ${duplicate} appears twice.`); return model; }
  for (const name of ['VERSION', 'CONTROL', 'ELEMENTS', 'UNITS']) {
    if (!sections[name]) { issue('error', 'CII_SECTION_MISSING', `The file has no ${name} section; it is not a CAESAR II neutral file this reader takes.`); }
  }
  if (issues.length) return model;

  // Rows of numbers in the fixed layout; a field that is not a number is an error.
  const numbers = (line, count, where) => {
    const out = [];
    for (let i = 0; i < count; i++) {
      const v = toNumber(field(line ?? '', i));
      if (!Number.isFinite(v)) { issue('error', 'CII_FIELD_UNREADABLE', `${where}: field ${i + 1} "${field(line ?? '', i)}" is not a number.`); return null; }
      out.push(v);
    }
    return out;
  };

  // VERSION: the first row carries the file version (11.0 for CAESAR II 2019 neutral files).
  const versionRow = numbers(sections.VERSION[0], 2, 'VERSION');
  if (!versionRow) return model;
  model.version = versionRow[1];
  if (versionRow[0] === 4 && model.version === 4.5) {
    sections = expandPsi2014Sections(sections, numbers, issue);
    if (!sections || issues.some((i) => i.severity === 'error')) return model;
    issue('warning', 'CII_PSI2014_PROFILE', 'Read the compact AVEVA PSI 4.5 profile with T1–T3. Pressure and fluid and insulation density are unset in this profile.');
  } else if (Math.abs(model.version - 11) > 1e-6) {
    issue('error', 'CII_VERSION_UNSUPPORTED', `The file is version ${model.version}. Use "UXML ↔ CII v14" for native version 14 files. The direct reader accepts version 11 and compact AVEVA PSI 4.5.`);
    return model;
  }

  // CONTROL: the counts, and the vertical axis flag (row 3 field 6).
  const controlRows = [0, 1, 2, 3].map((r) => numbers(sections.CONTROL[r], r === 3 ? 1 : 6, `CONTROL row ${r + 1}`));
  if (controlRows.some((r) => !r)) return model;
  for (const [name, [r, c]] of Object.entries(CONTROL_FIELDS)) {
    const n = controlRows[r][c];
    if (!Number.isInteger(n) || n < 0) issue('error', 'CII_FIELD_UNREADABLE', `CONTROL: the ${name} count ${n} is not a whole number of 0 or more.`);
    model.control[name] = n;
  }
  if (issues.some((i) => i.severity === 'error')) return model;
  if (!(model.control.ELEMENTS > 0)) { issue('error', 'CII_NO_ELEMENTS', 'The file has no elements.'); return model; }
  model.izup = controlRows[IZUP_FIELD[0]][IZUP_FIELD[1]];
  if (model.izup !== 0 && model.izup !== 1) issue('error', 'CII_FIELD_UNREADABLE', `CONTROL: vertical axis flag ${model.izup} is not 0 or 1.`);

  // UNITS: 22 factors on 4 rows, then the labels; every quantity read is converted by its label.
  const factors = [];
  for (let r = 0; r < 4; r++) { const row = numbers(sections.UNITS[r], r === 3 ? 4 : 6, `UNITS row ${r + 1}`); if (!row) return model; factors.push(...row); }
  const labels = sections.UNITS.slice(4).map((l) => l.trim());
  model.units = { name: labels[0] || '', labels: labels.slice(2), factors };
  const conv = {};
  for (const [q, spec] of Object.entries(QUANTITIES)) {
    const label = labels[spec.factor + 2] || '';
    const toTarget = spec.table[unitKey(label)];
    if (toTarget === undefined) { issue('error', 'CII_UNITS_UNSUPPORTED', `Units "${labels[0] || '?'}": ${q} unit "${label}" is not one this reader converts.`); continue; }
    const implied = factors[spec.factor] * toTarget;
    if (Math.abs(implied / spec.english - 1) > FACTOR_TOL) { issue('error', 'CII_UNITS_LABEL_FACTOR_MISMATCH', `Units "${labels[0] || '?'}": ${q} is labelled "${label}" but its factor ${factors[spec.factor]} does not match that unit.`); continue; }
    conv[q] = toTarget;
  }
  const tempLabel = unitKey(labels[8]);
  if (tempLabel !== 'C' && tempLabel !== 'F') issue('error', 'CII_UNITS_UNSUPPORTED', `Units "${labels[0] || '?'}": temperature unit "${labels[8] || ''}" is not C or F.`);
  else {
    const [perF, offset] = TEMPERATURE_FACTORS[tempLabel];
    if (Math.abs(factors[6] / perF - 1) > FACTOR_TOL || Math.abs(factors[7] - offset) > OFFSET_TOL) issue('error', 'CII_UNITS_LABEL_FACTOR_MISMATCH', `Units "${labels[0] || '?'}": temperature is labelled "${labels[8]}" but its factors ${factors[6]} and ${factors[7]} do not match that unit.`);
  }
  if (['compoundLength', 'diameter', 'wall'].some((q) => conv[q] !== undefined && conv[q] !== conv.length)) issue('error', 'CII_UNITS_MIXED_LENGTH', `Units "${labels[0] || '?'}": length, diameter and wall thickness are in different units; this reader takes one length unit.`);
  if (issues.some((i) => i.severity === 'error')) return model;
  // 0 means "not set" for temperatures and pressures in CAESAR and stays 0. 32 F is 0 C, which
  // would then read as "not set": named, not carried.
  let freezing = 0;
  const toC = tempLabel === 'F' ? (v) => { if (v === 32) freezing += 1; return v === 0 ? 0 : (v - 32) * 5 / 9; } : (v) => v;
  const mm = (v) => v * conv.length;
  model.units.converted = { length: 'mm', force: 'N', pressure: 'kPa', temperature: 'C', density: 'kg/m3', stiffness: 'N/cm' };

  // Data this reader does not carry.
  for (const [name, [severity, code, what]] of Object.entries(NOT_CARRIED)) {
    const n = model.control[name] || 0;
    if (n > 0) issue(severity, code, `The file has ${n} ${what} record(s); ${severity === 'error' ? 'they are not converted, so nothing is written' : 'they are not carried into the UXML'}.`, { section: name });
    else if ((sections[name] || []).some((l) => l.trim())) issue('error', 'CII_SECTION_COUNT_MISMATCH', `${name}: the section has data, but CONTROL states 0 records.`, { section: name });
  }

  // Auxiliary records, checked against CONTROL.
  const records = (name) => {
    const lines = sections[name] || [];
    const size = RECORD_LINES[name];
    const want = model.control[name] || 0;
    if (lines.length !== want * size) {
      issue('error', 'CII_SECTION_COUNT_MISMATCH', `${name}: ${lines.length} line(s), but CONTROL states ${want} record(s) of ${size} line(s).`);
      return [];
    }
    return Array.from({ length: want }, (_, i) => lines.slice(i * size, (i + 1) * size));
  };

  // Negative values this reader cannot carry; "not set" gaps and frictions become 0 (named).
  const negative = (v, where, what) => { if (v < 0) issue('error', 'CII_VALUE_NEGATIVE', `${where}: ${what} ${v} is negative and is not carried.`); };
  let unsetCount = 0;
  const unsetToZero = (v, where, what) => { if (isUnset(v)) { unsetCount += 1; return 0; } negative(v, where, what); return v; };
  const partial = { bend: [], sif: [], reducer: [] };

  for (const [i, rec] of records('BEND').entries()) {
    const a = numbers(rec[0], 6, `BEND ${i + 1}`); const b = numbers(rec[1], 6, `BEND ${i + 1}`);
    if (!a || !b) continue;
    model.bends.push({ index: i + 1, radius: mm(a[0]), type: a[1], points: [[a[2], a[3]], [a[4], a[5]], [b[0], b[1]]].filter(([, node]) => node > 0).map(([angle, node]) => ({ angle, node })), miters: b[2], fittingWall: b[3] * conv.wall, kFactor: b[4] });
  }
  for (const [i, rec] of records('RIGID').entries()) {
    const a = numbers(rec[0], 2, `RIGID ${i + 1}`);
    if (!a) continue;
    negative(a[0], `RIGID ${i + 1}`, 'weight');
    model.rigids.push({ index: i + 1, weightN: a[0] * conv.force, type: a[1] });
  }
  for (const [i, rec] of records('RESTRANT').entries()) {
    const slots = [];
    for (let s = 0; s < 6; s++) {
      const a = numbers(rec[s * 4], 6, `RESTRANT ${i + 1} slot ${s + 1}`); const b = numbers(rec[s * 4 + 1], 3, `RESTRANT ${i + 1} slot ${s + 1}`);
      if (!a || !b) continue;
      if (a[0] === 0 && a[1] === 0) continue;
      const text = (line) => { const l = line || ''; const n = Number(l.slice(7, 12).trim()) || 0; return l.slice(13, 13 + n).trim(); };
      slots.push({ node: a[0], type: a[1], stiffness: a[2] * conv.stiffness, gap: mm(unsetToZero(a[3], `RESTRANT ${i + 1} slot ${s + 1}`, 'gap')), friction: unsetToZero(a[4], `RESTRANT ${i + 1} slot ${s + 1}`, 'friction'), cnode: a[5], cosines: b, tag: text(rec[s * 4 + 2]), guid: text(rec[s * 4 + 3]) });
    }
    model.restraints.push({ index: i + 1, slots });
  }
  for (const [i, rec] of records('SIF&TEES').entries()) {
    const slots = [];
    for (const at of [0, 5]) {
      const a = numbers(rec[at], 6, `SIF&TEES ${i + 1}`);
      if (!(a && a[0] > 0)) continue;
      slots.push({ node: a[0], type: a[1] });
      // Pad thickness, indices and the rest of the 5 lines are not carried.
      const rest = [0, 1, 2, 3, 4].flatMap((l) => [0, 1, 2, 3, 4, 5].filter((k) => l > 0 || k > 1).map((k) => toNumber(field(rec[at + l] || '', k))));
      if (rest.some((v) => Number.isFinite(v) && v !== 0 && Math.abs(v - SIF_UNSET) > 1e-6)) partial.sif.push(a[0]);
    }
    model.sifs.push({ index: i + 1, slots });
  }
  for (const [i, rec] of records('REDUCERS').entries()) {
    const a = numbers(rec[0], 5, `REDUCERS ${i + 1}`);
    if (!a) continue;
    model.reducers.push({ index: i + 1, od2: a[0] * conv.diameter, wall2: a[1] * conv.wall, alpha: a[2] });
    if (a[3] > 0 || a[4] > 0) partial.reducer.push(i + 1);
  }
  for (const [i, rec] of records('NODENAME').entries()) {
    model.nodenames.push({ index: i + 1, from: (rec[0] || '').slice(2, 28).trim(), to: (rec[0] || '').slice(28, 53).trim() });
  }

  const some = (list) => `${list.slice(0, 8).join(', ')}${list.length > 8 ? ', ...' : ''}`;
  if (unsetCount) issue('warning', 'CII_VALUE_NOT_SET', `${unsetCount} restraint gap(s) or friction(s) are "not set" (-1.0101) and are read as 0.`);
  if (partial.sif.length) issue('warning', 'CII_SIF_DATA_NOT_CARRIED', `SIF&TEES at node(s) ${some(partial.sif)} state more than a type (pad thickness, stress indices or other fitting data); only the type is carried.`);
  if (partial.reducer.length) issue('warning', 'CII_REDUCER_DATA_NOT_CARRIED', `Reducer record(s) ${some(partial.reducer)} state knuckle radii; not carried.`);

  // MISCEL_1 starts with one material number per element, 6 per row.
  const elementCount = model.control.ELEMENTS;
  const materials = [];
  const misc = sections.MISCEL_1 || [];
  for (let r = 0; misc.length && r < Math.ceil(elementCount / 6); r++) {
    const row = numbers(misc[r], Math.min(6, elementCount - r * 6), `MISCEL_1 row ${r + 1}`);
    if (!row) break;
    materials.push(...row);
  }
  if (materials.length !== elementCount) issue('warning', 'CII_MATERIAL_NOT_READ', 'MISCEL_1 has no material number for every element; material numbers are not carried.');

  // ELEMENTS
  const el = sections.ELEMENTS;
  if (el.length !== elementCount * ELEMENT_LINES) {
    issue('error', 'CII_SECTION_COUNT_MISMATCH', `ELEMENTS: ${el.length} line(s), but CONTROL states ${elementCount} element(s) of ${ELEMENT_LINES} lines.`);
    return model;
  }
  const used = Object.fromEntries(Object.keys(POINTERS).map((k) => [k, new Set()]));
  for (let i = 0; i < elementCount; i++) {
    const block = el.slice(i * ELEMENT_LINES, (i + 1) * ELEMENT_LINES);
    const where = `Element ${i + 1}`;
    const reals = [];
    for (let r = 0; r < 9; r++) { const row = numbers(block[r], r === 8 ? 5 : 6, `${where} row ${r + 1}`); if (!row) break; reals.push(...row); }
    const ptrRows = [numbers(block[12], 6, `${where} row 13`), numbers(block[13], 6, `${where} row 14`), numbers(block[14], 3, `${where} row 15`)];
    if (reals.length !== 53 || ptrRows.some((r) => !r)) continue;
    const ptr = Object.fromEntries(Object.entries(POINTERS).map(([k, [r, c]]) => [k, ptrRows[r][c]]));
    const lineText = (() => { const l = block[10] || ''; const n = Number(l.slice(7, 12).trim()) || 0; return l.slice(13, 13 + n).trim(); })();
    const element = {
      index: i + 1, from: reals[0], to: reals[1], delta: [mm(reals[2]), mm(reals[3]), mm(reals[4])],
      od: reals[5] * conv.diameter, wall: reals[6] * conv.wall, insul: reals[7] * conv.wall, ca: reals[8] * conv.wall,
      temperatures: reals.slice(9, 18).map(toC), pressures: reals.slice(18, 27).map((v) => v * conv.pressure),
      insulationDensityKgM3: reals[30] * conv.insulationDensity, fluidDensityKgM3: reals[31] * conv.fluidDensity,
      reals, lineName: lineText, materialNumber: materials[i] ?? null, ptr,
    };
    if (!Number.isInteger(element.from) || !Number.isInteger(element.to) || element.from <= 0 || element.to <= 0 || element.from === element.to) {
      issue('error', 'CII_ELEMENT_NODES_INVALID', `${where}: node pair ${element.from} -> ${element.to} is not two different positive whole numbers.`, { element: i + 1 });
    }
    for (const [k, [, , name]] of Object.entries(POINTERS)) {
      if (!Number.isInteger(ptr[k]) || ptr[k] < 0 || ptr[k] > model.control[name]) issue('error', 'CII_POINTER_BROKEN', `${where}: its ${k} pointer ${ptr[k]} names a record the file does not have (${name} has ${model.control[name]}).`, { element: i + 1 });
      else if (ptr[k] > 0) used[k].add(ptr[k]);
    }
    // CAESAR repeats the pipe's wall as the fitting thickness; anything else is named.
    const bend = model.bends[ptr.bend - 1];
    if (bend && ((bend.fittingWall > 0 && Math.abs(bend.fittingWall - element.wall) > 1e-3) || bend.kFactor > 0)) partial.bend.push(`${element.from}-${element.to}`);
    negative(element.insul, where, 'insulation thickness (a refractory lining)');
    negative(element.ca, where, 'corrosion allowance');
    negative(element.fluidDensityKgM3, where, 'fluid density');
    negative(element.insulationDensityKgM3, where, 'insulation density');
    model.elements.push(element);
  }

  if (freezing) issue('warning', 'CII_TEMPERATURE_ZERO_C', `${freezing} temperature(s) of 32 F are 0 C, which CAESAR II and the UXML read as "not set"; not carried.`);
  if (partial.bend.length) issue('warning', 'CII_BEND_DATA_NOT_CARRIED', `The bend(s) on element(s) ${some(partial.bend)} state a fitting thickness other than the pipe's, or a K factor; not carried.`);
  // Unused records are judged only when every element was read (an unreadable one hides its pointers).
  const allRead = model.elements.length === elementCount;
  const unusedOf = (k) => (allRead ? Array.from({ length: model.control[POINTERS[k][2]] }, (_, i) => i + 1).filter((n) => !used[k].has(n)) : []);
  for (const k of MUST_BE_USED) {
    const unused = unusedOf(k);
    if (unused.length) issue('error', 'CII_RECORD_NOT_USED', `${POINTERS[k][2]} record(s) ${some(unused)} belong to no element and would be lost.`, { section: POINTERS[k][2] });
  }
  if (unusedOf('nodename').length) issue('warning', 'CII_NODENAME_NOT_USED', `${unusedOf('nodename').length} NODENAME record(s) belong to no element; those names are not carried.`);

  // COORDS: a count, then node x y z. Four numbers apart are read as they stand; wide numbers touch and are read by their columns.
  const coords = sections.COORDS || [];
  const count = Number((coords[0] || '').trim() || 0);
  if (!Number.isInteger(count) || count < 0) issue('error', 'CII_FIELD_UNREADABLE', 'COORDS: the count is not a whole number.');
  else {
    if (coords.length > count + 1) issue('error', 'CII_SECTION_COUNT_MISMATCH', `COORDS: ${coords.length - 1} row(s), but its count states ${count}.`);
    for (let i = 1; i <= count; i++) {
      const apart = (coords[i] || '').trim().split(/\s+/).map(toNumber);
      const parts = apart.length === 4 && apart.every(Number.isFinite) ? apart : [0, 1, 2, 3].map((k) => toNumber(field(coords[i] || '', k)));
      if (parts.length < 4 || parts.slice(0, 4).some((v) => !Number.isFinite(v))) { issue('error', 'CII_FIELD_UNREADABLE', `COORDS record ${i} is incomplete.`); continue; }
      model.coords.push({ node: parts[0], x: mm(parts[1]), y: mm(parts[2]), z: mm(parts[3]) });
    }
  }
  return model;
}
