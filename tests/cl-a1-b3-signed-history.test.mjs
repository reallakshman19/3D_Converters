import assert from 'node:assert/strict';
import {solveCoupled} from '../converters/engineering-calculations/supports/cl-a1/coupled-contact.mjs';
import {buildRadialModel} from '../converters/engineering-calculations/supports/cl-a1/local-contact.mjs';
import {calculate} from '../converters/engineering-calculations/supports/cl-a1/mechanics.mjs';
import {keys,z,g,settings,dep,bands,leg,paths} from './cl-a1-b3-fixtures.mjs';
// Independent vector elastic/perfectly-plastic recurrence using the actual
// observed relative displacement and normal reaction, not producer history.
// Also reconstruct the entire signed wrench from patch forces and geometry.
function oracle(r,bs){
 const h=new Map(),distance=new Map(),work=new Map();let maxForce=0,maxHistory=0,maxWrench=0,slips=0,reversals=0;
 const base=bs.map(b=>buildRadialModel(b.geometry,b.splits,b.installation,b.local));
 for(const step of r.path){let sum=Array(6).fill(0);
  for(const p of step.patches){const id=p.part+':'+p.id,old=h.get(id)??[0,0],k=bs[p.part].local.tangentStiffness*base[p.part].contacts.find(c=>c.id===p.id).area;
   const trial=p.relative.map((v,j)=>k*(v-old[j])),mag=Math.hypot(...trial),cap=bs[p.part].mu*p.normal,scale=mag>cap&&mag>0?cap/mag:1;
   const q=trial.map(v=>v*scale),next=p.relative.map((v,j)=>v-q[j]/k),d=next.map((v,j)=>v-old[j]),length=Math.hypot(...d),slid=p.normal>settings.forceTolerance&&cap>settings.forceTolerance&&k*length>settings.forceTolerance;
   maxForce=Math.max(maxForce,...q.map((v,j)=>Math.abs(v-p.force[j])));maxHistory=Math.max(maxHistory,...next.map((v,j)=>Math.abs(v-p.plasticSlip[j])));
   if(slid){slips++;if(old[0]*d[0]+old[1]*d[1]<0)reversals++;}if(p.normal>0&&cap>0&&length>0){distance.set(id,(distance.get(id)??0)+length);work.set(id,(work.get(id)??0)+Math.max(0,q[0]*d[0]+q[1]*d[1]));}
   assert.ok(Math.abs(p.slidingDistance-(distance.get(id)??0))<.0001,'B3_ORACLE_HISTORY sliding distance');assert.ok(Math.abs(p.dissipation-(work.get(id)??0))<.1,'B3_ORACLE_HISTORY dissipation');assert.ok(p.normal>=0&&Math.hypot(...p.force)<=cap+.02);
   h.set(id,next);
   const theta=base[p.part].nodes[p.id].theta,c=Math.cos(theta),s=Math.sin(theta),x=bs[p.part].local.stationX,R=g.radius,[Fx,T]=p.force,Fy=p.normal*c-T*s,Fz=p.normal*s+T*c;
   [Fx,Fy,Fz,R*T,R*s*Fx-x*Fz,x*Fy-R*c*Fx].forEach((v,j)=>sum[j]+=v);
  }
  maxWrench=Math.max(maxWrench,...sum.map((v,j)=>Math.abs(v-step.requestedWrench[keys[j]])/(j<3?1:100)));
 }
 assert.ok(maxForce<.08&&maxHistory<.00001&&maxWrench<.15,'B3_ORACLE_HISTORY '+JSON.stringify({maxForce,maxHistory,maxWrench}));
 return {maxForce,maxHistory,maxWrench,slips,reversals};
}
const selected=process.argv[2];
if(selected==='B3_ORACLE_HISTORY'){
 const bs=bands(6),r=solveCoupled(bs,z,{...settings,loadPath:paths[2][2]},dep);assert.equal(r.status,'conditional','B3_ORACLE_HISTORY');oracle(r,bs);process.exit(0);
}
if(selected==='B3_ORACLE_ACHIEVED'||selected==='B3_ORACLE_ROLLBACK'){
 const bs=bands(6),prefix=[leg({Fx:15000})],loadPath=[...prefix,leg({Fx:50000},1),leg({})];
 if(selected==='B3_ORACLE_ROLLBACK'){
  const a=solveCoupled(bs,z,{...settings,loadPath:prefix},dep),f=solveCoupled(bs,z,{...settings,loadPath},dep);assert.equal(f.status,'partial','B3_ORACLE_ROLLBACK');assert.deepEqual(f.path,a.path,'B3_ORACLE_ROLLBACK');
 }else{
  const cr=calculate({bands:bs,loads:z,serviceModel:'coupled',coupled:{...settings,loadPath},offset:[0,0,0],section:{},welds:[]});assert.ok(Math.abs(cr.achieved.reactions.Fx-15000)<.1,'B3_ORACLE_ACHIEVED');
 }
 process.exit(0);
}
const receipts=[];
for(const n of [6,12,18])for(const [name,opposed,loadPath] of paths){
 const bs=bands(n,opposed),s={...settings,loadPath},r=solveCoupled(bs,z,s,dep);assert.equal(r.status,'conditional',name+' mesh '+n+' '+JSON.stringify(r.failed));assert.equal(r.path.length,1+loadPath.reduce((v,l)=>v+l.steps,0));assert.equal(r.completedLegs,loadPath.length);assert.equal(r.achievedFactor,null);
 const o=oracle(r,bs);receipts.push({name,mesh:n,...o,firstSlip:r.firstSlip,slidingDistance:r.path.at(-1).slidingDistance,dissipation:r.path.at(-1).dissipation,referenceDisplacement:r.referenceDisplacement});
}
assert.ok(receipts.some(v=>v.reversals>0));assert.ok(receipts.some(v=>v.slips>0));
// Failure rollback: compare prefix with the same accepted steps in an overloaded path.
const bs=bands(6),prefix=[leg({Fx:15000})],a=solveCoupled(bs,z,{...settings,loadPath:prefix},dep),f=solveCoupled(bs,z,{...settings,loadPath:[...prefix,leg({Fx:50000},1),leg({})]},dep);
assert.equal(a.status,'conditional');assert.equal(f.status,'partial');assert.deepEqual(f.path,a.path,'B3_ORACLE_ROLLBACK');assert.deepEqual(f.achievedWrench,a.achievedWrench);assert.equal(f.failed.leg,2);assert.equal(f.completedLegs,1);
const rev=solveCoupled(bs.slice().reverse(),z,{...settings,loadPath:paths[2][2]},dep),ref=solveCoupled(bs,z,{...settings,loadPath:paths[2][2]},dep);assert.deepEqual(rev.path,ref.path);assert.deepEqual(ref,solveCoupled(JSON.parse(JSON.stringify(bs)),z,JSON.parse(JSON.stringify({...settings,loadPath:paths[2][2]})),dep));
const virgin=solveCoupled(bs,z,{...settings,loadPath:[leg({})]},dep);assert.ok(ref.path.at(-1).slidingDistance>0&&virgin.path.at(-1).slidingDistance===0);assert.ok(Math.hypot(...ref.referenceDisplacement.map((v,i)=>v-virgin.referenceDisplacement[i]))>1e-6);
const nf=solveCoupled(bands(6,false,0),z,{...settings,loadPath:[leg({Fx:1000})]},dep);assert.equal(nf.status,'partial');assert.equal(nf.path[0].classification,'no-frictional-contact');assert.equal(nf.path[0].dissipation,0);
const c={bands:bs,loads:z,serviceModel:'coupled',coupled:{...settings,loadPath:[...prefix,leg({Fx:50000},1)]},offset:[0,0,0],section:{A:1000,Zx:10000,Zy:10000,Avx:1000,Avy:1000,Zt:10000,allow:200},welds:[]};const cr=calculate(c);assert.equal(cr.reactions.Fx,50000);assert.ok(Math.abs(cr.achieved.reactions.Fx-15000)<.1,'B3_ORACLE_ACHIEVED');assert.ok(cr.section.equivalent>cr.achieved.section.equivalent);assert.ok(cr.pathScreens.requested.section.value>cr.pathScreens.achieved.section.value);
const cycle=calculate({...c,coupled:{...settings,loadPath:[...prefix,leg({})]}});assert.equal(cycle.reactions.Fx,0);assert.ok(cycle.pathScreens.achieved.section.value>1&&cycle.pathScreens.requested.section.value>1);
const bad=calculate({...c,coupled:{...settings,loadPath:[{Fx:1,steps:1}]}});assert.equal(bad.coupled.status,'unknown');assert.equal(bad.reactions,null);
assert.throws(()=>solveCoupled(bs,z,{...settings,loadPath:[{Fx:1,steps:1}]},dep),/six finite/);assert.equal(solveCoupled(bs,{}, {...settings,loadPath:[leg({Fx:1000})]},dep).status,'conditional');
console.log(JSON.stringify({paths:receipts.length,meshes:[6,12,18],receipts,rollback:f.failed,zeroFriction:nf.status},null,0));
