import { verifiedSpans } from './xml-cii-weight-spans.js';
// Component weights through step 10's preparation (Owner 22 Dec 2026): none may go missing before the CII engine.
// A component weight is a node's positive Weight. The short drop removes nodes on pieces of 6 mm or less, and a weight on
// such a node went with it. Parts without the Rigid 2 mark count too (Owner 23 Dec 2026); an olet's is only listed. First the Owner's 17 Nov flange rules are applied on the document (a
// recorded stage), as converters/scripts/xml_cii_weight_output_custody.py has them:
//   - a blind flange's weight (a weighted RIGID at most 5 mm after the flange, the FBLI between) goes on the flange;
//   - a flange weight at both flange ends is written once, on the flange's far end, which is then rigid.
// Then the prepared XML is compared with the source: a weight that is gone is given to the CII engine, which names it in a warning
// together with those it finds itself (cii2019_weight_check.py). Gaskets the setting drops are only
// listed in the Run log. A weight the app adds itself (from its weight master, or typed in the review) is put on the node
// its element ends at, which can be a component's start; those are named to the engine, so that only a weight the source
// file gives at a component's start alone counts as misplaced.
import { runStage } from '../../../vendor/uxml-v2/UxmlV2Kernel.js';
import { planShortDrop, positionOf, srss } from '../../../vendor/uxml-v2/topology/ShortDropStage.js';

export const LOST_WEIGHTS_KEY = 'weightsLostInPreparation';
export const APP_WEIGHTS_KEY = 'startWeightsAddedByApp';
const BLIND_GAP_MM = 5;
const RULE = 'flange-weight';
/** Types whose weight the engine sets to 0 anyway (NO_AUTO_WEIGHT_COMPONENT_TYPES in xml_to_cii2019_patched.py). */
const NO_WEIGHT_TYPES = new Set(['TEE', 'REDU', 'REE', 'BEND', 'ELBO']);

const value = (comp, key) => String(comp?.values?.[key]?.v ?? '').trim();
const kgOf = (text) => Number(String(text).trim().replace(/\s*kg$/i, '')) || 0; // also with its unit ("0kg")
const kg = (comp) => kgOf(value(comp, 'Weight'));
const isRigid = (comp) => value(comp, 'Rigid') === '2';
const is = (comp, type, endpoint) => value(comp, 'ComponentType').toUpperCase() === type && value(comp, 'Endpoint') === endpoint;
const near = (a, b) => Boolean(positionOf(a) && positionOf(b)) && srss(positionOf(a), positionOf(b)) <= BLIND_GAP_MM;

/** The flange a dropped blind's weight goes on, or null. */
function flangeBefore(comps, at) {
  let i = at - 1;
  let blind = false;
  for (; i >= 0 && value(comps[i], 'ComponentType').toUpperCase() === 'FBLI'; i -= 1) blind ||= near(comps[i], comps[at]);
  const flange = comps[i];
  return blind && flange && is(flange, 'FLAN', '2') && isRigid(flange) && near(flange, comps[at]) ? flange : null;
}

/** The far end of the flange whose weighted start is dropped, when it has the weight but is not marked rigid. */
function unmarkedFarEnd(comps, at) {
  const ends = comps.filter((c) => is(c, 'FLAN', '2') && value(c, 'ComponentRefNo') === value(comps[at], 'ComponentRefNo') && kg(c) === kg(comps[at]));
  return ends.length === 1 && !isRigid(ends[0]) ? ends[0] : null;
}

const setOp = (comp, key, v) => ({ op: 'set', uid: comp.uid, path: `values.${key}`, rule: RULE, after: { v, text: String(v), src: 'stage', rule: RULE } });

