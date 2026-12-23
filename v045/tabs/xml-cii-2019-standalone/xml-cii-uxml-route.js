// Step-10 "UXML route" (UXML plan step 5). On by default since 17 Nov 2026 (Owner, after the live test passed);
// unticking it in step 10 runs today's route in that browser.
// With the switch on, the CII engine gets the XML from the UXML supports stage (vendor/uxml-v2, XML_Compare_Utilities,
// pinned in PIN.json): the stage starts where today's branch pass starts (after the gasket drop) and runs every step
// after it. E5b (Owner 30 Nov 2026): today's route no longer runs first. Today's parity check still runs on the stage's
// XML, with the expectations today's preview gives for that XML (xml-cii-standalone-run-parity.js); a mismatch holds
// the Run. The staged supports that became no restraint are the stage's own warnings.
// Not used for Mode B (several staged JSON sources): the stage has no Mode B closure yet; today's route runs.
import { createActiveRestraintJournal, recordActiveRestraintStage } from '../../../tabs/xml-cii-2019-standalone/xml-cii-active-restraint-journal.js';
import { inventoryRestraintAudit } from '../../../tabs/xml-cii-2019-standalone/xml-cii-restraint-audit.js';
import { createStandaloneRunParityEvidence } from './xml-cii-run-parity-evidence.js';
import { enrichStandaloneXmlForRun, standaloneParityOptions } from './xml-cii-standalone-run-parity-mds-restraints.js?v=20261113-x4-1';
import { expectStandaloneProcessParity } from './xml-cii-standalone-run-parity.js';
import { snapshotSourceWalls, sourceWallTargets, expectSourceWalls } from './xml-cii-source-wall.js';
import { snapshotTransferProtection, protectExpectedEntries } from './xml-cii-transfer-protection.js';
import { dropGasketNodesFromXmlText, gasketDropOn } from '../model-converters/converters/xmltocii2019_helper/enrichment-run-parity.js';
import { parseXmlCiiEnrichmentConfig } from '../../converters/xml-cii2019-core/config.js';
import { loadXmlCiiMaterialMap } from '../../converters/xml-cii2019-core/master-context.js';
import { runSupportsStage } from '../../../vendor/uxml-v2/supports/SupportsStage.js';
import { documentRecord, step10Document } from '../../../vendor/uxml-v2/topology/GasketDropStage.js';
import { runStage, sha256Hex } from '../../../vendor/uxml-v2/UxmlV2Kernel.js';
import { dropAndJoin } from '../../../vendor/uxml-v2/topology/EndJoinStage.js';
import { writePsi116FromUxmlV2 } from '../../../vendor/uxml-v2/UxmlV2Psi116Writer.js';
import { firstNameParts } from './xml-cii-joined-names.js';
import { runSupportsUnderLocks } from '../../../vendor/uxml-v2/supports/SupportsUnderLocks.js';
import { withoutIds } from '../../../vendor/uxml-v2/supports/SupportsAsChanges.js';
import { changeList } from '../../../vendor/uxml-v2/supports/ChangeList.js';
import { noteLockStage } from '../../../vendor/uxml-v2/transfer/TransferStage.js';
import { noteFromLocks, readTransferNote, withTransferNote, withoutTransferNote } from '../../../vendor/uxml-v2/transfer/TransferNote.js';
import { ENGINE_SHORT_DROP_MM, topologyTolerances } from './ui-adapted/xml-cii-topology-tolerances.js';
import { applyFlangeWeights } from './xml-cii-weight-custody.js';
import { parsePlainXml, serializePlainXml } from '../../../vendor/uxml-v2/supports/PlainDom.js';
/** The document's XML laid out as today's supports stage writes it (SupportsAsChanges.js engineXml), note taken out. */
const asToday = (xmlText) => serializePlainXml(parsePlainXml(withoutTransferNote(xmlText)));
import { carryTransferNote } from './xml-cii-transfer-protection.js';
import { buildUxmlRunRecord, rememberUxmlRunRecord } from './xml-cii-uxml-run-record.js';
import { skippedRigidWeightParts } from '../../converters/xml-cii2019-core/rigid-weight-skip.js';
import { keepSkippedWeightsAtZero } from './xml-cii-uxml-skipped-weights.js';

export const UXML_ROUTE_STORAGE_KEY = 'xmlCii.uxmlRoute';
/** End-to-end plan E3 (Owner 21 Nov 2026): "Engine reads UXML", off unless turned on in step 10 of this browser. */
export const ENGINE_UXML_STORAGE_KEY = 'xmlCii.engineReadsUxml';
export const UXML_ROUTE_VENDOR = 'vendor/uxml-v2 (XML_Compare_Utilities a1af1560)';

/**
 * The step-10 switch: in a browser, on unless it was turned off there (blocked storage: on, the default).
 * Without a browser's storage (Node, scripts, workers) it is off: today's route, as the callers there expect.
 */
