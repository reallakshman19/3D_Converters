import { fmtDim, numVal, svgDimLine, svgText, wrapSchematicFigure } from './svg-primitives.js';

// AIV: one source valve, the run to one welded discontinuity, and the LOF there. With a result it shows the
// discontinuity with the highest LOF; before that, the first source-to-discontinuity row entered.
// Rows are plain objects keyed by the AIV table headers.

const PIPE = '#38bdf8';
const WELD = '#f59e0b';
const SOUND = '#f472b6';
const FLOW = '#34d399';
const DIM = '#cbd5e1';
const BAD = '#f87171';

export function governingAivAssessment(result) {
  const rows = result?.ok ? result.outputs?.assessmentResults ?? [] : [];
  return rows.reduce((best, row) => (numVal(row.lof) !== null && (!best || row.lof > best.lof) ? row : best), null);
}

export function loudestAivSource(assessment) {
  return (assessment?.sourceContributionsAtPoint ?? [])
    .reduce((best, row) => (!best || row.pointPwlDb > best.pointPwlDb ? row : best), null);
}

function pickPair({ sources = [], assessments = [], relationships = [] }, governing) {
  const sourceId = loudestAivSource(governing)?.sourceCanonicalId;
  const link = governing
    ? relationships.find((r) => r['Assessment Canonical ID'] === governing.assessmentCanonicalId
      && r['Operating Case'] === governing.caseId && (!sourceId || r['Source Canonical ID'] === sourceId))
    : relationships[0];
  const source = sources.find((s) => s['Source Canonical ID'] === link?.['Source Canonical ID'] && s['Operating Case'] === link?.['Operating Case'])
    ?? (governing ? null : sources[0]);
  const weld = assessments.find((a) => a['Assessment Canonical ID'] === (governing?.assessmentCanonicalId ?? link?.['Assessment Canonical ID']))
    ?? (governing ? null : assessments[0]);
  return { link: link ?? {}, source: source ?? {}, weld: weld ?? {} };
}

const dim = (row, key) => fmtDim(row[key], row[`${key} Unit`]);
const words = (text) => String(text || '?').toLowerCase().replace(/_/gu, ' ').slice(0, 30);

function pressureText(source, side) {
  const basis = String(source[`${side} Pressure Basis`] || '').toLowerCase();
  return `${dim(source, `${side} Pressure`)}${basis ? ` ${basis}` : ''}`;
}

function resultLines(governing) {
  if (!governing) return '';
  const color = governing.lof >= 1 ? BAD : FLOW;
  const swl = numVal(loudestAivSource(governing)?.effectiveSourcePwlDb);
  const at = numVal(governing.combinedPointPwlDb);
  return `${swl === null ? '' : svgText(22, 74, `${swl.toFixed(1)} dB at the valve`, { fill: SOUND })}
    ${at === null ? '' : svgText(520, 74, `${at.toFixed(1)} dB at the weld`, { anchor: 'end', fill: SOUND })}
    ${svgText(520, 34, `LOF ${governing.lof.toFixed(2)}`, { anchor: 'end', fill: color, size: 18 })}`;
}

export function renderAivScreeningSvg(tables = {}, result = null) {
  const governing = governingAivAssessment(result);
  const { link, source, weld } = pickPair(tables, governing);
  const waves = [176, 206, 236, 266, 296].map((x) => `<polyline points="${x},126 ${x + 9},140 ${x},154" fill="none" stroke="${SOUND}" stroke-width="2"/>`).join('');
  const body = `
    <polygon points="70,120 110,140 70,160" fill="#1e293b" stroke="${PIPE}" stroke-width="2"/>
    <polygon points="150,120 110,140 150,160" fill="#1e293b" stroke="${PIPE}" stroke-width="2"/>
    <rect x="22" y="126" width="48" height="28" fill="#1e293b" stroke="${PIPE}" stroke-width="2"/>
    <rect x="150" y="122" width="368" height="36" fill="#1e293b" stroke="${PIPE}" stroke-width="2"/>
    <rect x="374" y="88" width="22" height="34" fill="#1e293b" stroke="${WELD}" stroke-width="2"/>
    <line x1="366" y1="122" x2="404" y2="122" stroke="${WELD}" stroke-width="5"/>${waves}
    <line x1="330" y1="140" x2="500" y2="140" stroke="${FLOW}" stroke-width="2.4" marker-end="url(#arr-cyan)"/>
    ${svgText(22, 104, words(source['Source Device Type']), { fill: DIM })}
    ${svgDimLine(150, 184, 385, 184, `Distance ${dim(link, 'Physical Distance')}`, { ly: 204 })}
    ${svgText(22, 234, `W = ${numVal(source['Mass Flow'], '?')} ${source['Mass Flow Unit'] ?? ''}`, { fill: FLOW })}
    ${svgText(22, 256, `P1 = ${pressureText(source, 'Upstream')}`, { fill: DIM })}
    ${svgText(22, 278, `P2 = ${pressureText(source, 'Downstream')}`, { fill: DIM })}
    ${svgText(290, 234, words(weld['Assessment Type']), { fill: WELD })}
    ${svgText(290, 256, `Main ${dim(weld, 'Main Outside Diameter')}, wall ${dim(weld, 'Main Wall Thickness')}`, { fill: DIM })}
    ${svgText(290, 278, `Branch ${dim(weld, 'Branch Outside Diameter')}`, { fill: DIM })}${resultLines(governing)}`;
  const isPlaceholder = [source['Mass Flow'], link['Physical Distance'], weld['Main Outside Diameter']].some((v) => numVal(v) === null);
  const statusText = governing ? `Highest LOF ${governing.lof.toFixed(2)}` : '';
  return wrapSchematicFigure('Acoustic-induced vibration', governing ? 'Source valve and the discontinuity with the highest LOF' : 'Source valve, run length and welded discontinuity',
    body, { isPlaceholder, statusText, statusKind: governing?.lof >= 1 ? 'warn' : 'ok' });
}
