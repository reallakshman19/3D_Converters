// Weight review "Skip blank" (config.overrides.rigidWeightSkipped): the owner marked these parts as 0 kg, so no automatic
// match may give them a weight. A weight typed for a part also keeps the automatic one off the part's other end.
// The records are keyed on the SOURCE XML's numbering; the enrichment drops gaskets and renumbers nodes, so a part is
// followed by its branch and component reference, not by its node number.
// A weight the source states and a weight the owner typed both win over a skip.
import { runWeightEnds } from './run-weight-ends.js';
import { xmlCiiNumberText, xmlCiiRigidWeightOverrideForNode, xmlCiiWeightReviewNodeOverrideKey } from './weight-match-model.js';

const toText = (value) => (value === undefined || value === null ? '' : String(value));
const localName = (node) => toText(node?.localName || node?.nodeName).replace(/^.*:/, '');
const childrenNamed = (parent, name) => [...(parent?.childNodes || [])].filter((n) => n.nodeType === 1 && localName(n) === name);
export const domChildText = (parent, name) => toText(childrenNamed(parent, name)[0]?.textContent).trim();

/** A joined node carries "first|second": the first part is the one today's code reads. */
const firstPart = (value) => toText(value).split('|')[0].trim();

/** One end of one part: branch, reference and endpoint; without a reference, its place and type. */
function partEndKey(branchName, node, readText) {
  const ref = firstPart(readText(node, 'ComponentRefNo')).replace(/^=/, '').toUpperCase();
  const end = readText(node, 'Endpoint');
  const place = [readText(node, 'Position').split(/[\s,]+/).map(Number).join(' '), readText(node, 'ComponentType').toUpperCase()];
  return JSON.stringify([firstPart(branchName), ...(ref ? [ref] : place), end]);
}

function isSkipRecord(record) {
  return record?.skipped === true && Number(record.weightKg) === 0;
}

/** One branch's node ends as the review answers them: typed, skipped or neither; `source`: the source gives a weight. */
function answeredEnds(branchName, nodes, config, skipped) {
  return nodes.map((node, i) => {
    const source = (xmlCiiNumberText(domChildText(node, 'Weight')) || 0) !== 0;
    const typed = xmlCiiRigidWeightOverrideForNode(branchName, node, config, i) !== null;
    const isSkipped = !source && !typed && isSkipRecord(skipped[xmlCiiWeightReviewNodeOverrideKey(branchName, node, i)]);
    return { node, source, typed, isSkipped, ref: domChildText(node, 'ComponentRefNo'), start: domChildText(node, 'Endpoint') === '1' };
  });
}

/**
 * The ends of one branch that take no automatic weight, because of the answers in the review. An end with its own weight
 * (source or typed) is left out. The answer at a far end counts for the whole part: a skip for every end, a typed weight
 * for the ends without a row of their own (else the CII gets the part's weight and an automatic one). A skipped start
 * covers only itself. Ends of pieces the CII does not get (run-weight-ends.js) have no row, so they take none, also not
 * one typed when they still had a row.
 */
function addSkippedEnds(branch, config, skipped, ends) {
  const branchName = domChildText(branch, 'Branchname');
  const nodes = childrenNamed(branch, 'Node');
  const own = answeredEnds(branchName, nodes, config, skipped);
  const { added, leftOut } = runWeightEnds(nodes, domChildText);
  const refsOf = (answer) => new Set(own.filter((end) => end[answer] && !end.start && end.ref && !leftOut.has(end.node)).map((end) => end.ref));
  const [skippedRefs, typedRefs] = [refsOf('isSkipped'), refsOf('typed')];
  const kept = new Set();
  for (const end of own) {
    const none = leftOut.has(end.node);
    const covered = end.isSkipped || skippedRefs.has(end.ref) || (typedRefs.has(end.ref) && !added.has(end.node));
    if (!none && !covered) continue;
    const key = partEndKey(branchName, end.node, domChildText);
    if (end.source || (end.typed && !none)) kept.add(key); else ends.add(key);
  }
  for (const key of kept) ends.delete(key);
}

/**
 * The part ends that take no automatic weight, read from the source XML the review was made on.
 * @returns {{size: number, has: (branchName: string, node: object, readText?: Function) => boolean}} `has` takes a node of
 *   any later XML of the run; `readText(node, name)` reads a child's text (default: DOM).
 */
export function skippedRigidWeightParts(sourceXmlText, config) {
  const skipped = config?.overrides?.rigidWeightSkipped || {};
  const ends = new Set();
  const anySkip = Object.values(skipped).some(isSkipRecord);
  const anyTyped = typeof DOMParser !== 'undefined' && Object.values(config?.overrides?.rigidWeight || {}).some((kg) => Number(kg) > 0);
  if (anySkip || anyTyped) {
    if (typeof DOMParser === 'undefined') throw new Error('Skipped rigid weights cannot be applied: DOMParser is unavailable.');
    const document = new DOMParser().parseFromString(toText(sourceXmlText), 'application/xml');
    if (document.getElementsByTagName('parsererror').length) throw new Error('Skipped rigid weights cannot be applied: the source XML could not be parsed.');
    for (const branch of [...document.getElementsByTagName('Branch')]) addSkippedEnds(branch, config, skipped, ends);
  }
  return { size: ends.size, has: (branchName, node, readText = domChildText) => ends.size > 0 && ends.has(partEndKey(branchName, node, readText)) };
}
