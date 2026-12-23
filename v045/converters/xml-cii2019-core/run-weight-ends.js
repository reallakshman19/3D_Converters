// Which part ends become a weighted rigid element of the Run although the weight review has no row for them.
// The Run gives a number to every unnumbered FLAN, VALV, RIGID and INST end that has a length, marks it rigid and leaves
// out elements of 6 mm or less (enrichment-run-parity.js, xml-cii-topology-tolerances.js). The review asked only about far
// ends the source numbers itself, so it missed: a valve's or instrument's unnumbered far end, a rigid end where the branch
// is connected (tee, closed end), and a rigid start with a pipe piece in front of it. It also asked about short pieces the
// CII does not get: the gasket after an unnumbered valve stood there with the valve's length.
const RIGID_TYPES = new Set(['FLAN', 'VALV', 'VLV', 'RIGID', 'INST']);
const FAR_END_TYPES = new Set(['VALV', 'VLV', 'INST']);
const SHORT_MM = 6;
const BLIND_GAP_MM = 6; // as in cii2019_weight_check.py
const PIPE_TYPES = new Set(['PIPE', 'ATTA', 'BRAN', 'ELBO', 'BEND', 'REDU', 'TEE', 'OLET']); // as in cii2019_plain_pipe.py

/** What a row the review did not have before stands for. */
export const RUN_END_NOTES = Object.freeze({
  far: '', connected: 'Rigid at the end of the branch', start: 'Piece in front of this part' });

function pointOf(text) {
  const values = String(text || '').trim().split(/[\s,]+/).map(Number);
  return values.length >= 3 && values.slice(0, 3).every(Number.isFinite) ? values : null;
}

function distance(a, b) {
  return a?.at && b?.at ? Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]) : null;
}

function readEnd(node, readText) {
  const read = (name) => String(readText(node, name) || '').trim();
  return { node, type: read('ComponentType').toUpperCase(), ref: read('ComponentRefNo').replace(/^=/, '').toUpperCase(),
    end: read('Endpoint'), number: Number(read('NodeNumber')), rigid: read('Rigid'), connected: read('ConnectionType') !== '',
    weight: read('Weight'), weighed: Number(read('Weight')) > 0, at: pointOf(read('Position')) };
}

/** The other end of the same part; null when the source names it more than once. */
function mateOf(end, ends) {
  const mates = end.ref ? ends.filter((other) => other !== end && other.ref === end.ref && other.end !== end.end && ['1', '2'].includes(other.end)) : [];
  return mates.length === 1 ? mates[0] : null;
}

/** The ends the Run has as nodes, each with the length of the element that stops there, and the ends of short pieces. */
function runNodes(ends) {
  const kept = [];
  const short = [];
  for (const end of ends) {
    if (end.type === 'GASK') continue;
    // A branch can start on an unnumbered node; the CII writer gives that one a number too.
    const numbered = end.number > 0 || (end.number < 0 && RIGID_TYPES.has(end.type)) || end === ends[0];
    if (!numbered) continue;
    const lengthMm = distance(kept.at(-1)?.end, end);
    if (lengthMm !== null && lengthMm <= SHORT_MM) short.push(end);
    else kept.push({ end, lengthMm });
  }
  return { kept, short };
}

/**
 * Whether the element that stops at this end is just a blind flange (FBLI) with a weight in the source. The CII engine then
 * writes the blind's weight (cii2019_weight_check.py, _blind_kg; the conditions here are the same), so there is nothing
 * to ask (Owner 23 Dec 2026: "Stop asking there").
 */
function isWeighedBlind(ends, before, end) {
  if (!before || end.weighed || (end.end !== '1' && end.type !== 'RIGID')) return false;
  const blind = ends.slice(ends.indexOf(before) + 1, ends.indexOf(end)).filter((other) => other.type === 'FBLI');
  const near = (a, b) => { const mm = distance(a, b); return mm !== null && mm <= BLIND_GAP_MM; };
  const weights = new Set(blind.filter((other) => other.weighed).map((other) => Number(other.weight)));
  return weights.size === 1 && new Set(blind.map((other) => other.ref)).size === 1
    && !blind.some((other) => other.weighed && other.rigid === '2')
    && (blind[0].end !== '1' || near(before, blind[0])) && near(blind.at(-1), end);
}

