import { fmtDim, numVal, svgText, wrapSchematicFigure } from './svg-primitives.js';

// Empirical weight: the component on a scale pan, and each prediction as a bar once the estimate has run.

const BODY = '#38bdf8';
const DIM = '#cbd5e1';
const RESULT = '#34d399';
const PARTS = Object.freeze([['band', 'size equation', '#38bdf8'], ['ratio', 'other ratings', '#f59e0b'], ['cross', 'size-rating grid', '#f472b6']]);

function endFlanges() {
  return [62, 206].map((x) => `<rect x="${x}" y="104" width="14" height="76" fill="#334155" stroke="${BODY}" stroke-width="2"/>`).join('');
}

function componentShape(typeDesc, flanged) {
  const name = String(typeDesc ?? '').toLowerCase();
  if (name.includes('flange') && !name.includes('flanged') && !name.includes('valve')) {
    const bore = name.includes('blind') ? '' : '<rect x="124" y="98" width="34" height="88" fill="#0f172a" stroke="#475569"/>';
    return `<rect x="86" y="146" width="110" height="40" fill="#1e293b" stroke="${BODY}" stroke-width="2"/><rect x="112" y="98" width="58" height="48" fill="#1e293b" stroke="${BODY}" stroke-width="2"/>${bore}`;
  }
  if (name.includes('blind') && !name.includes('flange')) {
    return `<rect x="82" y="108" width="48" height="64" fill="#1e293b" stroke="${BODY}" stroke-width="2"/><rect x="152" y="108" width="48" height="64" fill="#1e293b" stroke="${BODY}" stroke-width="2"/><rect x="164" y="124" width="24" height="32" fill="#0f172a" stroke="#475569"/><rect x="130" y="134" width="22" height="12" fill="#334155" stroke="${BODY}" stroke-width="1.5"/>`;
  }
  if (!name) return `<rect x="86" y="100" width="110" height="86" fill="#1e293b" stroke="#475569" stroke-width="2" stroke-dasharray="7 5"/>${svgText(141, 148, '?', { anchor: 'middle', fill: DIM, size: 22 })}`;
  return `<polygon points="76,112 141,142 76,172" fill="#1e293b" stroke="${BODY}" stroke-width="2"/>
    <polygon points="206,112 141,142 206,172" fill="#1e293b" stroke="${BODY}" stroke-width="2"/>
    <line x1="141" y1="142" x2="141" y2="96" stroke="${BODY}" stroke-width="3"/><rect x="117" y="86" width="48" height="10" fill="#334155" stroke="${BODY}" stroke-width="1.5"/>${flanged ? endFlanges() : ''}`;
}

function predictionBars(out) {
  const found = PARTS.filter(([key]) => numVal(out.predictions?.[key]) !== null);
  if (!found.length) {
    const range = Array.isArray(out.validatedRange) ? `Valid for NPS ${out.validatedRange.join(' to ')}` : 'Read straight from the weight master';
    return svgText(280, 196, range, { fill: DIM });
  }
  const top = Math.max(out.weightKg, ...found.map(([key]) => out.predictions[key]));
  return found.map(([key, label, color], k) => {
    const y = 176 + k * 42;
    const w = (out.predictions[key] / top) * 236;
    return `${svgText(280, y, `${label}: ${fmtDim(out.predictions[key], 'kg')}`, { fill: color })}<rect x="280" y="${y + 6}" width="${w.toFixed(1)}" height="11" fill="${color}" fill-opacity="0.5" stroke="${color}"/>`;
  }).join('');
}

// Long catalog names wrap onto a second line instead of running off the picture.
function wrapName(name, max = 31) {
  const words = String(name || '?').split(/\s+/u);
  const rows = [''];
  for (const word of words) {
    const last = rows.length - 1;
    if (rows[last] && `${rows[last]} ${word}`.length > max && rows.length < 2) rows.push(word);
    else rows[last] = `${rows[last]} ${word}`.trim();
  }
  return rows.map((row) => (row.length > max + 3 ? `${row.slice(0, max)}...` : row));
}

export function renderEmpiricalWeightSvg(values = {}, units = {}, result = null) {
  const out = result?.ok ? result.outputs : null;
  const target = String(values.target || '');
  const size = numVal(values.ns) !== null ? `NPS ${numVal(values.ns)}` : numVal(values.dn) !== null ? `DN ${numVal(values.dn)}` : 'Size ?';
  const names = wrapName(values.typeDesc).map((row, k) => svgText(280, 48 + k * 19, row, { fill: '#e2e8f0' })).join('');
  const ends = target.startsWith('BW') ? 'butt-weld ends' : target ? 'RF / RTJ ends' : 'ends ?';
  const body = `${componentShape(values.typeDesc, target.startsWith('RF'))}
    <rect x="48" y="188" width="186" height="8" fill="#475569"/><polygon points="96,232 141,196 186,232" fill="#1e293b" stroke="#475569" stroke-width="2"/>
    <rect x="72" y="232" width="138" height="38" fill="#0f172a" stroke="${out ? RESULT : '#475569'}" stroke-width="2"/>
    ${svgText(141, 257, out ? fmtDim(out.weightKg, 'kg') : '? kg', { anchor: 'middle', fill: out ? RESULT : DIM, size: 18 })}
    ${names}${svgText(280, 92, `Class ${numVal(values.rating, '?')}, ${size}`, { fill: DIM })}${svgText(280, 113, ends, { fill: DIM })}
    ${out ? `${svgText(280, 142, `From: ${out.approach} (${out.confidence})`, { fill: RESULT })}${predictionBars(out)}` : ''}`;
  const isPlaceholder = !target || !values.typeDesc || numVal(values.rating) === null || (numVal(values.ns) === null && numVal(values.dn) === null);
  return wrapSchematicFigure('Component weight estimate', 'An estimate from the weight master, not a vendor weight',
    body, { isPlaceholder, statusText: out ? `About ${fmtDim(out.weightKg, 'kg')}` : '' });
}
