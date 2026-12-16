import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeSource,historicalIdentity,applyDrawingGeometry,auditCaseSource} from '../converters/engineering-calculations/supports/cl-a1/source-authority.mjs';
import {sourceDiagnostics} from '../converters/engineering-calculations/supports/cl-a1/source-data.mjs';
const clone=v=>JSON.parse(JSON.stringify(v));
const src={id:'sample',revision:'02',fileName:'test-reference',sha256:'a'.repeat(64)},r=(id,extra)=>({id,sourceId:src.id,revision:src.revision,locator:id,...extra});
const drawing=r('d1',{nps:4,width:40,thickness:6,bolt:20,torque:80,C:100,D:20,E:30,F:null,arrangements:['normal-line','sloped-line'],boltsPerBand:2});
const metallic=r('sample:Pipe Sch:C15',{locator:'Pipe Sch!C15',nps:4,dn:100,series:'metallic-b36',od:114}),cuni=r('sample:Pipe Sch:D15',{locator:'Pipe Sch!D15',nps:4,dn:100,series:'cuni-90-10',od:114});
const h=r('h1',{nps:4,dn:100,od:114,lookupScheduleId:cuni.id,lookupSeries:cuni.series,lookupColumn:4,column:'P',cells:{10:{cell:'P10',value:100},11:{cell:'P11',value:114,formula:"VLOOKUP(P10,'Pipe Sch'!$A$10:$D$50,4,0)"}}});
const raw={schema:'CL-A1.source.v1',sources:[src],drawing:[drawing],historical:[h],legacy:[],schedule:[metallic,cuni],historicalBasis:{sourceId:src.id,nutFactor:.2,stressCriterion:225},applicability:{temperatureRestrictions:[{material:'LTCS',maxC:340},{material:'DSS',maxC:315}]}};
const db=normalizeSource(raw);assert.equal(historicalIdentity(db,db.historical[0]).lookup.id,cuni.id);
let bad=clone(db);bad.historical[0].lookupScheduleId=metallic.id;bad.historical[0].lookupSeries=metallic.series;assert.equal(historicalIdentity(bad,bad.historical[0]).lookup,null,'ISS-020');
bad=clone(raw);delete bad.schema;bad.drawing[0].revision='wrong';assert.throws(()=>normalizeSource(bad),/explicit v1 schema/,'ISS-021');
const legacy=normalizeSource({drawing:[{nps:4,width:40,thickness:6}],historical:[{nps:4,od:114}],legacy:[]});assert.equal(legacy.schema,'CL-A1.source.legacy-r01');assert.equal(normalizeSource(clone(legacy)).schema,legacy.schema);assert.match(auditCaseSource({sourceLibrary:legacy}).warnings.join(' '),/provenance unverified/);
const band=applyDrawingGeometry({geometry:{radius:57}},db.drawing[0],db,'normal-line');
bad=clone(db);bad.drawing[0].C++;bad.drawing[0].torque++;assert.match(auditCaseSource({bands:[band],sourceLibrary:bad}).bands[0].warnings.join(' '),/absent or changed/,'ISS-022');
assert.match(auditCaseSource({sourceLibrary:db,source:{pipeMaterial:'CS',designTemperatureC:450,interface:'bare'}}).warnings.join(' '),/400 °C/,'ISS-023');
assert.match(auditCaseSource({sourceLibrary:db,source:{pipeMaterial:'SS',designTemperatureC:100,interface:'bare',foilMaterial:'none'}}).warnings.join(' '),/note 4/,'ISS-024');
assert.ok(!auditCaseSource({sourceLibrary:db,source:{pipeMaterial:'SS',designTemperatureC:100,interface:'SS foil',foilMaterial:'SS',foilThicknessMm:.7,foilProjectionLeftMm:5,foilProjectionRightMm:5}}).warnings.some(v=>v.includes('note 4')));
assert.deepEqual(auditCaseSource({bands:[band],sourceLibrary:db}),auditCaseSource(clone({bands:[band],sourceLibrary:db})));
if(process.env.CL_A1_B1_SOURCE){
 const real=normalizeSource(JSON.parse(readFileSync(process.env.CL_A1_B1_SOURCE,'utf8'))),out=sourceDiagnostics(real);
 assert.equal(out.hist.filter(x=>x.identity.lookup).length,18);
 assert.equal(out.counts.nominalConflicts,2);assert.equal(out.counts.metallicOdDifferences,9);assert.equal(out.counts.torqueComparisonMatches,108);assert.equal(out.counts.legacyMatches,126);assert.equal(out.counts.sourceErrorCells,232);
 console.log('Original B1 source replay',out.counts);
}
console.log('Five B1 source negative controls plus legacy and roundtrip passed');
