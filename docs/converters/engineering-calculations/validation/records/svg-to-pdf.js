// Draws the subset of SVG used by the engineering schematics (rect, line, circle, polygon, polyline, path with
// M/L/H/V/A/Z, text, arrow markers) onto a PDF page region. Anything outside that subset is skipped, never guessed.

import { textWidth } from './pdf-writer.js';

const ARROW_COLORS = Object.freeze({ 'arr-cyan': '#38bdf8', 'arr-amber': '#f59e0b', 'arr-pink': '#f472b6', 'arr-dim': '#94a3b8' });

// The app draws schematics on a dark panel. Records are printed, so the dark palette maps to a light one.
const PRINT_PALETTE = Object.freeze({
  '#0b1220': '#ffffff', '#0f172a': '#ffffff', '#1e293b': '#e2e8f0', '#334155': '#94a3b8', '#e2e8f0': '#0f172a',
  '#cbd5e1': '#1e293b', '#94a3b8': '#475569', '#64748b': '#475569', '#38bdf8': '#0369a1', '#34d399': '#047857',
  '#f59e0b': '#b45309', '#fbbf24': '#b45309', '#f472b6': '#be185d', '#f87171': '#b91c1c', '#a78bfa': '#6d28d9',
});
const forPrint = (color) => (color ? PRINT_PALETTE[color.toLowerCase()] ?? color : color);

function attrs(tag) {
  const out = {};
  for (const m of tag.matchAll(/([a-zA-Z][\w:-]*)="([^"]*)"/gu)) out[m[1]] = m[2];
  return out;
}

const decode = (s) => String(s).replace(/&lt;/gu, '<').replace(/&gt;/gu, '>').replace(/&quot;/gu, '"').replace(/&#39;/gu, "'").replace(/&amp;/gu, '&');
const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const paint = (v) => (v && v !== 'none' && v.startsWith('#') ? forPrint(v) : null);

function viewBoxOf(svg) {
  const vb = svg.match(/<svg[^>]*viewBox="([^"]+)"/u)?.[1]?.split(/[\s,]+/u).map(Number);
  return vb && vb.length === 4 ? vb : [0, 0, 540, 310];
}

function arcPoints(x0, y0, rx, ry, largeArc, sweep, x1, y1) {
  // Endpoint arc to centre form (SVG spec F.6.5), sampled as 16 segments. Rotation is not used by the schematics.
  const dx = (x0 - x1) / 2; const dy = (y0 - y1) / 2;
  let r = Math.max(Math.abs(rx), 1e-9); const lambda = (dx * dx + dy * dy) / (r * r);
  if (lambda > 1) r *= Math.sqrt(lambda);
  const sign = largeArc === sweep ? -1 : 1;
  const k = sign * Math.sqrt(Math.max(0, (r * r * r * r - r * r * dy * dy - r * r * dx * dx) / (r * r * dy * dy + r * r * dx * dx || 1)));
  const cx = k * dy + (x0 + x1) / 2; const cy = -k * dx + (y0 + y1) / 2;
  const a0 = Math.atan2(y0 - cy, x0 - cx); let a1 = Math.atan2(y1 - cy, x1 - cx);
  if (sweep && a1 < a0) a1 += 2 * Math.PI;
  if (!sweep && a1 > a0) a1 -= 2 * Math.PI;
  return Array.from({ length: 16 }, (_, i) => { const a = a0 + ((a1 - a0) * (i + 1)) / 16; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
}

export function pathToSubpaths(d) {
  const tokens = String(d).match(/[MLHVAZmlhvaz]|-?\d*\.?\d+(?:e-?\d+)?/gu) ?? [];
  const subpaths = []; let current = null; let cmd = null; let x = 0; let y = 0; let i = 0;
  const next = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[A-Za-z]/u.test(tokens[i])) cmd = tokens[i++];
    const upper = cmd?.toUpperCase();
    const rel = cmd !== upper;
    if (upper === 'Z') { if (current) current.closed = true; continue; }
    if (upper === 'M') { x = (rel ? x : 0) + next(); y = (rel ? y : 0) + next(); current = { points: [[x, y]], closed: false }; subpaths.push(current); cmd = rel ? 'l' : 'L'; continue; }
    if (!current) return subpaths;
    if (upper === 'L') { x = (rel ? x : 0) + next(); y = (rel ? y : 0) + next(); current.points.push([x, y]); }
    else if (upper === 'H') { x = (rel ? x : 0) + next(); current.points.push([x, y]); }
    else if (upper === 'V') { y = (rel ? y : 0) + next(); current.points.push([x, y]); }
    else if (upper === 'A') {
      const rx = next(); const ry = next(); next(); const large = next(); const sweep = next();
      const nx = (rel ? x : 0) + next(); const ny = (rel ? y : 0) + next();
      current.points.push(...arcPoints(x, y, rx, ry, large, sweep, nx, ny)); x = nx; y = ny;
    } else i += 1;
  }
  return subpaths;
}