/** The flange rules for the nodes the short drop will remove (pure): [{comp, to, kg, op}]. */
export function planFlangeWeights(doc, settings) {
  const dropped = new Set(planShortDrop(doc, settings).map((d) => d.comp.uid));
  const totals = new Map();
  return (doc.pipelines || []).flatMap((p) => p.components.flatMap((comp, at) => {
    if (!dropped.has(comp.uid) || !isRigid(comp) || !(kg(comp) > 0)) return [];
    const blind = is(comp, 'RIGID', '2') ? flangeBefore(p.components, at) : null;
    if (blind && !dropped.has(blind.uid)) {
      const total = Number(((totals.get(blind.uid) ?? kg(blind)) + kg(comp)).toFixed(6));
      totals.set(blind.uid, total);
      return [{ comp, to: blind, kg: kg(comp), op: setOp(blind, 'Weight', total) }];
    }
    const end = is(comp, 'FLAN', '1') ? unmarkedFarEnd(p.components, at) : null;
    return end && !dropped.has(end.uid) ? [{ comp, to: end, kg: kg(comp), op: setOp(end, 'Rigid', 2) }] : [];
  }));
}

const flangeWeightStage = Object.freeze({
  id: RULE, rulesVersion: 'flange-weight/1', reads: ['topology', 'engineering'], writes: ['engineering'],
  run: (doc, inputs, settings) => ({ ops: planFlangeWeights(doc, settings).map((m) => m.op) }),
});

/** The document after the flange rules: {uxml, delta, moved}; no delta when there is nothing to do. */
export function applyFlangeWeights(doc, settings) {
  const plan = planFlangeWeights(doc, settings);
  if (!plan.length) return { uxml: doc, delta: null, moved: [] };
  const step = runStage(flangeWeightStage, doc, {}, settings);
  const done = new Set(step.delta.ops.map((op) => `${op.uid} ${op.path}`)); // a locked value keeps its own
  const moved = plan.filter((m) => done.has(`${m.op.uid} ${m.op.path}`)).map((m) => ({
    uid: m.comp.uid, reference: value(m.comp, 'ComponentRefNo'), nodeNumber: value(m.comp, 'NodeNumber'),
    into: value(m.to, 'NodeNumber'), weight: m.kg, rule: m.op.path.endsWith('Rigid') ? 'flange weight once' : 'blind flange weight' }));
  return { uxml: step.uxml, delta: step.delta, moved };
}

/** Each weighted node of an XML text (rigid ones only, unless `any`): branch, component, end, mark, node number, weight. */
export function weightedNodes(xmlText, any = false) {
  const doc = new DOMParser().parseFromString(String(xmlText || ''), 'application/xml');
  const read = (el, key) => [...el.childNodes].find((n) => n.nodeType === 1 && n.nodeName.replace(/^.*:/, '') === key)?.textContent?.trim() ?? '';
  return [...doc.getElementsByTagName('Branch')].flatMap((branch) => [...branch.childNodes]
    .filter((n) => n.nodeType === 1 && n.nodeName.replace(/^.*:/, '') === 'Node' && (any || read(n, 'Rigid') === '2') && kgOf(read(n, 'Weight')) > 0)
    .map((n) => ({ branch: read(branch, 'Branchname').split('|')[0], nodeNumber: read(n, 'NodeNumber'), type: read(n, 'ComponentType').toUpperCase(),
      position: read(n, 'Position').split(/\s+/).map(Number), rigid: read(n, 'Rigid') === '2', endpoint: read(n, 'Endpoint'), reference: read(n, 'ComponentRefNo').split('|')[0], weight: kgOf(read(n, 'Weight')) })));
}

/**
 * The weights in the XML texts before the preparation's steps (the source's first) that the prepared XML no longer has: {lost, gaskets, olets}. A
 * weight stays when its own node still has one, or when the component's other end has the same (the source gives it at
 * both ends): for a marked weight a marked one, for an unmarked weight any. `moved`: the weights the flange rules put on
 * their flange.
 */
