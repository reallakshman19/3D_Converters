// E5c (Owner 1 Dec 2026, "Yes, build A"): with "UXML route" on, the restraint audit names the staged JSON item and rule
// behind each restraint the UXML supports stage adds, as it does for today's route (before E5c it read "pipeline-stage":
// GOLDEN-30 with staged JSON had 34 provenance gaps instead of today's 1).
// GOLDEN-30 is an invented benchmark (tests/fixtures/uxml-golden-30, copied from XML_Compare_Utilities).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { installWeightBasisXmlDom } from '../tabs/xml-cii-2019-standalone/workers/weight-basis-xml-dom.js';
import { finishActiveRestraintAudit } from '../tabs/xml-cii-2019-standalone/xml-cii-active-restraint-audit.js';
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
  const today = await enrichStandaloneXmlForRun(job());
  const uxml = await enrichStandaloneXmlForUxmlRoute(job());
  assert.equal(uxml.applied, true, uxml.error);
  // The stage's sub-stages are in the journal under today's names, then the stage's own XML.
  assert.deepEqual(uxml.restraintAuditJournal.stages.map((s) => s.name),
    [...today.restraintAuditJournal.stages.map((s) => s.name), 'uxml-route']);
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
  const name = plain.records.find((r) => r.after && r.target.nodeName && r.source.kind !== 'original-xml')?.target.nodeName;
  assert.ok(name, 'a restraint the stage added on a named node');
  // As step 10 writes it with the UXML route on (E2c): the node's own name first, then the names joined into it.
  const enrichedText = uxml.xmlText.replace(`<NodeName>${name}</NodeName>`, `<NodeName>${name}|JOINED-DUPLICATE</NodeName>`);
  assert.notEqual(enrichedText, uxml.xmlText);
  const joined = await finishActiveRestraintAudit(structuredClone(uxml.restraintAuditJournal), { enrichedText });
  assert.equal(joined.summary.provenanceGaps, plain.summary.provenanceGaps);
  assert.deepEqual(joined.records.map((r) => r.source.kind), plain.records.map((r) => r.source.kind));
});