function arrowHead(page, [x0, y0], [x1, y1], color, map) {
  const ang = Math.atan2(y1 - y0, x1 - x0); const s = 7;
  const pts = [[x1, y1], [x1 - s * Math.cos(ang - 0.45), y1 - s * Math.sin(ang - 0.45)], [x1 - s * Math.cos(ang + 0.45), y1 - s * Math.sin(ang + 0.45)]];
  page.polygon(pts.map(([px, py]) => map(px, py)), { fill: color });
}

function markerColor(ref) { return forPrint(ARROW_COLORS[String(ref ?? '').match(/#([\w-]+)/u)?.[1]] ?? null); }

function drawShape(page, name, a, map, scale) {
  const fill = paint(a.fill); const stroke = paint(a.stroke); const width = n(a['stroke-width'], 1) * scale;
  if (name === 'rect') { const [x, y] = map(n(a.x), n(a.y)); page.rect(x, y, n(a.width) * scale, n(a.height) * scale, { fill, stroke, width }); return; }
  if (name === 'circle') {
    const pts = Array.from({ length: 24 }, (_, k) => map(n(a.cx) + n(a.r) * Math.cos((k * Math.PI) / 12), n(a.cy) + n(a.r) * Math.sin((k * Math.PI) / 12)));
    page.polygon(pts, { fill, stroke, width }); return;
  }
  let subpaths;
  if (name === 'line') subpaths = [{ points: [[n(a.x1), n(a.y1)], [n(a.x2), n(a.y2)]], closed: false }];
  else if (name === 'polygon' || name === 'polyline') {
    const nums = String(a.points ?? '').split(/[\s,]+/u).filter(Boolean).map(Number);
    subpaths = [{ points: Array.from({ length: Math.floor(nums.length / 2) }, (_, k) => [nums[2 * k], nums[2 * k + 1]]), closed: name === 'polygon' }];
  } else subpaths = pathToSubpaths(a.d);
  for (const sp of subpaths) {
    page.polygon(sp.points.map(([px, py]) => map(px, py)), { fill: sp.closed ? fill : null, stroke: stroke ?? (sp.closed ? null : '#475569'), width, closed: sp.closed });
    const end = markerColor(a['marker-end']); const start = markerColor(a['marker-start']);
    if (end && sp.points.length > 1) arrowHead(page, sp.points.at(-2), sp.points.at(-1), end, map);
    if (start && sp.points.length > 1) arrowHead(page, sp.points[1], sp.points[0], start, map);
  }
}

function drawText(page, a, content, { map, scale, box }) {
  const size = n(a['font-size'], 14) * scale; const bold = Number(a['font-weight']) >= 600;
  const value = decode(content.replace(/<[^>]+>/gu, ''));
  const anchor = a['text-anchor'] === 'middle' ? 'middle' : a['text-anchor'] === 'end' ? 'end' : 'start';
  const [tx, ty] = map(n(a.x), n(a.y));
  // Keep a label inside the drawing frame when the schematic's own label would run past its edge.
  const width = textWidth(value, size, bold);
  const left = anchor === 'middle' ? tx - width / 2 : anchor === 'end' ? tx - width : tx;
  const shift = Math.max(0, box.left + 4 - left) - Math.max(0, left + width - (box.right - 4));
  page.text(left + shift, ty, value, { size, bold, color: paint(a.fill) ?? '#0f172a', anchor: 'start' });
}

// Draw `svg` scaled to fit width `w` with its top-left at (x, y). Returns the drawn height.
export function drawSvgOnPage(page, svg, { x, y, w }) {
  const [vx, vy, vw, vh] = viewBoxOf(svg); const scale = w / vw;
  const map = (px, py) => [x + (px - vx) * scale, y + (py - vy) * scale];
  const box = { left: x, right: x + w };
  const body = svg.replace(/<defs>[\s\S]*?<\/defs>/gu, '');
  for (const m of body.matchAll(/<(rect|line|circle|polygon|polyline|path)\b[^>]*>|<text\b([^>]*)>([\s\S]*?)<\/text>/gu)) {
    if (m[1]) drawShape(page, m[1], attrs(m[0]), map, scale);
    else drawText(page, attrs(`<t ${m[2]}>`), m[3], { map, scale, box });
  }
  return vh * scale;
}