/** Whether the end belongs to pipe, a fitting or a support; a RIGID end is told by its part's other ends. */
function isPipeEnd(ends, end) {
  if (end.type !== 'RIGID') return PIPE_TYPES.has(end.type);
  const others = ends.filter((other) => end.ref && other.ref === end.ref && other.type !== 'RIGID');
  return others.length > 0 && others.every((other) => PIPE_TYPES.has(other.type));
}

/**
 * Whether the element that stops at this end holds no component: it is only pipe up to where a part starts. The CII engine
 * writes it as pipe (cii2019_plain_pipe.py, holds_only_pipe; the conditions here are the same), so there is nothing to ask.
 * Keep evidence of original parts even when preparation drops their nodes.
 */
function occupiedSpan(ends, before, end) {
  if (!before || end.end !== '1') return null;
  const between = ends.slice(ends.indexOf(before) + 1, ends.indexOf(end));
  const parts = between.filter(other => !isPipeEnd(ends, other));
  if (before.end === '1' && !isPipeEnd(ends, before)) parts.unshift(before);
  return { before, end, between, parts };
}

function isPlainPiece(span) {
  const { before, end, between, parts } = span;
  if (end.weighed || parts.length) return false;
  if (end.ref && [before, ...between].some((other) => other.ref === end.ref)) return false;
  return true;
}

function addedKind({ end, lengthMm }) {
  const rigid = end.rigid === '2' || (end.number < 0 && end.rigid === '' && RIGID_TYPES.has(end.type));
  if (!rigid || end.weighed || !(lengthMm > SHORT_MM)) return '';
  if (end.end === '1') return RIGID_TYPES.has(end.type) ? 'start' : '';
  if (end.end !== '2') return '';
  if (end.connected) return 'connected';
  return end.number < 0 && FAR_END_TYPES.has(end.type) ? 'far' : '';
}

/**
 * @param {object[]} nodes one branch's nodes, in source order
 * @param {(node: object, name: string) => string} readText
 * @returns {{added: Map<object, {kind: string, lengthMm: number}>, leftOut: Set<object>, blinds: Set<object>, plain: Set<object>}} `added`: ends
 *   to ask about; `leftOut`: ends on a piece the CII does not get (mostly 3 mm gaskets), so nothing to ask and no weight to
 *   give; `blinds`: ends whose element is a blind with a source weight, to ask about only if a weight was typed; `plain`: ends of a
 *   piece without a component, the same while the "Plain pipe as pipe" switch is on
 */
export function runWeightEnds(nodes, readText) {
  const ends = [...nodes].map((node) => readEnd(node, readText));
  const { kept, short } = runNodes(ends);
  const added = new Map();
  const blinds = new Set();
  const plain = new Set();
  const occupied = [];
  for (const [i, runNode] of kept.entries()) {
    if (isWeighedBlind(ends, kept[i - 1]?.end, runNode.end)) blinds.add(runNode.end.node);
    const span = occupiedSpan(ends, kept[i - 1]?.end, runNode.end);
    if (span?.parts.length) occupied.push(span);
    if (span && isPlainPiece(span)) plain.add(runNode.end.node);
    const kind = addedKind(runNode);
    if (!kind) continue;
    const own = kind === 'far' ? distance(mateOf(runNode.end, ends), runNode.end) : null;
    added.set(runNode.end.node, { kind, lengthMm: own > SHORT_MM ? own : runNode.lengthMm });
  }
  return { added, blinds, plain, occupied, leftOut: new Set(short.filter((end) => !end.weighed).map((end) => end.node)) };
}
