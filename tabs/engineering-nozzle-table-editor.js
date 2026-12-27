import { esc } from './engineering-calculation-console-sections.js';
import { renderNozzleSizeSelect } from './engineering-nozzle-size-options.js';
import { displayNumber } from './engineering-console-output-format.js';

export function parseNozzleRowsState(raw) {
  if (Array.isArray(raw)) return { ok: true, rows: raw, error: '' };
  const txt = String(raw ?? '').trim();
  if (!txt) return { ok: true, rows: [], error: '' };
  try {
    const parsed = JSON.parse(txt);
    return Array.isArray(parsed)
      ? { ok: true, rows: parsed, error: '' }
      : { ok: false, rows: [], error: 'Nozzle schedule must be a JSON array.' };
  } catch (err) {
    return { ok: false, rows: [], error: String(err?.message || 'Malformed JSON array.') };
  }
}

export function parseNozzleRows(raw) {
  return parseNozzleRowsState(raw).rows;
}

function emptyNozzleFor(calculationId, index) {
  if (calculationId === 'EQUIP.API610.NOZZLE_LOADS') {
    return { id: `N${index + 1}`, nominalSizeIn: 4, centerlineAxis: 'Z', forceN: [0, 0, 0], momentNm: [0, 0, 0] };
  }
  if (calculationId === 'EQUIP.API617.LOAD_CHECK') {
    return { id: `N${index + 1}`, nominalDiameterMm: 150, positionMm: [0, 0, 0], forceN: [0, 0, 0], momentNm: [0, 0, 0] };
  }
  return { id: `N${index + 1}`, nominalSizeIn: 10, positionMm: [0, 0, 0], forceN: [0, 0, 0], momentNm: [0, 0, 0] };
}

export function addNozzleRow(calculationId, raw) {
  const rows = parseNozzleRows(raw).map((r) => structuredClone(r));
  rows.push(emptyNozzleFor(calculationId, rows.length));
  return rows;
}

export function removeNozzleRow(raw, rowIndex) {
  const rows = parseNozzleRows(raw);
  return rows.filter((_, i) => i !== rowIndex);
}

export function updateNozzleCell(raw, rowIndex, cellKey, nextVal) {
  const rows = parseNozzleRows(raw).map((r) => structuredClone(r));
  const row = rows[rowIndex];
  if (!row) return rows;
  if (cellKey === 'id' || cellKey === 'centerlineAxis') {
    row[cellKey] = String(nextVal ?? '').trim();
  } else if (cellKey === 'nominalSizeIn' || cellKey === 'nominalDiameterMm') {
    row[cellKey] = nextVal === '' ? '' : Number(nextVal);
  } else if (/^(positionMm|forceN|momentNm)\.(0|1|2)$/.test(cellKey)) {
    const [, vecKey, idx] = cellKey.match(/^(positionMm|forceN|momentNm)\.(0|1|2)$/);
    row[vecKey] = Array.isArray(row[vecKey]) ? [...row[vecKey]] : [0, 0, 0];
    row[vecKey][Number(idx)] = nextVal === '' ? '' : Number(nextVal);
  }
  return rows;
}

function validateNozzleRow(calculationId, row) {
  const issues = [];
  if (!String(row?.id ?? '').trim()) issues.push('Missing ID');
  const size = calculationId === 'EQUIP.API617.LOAD_CHECK' ? row?.nominalDiameterMm : row?.nominalSizeIn;
  if (!(Number(size) > 0)) issues.push('Size must be > 0');
  if (calculationId === 'EQUIP.API610.NOZZLE_LOADS' && !['X', 'Y', 'Z'].includes(String(row?.centerlineAxis ?? '').toUpperCase().replace(/^[+-]/, ''))) issues.push('Axis X/Y/Z');
  for (const k of calculationId === 'EQUIP.API610.NOZZLE_LOADS' ? ['forceN', 'momentNm'] : ['positionMm', 'forceN', 'momentNm']) {
    if (!Array.isArray(row?.[k]) || row[k].length !== 3 || row[k].some((x) => x === '' || !Number.isFinite(Number(x)))) issues.push(`${k} [3] invalid`);
  }
  return issues;
}

// Shown to six figures; the row keeps the full value until that cell is edited.
function vecCell(value) {
  const shown = displayNumber(value);
  return { shown, title: shown !== value ? ` title="${esc(value)}"` : '' };
}

function vecInputs(idx, vecKey, arr = [0, 0, 0]) {
  return [0, 1, 2].map((i) => {
    const { shown, title } = vecCell(arr?.[i] ?? 0);
    return `<input type="number" step="any" class="engineering-nozzle-num" data-nozzle-row="${idx}" data-nozzle-cell="${vecKey}.${i}" value="${esc(shown)}"${title} aria-label="${vecKey}[${i}] row ${idx + 1}">`;
  }).join('');
}

