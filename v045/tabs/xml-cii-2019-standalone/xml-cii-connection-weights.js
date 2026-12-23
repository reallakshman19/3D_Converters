// Weights the app matched to a branch's own connection node (type RIGID) are no component's (found 23 Dec 2026: the check
// of 22 Dec took them for lost weights, so a default Run of Benchmarks/enriched made no CII).
// AVEVA gives each branch a RIGID node at its start and at its end, with no weight and one reference for both. The weight
// master match takes them for one part as long as the whole branch. They have no CII element: the short drop removes the
// end one beside the last part, and no element ends at a branch's first node.
// Such a weight is only listed in the Run log, when all of this holds; else it is refused as before:
//   - the source gives that connection no weight;
//   - nobody typed or picked it in the weight review (overrides.rigidWeight);
//   - the part beside it has its own weight in the CII (for a first node the CII engine checks this).
import { xmlCiiRigidWeightOverrideForNode } from '../../converters/xml-cii2019-core/weight-match-model.js';
import { weightedNodes } from './xml-cii-weight-custody.js';

export const CONNECTION_WEIGHTS_KEY = 'connectionWeightsMatchedByApp';
export const BLIND_BRANCH_WEIGHTS_KEY = 'weightsMatchedByAppBesideBlinds';

const localName = (node) => node.nodeName.replace(/^.*:/, '');
const childrenOf = (el, name) => [...el.childNodes].filter((n) => n.nodeType === 1 && localName(n) === name);
const first = (text) => String(text ?? '').split('|')[0].trim();
const read = (el, name) => childrenOf(el, name)[0]?.textContent.trim() ?? '';
const partKey = (branch, reference) => JSON.stringify([branch, reference]);

/** The parts whose weight a person typed or picked in the review; its keys are on the source XML's nodes. */
function chosenParts(sourceText, config) {
  const chosen = new Set();
  if (!Object.keys(config?.overrides?.rigidWeight || {}).length) return chosen;
  const doc = new DOMParser().parseFromString(String(sourceText || ''), 'application/xml');
  for (const branch of [...doc.getElementsByTagName('Branch')]) {
    const name = read(branch, 'Branchname');
    childrenOf(branch, 'Node').forEach((node, i) => {
      if (xmlCiiRigidWeightOverrideForNode(name, node, config, i) !== null) chosen.add(partKey(first(name), first(read(node, 'ComponentRefNo'))));
    });
  }
  return chosen;
}

/** Whether the node a removed connection went into has a weight of its own that is still in the prepared XML. */
function besideWeightedPart(node, before, after, dropped) {
  const at = before.findIndex((n) => ['branch', 'nodeNumber', 'reference', 'endpoint', 'weight'].every((key) => n[key] === node[key]));
  const drop = dropped.filter((d) => first(d.branchName) === node.branch && String(d.NodeNumber) === node.nodeNumber);
  const part = at > 0 ? before[at - 1] : null;
  return drop.length === 1 && Boolean(part) && part.branch === node.branch && part.nodeNumber === String(drop[0].into)
    && part.reference !== node.reference
    && after.some((n) => n.rigid && n.branch === part.branch && n.reference === part.reference && n.endpoint === part.endpoint && n.weight === part.weight);
}

/**
 * Splits the app's own matches on branch connections from the lost weights.
 * @param {{lost: object[], added: object[], sourceText: string, beforeDrop: string|null, preparedText: string,
 *   dropped: object[], config: object}} run `added`: startWeightsAddedByApp's rows; `dropped`: the short drop's record.
 * @returns {{lost: object[], listed: object[], starts: object[]}} `listed`: end connections to name in the Run log;
 *   `starts`: first nodes, for the engine, which lists one when the element after it has its own weight.
 */
export function splitConnectionWeights({ lost, added, sourceText, beforeDrop, preparedText, dropped = [], config }) {
  const own = [...lost, ...added].some((n) => n.type === 'RIGID' && n.reference);
  if (!own || typeof DOMParser === 'undefined') return { lost, listed: [], starts: [] };
  const taken = chosenParts(sourceText, config);
  for (const n of weightedNodes(sourceText, true)) taken.add(partKey(n.branch, n.reference));
  const matched = (n, endpoint) => n.type === 'RIGID' && n.endpoint === endpoint && n.reference && !taken.has(partKey(n.branch, n.reference));
  const before = weightedNodes(beforeDrop), after = weightedNodes(preparedText);
  const listed = lost.filter((n) => matched(n, '2') && besideWeightedPart(n, before, after, dropped));
  return { lost: lost.filter((n) => !listed.includes(n)), listed, starts: added.filter((n) => matched(n, '1')) };
}

/** The Run log's line for the end connections. */
export function connectionWeightLog(listed) {
  if (!listed.length) return [];
  const total = Number(listed.reduce((sum, n) => sum + n.weight, 0).toFixed(3));
  return [`Component weights: ${listed.length} weight(s) the app matched to a branch's end connection are not in the CII, ${total} kg in total. `
    + `The source gives them no weight, and the part beside each has its own: ${listed.map((n) => `${n.branch} node ${n.nodeNumber} (${n.weight} kg)`).join('; ')}.`];
}

/**
 * The app's own matches in branches where the source gives a blind flange (FBLI) a weight. The blind's weight goes before
 * such a match on the element the blind lies in (Owner 23 Dec 2026: "Use source weight"); a weight the source gives that
 * node, or that a person typed or picked, stays. The CII engine finds the element (cii2019_weight_check.py).
 */
export function matchedBesideBlinds(sourceText, preparedText, config) {
  if (typeof DOMParser === 'undefined') return [];
  const branches = new Set(weightedNodes(sourceText, true).filter((n) => n.type === 'FBLI').map((n) => n.branch));
  return branches.size ? matchedByApp(sourceText, preparedText, config).filter((n) => branches.has(n.branch)) : [];
}

/** The weights the app itself matched: not in the source, and nobody typed or picked them in the weight review. */
export function matchedByApp(sourceText, preparedText, config) {
  if (typeof DOMParser === 'undefined') return [];
  const given = weightedNodes(sourceText, true);
  const chosen = chosenParts(sourceText, config);
  const fromSource = (n) => given.some((s) => s.branch === n.branch && (!s.reference || s.reference === n.reference)
    && (s.weight === n.weight || s.endpoint === n.endpoint));
  return weightedNodes(preparedText, true).filter((n) => n.type !== 'FBLI' && n.reference
    && !chosen.has(partKey(n.branch, n.reference)) && !fromSource(n));
}

/** The engine's job with the app's own matches named: on first nodes, and in branches with a weighted blind. */
export function withConnectionWeights(job, starts, besideBlinds = []) {
  if (!starts.length && !besideBlinds.length) return job;
  const config = JSON.parse(String(job.supportConfigJson || '') || '{}');
  const rows = (some) => some.map(({ branch, nodeNumber, weight }) => ({ branch, nodeNumber, weight }));
  return { ...job, supportConfigJson: JSON.stringify({ ...config, ...(starts.length ? { [CONNECTION_WEIGHTS_KEY]: rows(starts) } : {}),
    ...(besideBlinds.length ? { [BLIND_BRANCH_WEIGHTS_KEY]: rows(besideBlinds) } : {}) }, null, 2) };
}
