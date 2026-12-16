import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {plateSection,checkPlateSection} from '../converters/engineering-calculations/supports/cl-a1/empirical-section.mjs';
import {modernStructuralAudit} from '../converters/engineering-calculations/supports/cl-a1/modern-structural-audit.mjs';
import {calculate,transfer} from '../converters/engineering-calculations/supports/cl-a1/mechanics.mjs';
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-8*Math.max(1,Math.abs(b)),`${a} != ${b}`);
const load={Fx:200,Fy:-300,Fz:-15000,Mx:80000,My:-60000,Mz:0};
// Independent raw moment integrals of rectangular polygons via inclusion-exclusion.
function ref(p){let A=0,X=0,Y=0,XX=0,YY=0,XY=0;for(let mask=1;mask<1<<p.length;mask++){
 const a=p.filter((_,i)=>mask&(1<<i)),sg=a.length%2?1:-1,x0=Math.max(...a.map(v=>v.x-v.width/2)),x1=Math.min(...a.map(v=>v.x+v.width/2)),y0=Math.max(...a.map(v=>v.y-v.depth/2)),y1=Math.min(...a.map(v=>v.y+v.depth/2));if(x1<=x0||y1<=y0)continue;
 const ix=[x1-x0,(x1*x1-x0*x0)/2,(x1**3-x0**3)/3],iy=[y1-y0,(y1*y1-y0*y0)/2,(y1**3-y0**3)/3];A+=sg*ix[0]*iy[0];X+=sg*ix[1]*iy[0];Y+=sg*ix[0]*iy[1];XX+=sg*ix[2]*iy[0];YY+=sg*ix[0]*iy[2];XY+=sg*ix[1]*iy[1];}
 return {A,cx:X/A,cy:Y/A,Ix:YY-Y*Y/A,Iy:XX-X*X/A,Ixy:XY-X*Y/A};}
