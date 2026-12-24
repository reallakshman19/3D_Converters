// R4.2: the nozzle size on the equipment pages is picked from a list, not typed. API 610 offers only the sizes its
// Table 5 tabulates (the calc refuses any other); NEMA SM 23 and API 617 offer the nominal sizes of the pipe master.
// A size that is not in the list (from an import, a preset or the raw JSON) stays selectable, marked as typed.
import { API610_NOMINAL_SIZES } from '../converters/engineering-calculations/equipment/api610.js';
import { listPipeSizes } from '../converters/engineering-calculations/catalog/pipe-catalog.js';

const API610_ID = 'EQUIP.API610.NOZZLE_LOADS';
const API617_ID = 'EQUIP.API617.LOAD_CHECK';
const PIPE_MASTER = 'Nominal sizes of the pipe master (ASME B36.10M / B36.19M)';

function esc(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function nozzleSizeChoices(calculationId) {
  if (calculationId === API610_ID) {
    return { unit: 'NPS', source: 'API 610 Table 5 sizes, as tabulated in the calc', values: [...API610_NOMINAL_SIZES] };
  }
  const sizes = listPipeSizes();
  if (calculationId === API617_ID) return { unit: 'DN', source: PIPE_MASTER, values: sizes.map((s) => Number(s.dn)) };
  return { unit: 'NPS', source: PIPE_MASTER, values: sizes.map((s) => Number(s.nps)) };
}

function optionHtml(value, label, selected) {
  return `<option value="${esc(value)}"${selected ? ' selected' : ''}>${esc(label)}</option>`;
}

// One <select> for a nozzle row. Blank and off-list values keep an option of their own so nothing is lost.
export function renderNozzleSizeSelect(calculationId, rowIndex, sizeKey, current) {
  const { unit, source, values } = nozzleSizeChoices(calculationId);
  const typed = current === '' || current === null || current === undefined ? null : Number(current);
  const onList = typed !== null && values.includes(typed);
  const options = [
    optionHtml('', `Pick ${unit}`, typed === null),
    ...(typed !== null && !onList ? [optionHtml(typed, `${typed} (typed, not on the list)`, true)] : []),
    ...values.map((v) => optionHtml(v, `${unit} ${v}`, typed === v)),
  ];
  return `<select class="engineering-nozzle-select engineering-nozzle-size" data-nozzle-row="${rowIndex}" data-nozzle-cell="${sizeKey}" title="${esc(source)}" aria-label="${unit} row ${rowIndex + 1}">${options.join('')}</select>`;
}
