// E5c (Owner 1 Dec 2026, "Yes, build A"): with "UXML route" on, the restraint audit names the staged JSON item and rule
// behind each restraint the UXML supports stage adds, as it does for today's route (before E5c it read "pipeline-stage":
// GOLDEN-30 with staged JSON had 34 provenance gaps instead of today's 1).
// GOLDEN-30 is an invented benchmark (tests/fixtures/uxml-golden-30, copied from XML_Compare_Utilities).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { installWeightBasisXmlDom } from '../tabs/xml-cii-2019-standalone/workers/weight-basis-xml-dom.js';
import { finishActiveRestraintAudit } from '../tabs/xml-cii-2019-standalone/xml-cii-active-restraint-audit.js';
import { activeRestraintRecords, createActiveRestraintJournal, recordActiveRestraintStage } from '../tabs/xml-cii-2019-standalone/xml-cii-active-restraint-journal.js';
import { enrichStandaloneXmlForRun } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-standalone-run-parity-mds-restraints.js';
import { enrichStandaloneXmlForUxmlRoute } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-uxml-route.js';

installWeightBasisXmlDom(globalThis);

const read = (name) => readFileSync(new URL(`./fixtures/uxml-golden-30/${name}`, import.meta.url), 'utf8');
const job = () => ({ sourceKind: 'xml', sourceName: 'golden-30.xml', sourceText: read('golden-30.xml'), stagedJsonText: read('golden-30_staged.json'),
  supportConfigJson: read('golden-30-job-config.json'), options: { outputMode: 'both' } });
/** Per restraint the audit records: where it is, what happened to it and what it names as its source and rule. */
const recordsOf = (audit) => new Map(audit.records.map((r) => [
  JSON.stringify([r.target.branch, r.target.position, r.target.nodeName, r.target.componentRefNo, r.target.nodeNumber, r.restraintOrdinal]),
  JSON.stringify({ disposition: r.disposition, kind: r.source.kind, member: r.source.member?.path ?? null,
    members: (r.source.members || r.source.corroboratingMembers || []).map((m) => m.path), decision: r.decision.source, rule: r.decision.rule?.id,
    after: r.after, producer: r.fields.map((f) => f.evidence.producerStage), configuration: r.fields.map((f) => f.evidence.configuration ?? null) })]));

test('E5c: with the UXML route on, the restraint audit names each restraint\'s source as today\'s route does', async () => {
  // The job config plus a key the audit keeps (defaultFriction, the friction in use), so each stage's config shows.
  const withFriction = () => ({ ...job(), supportConfigJson: JSON.stringify({ ...JSON.parse(read('golden-30-job-config.json')), defaultFriction: 0.3 }) });
  const today = await enrichStandaloneXmlForRun(withFriction());
  const uxml = await enrichStandaloneXmlForUxmlRoute(withFriction());
  assert.equal(uxml.applied, true, uxml.error);
  // The stage's sub-stages are in the journal under today's names, then the stage's own XML.
  assert.deepEqual(uxml.restraintAuditJournal.stages.map((s) => s.name),
    [...today.restraintAuditJournal.stages.map((s) => s.name), 'uxml-route']);
  // Review of PR 449: each stage carries today's details (config, diagnostics, decision), and no document ids.
  const detailsOf = (journal) => Object.fromEntries(journal.stages.filter((s) => s.name !== 'uxml-route').map((s) => [s.name, s.details]));
  assert.deepEqual(detailsOf(uxml.restraintAuditJournal), detailsOf(today.restraintAuditJournal));
  for (const s of uxml.restraintAuditJournal.stages) assert.doesNotMatch(s.xmlText, / uxid="/, s.name);
  const a = await finishActiveRestraintAudit(today.restraintAuditJournal, {});
  const b = await finishActiveRestraintAudit(uxml.restraintAuditJournal, {});
  assert.deepEqual(b.errors, a.errors);
  assert.equal(a.summary.provenanceGaps, 1);
  assert.equal(b.summary.provenanceGaps, a.summary.provenanceGaps, 'no restraint reads "pipeline-stage" that today\'s route explains');
  assert.ok(a.records.length > 30, String(a.records.length));
  assert.deepEqual(recordsOf(b), recordsOf(a));
});

test('E5c: a node the Enriched XML names with its "|" history is still the node the earlier stages wrote', async () => {
  const uxml = await enrichStandaloneXmlForUxmlRoute(job());
  const plain = await finishActiveRestraintAudit(structuredClone(uxml.restraintAuditJournal), { enrichedText: uxml.xmlText });
  const added = plain.records.find((r) => r.after && r.target.nodeName && r.target.componentRefNo && r.source.kind !== 'original-xml');
  assert.ok(added, 'a restraint the stage added on a named node');
  const { nodeName: name, componentRefNo: ref } = added.target;
  // As step 10 writes it with the UXML route on (E2c): the node's own name and reference first, then those joined into it.
  const enrichedText = uxml.xmlText.replace(`<NodeName>${name}</NodeName>`, `<NodeName>${name}|JOINED-DUPLICATE</NodeName>`)
    .replace(`<ComponentRefNo>${ref}</ComponentRefNo>`, `<ComponentRefNo>${ref}|=JOINED/1</ComponentRefNo>`);
  assert.equal(enrichedText.split('|').length - uxml.xmlText.split('|').length, 2);
  const joined = await finishActiveRestraintAudit(structuredClone(uxml.restraintAuditJournal), { enrichedText });
  assert.equal(joined.summary.provenanceGaps, plain.summary.provenanceGaps);
  assert.deepEqual(joined.records.map((r) => r.source.kind), plain.records.map((r) => r.source.kind));
});

test('E5c (review of PR 449): two nodes with their own "|" histories ("A|B", "A|C") stay two nodes', () => {
  const node = (num, name, extra = '') => `<Node><NodeNumber>${num}</NodeNumber><NodeName>${name}</NodeName><ComponentRefNo>${name}</ComponentRefNo>`
    + `<ComponentType>ATTA</ComponentType><Position>0 0 0</Position>${extra}</Node>`;
  const rest = (type) => `<Restraint><Type>${type}</Type><Stiffness>1</Stiffness><Gap>0</Gap><Friction>0</Friction></Restraint>`;
  const doc = (body) => `<PipeStressExport><Pipe><Branch><Branchname>/B</Branchname>${body}</Branch></Pipe></PipeStressExport>`;
  // A source that already holds "|" histories (an Enriched XML run again), renumbered by a stage: the +Y stays A|B's own.
  const journal = createActiveRestraintJournal({ sourceText: doc(node(10, 'A|B', rest('+Y')) + node(20, 'A|C')), stagedJsonText: '', supportConfigJson: '{}' });
  recordActiveRestraintStage(journal, 'mds-closure', doc(node(11, 'A|B', rest('+Y')) + node(21, 'A|C')));
  const records = activeRestraintRecords(journal);
  assert.deepEqual(records.map((r) => [r.target.nodeName, r.disposition, r.identity, r.originalTarget?.nodeName]),
    [['A|B', 'PRESERVED', 'EXACT_ORIGINAL_IDENTITY', 'A|B']]);
});
