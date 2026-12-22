// Minimal dependency-free PDF writer for validation records: text in the two standard Helvetica faces,
// lines, rectangles and polygons on A4 pages. Coordinates are top-left based, in points.
// Output is deterministic for the same drawing calls (no dates or random ids), so records can be regenerated and diffed.

export const A4 = Object.freeze({ width: 595.28, height: 841.89 });

const HELVETICA_WIDTHS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

const WIN_ANSI_EXTRA = Object.freeze({
  '\u2014': 0x97, '\u2013': 0x96, '\u2019': 0x92, '\u2018': 0x91, '\u201c': 0x93, '\u201d': 0x94,
  '\u2022': 0x95, '\u2026': 0x85, '\u20ac': 0x80, '\u2030': 0x89,
});

const ASCII_FALLBACK = Object.freeze({
  '\u2264': '<=', '\u2265': '>=', '\u2260': '!=', '\u2248': '~', '\u2192': '->', '\u2190': '<-', '\u221a': 'sqrt',
  '\u0394': 'Delta', '\u2206': 'Delta', '\u03b4': 'delta', '\u03c0': 'pi', '\u03c3': 'sigma', '\u03c6': 'phi',
  '\u03b8': 'theta', '\u03b3': 'gamma', '\u03c1': 'rho', '\u03b1': 'alpha', '\u03b2': 'beta', '\u03b5': 'eps',
  '\u03bb': 'lambda', '\u03c8': 'psi', '\u03a8': 'Psi', '\u03a9': 'Omega', '\u03c9': 'omega', '\u03c4': 'tau',
  '\u03b7': 'eta', '\u03bd': 'nu', '\u03be': 'xi', '\u03bc': '\u00b5', '\u22c5': '\u00b7', '\u2212': '-',
  '\u2032': "'", '\u2033': '"', '\u2211': 'sum', '\u221e': 'inf',
});

// Map a Unicode string to WinAnsi byte codes; characters with no WinAnsi glyph get an ASCII spelling.
export function toWinAnsiCodes(text) {
  const codes = [];
  for (const ch of String(text ?? '')) {
    const cp = ch.codePointAt(0);
    if (cp >= 32 && cp <= 126) codes.push(cp);
    else if (cp >= 0xa0 && cp <= 0xff) codes.push(cp);
    else if (WIN_ANSI_EXTRA[ch]) codes.push(WIN_ANSI_EXTRA[ch]);
    else if (ASCII_FALLBACK[ch]) codes.push(...toWinAnsiCodes(ASCII_FALLBACK[ch]));
    else if (cp === 10 || cp === 9) codes.push(32);
    else codes.push(63);
  }
  return codes;
}

function glyphWidth(code) {
  if (code >= 32 && code <= 126) return HELVETICA_WIDTHS[code - 32];
  return 556;
}

export function textWidth(text, size, bold = false) {
  const units = toWinAnsiCodes(text).reduce((sum, code) => sum + glyphWidth(code), 0);
  return (units * size * (bold ? 1.05 : 1)) / 1000;
}

function pdfString(text) {
  const codes = toWinAnsiCodes(text);
  return `(${codes.map((c) => (c === 40 || c === 41 || c === 92 ? `\\${String.fromCharCode(c)}` : c < 32 || c > 126 ? `\\${c.toString(8).padStart(3, '0')}` : String.fromCharCode(c))).join('')})`;
}

const num = (v) => (Math.round(v * 100) / 100).toString();

export function parseColor(color, fallback = [0, 0, 0]) {
  const hex = String(color ?? '').trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/iu);
  if (!hex) return fallback;
  const h = hex[1].length === 3 ? hex[1].split('').map((c) => c + c).join('') : hex[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
}

function colorOps(fill, stroke) {
  const ops = [];
  if (fill) ops.push(`${parseColor(fill).map(num).join(' ')} rg`);
  if (stroke) ops.push(`${parseColor(stroke).map(num).join(' ')} RG`);
  return ops;
}

function createPage(height) {
  const ops = [];
  const y = (v) => num(height - v);
  return {
    ops,
    text(x, top, value, { size = 10, bold = false, color = '#1e293b', anchor = 'start' } = {}) {
      const w = textWidth(value, size, bold);
      const left = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
      ops.push('BT', ...colorOps(color), `/${bold ? 'F2' : 'F1'} ${num(size)} Tf`, `${num(left)} ${y(top)} Td`, `${pdfString(value)} Tj`, 'ET');
      return w;
    },
    line(x1, y1, x2, y2, { color = '#94a3b8', width = 0.75, dash = null } = {}) {
      ops.push('q', ...colorOps(null, color), `${num(width)} w`, dash ? `[${dash.map(num).join(' ')}] 0 d` : '[] 0 d', `${num(x1)} ${y(y1)} m ${num(x2)} ${y(y2)} l S`, 'Q');
    },
    rect(x, top, w, h, { fill = null, stroke = null, width = 0.75 } = {}) {
      const paint = fill && stroke ? 'B' : fill ? 'f' : 'S';
      ops.push('q', ...colorOps(fill, stroke), `${num(width)} w`, `${num(x)} ${y(top + h)} ${num(w)} ${num(h)} re ${paint}`, 'Q');
    },
    polygon(points, { fill = null, stroke = null, width = 0.75, closed = true } = {}) {
      if (points.length < 2) return;
      const path = points.map(([px, py], i) => `${num(px)} ${y(py)} ${i === 0 ? 'm' : 'l'}`).join(' ');
      const paint = closed ? (fill && stroke ? 'b' : fill ? 'f' : 's') : 'S';
      ops.push('q', ...colorOps(fill, stroke), `${num(width)} w`, `${path} ${paint}`, 'Q');
    },
  };
}

export function createPdfDocument({ width = A4.width, height = A4.height, title = '' } = {}) {
  const pages = [];
  return {
    width,
    height,
    addPage() {
      const page = createPage(height);
      pages.push(page);
      return page;
    },
    toBytes() {
      return serialize(pages, width, height, title);
    },
  };
}

function serialize(pages, width, height, title) {
  const objects = [];
  const add = (body) => { objects.push(body); return objects.length; };
  const catalog = add(null);
  const pagesRef = add(null);
  const font1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const font2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const info = add(`<< /Title ${pdfString(title)} /Producer (3D_Converters validation records) >>`);
  const kids = pages.map((page) => {
    const stream = page.ops.join('\n');
    const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    return add(`<< /Type /Page /Parent ${pagesRef} 0 R /MediaBox [0 0 ${num(width)} ${num(height)}] /Resources << /Font << /F1 ${font1} 0 R /F2 ${font2} 0 R >> >> /Contents ${content} 0 R >>`);
  });
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesRef} 0 R >>`;
  objects[pagesRef - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  let out = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const offset = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(out, (ch) => ch.charCodeAt(0) & 0xff);
}
