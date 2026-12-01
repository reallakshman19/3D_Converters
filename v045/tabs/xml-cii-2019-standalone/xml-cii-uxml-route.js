// Step-10 "UXML route" (UXML plan step 5). On by default since 17 Nov 2026 (Owner, after the live test passed);
// unticking it in step 10 runs today's route in that browser.
// With the switch on, the CII engine gets the XML from the UXML supports stage (vendor/uxml-v2, XML_Compare_Utilities,
// pinned in PIN.json): the stage starts where today's branch pass starts (after the gasket drop) and runs every step
// after it. E5b (Owner 30 Nov 2026): today's route no longer runs first. Today's parity check still runs on the stage's
// XML, with the expectations today's preview gives for that XML (xml-cii-standalone-run-parity.js); a mismatch holds
// the Run. The staged supports that became no restraint are the stage's own warnings.
// Not used for Mode B (several staged JSON sources): the stage has no Mode B closure yet; today's route runs.
import { createActiveRestraintJournal, recordActiveRestraintStage } from '../../../tabs/xml-cii-2019-standalone/xml-cii-active-restraint-journal.js';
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
import { firstNameParts } from './xml-cii-joined-names.js';
import { runSupportsUnderLocks } from '../../../vendor/uxml-v2/supports/SupportsUnderLocks.js';
import { withoutIds } from '../../../vendor/uxml-v2/supports/SupportsAsChanges.js';
import { changeList } from '../../../vendor/uxml-v2/supports/ChangeList.js';
import { noteLockStage } from '../../../vendor/uxml-v2/transfer/TransferStage.js';
import { readTransferNote, withoutTransferNote } from '../../../vendor/uxml-v2/transfer/TransferNote.js';
import { parsePlainXml, serializePlainXml } from '../../../vendor/uxml-v2/supports/PlainDom.js';
/** The document's XML laid out as today's supports stage writes it (SupportsAsChanges.js engineXml), note taken out. */
const asToday = (xmlText) => serializePlainXml(parsePlainXml(withoutTransferNote(xmlText)));
import { carryTransferNote } from './xml-cii-transfer-protection.js';
import { buildUxmlRunRecord, rememberUxmlRunRecord } from './xml-cii-uxml-run-record.js';

export const UXML_ROUTE_STORAGE_KEY = 'xmlCii.uxmlRoute';
/** End-to-end plan E3 (Owner 21 Nov 2026): "Engine reads UXML", off unless turned on in step 10 of this browser. */
export const ENGINE_UXML_STORAGE_KEY = 'xmlCii.engineReadsUxml';
export const UXML_ROUTE_VENDOR = 'vendor/uxml-v2 (XML_Compare_Utilities 6b6feef3)';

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
  const runToday = (xmlText) => runSupportsStage({
    xmlText,
    stagedJsonText: String(job?.stagedJsonText ?? ''),
    supportConfig: parseConfig(options.supportConfigJson),
    masters: { materialMapRows },
    restraintAudit: true, // E5c: the restraint audit's records (recordStageAudit below)
  });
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
      // E3: engineUxml is the document engineXmlText (the CII engine's input) is written from, before the "|" names.
      // E4: namesUxml is the final document (the "|" names included), the Enriched XML's document.
      return { xmlText: asToday(under.engineXmlText), ms: Date.now() - started, chain, engineUxml: under.engineUxml, namesUxml: under.uxml,
        stageInputXml: prepared.xmlText, result: { ...last, xmlText: asToday(under.engineXmlText) }, document: prepared.document, changes: { ...changesRecord(under, locked), lockedWithBar } };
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

function changesRecord(under, before) {
  return {
    made: true,
    rules: under.rules,
    steps: under.deltas.map((d) => ({ stage: d.stage, rule: d.rulesVersion, base: d.base, result: d.result, ops: d.ops.length })),
    // E2c step 3 (Owner 20 Nov): each recorded stage's changes, listed for the review page (vendor supports/ChangeList.js).
    ...listOf(before, under.deltas),
    joined: under.joined,
    names: under.names.map((n) => ({ branch: n.branch, nodeNumber: n.nodeNumber, node: n.node, from: n.from,
      NodeName: n.NodeName, ComponentRefNo: n.ComponentRefNo, written: n.written, notWritten: n.notWritten })),
    conflicts: under.conflicts,
    revision: under.uxml.revision.id,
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
    const expected = await expectStandaloneProcessParity(stageXml, config, String(job?.stagedJsonText ?? ''), wallDiagnostics);
    out.branchRows = expected.branchRows;
    out.nodeRows = expected.nodeRows;
    out.expectedEntries = protectExpectedEntries(
      expectSourceWalls(expected.expectedEntries, sourceWallTargets(stageXml, snapshotSourceWalls(sourceText))),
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
    message: `UXML route: today's route did not run; parity on the stage's XML ${evidence.ok ? 'PASS' : 'FAILED'} (${evidence.comparisons} comparison(s)).` });
  out.stats = { ...stage.result?.stats, parityComparisons: evidence.comparisons, parityMismatches: evidence.mismatchCount };
  // Run record (Owner 17 Nov): this Run's own provenance, kept for the step-10 download; held Runs are recorded too.
  // E5b: compare is null, since today's route did not run.
  rememberUxmlRunRecord(await buildUxmlRunRecord({ job, stageInputXml: stage.stageInputXml, stage: stage.result, evidence, compare: null,
    vendor: UXML_ROUTE_VENDOR, ms: stage.ms, document: stage.document, changes: stage.changes }));
  if (!evidence.ok) {
    out.error = `UXML route blocked ${evidence.mismatchCount} parity mismatch(es) on the UXML stage's XML.`;
    out.logs = [...out.logs, `${out.error} Engine input was not released. Turn the UXML route off in step 10 to run today's route.`];
    return out;
  }
  out.applied = true;
  recordStageAudit(out.restraintAuditJournal, stage.result, job, extraOptions, config);
  recordActiveRestraintStage(out.restraintAuditJournal, 'uxml-route', stageXml, { vendor: UXML_ROUTE_VENDOR });
  const supportWarnings = stageSupportWarnings(stage);
  out.diagnostics.push(...supportWarnings.warnings);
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
    if (stage.chain) out.uxmlChain = stage.chain;
    if (stage.changes?.made) out.uxmlChanges = { names: stage.changes.names, conflicts: stage.changes.conflicts };
  }
  out.diagnostics.push(...keptSupports);
  out.logs = [...out.logs,
    `Step 10 parity on the UXML stage's XML PASS (${evidence.status}): ${evidence.comparisons} comparison(s); today's route did not run.`,
    ...supportWarnings.logs,
    ...keptSupports.map((d) => `UXML route: ${d.message}`),
    stage.document.refusal ? `UXML route: no UXML document (${stage.document.refusal}); today's gasket drop ran on the XML text.`
      : `UXML route: the source was read into a UXML document; the gasket drop removed ${stage.document.removed.length} node(s) (recorded in the Run record).`,
    `UXML route ON: CII input from the UXML supports stage (${UXML_ROUTE_VENDOR}, ${stage.ms} ms); parity PASS, input ${evidence.engineInputDigest}.`,
    ...changesLog(stage.changes),
    ...(engineReadsUxmlOn() ? [engineFromUxml ? 'Engine reads UXML ON: the CII engine gets the UXML document, not the XML; the Enriched XML is written from the document.'
      : 'Engine reads UXML ON, but this Run has no UXML document: the CII engine reads the XML.'] : [])];
  return out;
}
