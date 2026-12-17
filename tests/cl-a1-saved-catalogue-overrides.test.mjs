import test from 'node:test';
import assert from 'node:assert/strict';
import {cataloguePaths, initializeLinks, linkedValue, markManual, refreshLinkedBand, resetLinked, restoreSavedCatalogueOverrides} from '../converters/engineering-calculations/supports/cl-a1/linked-inputs.mjs';

// Controlled catalogue record; private R50 data belongs only in the browser acceptance run.
const db={drawing:[],schedule:[{id:'OD4',nps:4,series:'metallic-b36',od:114.3}],historical:[]};
function band(radius){
 const b={geometry:{},actualFit:{},empirical:{groups:[{},{}]}};
 const l=initializeLinks(b);
 if(radius!==undefined)b.geometry.radius=radius;
 return {b,l};
}
test('loaded case retains unowned physical dimensions when catalogue is attached',()=>{
 const {b,l}=band(91.125);
 b.geometry.width=63.75;b.geometry.bandThickness=11;
 Object.assign(b.actualFit,{holeDiameter:18,boltDiameter:16,boltLength:72,holeSpacing:0});
 const before=Object.fromEntries(cataloguePaths.map(p=>[p,linkedValue(b,p)]));
 restoreSavedCatalogueOverrides(b);
 refreshLinkedBand(b,db);
 for(const p of cataloguePaths){
  assert.equal(linkedValue(b,p),before[p]);
  assert.equal(l.manual[p],true);
 }
 assert.equal(b.empirical.groups[0].d,16);
});
test('restored unowned radius stays independent even if it equals a catalogue value',()=>{
 const {b,l}=band(57.15);Object.assign(l,{nps:4,series:'metallic-b36'});
 restoreSavedCatalogueOverrides(b);refreshLinkedBand(b,db);
 assert.equal(l.manual['geometry.radius'],true);
 resetLinked(b,'geometry.radius',db);
 assert.equal(l.manual['geometry.radius'],undefined);
 assert.equal(l.expected['geometry.radius'],57.15);
 l.nps=null;refreshLinkedBand(b,db);
 assert.equal(b.geometry.radius,null);
});
test('missing and linked values stay eligible for catalogue and explicit blanks remain blank',()=>{
 for(const radius of [undefined,null,50]){
  const {b,l}=band(radius);Object.assign(l,{nps:4,series:'metallic-b36'});
  if(radius===50)l.expected['geometry.radius']=50;
  restoreSavedCatalogueOverrides(b);refreshLinkedBand(b,db);
  assert.equal(b.geometry.radius,57.15);
  assert.equal(l.manual['geometry.radius'],undefined);
 }
 const {b,l}=band(91.125);Object.assign(l,{nps:4,series:'metallic-b36'});
 markManual(b,'geometry.radius',null);restoreSavedCatalogueOverrides(b);refreshLinkedBand(b,db);
 assert.equal(b.geometry.radius,null);
});
test('legacy geometry and edited linked JSON values survive; unrelated settings stay untouched',()=>{
 const old={geometry:{radius:91.125},actualFit:{},empirical:{groups:[{},{}]},mu:.24};
 restoreSavedCatalogueOverrides(old);refreshLinkedBand(old,db);
 assert.equal(old.geometry.radius,91.125);assert.equal(old.mu,.24);
 const {b,l}=band(91.125);l.expected['geometry.radius']=57.15;
 restoreSavedCatalogueOverrides(b);refreshLinkedBand(b,db);
 assert.equal(b.geometry.radius,91.125);assert.equal(l.manual['geometry.radius'],true);
});