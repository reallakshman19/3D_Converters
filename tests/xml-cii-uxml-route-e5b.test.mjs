// E5b (Owner 30 Nov 2026): with "UXML route" on, step 10 no longer runs today's route before the UXML supports stage.
// Today's parity check still runs on the stage's XML; its expectations come from today's preview on that XML. On a real
// model (EF-05, public benchmark) they must be today's route's expectations, value for value, and the check must make
// the same comparisons as when today's route ran first.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { installWeightBasisXmlDom } from '../tabs/xml-cii-2019-standalone/workers/weight-basis-xml-dom.js';
import { createStandaloneRunParityEvidence } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-run-parity-evidence.js';
import { enrichStandaloneXmlForRun } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-standalone-run-parity-mds-restraints.js';
import { enrichStandaloneXmlForUxmlRoute } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-uxml-route.js';

installWeightBasisXmlDom(globalThis);

const job = {
  sourceKind: 'xml', sourceName: 'EF-05-PRO.TEST.xml', stagedJsonText: '', supportConfigJson: '{}',
  // J plan: the drop and join off, so the UXML route's parity is today's, value for value (tests/xml-cii-uxml-route-topology.test.mjs has them on).
  options: { outputMode: 'both', topology: { shortDropMm: false, endJoinMm: false } },
  sourceText: readFileSync(new URL('../Benchmarks/EF-05-PRO.TEST.xml', import.meta.url), 'utf8'),
};
const key = (e) => [e.scope, e.branchName, e.nodeNumber ?? '', e.nodeOrdinal ?? '', [e.path].flat().join('/')].join('|');

test('EF-05, route on: today\'s route does not run, and the parity check is today\'s, on the stage\'s XML', async () => {
  const out = await enrichStandaloneXmlForUxmlRoute(job);
  assert.equal(out.applied, true, out.error);
  assert.equal(out.evidence.ok, true);
  // E5c: the restraint audit's journal holds the UXML stage's own sub-stages under today's names, then its XML.
  const stages = out.restraintAuditJournal.stages;
  assert.deepEqual(stages.map((s) => s.name), ['parent-enrichment', 'dtxr-enrichment', 'process-parity', 'atta-default', 'mds-closure', 'uxml-route']);
  assert.ok(out.logs.some((l) => /today's route did not run/.test(l)));
  assert.ok(!out.logs.some((l) => /^Standalone run parity|closure applied/.test(l)), 'no log line of today\'s route');

  const today = await enrichStandaloneXmlForRun(job);
  assert.equal(today.applied, true, today.error);
  // Those sub-stages are the stage's (plain-data XML), not today's route's (DOM XML) under the same names.
  const todays = new Map(today.restraintAuditJournal.stages.map((s) => [s.name, s.xmlText]));
  for (const s of stages.slice(0, -1)) assert.notEqual(s.xmlText, todays.get(s.name), s.name);
  const expectedToday = new Map(today.expectedEntries.map((e) => [key(e), e.expected]));
  assert.equal(out.expectedEntries.length, today.expectedEntries.length);
  for (const e of out.expectedEntries) assert.equal(e.expected, expectedToday.get(key(e)), key(e));
  // The check as it ran before E5b: today's route's expectations on the same stage XML.
  const before = createStandaloneRunParityEvidence({ xmlText: out.xmlText, expectedEntries: today.expectedEntries,
    branchRows: today.branchRows, nodeRows: today.nodeRows });
  assert.equal(before.ok, true);
  assert.equal(out.evidence.comparisons, before.comparisons);
  assert.equal(out.evidence.engineInputDigest, before.engineInputDigest);
});
