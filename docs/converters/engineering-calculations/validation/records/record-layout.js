// Layout helpers for validation record pages: wrapped paragraphs and tables that continue onto new pages.

import { textWidth } from './pdf-writer.js';

export const PAGE_MARGIN = 40;
export const CONTENT_TOP = 92;
export const CONTENT_BOTTOM = 790;
export const INK = '#182535';
export const QUIET = '#475569';
export const RULE = '#cbd5e1';
export const HEAD_FILL = '#edf3f7';

export function wrapText(text, width, size, bold = false) {
  const lines = [];
  for (const paragraph of String(text ?? '').split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/u).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (textWidth(candidate, size, bold) <= width || !line) line = candidate;
      else { lines.push(line); line = word; }
      while (textWidth(line, size, bold) > width && line.length > 1) {
        let cut = line.length - 1;
        while (cut > 1 && textWidth(line.slice(0, cut), size, bold) > width) cut -= 1;
        lines.push(line.slice(0, cut)); line = line.slice(cut);
      }
    }
    lines.push(line);
  }
  return lines;
}

// cursor = { page, y, newPage(): page } ; returns nothing, moves cursor.y
export function ensureSpace(cursor, height) {
  if (cursor.y + height <= CONTENT_BOTTOM) return;
  cursor.page = cursor.newPage();
  cursor.y = CONTENT_TOP;
}

export function paragraph(cursor, text, { size = 9.5, bold = false, color = INK, width = null, gap = 4 } = {}) {
  const w = width ?? (cursor.width - 2 * PAGE_MARGIN);
  for (const line of wrapText(text, w, size, bold)) {
    ensureSpace(cursor, size * 1.35);
    cursor.page.text(PAGE_MARGIN, cursor.y + size, line, { size, bold, color });
    cursor.y += size * 1.35;
  }
  cursor.y += gap;
}

export function heading(cursor, text, { size = 11 } = {}) {
  ensureSpace(cursor, size * 2.2);
  cursor.y += 4;
  cursor.page.text(PAGE_MARGIN, cursor.y + size, text, { size, bold: true, color: '#153c57' });
  cursor.y += size * 1.7;
}

function rowHeight(cells, columns, size) {
  const lines = columns.map((col, i) => wrapText(cells[i], col.width - 8, size, col.bold).length);
  return Math.max(...lines) * size * 1.3 + 6;
}

function drawRow(cursor, cells, columns, { size, header, statusColor }) {
  const h = rowHeight(cells, columns, size);
  let x = PAGE_MARGIN;
  const total = columns.reduce((s, c) => s + c.width, 0);
  if (header) cursor.page.rect(PAGE_MARGIN, cursor.y, total, h, { fill: HEAD_FILL });
  columns.forEach((col, i) => {
    const color = col.status && statusColor ? statusColor(cells[i]) : INK;
    wrapText(cells[i], col.width - 8, size, header || col.bold).forEach((line, k) => {
      cursor.page.text(x + 4, cursor.y + 3 + size + k * size * 1.3, line, { size, bold: header || col.bold, color });
    });
    x += col.width;
  });
  cursor.page.line(PAGE_MARGIN, cursor.y + h, PAGE_MARGIN + total, cursor.y + h, { color: RULE, width: 0.5 });
  cursor.y += h;
}

// columns: [{ title, width, bold?, status? }] ; rows: arrays of strings. The header repeats on each new page.
export function table(cursor, columns, rows, { size = 8.5, statusColor = null } = {}) {
  const headerCells = columns.map((c) => c.title);
  ensureSpace(cursor, rowHeight(headerCells, columns, size) * 2);
  drawRow(cursor, headerCells, columns, { size, header: true });
  for (const cells of rows) {
    const h = rowHeight(cells, columns, size);
    if (cursor.y + h > CONTENT_BOTTOM) {
      cursor.page = cursor.newPage();
      cursor.y = CONTENT_TOP;
      drawRow(cursor, headerCells, columns, { size, header: true });
    }
    drawRow(cursor, cells, columns, { size, header: false, statusColor });
  }
  cursor.y += 8;
}

export function bulletList(cursor, items, { size = 9 } = {}) {
  for (const item of items) {
    const lines = wrapText(item, cursor.width - 2 * PAGE_MARGIN - 12, size);
    lines.forEach((line, k) => {
      ensureSpace(cursor, size * 1.35);
      if (k === 0) cursor.page.text(PAGE_MARGIN + 2, cursor.y + size, '\u2022', { size, color: QUIET });
      cursor.page.text(PAGE_MARGIN + 12, cursor.y + size, line, { size, color: INK });
      cursor.y += size * 1.35;
    });
  }
  cursor.y += 4;
}
