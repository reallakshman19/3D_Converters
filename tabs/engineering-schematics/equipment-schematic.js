import { fmtDim, svgText, wrapSchematicFigure } from './svg-primitives.js';

function triadSvg(vertAxis, shaftAxis, extraLabel) {
  const vx = 86;
  const vy = 228;
  return `
    <g aria-label="Coordinate axes triad">
      <line x1="${vx}" y1="${vy}" x2="${vx}" y2="162" stroke="#34d399" stroke-width="2.2" marker-end="url(#arr-cyan)"/>
      <line x1="${vx}" y1="${vy}" x2="152" y2="${vy}" stroke="#38bdf8" stroke-width="2.2" marker-end="url(#arr-cyan)"/>
      <line x1="${vx}" y1="${vy}" x2="54" y2="262" stroke="#f59e0b" stroke-width="2" marker-end="url(#arr-amber)"/>
      ${svgText(vx + 8, 168, `Vert: ${vertAxis || '?'}`, { fill: '#34d399' })}
      ${svgText(158, vy + 5, `Shaft: ${shaftAxis || '?'}`, { fill: '#38bdf8' })}
      ${svgText(26, 286, extraLabel, { fill: '#fbbf24' })}
    </g>
  `;
}

function parseNozzlePreview(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function drawNozzles(nozzles) {
  if (!nozzles.length) {
    return svgText(330, 165, 'No nozzles in table yet', { anchor: 'middle', fill: '#f59e0b' });
  }
  const visible = nozzles.slice(0, 4);
  const startX = 240;
  const stepX = Math.min(82, Math.floor(220 / Math.max(1, visible.length)));
  return visible.map((n, idx) => {
    const x = startX + idx * stepX;
    const label = n?.id || `N${idx + 1}`;
    const size = n?.nominalSizeIn ? `${n.nominalSizeIn}"` : n?.nominalDiameterMm ? `DN${n.nominalDiameterMm}` : '';
    const fMag = Array.isArray(n?.forceN) ? Math.hypot(...n.forceN.map(Number).map((v) => (Number.isFinite(v) ? v : 0))).toFixed(0) : '?';
    return `
      <rect x="${x - 14}" y="94" width="28" height="32" fill="#1e293b" stroke="#34d399" stroke-width="1.8"/>
      <line x1="${x}" y1="54" x2="${x}" y2="90" stroke="#f472b6" stroke-width="2" marker-end="url(#arr-pink)"/>
      ${svgText(x, 46, `${label} ${size}`, { anchor: 'middle', fill: '#34d399' })}
      ${svgText(x, 152, `${fMag} N`, { anchor: 'middle', fill: '#f472b6' })}
    `;
  }).join('') + (nozzles.length > 4 ? svgText(485, 198, `+${nozzles.length - 4} more`, { anchor: 'end', fill: '#cbd5e1' }) : '');
}

// Badge colour follows the result: amber when the check fails or a utilization is above 1.
export function nozzleStatusKind(o = {}) {
  if (o.allChecksPass === false) return 'warn';
  const util = o.governingUtilization ?? o.combinedResultantUtilization
    ?? (o.combinedPercent !== undefined ? Number(o.combinedPercent) / 100 : undefined);
  return Number.isFinite(util) && util > 1 ? 'warn' : 'ok';
}

export function renderEquipmentNozzleSvg(id, values = {}, result = null) {
  const nozzles = parseNozzlePreview(values.nozzles);
  const vert = values.modelVerticalAxis || '?';
  const shaft = values.shaftAxis || values.equipmentCenterlineAxis || (values.pumpArrangement === 'VERTICAL_INLINE' ? 'Vert Z' : '?');
  const mult = values.allowableMultiplier ?? values.allowableIncreaseFactor;
  const isVert = values.pumpArrangement === 'VERTICAL_INLINE';
  const o = result?.outputs ?? {};
  const utilTxt = o.governingUtilization !== undefined
    ? `Max Util ${(o.governingUtilization * 100).toFixed(1)}%`
    : o.combinedResultantUtilization !== undefined
      ? `Comb ${(o.combinedResultantUtilization * 100).toFixed(1)}%`
      : o.combinedPercent !== undefined
        ? `Comb ${Number(o.combinedPercent).toFixed(1)}%`
        : '';
  const body = `
    <rect x="${isVert ? 275 : 210}" y="${isVert ? 98 : 126}" width="${isVert ? 110 : 260}" height="${isVert ? 130 : 88}" rx="14" fill="#1e293b" stroke="#38bdf8" stroke-width="2.2"/>
    ${svgText(340, 242, `Allowable Factor × ${fmtDim(mult)} | ${nozzles.length} nozzle(s)`, { anchor: 'middle', fill: '#e2e8f0' })}
    ${drawNozzles(nozzles)}
    ${triadSvg(vert, shaft, isVert ? 'Vertical In-Line' : '3D Global Frame')}
  `;
  const title = id.includes('API610') ? 'API 610 Pump Nozzle Loads' : id.includes('API617') ? 'API 617 Compressor Casing' : 'NEMA SM 23 Steam Turbine';
  return wrapSchematicFigure(title, 'Axis mapping + individual/combined nozzle vectors', body, { isPlaceholder: !nozzles.length, statusText: utilTxt, statusKind: nozzleStatusKind(o) });
}