export function weightsGone(beforeTexts, afterText, moved = []) {
  if (typeof DOMParser === 'undefined') return { lost: [], gaskets: [], olets: [] };
  const component = (n) => JSON.stringify([n.branch, n.reference || n.nodeNumber]);
  const after = new Map();
  for (const n of weightedNodes(afterText, true)) after.set(component(n), [...(after.get(component(n)) || []), n]);
  const placed = new Set(moved.map((m) => `${m.reference} ${m.weight}`));
  const gone = new Map();
  // An unmarked weight counts only when the source file gives it: the app also matches weights to plain pipe before a part.
  const weighted = beforeTexts.flatMap((text, i) => weightedNodes(text, true).filter((n) => n.rigid || (i === 0 && !NO_WEIGHT_TYPES.has(n.type))));
  for (const node of weighted) {
    const left = (after.get(component(node)) || []).filter((n) => n.rigid || !node.rigid);
    if (left.some((n) => n.endpoint === node.endpoint || n.weight === node.weight)) continue;
    if (placed.has(`${node.reference} ${node.weight}`)) continue;
    gone.set(JSON.stringify([component(node), node.endpoint]), node);
  }
  const rows = [...gone.values()];
  const isOlet = (n) => n.type === 'OLET' && !n.rigid;
  return { lost: rows.filter((n) => n.type !== 'GASK' && !isOlet(n)), gaskets: rows.filter((n) => n.type === 'GASK'), olets: rows.filter(isOlet) };
}

/**
 * The weights at a component's start that the source text does not give there: the app's own. In doubt (a part without a
 * reference) it is the source's.
 */
export function startWeightsAddedByApp(sourceText, preparedText) {
  if (typeof DOMParser === 'undefined') return [];
  const starts = (text) => weightedNodes(text, true).filter((n) => n.endpoint === '1');
  const given = starts(sourceText);
  const same = (a, b) => a.branch === b.branch && a.weight === b.weight && (a.reference === b.reference || !a.reference || !b.reference);
  return starts(preparedText).filter((n) => !given.some((source) => same(source, n)));
}

const listed = (rows) => rows.map((n) => `${n.branch} node ${n.nodeNumber} (${n.weight} kg)`).join('; ');

/** The Run log's lines: the flange rules that ran, and the gasket and olet weights that went with a short piece. */
export function weightCustodyLog(moved, gaskets, olets = []) {
  return [
    ...moved.map((m) => `Component weights: ${m.rule} (Owner's rule of 17 Nov): ${m.weight} kg of node ${m.nodeNumber} is on the flange at node ${m.into}.`),
    ...(gaskets.length ? [`Component weights: ${gaskets.length} gasket weight(s) are not in the CII, because step 10 drops gaskets by its setting: ${listed(gaskets)}.`] : []),
    ...(olets.length ? [`Component weights: ${olets.length} olet weight(s) are not in the CII, because an olet is a point on the run pipe: ${listed(olets)}.`] : []),
  ];
}

/** The engine's job with the weights the preparation lost (listed in the warnings) and the app's own. */
export function withWeightFacts(job, lost, added = []) {
  const config = JSON.parse(String(job.supportConfigJson || '') || '{}');
  const stale = 'sourceSpanProofs' in config || LOST_WEIGHTS_KEY in config || APP_WEIGHTS_KEY in config;
  delete config.sourceSpanProofs;
  delete config[LOST_WEIGHTS_KEY];
  delete config[APP_WEIGHTS_KEY];
  if (config.recoverVerifiedWeights !== false && job.stagedJsonText && !job.options?.useTopoFixForCii) {
    try {
      const proofs = verifiedSpans(job.sourceText, job.stagedJsonText);
      if (proofs.length) {
        const removed = new Set(lost.map(row => row.reference));
        config.sourceSpanProofs = proofs.map(proof => ({ ...proof, dropped: removed.has(proof.reference) }));
      }
    } catch { /* Preserve the writer's omission warnings if optional data is unreadable. */ }
  }
  if (!stale && !config.sourceSpanProofs && !lost.length && !added.length) return job;
  const rows = (some) => some.map(({ branch, nodeNumber, weight }) => ({ branch, nodeNumber, weight }));
  return { ...job, supportConfigJson: JSON.stringify({ ...config, ...(lost.length ? { [LOST_WEIGHTS_KEY]: rows(lost) } : {}),
    ...(added.length ? { [APP_WEIGHTS_KEY]: rows(added) } : {}) }, null, 2) };
}
