// AVEVA PSI's compact neutral profile has VERSION 4.0 / 4.5. Expand its
// qualified rows in memory so that the normal reader still checks units,
// counts, pointers and values. No synthetic neutral file is emitted here.
const widths = (count) => 2 + count * 13;
const zeros = (count) => `  ${'0'.padStart(13).repeat(count)}`;
const extend = (line, count, target) => line.slice(0, widths(count)).padEnd(widths(count)) + '0'.padStart(13).repeat(target - count);
const EMPTY_TEXT = '           0 ';
const KNOWN_SECTIONS = new Set([
  'VERSION', 'CONTROL', 'ELEMENTS', 'AUX_DATA', 'NODENAME', 'BEND', 'RIGID', 'EXPJT', 'RESTRANT',
  'DISPLMNT', 'FORCMNT', 'UNIFORM', 'WIND', 'OFFSETS', 'ALLOWBLS', 'SIF&TEES', 'REDUCERS', 'FLANGES',
  'EQUIPMNT', 'MISCEL_1', 'UNITS', 'COORDS',
]);

function exact(line, count, where, numbers, issue) {
  if ((line || '').slice(widths(count)).trim()) {
    issue('error', 'CII_PSI2014_RECORD_LAYOUT', `${where}: unexpected data past field ${count} in the compact PSI record.`);
    return null;
  }
  return numbers(line, count, where);
}

function expandRecords(lines, size, name, expand, issue) {
  if (lines.length % size !== 0) {
    issue('error', 'CII_PSI2014_RECORD_LAYOUT', `PSI 4.5 ${name}: ${lines.length} rows do not fit ${size} rows per record.`);
    return [];
  }
  const out = [];
  for (let offset = 0; offset < lines.length; offset += size) {
    out.push(...expand(lines.slice(offset, offset + size), 1 + offset / size));
  }
  return out;
}

function expandElement(rows, index, check, issue) {
  // This PSI profile states T1–T3 only. The four remaining REAL rows in the
  // qualified layouts are zero. An occupied slot requires a separately mapped dialect.
  const realRows = rows.slice(0, 6).map((line, i) => check(line, 6, `PSI 4.5 ELEMENTS ${index} row ${i + 1}`));
  if (realRows.slice(2).some((row) => row?.some((v) => v !== 0))) {
    issue('error', 'CII_PSI2014_ELEMENT_FIELDS_UNMAPPED', `PSI 4.5 element ${index} has populated compact REAL rows 3–6. Their fields need an explicit mapping.`);
  }
  check(rows[6], 6, `PSI 4.5 ELEMENTS ${index} auxiliary pointers`);
  check(rows[7], 6, `PSI 4.5 ELEMENTS ${index} auxiliary pointers`);
  check(rows[8], 1, `PSI 4.5 ELEMENTS ${index} reducer pointer`);
  return [...rows.slice(0, 6), zeros(6), zeros(6), zeros(5), EMPTY_TEXT, EMPTY_TEXT, zeros(2), rows[6], rows[7], extend(rows[8], 1, 3)];
}

export function expandPsi2014Sections(sections, numbers, issue) {
  const check = (line, count, name) => exact(line, count, name, numbers, issue);
  const unmapped = Object.entries(sections).filter(([name, rows]) => (!KNOWN_SECTIONS.has(name) || name === 'AUX_DATA') && rows.length > 0);
  if (unmapped.length) {
    issue('error', 'CII_PSI2014_SECTION_UNMAPPED', `PSI 4.5 has populated sections outside the compact profile: ${unmapped.map(([name]) => name).join(', ')}.`);
    return null;
  }
  if (sections.CONTROL.length !== 3) {
    issue('error', 'CII_PSI2014_RECORD_LAYOUT', 'PSI 4.5 CONTROL must have three rows in the compact profile.');
    return null;
  }
  if (![5, 6, 6].every((count, i) => check(sections.CONTROL[i], count, `PSI 4.5 CONTROL row ${i + 1}`))) return null;
  const records = (name, size, expand) => expandRecords(sections[name] || [], size, name, expand, issue);
  return {
    ...sections,
    CONTROL: [extend(sections.CONTROL[0], 5, 6), ...sections.CONTROL.slice(1), zeros(1)],
    ELEMENTS: records('ELEMENTS', 9, (rows, i) => expandElement(rows, i, check, issue)),
    BEND: records('BEND', 2, ([first, second], i) => {
      check(first, 6, `PSI 4.5 BEND ${i} row 1`);
      check(second, 5, `PSI 4.5 BEND ${i} row 2`);
      return [first, extend(second, 5, 6), zeros(2)];
    }),
    RIGID: records('RIGID', 1, ([line], i) => {
      check(line, 1, `PSI 4.5 RIGID ${i}`);
      return [extend(line, 1, 2)];
    }),
    RESTRANT: records('RESTRANT', 8, (rows, i) => {
      rows.forEach((line, j) => check(line, j % 2 ? 3 : 6, `PSI 4.5 RESTRANT ${i} row ${j + 1}`));
      return [
        ...rows.flatMap((line, j) => (j % 2 ? [line, EMPTY_TEXT, EMPTY_TEXT] : [line])),
        ...Array.from({ length: 2 }, () => [zeros(6), zeros(3), EMPTY_TEXT, EMPTY_TEXT]).flat(),
      ];
    }),
  };
}