export function uxmlRouteOn(storage) {
  try {
    // Read inside the try: with site data blocked the localStorage getter itself throws (review 17 Nov).
    const store = storage === undefined ? globalThis.localStorage : storage;
    if (!store) return false;
    return store.getItem?.(UXML_ROUTE_STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

/** The E3 switch: on only when turned on in this browser (no storage, or blocked storage: off, today's engine input). */
export function engineReadsUxmlOn(storage) {
  try {
    const store = storage === undefined ? globalThis.localStorage : storage;
    return store?.getItem?.(ENGINE_UXML_STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

function parseConfig(raw) {
  try {
    const value = JSON.parse(String(raw || '') || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

/**
 * The source as a UXML document with the gasket drop recorded (end-to-end plan E1). A file the UXML reader refuses
 * (for example a PSI116 file without its namespace, which today's route reads) gets today's gasket drop on the XML
 * text instead; the Run log and the Run record name the refusal, so the Run is never stopped by the document.
 */
function prepareSource(text, options) {
  try {
    const out = step10Document(text, { drop: gasketDropOn(options) });
    // E2c step 4: the source read and the gasket drop's delta start a stage file's chain.
    return { xmlText: out.xmlText, document: documentRecord(out), uxml: out.result, source: out.source, deltas: [out.delta] };
  } catch (error) {
    // The reader's XML parser puts its code only in the message (e.g. PSI116_XML_DTD_OR_DECLARATION_FORBIDDEN).
    const refusal = String(error?.code || error?.message || '').match(/^(PSI116|UXML)_[A-Z0-9_]+/)?.[0];
    if (!refusal) throw error;
    return { xmlText: dropGasketNodesFromXmlText(text, options).xmlText, document: { made: false, refusal } };
  }
}

/**
 * The supports stage on today's inputs: the job config, today's material map rows, and the XML after the gasket drop.
 * End-to-end plan E1 (Owner 19 Nov 2026): the source is read once into a UXML document and the gasket drop is a UXML
 * stage on it, so each removed node is recorded; the supports stage reads the XML written from that document.
 */
/**
 * E2c step 4 (Owner 20 Nov 2026, "Yes, build it"): the source read and the gasket drop as step 10 makes them, for the
 * stage files S0 and S1: {base, deltas: [gasket drop]} or {refusal} when the UXML reader refuses the file.
 */
export function uxmlSourceChain(job, extraOptions = {}) {
  const options = { ...standaloneParityOptions(job?.supportConfigJson, job?.options || {}), ...extraOptions };
  const prepared = prepareSource(String(job?.sourceText ?? ''), options);
  return prepared.uxml ? { base: prepared.source, deltas: prepared.deltas } : { refusal: prepared.document.refusal };
}

export async function runUxmlSupportsStage(job, extraOptions = {}) {
  const options = { ...standaloneParityOptions(job?.supportConfigJson, job?.options || {}), ...extraOptions };
  const prepared = prepareSource(String(job?.sourceText ?? ''), options);
  const materialMapRows = await loadXmlCiiMaterialMap(parseXmlCiiEnrichmentConfig(options.supportConfigJson), []);
  const started = Date.now();
  const weightSkips = skippedRigidWeightParts(job?.sourceText, parseConfig(options.supportConfigJson));
  const runToday = (xmlText) => keepSkippedWeightsAtZero(runSupportsStage({
    xmlText,
    stagedJsonText: String(job?.stagedJsonText ?? ''),
    supportConfig: parseConfig(options.supportConfigJson),
    masters: { materialMapRows },
    restraintAudit: true, // E5c: the restraint audit's records (recordStageAudit below)
  }), weightSkips);
  let changes = null;
  if (prepared.uxml) {
    let last = null;
    try {
      const note = noteLocks(prepared.uxml, job?.sourceText);
      const locked = note.uxml;
      const under = runSupportsUnderLocks(locked, (t) => (last = runToday(t)));
      const lockedWithBar = firstNameParts(prepared.xmlText, lockedNames(job?.sourceText)).locked;
      // E2c step 4: the whole chain from the source read, for the stage files (the Run record does not keep it).
      const chain = { base: prepared.source, deltas: [...prepared.deltas, ...(note.delta ? [note.delta] : []), ...under.deltas] };
      // J plan: the short drop and the end join, after the supports and before the engine (CII and Enriched XML both).
      // Changed: the drop or the join changed the document (else the documents stay as they were, same revision).
      const topology = dropAndJoinUnder(under, topologyOptions(job, extraOptions));
      const changed = topology.deltas?.length > 0;
      // The sidecar's chain runs on to the document the Enriched XML is written from; the stage files stop before it.
      const fullChain = changed ? { base: chain.base, deltas: [...chain.deltas, ...topology.deltas] } : chain;
      const engineXmlText = changed ? topology.engineXmlText : under.engineXmlText;
      // E3: engineUxml is the document engineXmlText (the CII engine's input) is written from, before the "|" names.
      // E4: namesUxml is the final document (the "|" names included), the Enriched XML's document.
      // Before the drop and join: the XML and document today's source-wall check is keyed on (see wallTargetsAfter).
      const preTopology = changed ? { xmlText: asToday(under.engineXmlText), uxml: under.engineUxml } : null;
      // The Run record's steps run on through the drop and join, so the engine's steps follow them (E3).
      return { xmlText: asToday(engineXmlText), ms: Date.now() - started, chain, fullChain, preTopology,
        engineUxml: changed ? topology.engineUxml : under.engineUxml, namesUxml: changed ? topology.namesUxml : under.uxml,
        stageInputXml: prepared.xmlText, result: { ...last, xmlText: asToday(engineXmlText) }, document: prepared.document,
        changes: { ...changesRecord(under, locked, changed ? topology.deltas : [], changed ? topology.namesUxml : null), lockedWithBar,
          topology: topology.record } };
    } catch (error) {
      const refusal = String(error?.code || error?.message || '').match(/^(PSI116|UXML)_[A-Z0-9_]+/)?.[0];
      if (!refusal) throw error;
      changes = { made: false, refusal };
    }
  }
  // PR 436 review B3: without the document route, a "|" history in a name is cut to its first part for today's stage.
  const plain = firstNameParts(prepared.xmlText, lockedNames(job?.sourceText));
  const stage = runToday(plain.xmlText);
  if (plain.cut || plain.locked) changes = { ...(changes || { made: false, refusal: null }), historyCut: plain.cut, lockedWithBar: plain.locked };
  return { xmlText: stage.xmlText, ms: Date.now() - started, stageInputXml: plain.xmlText, result: stage, document: prepared.document, changes };
}

/**
 * The tolerances of this Run: the job's (a replay, a test) or this browser's step 10 boxes (defaults 6 and 7 mm).
 * Review of PR 454 S2: the CII engine always drops elements of 6 mm or less (xml_to_cii2019.py), so a smaller short drop
 * would leave nodes in the Enriched XML the CII does not have: it is raised to 6 mm (false, a test's "off", stays off).
 */
function topologyOptions(job, extraOptions) {
  const given = extraOptions?.topology || job?.options?.topology;
  const saved = topologyTolerances();
  const drop = given?.shortDropMm ?? saved.shortDropMm;
  return { shortDropMm: typeof drop === 'number' ? Math.max(drop, ENGINE_SHORT_DROP_MM) : drop, endJoinMm: given?.endJoinMm ?? saved.endJoinMm };
}

/** A kernel op as a stage gives it (the kernel fills `before` and stamps the revision again). */
function stageOp({ before, ...op }) {
  if (op.after && typeof op.after === 'object' && 'rev' in op.after) {
    const { rev, ...after } = op.after;
    return { ...op, after };
  }
  return op;
}

/**
 * J plan (Owner 2 Dec 2026, "yes, build"; "Both (A)"): XCU's short drop and end join (vendor topology/EndJoinStage.js)
 * after the supports stage and before the CII engine, so the Support Mapper keeps today's input. They run once, on the
 * final document (the "|" names included, the Enriched XML's), and the same recorded steps are then applied to the
 * engine's document (no "|" names): both get the same node ids, also for the supports a drop moves. The CII and the
 * Enriched XML get the same drops and joins; the engine's own short drop and island join then find nothing left.
 * A refusal (e.g. text between nodes) leaves both documents as they were; the engine then drops and joins as today.
 */
function dropAndJoinUnder(under, settings) {
  try {
    // The Owner's flange weight rules first (17 Nov): a weight on a node the drop removes goes on its flange.
    const flange = applyFlangeWeights(under.uxml, settings);
    const joined = dropAndJoin(flange.uxml, settings);
    const named = flange.delta ? { ...joined, deltas: [flange.delta, ...joined.deltas] } : joined;
    let engineUxml = under.engineUxml;
    if (engineUxml.revision.id === under.uxml.revision.id) engineUxml = named.uxml;
    else {
      for (const d of named.deltas) {
        const stage = { id: d.stage, rulesVersion: d.rulesVersion, reads: ['topology', 'names', 'supports'],
          writes: ['topology', 'names', 'supports', 'engineering'], run: () => ({ ops: d.ops.map(stageOp) }) };
        engineUxml = runStage(stage, engineUxml).uxml;
      }
    }
    const record = { made: true, settings, dropped: named.dropped, joined: named.joined, listed: named.listed,
      ...(flange.moved.length ? { flangeWeights: flange.moved } : {}) };
    // Nothing to drop or join: the documents stay as they were (a stage with no ops still makes a new revision, which
    // no recorded step would lead to). Otherwise every step is kept, also one with no ops, so each starts where the
    // one before ended.
    if (!named.deltas.some((d) => d.ops.length)) return { made: true, deltas: [], record: { ...record, steps: [], revision: under.uxml.revision.id } };
    const engineXmlText = withTransferNote(writePsi116FromUxmlV2(engineUxml).text, noteFromLocks(engineUxml));
    return { made: true, deltas: named.deltas, namesUxml: named.uxml, engineUxml, engineXmlText,
      record: { ...record, steps: named.deltas.map((d) => ({ stage: d.stage, rule: d.rulesVersion, base: d.base, result: d.result, ops: d.ops.length })),
        revision: named.uxml.revision.id } };
  } catch (error) {
    // Review of PR 454 N3: the kernel's own refusals (STAGE_*) also leave both documents as they were.
    const refusal = String(error?.code || error?.message || '').match(/^(PSI116|UXML|STAGE)_[A-Z0-9_]+/)?.[0];
    if (!refusal) throw error;
    return { made: false, record: { made: false, settings, refusal } };
  }
}

/**
 * The source walls step 10 keeps (xml-cii-source-wall.js) are found on the XML before the drop and join, where its keys
 * hold; each is then moved to the node with the same id after them (a dropped node has none; a joined end keeps its
 * id under its new number). The XML's nodes are the document's components, in order, in every branch.
 */
export function wallTargetsAfter(targets, before, after, beforeXml) {
  const at = new Map();
  (after?.pipelines || []).forEach((p) => p.components.forEach((c, i) => at.set(c.uid, { i, c })));
  // Review of PR 454 N2: the XML's branches are the document's pipelines in order (a name such as "001" is the number 1
  // in the document); when they do not line up node for node, no wall is moved (parity then reports it).
  const xml = [...new DOMParser().parseFromString(String(beforeXml || ''), 'application/xml').getElementsByTagName('Branch')];
  const pipes = before?.pipelines || [];
  const nodesOf = (b) => [...b.childNodes].filter((n) => n.nodeType === 1 && n.nodeName.replace(/^.*:/, '') === 'Node').length;
  const nameOf = (b) => [...b.childNodes].find((n) => n.nodeType === 1 && n.nodeName.replace(/^.*:/, '') === 'Branchname')?.textContent?.trim() ?? '';
  const fits = xml.length === pipes.length && xml.every((b, i) => nodesOf(b) === pipes[i].components.length);
  const branches = new Map(fits ? xml.map((b, i) => [nameOf(b), pipes[i]]) : []);
  return (targets || []).flatMap((t) => {
    const was = branches.get(t.branchName)?.components?.[t.nodeOrdinal];
    const now = was && at.get(was.uid);
    if (!now) return [];
    return [{ ...t, nodeOrdinal: now.i, nodeNumber: String(now.c.values?.NodeNumber?.v ?? t.nodeNumber) }];
  });
}

/**
 * The restraint journal (xml-cii-active-restraint-journal.js) pairs each row of the engine's input with the source's
 * row by its name and position. The short drop moves a dropped node's supports to the node before, and the end join
 * moves a loose end (and merges supports with its partner): each support keeps its id. For each row after the drop and
 * join whose supports came from another row, or which itself moved, this names the rows before them it took supports
 * from (their journal targets). A support the drop or join copies to another node gets a new id; the step's op names
 * the id it was copied from (lineage.from), which is followed back to the row before the drop and join. A dropped
 * node's support equal to one the node before already has is not copied (the two are one support): the dropped row is
 * named for every node that had the number it went into (`dropped`: the Run record's rows), and the journal pairs by value.
 * Each named row comes with its supports just before the drop and join and whether it is gone (S1 below). Rows are the documents' components in order, branch by branch; when the XML and the
 * document do not line up, nothing is named (the audit then reports the moves as it finds them).
 */
export function topologyCarried(preXml, preDoc, postXml, postDoc, deltas = [], dropped = []) {
  const rowsOf = (xml, doc) => {
    const byBranch = [];
    for (const row of inventoryRestraintAudit(new DOMParser().parseFromString(xml, 'application/xml'))) {
      (byBranch[row.target.branchOccurrenceIndex] ||= [])[row.target.sourceNodeOrdinal] = row;
    }
    const pipes = doc?.pipelines || [];
    const fits = pipes.length === byBranch.length && pipes.every((p, b) => {
      const rows = byBranch[b] || [];
      const name = String(p.values?.Branchname?.v ?? '');
      return p.components.length === rows.length && rows.every((r) => r.target.branch === name);
    });
    return fits ? pipes.flatMap((p, b) => p.components.map((c, i) => ({ c, row: byBranch[b][i] }))) : null;
  };
  const pre = rowsOf(preXml, preDoc);
  const post = rowsOf(postXml, postDoc);
  if (!pre || !post) return [];
  const uidOf = new Map(pre.map(({ c, row }) => [row, c.uid]));
  const kept = new Set(post.map(({ c }) => c.uid));
  const own = new Map(pre.map(({ c, row }) => [c.uid, row]));
  const holder = new Map(pre.flatMap(({ c, row }) => (c.restraints || []).map((r) => [r.uid, row])));
  const copiedFrom = new Map(deltas.flatMap((d) => d.ops || []).filter((op) => op.op === 'add' && op.kind === 'restraint')
    .map((op) => [op.uid, op.entity?.lineage?.from || []]));
  const rowsOfSupport = (uid, seen = new Set()) => {
    if (holder.has(uid)) return [holder.get(uid)];
    if (seen.has(uid)) return [];
    seen.add(uid);
    return (copiedFrom.get(uid) || []).flatMap((from) => rowsOfSupport(from, seen));
  };
  const identity = ({ branch, branchOccurrenceIndex, nodeNumber, nodeName, componentRefNo, position }) =>
    JSON.stringify([branch, branchOccurrenceIndex, nodeNumber, nodeName, componentRefNo, position]);
  // The rows a dropped row went into: every copy of the number before the drop (a join may renumber it after).
  const into = new Map();
  for (const d of dropped) {
    const row = own.get(d.uid);
    if (!row?.restraints.length) continue;
    for (const { c } of pre.filter((x) => x.row.target.nodeNumber === String(d.into))) into.set(c.uid, [...(into.get(c.uid) || []), row]);
  }
  return post.flatMap(({ c, row }) => {
    const from = [...new Set([own.get(c.uid), ...(c.restraints || []).flatMap((r) => rowsOfSupport(r.uid)),
      ...(row.restraints.length ? into.get(c.uid) || [] : [])].filter(Boolean))];
    if (from.every((r) => identity(r.target) === identity(row.target))) return [];
    // Review of PR 454 S1: the supports each row had just before the drop and join (the journal pairs only those), and
    // whether the row is gone (only a dropped row's support can be merged into an equal one).
    return [{ to: row.target, from: from.map((r) => ({ target: r.target, restraints: r.restraints, gone: !kept.has(uidOf.get(r)) })) }];
  });
}

/** The log lines of the short drop and the end join. */
export function topologyLog(record) {
  if (!record) return [];
  const { shortDropMm, endJoinMm } = record.settings || {};
  if (!record.made) {
    return [`UXML route: short drop (<= ${shortDropMm} mm) and end join (<= ${endJoinMm} mm) did not run (${record.refusal}); the CII engine dropped and joined as before.`];
  }
  const joins = record.joined.map((j) => `${j.from}->${j.into}`);
  const listed = record.listed.map((l) => `${l.node} (${l.reason})`);
  return [`UXML route: short drop removed ${record.dropped.length} node(s) on elements of ${shortDropMm} mm or less (their supports went to the node before); `
    + `end join joined ${record.joined.length} loose end(s) within ${endJoinMm} mm${joins.length ? ` (${joins.slice(0, 12).join(', ')}${joins.length > 12 ? ', ...' : ''})` : ''}; `
    + `${record.listed.length} listed, not joined${listed.length ? ` (${listed.slice(0, 12).join(', ')}${listed.length > 12 ? ', ...' : ''})` : ''}. `
    + 'The CII and the Enriched XML both have the result (in the Run record).'];
}

/** The node values the source's transfer note protects: 'branch|node' -> [key] ({} without a note). */
function lockedNames(sourceText) {
  return readTransferNote(String(sourceText || ''))?.note?.nodes || {};
}

/** Review N9: a "|" in a name the transfer locked goes to the CII as the transfer set it; say so. */
const lockedBarLog = (changes) => (changes?.lockedWithBar
  ? [`UXML route: ${changes.lockedWithBar} name(s) the transfer locked hold "|"; they went to the CII as the transfer set them (the lock wins).`] : []);

/** The source's transfer protection note as locks on the document (E2b; today's stage reads the note from the text). */
function noteLocks(doc, sourceText) {
  const found = readTransferNote(String(sourceText || ''));
  if (!found?.note) return { uxml: doc, delta: null };
  const step = runStage(noteLockStage, doc, { note: found.note, noteSha256: sha256Hex(found.raw) });
  return { uxml: step.uxml, delta: step.delta };
}

/**
 * End-to-end plan E2c step 2 (Owner 20 Nov 2026): what the document route recorded, for the Run record and the log:
 * one recorded stage per sub-step (rule, op count), the locked duplicates joined, the kept nodes given the "|" names
 * (their history, NodeName.1, .2 ...), and the lock conflicts.
 */
/** Review N1 (PR 437): the change list only reports; if it cannot be built the record says why and the run goes on. */
function listOf(before, deltas) {
  try {
    return { list: changeList(before, deltas) };
  } catch (err) {
    return { list: null, listError: String(err?.message || err) };
  }
}

function changesRecord(under, before, topologyDeltas = [], after = null) {
  // J plan: the short drop and end join steps follow the supports' steps (none when they changed nothing).
  const deltas = [...under.deltas, ...topologyDeltas];
  // Review of PR 454 B1: the "|" names are written by branch and node number into the Enriched XML, which has the
  // numbers after the drop and join: a joined end is found under its new number; a dropped node is not written.
  const at = new Map((after?.pipelines || []).flatMap((p) => p.components.map((c) => [c.uid, c])));
  const keyed = (n) => {
    if (!after) return n;
    const c = at.get(n.node);
    if (!c) return { ...n, written: [], notWritten: [...n.notWritten, ...n.written.map((key) => ({ key, why: 'the node was dropped by the short drop' }))] };
    return { ...n, nodeNumber: String(c.values?.NodeNumber?.v ?? n.nodeNumber) };
  };
  return {
    made: true,
    rules: under.rules,
    steps: deltas.map((d) => ({ stage: d.stage, rule: d.rulesVersion, base: d.base, result: d.result, ops: d.ops.length })),
    // E2c step 3 (Owner 20 Nov): each recorded stage's changes, listed for the review page (vendor supports/ChangeList.js).
    ...listOf(before, deltas),
    joined: under.joined,
    names: under.names.map((n) => keyed({ branch: n.branch, nodeNumber: n.nodeNumber, node: n.node, from: n.from,
      NodeName: n.NodeName, ComponentRefNo: n.ComponentRefNo, written: n.written, notWritten: n.notWritten })),
    conflicts: under.conflicts,
    revision: deltas.at(-1)?.result ?? under.uxml.revision.id,
  };
}

/** Today's stage line for nodes that keep their transferred supports, from the document route's conflicts. */
function keptSupportsDiagnostics(changes) {
  const kept = (changes?.conflicts || []).filter((c) => c.key === 'Supports');
  if (!kept.length) return [];
  return [{ type: 'transfer-supports', severity: 'info', count: kept.length,
    message: `${kept.length} node(s) keep the supports transferred from CAESAR II (the supports step wanted others).`,
    nodes: kept.map((c) => ({ key: `${c.branch}|${c.node}`, runSupports: c.stageWanted, kept: c.kept })) }];
}

function changesLog(changes) {
  if (!changes) return [];
  if (!changes.made) {
    return [
      ...(changes.refusal ? [`UXML route: the supports could not be recorded on the document (${changes.refusal}); today's supports stage XML went to the engine.`] : []),
      ...(changes.historyCut ? [`UXML route: ${changes.historyCut} name(s) holding a "|" history were cut to their first part for the supports stage and the CII; the Enriched XML of this run has no "|" history.`] : []),
      ...lockedBarLog(changes)];
  }
  const ops = changes.steps.reduce((n, s) => n + s.ops, 0);
  const named = changes.names.filter((n) => n.written.length).length;
  return [`UXML route: the supports and engineering were recorded on the UXML document (${ops} change(s) in ${changes.steps.length} recorded stage(s)); `
    + `${changes.joined.length} locked duplicate node(s) joined; ${named} node(s) listed for "|" names in the Enriched XML, written after the engine (not in the CII); `
    + `${changes.conflicts.length} lock conflict(s).`, ...lockedBarLog(changes)];
}

/** The staged supports that became no restraint: the stage's own warnings, worded in the log as today's route does. */
function stageSupportWarnings(stage) {
  const warnings = (stage.result?.diagnostics || []).filter((d) => d?.type === 'staged-support-unmatched');
  return { warnings, logs: warnings.map((w) => `Warning ${w.code}: ${w.message}.`) };
}

/** A Run that cannot reach the engine (empty source, no DOM, an error before the parity check). */
function blocked(out, message) {
  out.error = message;
  out.applied = false;
  out.logs = [...(out.logs || []), `UXML route blocked: ${message} Engine input was not released.`];
  return out;
}

/** E5c: a sub-step's diagnostics as today's closure returned them (without the stage's supportsSubStep label). */
const subStepDiagnostics = (result, name) => (result?.diagnostics || []).filter((d) => d?.supportsSubStep === name)
  .map((d) => Object.fromEntries(Object.entries(d).filter(([k]) => k !== 'supportsSubStep')));

/**
 * E5c (Owner 1 Dec 2026, "Yes, build A"): the stage's restraint audit records go into the journal as today's route puts
 * them there: each sub-stage's XML under today's stage name with today's details, then today's write events. The audit
 * then names the staged JSON item and rule behind each restraint the stage added (not "pipeline-stage").
 */
function recordStageAudit(journal, result, job, extraOptions, config) {
  const audit = result?.restraintAudit;
  if (!journal || !audit) return;
  const closureConfig = parseConfig(extraOptions?.supportConfigJson || job?.supportConfigJson || '{}');
  const details = {
    'dtxr-enrichment': { config },
    'atta-default': { decision: 'existing-xml-ATTA-default', config: closureConfig, diagnostics: subStepDiagnostics(result, 'atta') },
    'mds-closure': { config: closureConfig, diagnostics: subStepDiagnostics(result, 'mds') },
    'transfer-supports': { diagnostics: (result.diagnostics || []).filter((d) => d?.type === 'transfer-supports') },
  };
  for (const [name, xmlText] of Object.entries(audit.stages)) recordActiveRestraintStage(journal, name, withoutIds(xmlText), details[name] || {});
  journal.events.push(...audit.events);
}

/**
 * Switch on (E5b, Owner 30 Nov 2026): the UXML supports stage only; today's route does not run. Same result shape as
 * today's enricher: xmlText, applied, error, evidence, branchRows/nodeRows/expectedEntries, the restraint journal,
 * diagnostics, stats and logs. Mode B (several staged JSON files) still runs today's route, as before.
 */
export async function enrichStandaloneXmlForUxmlRoute(job, extraOptions = {}) {
  if (Array.isArray(job?.modeBStagedSources) && job.modeBStagedSources.length) {
    const out = await enrichStandaloneXmlForRun(job, extraOptions);
    if (!out?.xmlText || out.error || out.applied !== true) return out;
    out.logs = [...(out.logs || []), 'UXML route: not used for Mode B (several staged JSON files); today\'s route ran.'];
    return out;
  }
  const sourceText = String(job?.sourceText ?? '');
  const out = { xmlText: sourceText, applied: false, diagnostics: [], stats: {}, logs: [], error: null, evidence: null,
    branchRows: [], nodeRows: [], expectedEntries: [] };
  if (!sourceText.trim()) return blocked(out, 'the Run needs non-empty XML source text.');
  if (typeof DOMParser === 'undefined' || typeof XMLSerializer === 'undefined') return blocked(out, 'DOMParser/XMLSerializer is unavailable.');
  const options = { ...standaloneParityOptions(job?.supportConfigJson, job?.options || {}), ...extraOptions };
  const config = parseConfig(options.supportConfigJson);
  // The restraint audit's journal: the source, the stage's sub-stages and write events (E5c), then the stage's XML.
  out.restraintAuditJournal = createActiveRestraintJournal(job);
  try {
    const { inspectActiveSourceExpectations } = await import('./xml-cii-active-source-expectations.js');
    out.restraintAuditJournal.sourceExpectations = inspectActiveSourceExpectations(out.restraintAuditJournal, config);
  } catch (error) {
    out.restraintAuditJournal.sourceExpectations = { sources: [], error: 'SOURCE_EXPECTATIONS_NOT_RECORDED: ' + String(error.message) };
  }
  let stage;
  let stageXml;
  try {
    stage = await runUxmlSupportsStage(job, extraOptions);
    // The stage writes plain XML, which has no comments: carry the source's transfer protection note again, so step 10's
    // Enriched XML (and a second step 10 run on it) keeps the protection (Owner 19 Nov, group 1).
    stageXml = carryTransferNote(sourceText, stage.xmlText);
    // Today's parity on the stage's XML: the expectations today's preview gives for it, with the source walls and the
    // transfer's values winning, as in today's route (xml-cii-standalone-run-parity.js).
    const wallDiagnostics = [];
    const expected = await expectStandaloneProcessParity(stageXml, config, String(job?.stagedJsonText ?? ''), wallDiagnostics,
      skippedRigidWeightParts(sourceText, config));
    out.branchRows = expected.branchRows;
    out.nodeRows = expected.nodeRows;
    const walls = snapshotSourceWalls(sourceText);
    const wallTargets = stage.preTopology
      ? wallTargetsAfter(sourceWallTargets(stage.preTopology.xmlText, walls), stage.preTopology.uxml, stage.engineUxml,
        stage.preTopology.xmlText)
      : sourceWallTargets(stageXml, walls);
    out.expectedEntries = protectExpectedEntries(expectSourceWalls(expected.expectedEntries, wallTargets),
      snapshotTransferProtection(sourceText));
    out.diagnostics.push(...wallDiagnostics.filter((d) => d?.type === 'standalone-node-wall-by-size'));
  } catch (error) {
    return blocked(out, String(error?.message || error));
  }
  const evidence = createStandaloneRunParityEvidence({
    xmlText: stageXml, expectedEntries: out.expectedEntries, branchRows: out.branchRows, nodeRows: out.nodeRows,
  });
  out.evidence = evidence;
  out.xmlText = stageXml;
  out.uxmlRoute = { vendor: UXML_ROUTE_VENDOR, ms: stage.ms, parityOk: evidence.ok };
  out.diagnostics.push({ type: 'uxml-route', ...out.uxmlRoute,
    message: `UXML route: today's route did not run; parity on the stage's XML ${evidence.ok ? 'PASS' : evidence.status} (${evidence.comparisons} comparison(s)).` });
  out.stats = { ...stage.result?.stats, parityComparisons: evidence.comparisons, parityMismatches: evidence.mismatchCount };
  // Review of PR 454 N5: the supports stage's counts are from before the drop and join; these say what they did.
  if (stage.changes?.topology?.made) Object.assign(out.stats, { shortDropRemoved: stage.changes.topology.dropped.length, endJoinJoined: stage.changes.topology.joined.length });
  // Run record (Owner 17 Nov): this Run's own provenance, kept for the step-10 download; held Runs are recorded too.
  // E5b: compare is null, since today's route did not run.
  rememberUxmlRunRecord(await buildUxmlRunRecord({ job, stageInputXml: stage.stageInputXml, stage: stage.result, evidence, compare: null,
    vendor: UXML_ROUTE_VENDOR, ms: stage.ms, document: stage.document, changes: stage.changes }));
  if (!evidence.ok && evidence.status !== 'WARNING') {
    out.error = `UXML route blocked ${evidence.mismatchCount} parity mismatch(es) on the UXML stage's XML.`;
    out.logs = [...out.logs, `${out.error} Engine input was not released. Turn the UXML route off in step 10 to run today's route.`];
    return out;
  }
  out.applied = true;
  recordStageAudit(out.restraintAuditJournal, stage.result, job, extraOptions, config);
  recordActiveRestraintStage(out.restraintAuditJournal, 'uxml-route', stageXml, { vendor: UXML_ROUTE_VENDOR });
  // J plan: the supports the short drop and the end join carried to another row (the journal's pairing is by name and place).
  if (stage.preTopology) {
    out.restraintAuditJournal.carried = topologyCarried(stage.preTopology.xmlText, stage.preTopology.uxml, stage.xmlText,
      stage.engineUxml, stage.fullChain.deltas.slice(stage.chain.deltas.length), stage.changes.topology.dropped);
  }
  const supportWarnings = stageSupportWarnings(stage);
  out.diagnostics.push(...supportWarnings.warnings);
  // Component weights: the XML before the drop and join (the supports step can add weights), for the weight check.
  out.weightCustody = { beforeDrop: stage.preTopology?.xmlText || null, moved: stage.changes?.topology?.flangeWeights || [],
    dropped: stage.changes?.topology?.dropped || [] };
  // Support locks in step 10 (Owner 18 Nov): the stage's own line for nodes that keep their transferred supports.
  const keptSupports = stage.changes?.made ? keptSupportsDiagnostics(stage.changes)
    : (stage.result?.diagnostics || []).filter((d) => d?.type === 'transfer-supports');
  // E2c step 2: the "|" names go into step 10's Enriched XML after the engine (xml-cii-joined-names.js), never into its input.
  if (stage.changes?.made) out.uxmlNames = stage.changes.names.filter((n) => n.written.length);
  // E3: with "Engine reads UXML" on, the CII engine reads the document this XML is written from (same values, checked
  // by today's parity above), not the XML. Without a document (refused, or not recorded) the engine reads the XML.
  const engineFromUxml = engineReadsUxmlOn() && stage.engineUxml;
  if (engineFromUxml) {
    out.engineUxml = stage.engineUxml;
    // E4 (Owner 21 Nov 2026): the Enriched XML is then written from the final document after the engine.
    if (stage.namesUxml) out.enrichedUxml = stage.namesUxml;
    // E4b step 3: the recorded steps from the source read, the "|" names and the conflicts, for the CII sidecar.
    if (stage.fullChain || stage.chain) out.uxmlChain = stage.fullChain || stage.chain;
    if (stage.changes?.made) out.uxmlChanges = { names: stage.changes.names, conflicts: stage.changes.conflicts };
  }
  out.diagnostics.push(...keptSupports);
  const keptSkips = (stage.result?.diagnostics || []).filter((d) => d?.type === 'rigid-weight-skip-kept');
  out.diagnostics.push(...keptSkips);
  out.logs = [...out.logs,
    `Step 10 parity on the UXML stage's XML (${evidence.status}): ${evidence.comparisons} comparison(s); today's route did not run.`,
    ...supportWarnings.logs,
    ...[...keptSupports, ...keptSkips].map((d) => `UXML route: ${d.message}`),
    stage.document.refusal ? `UXML route: no UXML document (${stage.document.refusal}); today's gasket drop ran on the XML text.`
      : `UXML route: the source was read into a UXML document; the gasket drop removed ${stage.document.removed.length} node(s) (recorded in the Run record).`,
    `UXML route ON: CII input from the UXML supports stage (${UXML_ROUTE_VENDOR}, ${stage.ms} ms); parity ${evidence.status}, input ${evidence.engineInputDigest}.`,
    ...changesLog(stage.changes),
    ...topologyLog(stage.changes?.topology),
    ...(engineReadsUxmlOn() ? [engineFromUxml ? 'Engine reads UXML ON: the CII engine gets the UXML document, not the XML; the Enriched XML is written from the document.'
      : 'Engine reads UXML ON, but this Run has no UXML document: the CII engine reads the XML.'] : [])];
  return out;
}