let propertyChecks=0,stressChecks=0;
for(const scale of [1,2,4])for(const p0 of [[{x:0,y:0,width:80,depth:10}],[{x:-25,y:0,width:8,depth:100},{x:25,y:0,width:8,depth:100}],[{x:0,y:0,width:70,depth:10},{x:15,y:20,width:10,depth:50}],[{x:0,y:0,width:80,depth:10},{x:15,y:20,width:10,depth:50},{x:0,y:25,width:60,depth:8}]]){
 const p=p0.map(v=>Object.fromEntries(Object.entries(v).map(([k,v])=>[k,v*scale]))),s=plateSection(p),o=ref(p);
 for(const k of Object.keys(o)){near(s[k],o[k]);propertyChecks++}
 const q=checkPlateSection(load,{plates:p,z:25,allow:200},transfer);const L=q.wrench;
 // independently integrate recovered linear field using 2x2 Gauss over each disjoint rectangle.
 const m=[0,0,0];for(const c of s.cells){const p00=q.points.find(v=>v.x===c.x0&&v.y===c.y0),p10=q.points.find(v=>v.x===c.x1&&v.y===c.y0),p01=q.points.find(v=>v.x===c.x0&&v.y===c.y1);for(const a of [-1/Math.sqrt(3),1/Math.sqrt(3)])for(const b of [-1/Math.sqrt(3),1/Math.sqrt(3)]){const x=c.x+a*c.w/2,y=c.y+b*c.d/2,stress=p00.stress+(p10.stress-p00.stress)*(x-c.x0)/c.w+(p01.stress-p00.stress)*(y-c.y0)/c.d;const f=stress*c.A/4;m[0]+=f;m[1]+=f*(y-s.cy);m[2]-=f*(x-s.cx);}}
 for(const [a,b] of [[m[0],L.Fz],[m[1],L.Mx],[m[2],L.My]]){near(a,b);stressChecks++}
 const q2=checkPlateSection(Object.fromEntries(Object.entries(load).map(([k,v])=>[k,-v])),{plates:p.slice().reverse(),z:25,allow:200},transfer);near(q2.normalMin,-q.normalMax);near(q2.normalMax,-q.normalMin);near(q2.peak,q.peak);stressChecks+=3;
}
assert.equal(plateSection([{x:0,y:0,width:10,depth:20},{x:0,y:0,width:10,depth:20}]).A,200,'E02_OVERLAP');
const rect={plates:[{x:0,y:0,width:100,depth:10}],allow:200,z:0};const simple=checkPlateSection({...load,Fz:0,Mx:100000,My:0},rect,transfer);near(simple.normalMax,60);near(simple.normalMin,-60);
assert.throws(()=>plateSection([{x:0,y:0,width:0,depth:10}]));
const shifted={...rect,plates:rect.plates.map(p=>({...p,x:p.x+100,y:p.y-50})),z:40};const shiftedLoad=transfer(load,[100,-50,40]);const shiftedResult=checkPlateSection(shiftedLoad,shifted,transfer);near(shiftedResult.peak,checkPlateSection(load,rect,transfer).peak);
const file=process.env.CL_A1_EMP02_SOURCE;if(!file){console.log(JSON.stringify({propertyChecks,stressChecks,privateSource:'NOT_RUN'}));process.exit(0)};const db=JSON.parse(readFileSync(file,'utf8')),r=modernStructuralAudit(db);assert.equal(r.rows.length,16);let recovered=0,capacityDifferences=0,combinedDifferences=0,classificationConflicts=0,loadDifferences=0;
for(const row of r.rows){const v=db.modernAudit.records.find(x=>x.id===row.id),get=k=>v.cells[k].value;
 // independent SI-unit check: mm2 -> m2 and MPa -> Pa; kN -> N, exact lever moment.
 const area=get('U'+v.geometryRow)*1e-6,fy=get('K12')*1e6/get('K23');
 near(row.capacity,area*fy/1000);near(row.axialStress,-get('L'+v.loadRow)*1000/(area*1e6));near(row.exactMx,get('N'+v.loadRow)*get('K16')/1000);near(row.exactMz,get('P'+v.loadRow)*get('K16')/1000);recovered+=4;
 if(row.capacity!==row.originalCapacity)capacityDifferences++;if(row.capacity!==row.combinedCapacity)combinedDifferences++;if(new Set(Object.values(row.types)).size!==1)classificationConflicts++;if(row.warnings.some(x=>x.includes('different vertical')))loadDifferences++;
 assert.ok(row.warnings.some(x=>x.includes('no bending/weld/shear capacity')));
}
assert.ok(capacityDifferences>0&&combinedDifferences>0&&classificationConflicts>0);assert.ok(r.rows.every(x=>['#REF!','#VALUE!'].includes(x.originalResults.AQ.value)));
const stale=structuredClone(db);stale.modernAudit.records[0].sourceSha256='wrong';assert.equal(modernStructuralAudit(stale).rows[0].capacity,undefined,'E02_SOURCE');
const bad=structuredClone(db);const br=bad.modernAudit.records[0],other=bad.modernAudit.records[1];br.geometryRow=other.geometryRow;Object.assign(br.cells,other.cells);
// Restore non-geometry original source cells so this specifically tests the wrong geometry row.
for(const [k,v] of Object.entries(db.modernAudit.records[0].cells))br.cells[k]=v;assert.equal(modernStructuralAudit(bad).rows[0].capacity,undefined,'E02_IDENTITY');
const c={schema:'CL-A1.R02',serviceModel:'empirical',source:{},sourceLibrary:db,bands:[{geometry:{radius:100,width:50},mu:.3,empirical:{pmin:1,pmax:2}}],loads:load,offset:[0,0,0],section:{},welds:[],empiricalPlate:rect};const q=calculate(c);assert.ok(q.empiricalDesign.plate);assert.deepEqual(calculate(JSON.parse(JSON.stringify(c))),q);const invalid=calculate({...c,empiricalPlate:{...rect,plates:[]}});assert.equal(invalid.empiricalDesign.plate,null);assert.deepEqual(invalid.empiricalDesign.grip,q.empiricalDesign.grip);assert.equal(invalid.empiricalDesign.modernAudit.rows.length,16);
console.log(JSON.stringify({propertyChecks,stressChecks,correctedSourceRows:16,independentSourceChecks:recovered,capacityDifferences,combinedDifferences,classificationConflicts,loadDifferences,rows:r.rows.map(x=>({nps:x.nps,area:x.recordedArea,original:x.originalCapacity,corrected:x.capacity,combinedOriginal:x.combinedCapacity,utilization:x.axialUtilization,exactMx:x.exactMx,storedMx:x.storedMx,warnings:x.warnings}))}));