function renderRow(calculationId, row, idx, total) {
  const is610 = calculationId === 'EQUIP.API610.NOZZLE_LOADS';
  const is617 = calculationId === 'EQUIP.API617.LOAD_CHECK';
  const issues = validateNozzleRow(calculationId, row);
  const sizeKey = is617 ? 'nominalDiameterMm' : 'nominalSizeIn';
  const axisOrPos = is610
    ? `<select class="engineering-nozzle-select" data-nozzle-row="${idx}" data-nozzle-cell="centerlineAxis">${['X', 'Y', 'Z'].map((ax) => `<option value="${ax}"${String(row.centerlineAxis).toUpperCase() === ax ? ' selected' : ''}>${ax}</option>`).join('')}</select>`
    : `<div class="engineering-nozzle-vec">${vecInputs(idx, 'positionMm', row.positionMm)}</div>`;
  return `<tr class="${issues.length ? 'has-error' : ''}">
    <td><input type="text" class="engineering-nozzle-id" data-nozzle-row="${idx}" data-nozzle-cell="id" value="${esc(row.id ?? '')}" title="${esc(issues.join('; '))}"></td>
    <td>${renderNozzleSizeSelect(calculationId, idx, sizeKey, row[sizeKey])}</td>
    <td>${axisOrPos}</td>
    <td><div class="engineering-nozzle-vec">${vecInputs(idx, 'forceN', row.forceN)}</div></td>
    <td><div class="engineering-nozzle-vec">${vecInputs(idx, 'momentNm', row.momentNm)}</div></td>
    <td><button type="button" class="engineering-nozzle-del" data-action="remove-nozzle" data-nozzle-row="${idx}" ${total <= 1 ? 'disabled' : ''} title="Remove nozzle row">×</button>${issues.length ? `<small class="engineering-nozzle-err">${esc(issues[0])}</small>` : ''}</td>
  </tr>`;
}

export function renderNozzleRowsHtml(definition, rows = []) {
  return rows.map((r, i) => renderRow(definition.id, r, i, rows.length)).join('');
}

export function renderNozzleTableEditor(definition, rawValue, fieldError = '') {
  const id = definition.id;
  const parsed = parseNozzleRowsState(rawValue);
  const rows = parsed.rows;
  const is610 = id === 'EQUIP.API610.NOZZLE_LOADS';
  const is617 = id === 'EQUIP.API617.LOAD_CHECK';
  const sizeHdr = is617 ? 'DN (mm)' : 'NPS (in)';
  const posOrAxisHdr = is610 ? 'CL Axis' : 'Pos (X, Y, Z mm)';
  const rawJson = Array.isArray(rawValue) ? JSON.stringify(rawValue, null, 2) : String(rawValue ?? '[]');
  const errMsg = !parsed.ok ? `Invalid JSON (${parsed.error}) — table editing disabled to preserve your JSON until fixed below.` : '';
  const parseBanner = `<div class="engineering-console-field-err" data-nozzle-json-err${errMsg ? '' : ' hidden'}>${esc(errMsg)}</div>`;
  const bodyHtml = parsed.ok ? renderNozzleRowsHtml(definition, rows) : '';
  return `<div class="engineering-nozzle-editor" data-nozzle-editor="${esc(id)}">
    <div class="engineering-nozzle-head">
      <span data-nozzle-count>Nozzle Load Schedule (${parsed.ok ? rows.length : 'JSON error'} nozzle${rows.length === 1 ? '' : 's'})</span>
      <button type="button" class="engineering-console-btn secondary" data-action="add-nozzle"${parsed.ok ? '' : ' disabled'}>+ Add Nozzle</button>
    </div>
    ${parseBanner}
    <div class="engineering-console-table-wrap">
      <table class="engineering-console-table engineering-nozzle-table">
        <thead><tr><th>Tag / ID</th><th>${sizeHdr}</th><th>${posOrAxisHdr}</th><th>Force [Fx, Fy, Fz] (N)</th><th>Moment [Mx, My, Mz] (N·m)</th><th>Action</th></tr></thead>
        <tbody>${bodyHtml}</tbody>
      </table>
    </div>
    ${fieldError ? `<small class="engineering-console-field-err">${esc(fieldError)}</small>` : ''}
    <details class="engineering-nozzle-json-drawer"${parsed.ok ? '' : ' open'}><summary>Advanced Raw Nozzle JSON</summary><textarea class="engineering-console-json-editor" data-field="nozzles" data-value-type="array">${esc(rawJson)}</textarea></details>
  </div>`;
}
