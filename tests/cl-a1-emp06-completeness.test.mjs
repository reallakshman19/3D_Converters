import assert from 'node:assert/strict';
import {calculate,transfer} from '../converters/engineering-calculations/supports/cl-a1/mechanics.mjs';
import {coaxialGrip} from '../converters/engineering-calculations/supports/cl-a1/empirical-grip.mjs';
import {checkPlateSection} from '../converters/engineering-calculations/supports/cl-a1/empirical-section.mjs';
import {combinedSection} from '../converters/engineering-calculations/supports/cl-a1/empirical-combined-section.mjs';
let checks=0;const near=(a,b,id,tol=2e-8)=>{checks++;assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),`${id}: ${a} != ${b}`)};
const keys=['Fx','Fy','Fz','Mx','My','Mz'],load=(...v)=>Object.fromEntries(keys.map((k,i)=>[k,v[i]]));
const receipt=[];
// Construct exact support points of the Minkowski sum independently of root finding.
for(const [j,rs] of [[40,130],[80,300,110],[100,100],[15,240]].entries())for(const [i,angle] of [0,.11,.5,1.05,Math.PI/2,-.7].entries()){
 const bs=rs.map((radius,k)=>({radius,min:{axial:(k+1)*1700},max:{axial:(k+1)*3200}}));
 const R=Math.max(...rs),scale=[.2,1,1.6,-.7][j];
 for(const basis of ['min','max']){
  const weights=bs.map(b=>b[basis].axial),p=bs.map((b,k)=>{const a=Math.cos(angle),t=Math.sin(angle)*b.radius/R,h=Math.sqrt(a*a+t*t);return [scale*weights[k]*a/h,scale*weights[k]*t*b.radius/h]});
  const F=p.reduce((s,v)=>s+v[0],0),T=p.reduce((s,v)=>s+v[1],0),q=coaxialGrip(bs,basis,F,T);
  near(q.utilization,Math.abs(scale),'G_GAUGE');near(q.allocations.reduce((s,v)=>s+v.axial,0),F,'G_AXIAL');near(q.allocations.reduce((s,v)=>s+v.torque,0),T,'G_TORQUE');
  for(const v of q.allocations)near(Math.hypot(v.axial,v.tangential),Math.abs(scale)*v.frictionLimit,'G_DISK');
  receipt.push({radii:rs,capacity:weights,F,T,u:q.utilization,expected:Math.abs(scale)});
 }
}
assert.equal(coaxialGrip([{radius:50,min:{axial:0}}],'min',1,0).utilization,'unbounded','G_ZERO');assert.equal(coaxialGrip([{radius:50,min:{axial:0}}],'min',0,0).utilization,0,'G_ZERO');
// Independent stress integration: Gauss points over disjoint actual rectangles, exact for squared linear fields.
const sections=[[{x:0,y:0,width:80,depth:20}],[{x:-30,y:0,width:20,depth:60},{x:30,y:0,width:20,depth:60}],[{x:0,y:0,width:80,depth:10},{x:-35,y:30,width:10,depth:50}],[{x:-20,y:0,width:40,depth:20},{x:20,y:0,width:40,depth:20}]];
for(const [j,plates] of sections.entries())for(const [i,fac] of [-2,-1,0,.3,1,2].entries()){
 const cfg={plates,z:0,allow:150,combined:{samples:20,terms:40}},l=load(6000*fac,-9000*fac,-11000*fac,80000*fac,-35000*fac,250000*fac),s=checkPlateSection(l,cfg,transfer),q=combinedSection(s,cfg);
 let area=0,vm2=0;const J=s.Ix+s.Iy;
 for(const p of plates)for(const a of [-1/Math.sqrt(3),1/Math.sqrt(3)])for(const b of [-1/Math.sqrt(3),1/Math.sqrt(3)]){const x=p.x+a*p.width/2-s.cx,y=p.y+b*p.depth/2-s.cy,w=p.width*p.depth/4,n=s.wrench.Fz/s.A+s.gradient.x*x+s.gradient.y*y,tx=l.Fx/s.A-s.wrench.Mz*y/J,ty=l.Fy/s.A+s.wrench.Mz*x/J;area+=w;vm2+=w*(n*n+3*(tx*tx+ty*ty));}
 near(q.rms,Math.sqrt(vm2/area),'S_RMS');near(q.lowerBound,Math.max(s.peak,Math.sqrt(vm2/area)),'S_BOUND');near(q.utilization,q.lowerBound/150,'S_RATIO');
 assert.equal(!!q.rectangle,j===0||j===3,'S_SHAPE');if(q.rectangle){assert.ok(q.rectangle.peak.equivalent>=q.lowerBound*(1-1e-10),'S_RECT');const a=combinedSection(s,{...cfg,combined:{samples:40,terms:40}});assert.ok(a.rectangle.peak.equivalent>=q.rectangle.peak.equivalent*(1-1e-10),'S_GRID');}
}
const c={schema:'CL-A1.R02',serviceModel:'empirical',source:{},bands:[{geometry:{radius:50,width:40},mu:.3,empirical:{pmin:1,pmax:2}},{geometry:{radius:120,width:40},mu:.3,empirical:{pmin:1,pmax:2}}],loads:load(1000,20,0,20000,0,0),offset:[0,0,0],section:{},welds:[],empiricalPlate:{plates:sections[0],z:0,allow:150,combined:{samples:20,terms:40}},empiricalCases:[{loads:load(-1000,-20,0,-20000,0,0)}]};
assert.equal(calculate(c).empiricalDesign.grip.combined,null,'G_AUTH');const chosen={...c,empiricalGripBasis:'coaxial-free-allocation'},r=calculate(chosen);assert.ok(r.empiricalDesign.grip.combined.allocation,'G_AUTH');assert.equal(r.empiricalDesign.envelope.cases[0].min.screens.find(x=>x.id==='plateLower').status,'PARTIAL','S_PARTIAL');assert.equal(r.empiricalDesign.envelope.cases[1].min.screens.find(x=>x.id==='plateRectangle').status,'PARTIAL','S_PARTIAL');near(r.empiricalDesign.envelope.cases[0].min.screens[0].utilization,r.empiricalDesign.envelope.cases[1].min.screens[0].utilization,'G_REV');assert.deepEqual(calculate(JSON.parse(JSON.stringify(chosen))),r,'GEN_ROUNDTRIP');assert.deepEqual(calculate({...chosen,empiricalCases:undefined}).empiricalDesign.combined,r.empiricalDesign.combined,'GEN_INVARIANT');
console.log(JSON.stringify({gripCases:48,sectionCases:24,checks,receipt}));
