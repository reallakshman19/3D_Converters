export function svgEsc(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function numVal(raw, fallback = null) {
  const n = Number(raw);
  return raw !== '' && raw !== null && raw !== undefined && Number.isFinite(n) ? n : fallback;
}

export function fmtDim(value, unit = '', fallback = '?') {
  const n = numVal(value, null);
  if (n === null) return fallback;
  const txt = Math.abs(n) >= 1e4 || (Math.abs(n) > 0 && Math.abs(n) < 0.01)
    ? n.toPrecision(4)
    : Number(n.toFixed(2)).toString();
  return unit ? `${txt} ${unit}` : txt;
}

export function svgDefs() {
  return `<defs>
    <marker id="arr-cyan" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8"/></marker>
    <marker id="arr-amber" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#f59e0b"/></marker>
    <marker id="arr-pink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#f472b6"/></marker>
    <marker id="arr-dim" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#94a3b8"/></marker>
  </defs>`;
}

export function svgText(x, y, text, { fill = '#e2e8f0', anchor = 'start', weight = '600', size = 14 } = {}) {
  const fontSize = Math.max(14, Number(size) || 14);
  return `<text x="${x}" y="${y}" fill="${fill}" text-anchor="${anchor}" font-family="ui-sans-serif,system-ui,sans-serif" font-size="${fontSize}" font-weight="${weight}">${svgEsc(text)}</text>`;
}

export function svgDimLine(x1, y1, x2, y2, label, { lx, ly, anchor = 'middle', fill = '#cbd5e1' } = {}) {
  const mx = lx ?? (x1 + x2) / 2;
  const my = ly ?? (y1 + y2) / 2 - 8;
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#94a3b8" stroke-width="1.5" marker-start="url(#arr-dim)" marker-end="url(#arr-dim)"/>${svgText(mx, my, label, { fill, anchor })}`;
}

export function wrapSchematicFigure(title, subtitle, bodySvg, { isPlaceholder = false, statusText = '', statusKind = 'ok' } = {}) {
  const badge = isPlaceholder
    ? '<span class="engineering-schematic-badge warn">Incomplete / awaiting inputs</span>'
    : statusText
      ? `<span class="engineering-schematic-badge ${statusKind === 'warn' ? 'warn' : 'ok'}">${svgEsc(statusText)}</span>`
      : '<span class="engineering-schematic-badge info">Live parametric geometry</span>';
  return `<section class="engineering-schematic-card" aria-label="${svgEsc(title)} parametric pictorial">
    <div class="engineering-schematic-head">
      <div><h4>${svgEsc(title)}</h4><small>${svgEsc(subtitle)}</small></div>
      ${badge}
    </div>
    <svg class="engineering-schematic-svg" viewBox="0 0 540 310" width="100%" role="img" aria-label="${svgEsc(title)} diagram">
      <rect x="2" y="2" width="536" height="306" rx="10" fill="#0b1220" stroke="#334155" stroke-width="1.5"/>
      ${svgDefs()}
      ${bodySvg}
    </svg>
  </section>`;
}
