// The clamp installation values are typed by the user or loaded from their own file, never built into the page.
// This guard names structure, never a value.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {block,db,typedDesign} from './helpers/cl-a1-typed.mjs';
const page='converters/engineering-calculations/supports/cl-a1/';
const {calculate}=await import('../'+page+'mechanics.mjs');
const {installationTargets}=await import('../'+page+'installation-targets.mjs');
const {drawingTorqueCheck}=await import('../'+page+'design-bolt-rows.mjs');
const {applyScheduleGeometry,auditBandSource}=await import('../'+page+'source-authority.mjs');
const text=async path=>readFile(new URL('../'+path,import.meta.url),'utf8');

test('built-in catalogue has no torque-calculation record, basis or schedule reading',()=>{
 assert.deepEqual(db.historical,[]);assert.ok(!db.historicalBasis?.sourceId);
 const cited=new Set([...db.drawing,...db.schedule].map(r=>r.sourceId));
 const byId=new Map(db.sources.map(s=>[s.id,s]));
 for(const id of cited)assert.ok(byId.has(id),id);
 for(const r of db.schedule){const s=byId.get(r.sourceId);assert.equal(s.kind,'public standard',r.id);assert.match(s.url,/^https:/);}
 const book=JSON.parse(block('embedded-xlsx-benchmarks'));
 assert.ok(!book.basis);assert.ok(book.records.length&&book.records.every(r=>r.kind==='structure'));
});
test('worked example ships with the typed inputs blank',()=>{
 const example=JSON.parse(block('embedded-example-case'));
 for(const b of example.bands){
  assert.equal(b.mu??null,null);
  for(const k of ['pmin','pmax','pinstall'])assert.equal(b.empirical?.[k]??null,null,k);
  for(const q of b.empirical?.groups??[])for(const k of ['K','allow'])assert.equal(q[k]??null,null,k);
 }
});
test('with nothing typed there is no grip, bolt or torque result and no pass',()=>{
 const s=typedDesign(8,{}),t=installationTargets(s.bands[0]).installation;
 assert.ok(!(t?.bolts??[]).some(x=>Number.isFinite(x.force)||Number.isFinite(x.stress)||Number.isFinite(x.torque)));
 assert.match(drawingTorqueCheck(s.bands[0],db).needs,/not run/);
 const band=calculate({...s,loads:{Fx:1000,Fy:0,Fz:-1000,Mx:0,My:0,Mz:0},offset:[0,0,0]}).empiricalDesign?.bands?.[0]?.result;
 assert.ok(!Number.isFinite(band?.min?.axial)&&!Number.isFinite(band?.max?.axial));
});
test('no built-in source or record is a torque calculation, and the mirror is identical',async()=>{
 const html=await text(page+'index.html');
 assert.ok(db.sources.every(s=>!/torque/i.test(s.id)));assert.doesNotMatch(html,/"kind":"torque"/);
 assert.equal(html,await text('docs/'+page+'index.html'));
});
test('a published pipe size counts as sourced; a record with no file hash and no published standard does not',()=>{
 const incomplete=/OD schedule provenance incomplete/,warn=(band,library)=>auditBandSource(band,library).warnings.some(w=>incomplete.test(w));
 for(const row of db.schedule)assert.equal(warn(applyScheduleGeometry({geometry:{}},row,db),db),false,row.id);
 const row=db.schedule[0],band=applyScheduleGeometry({geometry:{}},row,db);
 const swap=change=>({...db,sources:db.sources.map(s=>s.id===row.sourceId?{...s,...change}:s)});
 assert.equal(warn(band,swap({kind:'file'})),true);assert.equal(warn(band,swap({url:null})),true);assert.equal(warn(band,swap({revision:'other'})),true);
 assert.equal(warn({...band,odReference:{...band.odReference,locator:null}},db),true);assert.equal(warn(band,null),true);
});
