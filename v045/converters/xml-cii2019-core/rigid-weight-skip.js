// Weight review "Skip blank" (config.overrides.rigidWeightSkipped): the owner marked these parts as 0 kg, so no automatic
// match may give them a weight. The records are keyed on the SOURCE XML's numbering; the enrichment drops gaskets and
// renumbers nodes, so a skipped part is followed by its branch and component reference, not by its node number.
// A weight the source states and a weight the owner typed both win over a skip.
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

/** The ends of one branch's skipped parts; an end with its own weight (source or typed) is left out. */
function addSkippedEnds(branch, config, skipped, ends) {
  const branchName = domChildText(branch, 'Branchname');
  const nodes = childrenNamed(branch, 'Node');
  const weighted = (node, i) => (xmlCiiNumberText(domChildText(node, 'Weight')) || 0) !== 0
    || xmlCiiRigidWeightOverrideForNode(branchName, node, config, i) !== null;
  const refOf = (node) => domChildText(node, 'ComponentRefNo');
  const skippedNodes = nodes.filter((node, i) => isSkipRecord(skipped[xmlCiiWeightReviewNodeOverrideKey(branchName, node, i)]) && !weighted(node, i));
  const refs = new Set(skippedNodes.map(refOf).filter(Boolean));
  const kept = new Set();
  nodes.forEach((node, i) => {
    if (!skippedNodes.includes(node) && !refs.has(refOf(node))) return;
    const key = partEndKey(branchName, node, domChildText);
    if (weighted(node, i)) kept.add(key); else ends.add(key);
  });
  for (const key of kept) ends.delete(key);
}

/**
 * The parts the owner skipped, read from the source XML the review was made on.
 * @returns {{size: number, has: (branchName: string, node: object, readText?: Function) => boolean}} `has` takes a node of
 *   any later XML of the run; `readText(node, name)` reads a child's text (default: DOM).
 */
export function skippedRigidWeightParts(sourceXmlText, config) {
  const skipped = config?.overrides?.rigidWeightSkipped;
  const ends = new Set();
  if (skipped && Object.values(skipped).some(isSkipRecord)) {
    if (typeof DOMParser === 'undefined') throw new Error('Skipped rigid weights cannot be applied: DOMParser is unavailable.');
    const document = new DOMParser().parseFromString(toText(sourceXmlText), 'application/xml');
    if (document.getElementsByTagName('parsererror').length) throw new Error('Skipped rigid weights cannot be applied: the source XML could not be parsed.');
    for (const branch of [...document.getElementsByTagName('Branch')]) addSkippedEnds(branch, config, skipped, ends);
  }
  return { size: ends.size, has: (branchName, node, readText = domChildText) => ends.size > 0 && ends.has(partEndKey(branchName, node, readText)) };
}
