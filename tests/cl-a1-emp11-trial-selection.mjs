import assert from 'node:assert/strict';import fs from 'node:fs';
import {selectModernRecord} from '../converters/engineering-calculations/supports/cl-a1/modern-structural-audit.mjs';
import {sourceLoadTrial,refreshLoadTrial} from '../converters/engineering-calculations/supports/cl-a1/design-trials.mjs';
import {structuralTrial} from '../converters/engineering-calculations/supports/cl-a1/design-basis.mjs';
const s=JSON.parse(fs.readFileSync(process.argv[2])).inputs,db=s.sourceLibrary;
assert.ok(selectModernRecord(db,6));assert.ok(sourceLoadTrial(s,db,'workbook').loads);assert.ok(structuralTrial(s,db));
for(const mutate of [x=>delete x.modernAudit,x=>x.modernAudit.sourceSha256='0'.repeat(64),x=>x.modernAudit.records.push(structuredClone(x.modernAudit.records.find(r=>r.nps===6))),x=>x.modernAudit.records.push({...x.modernAudit.records.find(r=>r.nps===6),id:'orphan'}),x=>x.modernAudit.records=x.modernAudit.records.filter(r=>r.nps!==6)]){const x=structuredClone(db);mutate(x);assert.equal(selectModernRecord(x,6),null);assert.equal(sourceLoadTrial(s,x,'workbook').loads,undefined);assert.equal(structuralTrial(s,x),null);const manual=structuredClone(s);delete manual.serviceLoadTrial;refreshLoadTrial(manual,x,'manual');assert.deepEqual(manual.loads,s.loads);assert.deepEqual(manual.offset,s.offset);}
console.log('5 ambiguous/missing-source selection scenarios rejected; manual loads and offsets retained');
