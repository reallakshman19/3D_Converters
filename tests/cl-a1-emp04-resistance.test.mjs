import assert from 'node:assert/strict';
import {calculate,transfer,weldGroup} from '../converters/engineering-calculations/supports/cl-a1/mechanics.mjs';
import {checkPlateSection} from '../converters/engineering-calculations/supports/cl-a1/empirical-section.mjs';
import {plateStability} from '../converters/engineering-calculations/supports/cl-a1/empirical-stability.mjs';
const near=(a,b,id)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=2e-8*Math.max(1,Math.abs(b)),`${id}: ${a} != ${b}`);
const seg=(x1,y1,x2,y2,throat)=>({x1,y1,x2,y2,throat});
const shapes=[[seg(-40,-20,40,-20,4),seg(-40,20,40,20,6)], [seg(0,0,70,0,5),seg(0,0,0,50,3)], [seg(-30,-20,30,-20,4),seg(30,-20,30,20,4),seg(30,20,-30,20,4),seg(-30,20,-30,-20,4)], [seg(-10,-15,40,25,4),seg(40,25,70,-5,7)], [seg(-50,0,50,0,5)], [seg(-20,-20,0,0,3),seg(0,0,40,40,5)]];
const loads=[{Fx:3000,Fy:-500,Fz:-12000,Mx:25000,My:-60000,Mz:120000},{Fx:-700,Fy:800,Fz:5000,Mx:-35000,My:90000,Mz:-50000},{Fx:0,Fy:0,Fz:0,Mx:0,My:0,Mz:180000},{Fx:500,Fy:-400,Fz:-7000,Mx:15000,My:40000,Mz:0}];
let weldCases=0,weldChecks=0,bendCases=0,bendChecks=0,stabilityChecks=0;
for(const [i,lines] of shapes.entries())for(const original of loads){
 // Independent 3-point integration of line throat area, raw centroid and stress resultants.
 const gauss=[[-Math.sqrt(3/5),5/9],[0,8/9],[Math.sqrt(3/5),5/9]],samples=lines.flatMap(s=>gauss.map(([u,w])=>({x:(s.x1+s.x2+u*(s.x2-s.x1))/2,y:(s.y1+s.y2+u*(s.y2-s.y1))/2,a:w/2*s.throat*Math.hypot(s.x2-s.x1,s.y2-s.y1)})));
 const A=samples.reduce((v,p)=>v+p.a,0),cx=samples.reduce((v,p)=>v+p.a*p.x,0)/A,cy=samples.reduce((v,p)=>v+p.a*p.y,0)/A;
 const centroidLoad={...original};if(i===4)centroidLoad.Mx=0;if(i===5)centroidLoad.Mx=-centroidLoad.My;
 const load={...centroidLoad,Mx:centroidLoad.Mx+cy*centroidLoad.Fz,My:centroidLoad.My-cx*centroidLoad.Fz,Mz:centroidLoad.Mz+cx*centroidLoad.Fy-cy*centroidLoad.Fx};
 const q=weldGroup(load,lines,140);near(q.A,A,'W_AREA');near(q.cx,cx,'W_CX');near(q.cy,cy,'W_CY');assert.equal(q.rank,i>=4?1:2,'W_RANK');weldChecks+=4;
 let integrated=[0,0,0,0,0,0];for(const [j,s] of lines.entries())for(const [k,[u,w]] of gauss.entries()){
  const p=samples[j*3+k],f=(u+1)/2,a=q.points[j*2],b=q.points[j*2+1],v=key=>a[key]*(1-f)+b[key]*f,fx=v('tx')*p.a,fy=v('ty')*p.a,fz=v('normal')*p.a,x=p.x-cx,y=p.y-cy;
  const res=[fx,fy,fz,y*fz,-x*fz,x*fy-y*fx];integrated=integrated.map((v,h)=>v+res[h]);
 }
 Object.values(centroidLoad).forEach((v,j)=>near(integrated[j],v,'W_EQUILIBRIUM'));weldChecks+=6;
 const reverse=weldGroup(Object.fromEntries(Object.entries(load).map(([k,v])=>[k,-v])),lines.slice().reverse(),140);near(reverse.maximum,q.maximum,'W_REVERSAL');weldChecks++;
 if(i===4){const end=Math.max(...[-50,50].map(x=>Math.hypot(centroidLoad.Fz/500-centroidLoad.My*x/(500*100**2/12),Math.sqrt(3)*Math.hypot(centroidLoad.Fx/500,centroidLoad.Fy/500+centroidLoad.Mz*x/(500*100**2/12)))));near(q.maximum,end,'W_LINE_CLOSED');weldChecks++;}
 weldCases++;
}
assert.throws(()=>weldGroup({...loads[0],Mx:1000},shapes[4],140),/out-of-line/,'W_INCOMPATIBLE');assert.throws(()=>weldGroup(loads[0],[...shapes[4],seg(-25,0,25,0,5)],140),/Overlapping/,'W_OVERLAP');
const baseline={schema:'CL-A1.R02',source:{},serviceModel:'empirical',bands:[{geometry:{radius:100,width:50},mu:.3,empirical:{pmin:1,pmax:2}}],loads:loads[0],offset:[8,-15,60],section:{},welds:shapes[2],weldAllow:140,weldPlaneZ:25};
for(const [w,d] of [[100,10],[15,90],[80,30],[35,35],[150,8],[25,100]])for(const l of loads){
 const p={x:8,y:-15,width:w,depth:d},c={plates:[p],z:25,allow:200};const q=checkPlateSection(l,c,transfer);const mx=l.Mx+p.y*(-l.Fz)+25*l.Fy,my=l.My-25*l.Fx+p.x*l.Fz;
 const ext=Math.abs(mx)/(w*d*d/6)+Math.abs(my)/(d*w*w/6),mean=l.Fz/(w*d);near(q.normalMin,mean-ext,'B_MIN');near(q.normalMax,mean+ext,'B_MAX');near(q.peak,Math.abs(mean)+ext,'B_PEAK');bendChecks+=3;bendCases++;
 const opt={local:[{plate:1,widthAxis:'x',clearWidth:w,E:210000,nu:.3,k:4}],column:{E:210000,effectiveLength:800}};const st=plateStability(q,c,opt);const critical=4*Math.PI*Math.PI*210000/12/(1-.09)*(d/w)**2;
 near(st.local[0].critical,critical,'S_K');near(st.local[0].compression,Math.max(0,ext-mean),'S_COMPRESSION');near(st.column.critical,Math.PI**2*210000*Math.min(w*d**3,d*w**3)/12/800**2,'S_EULER');near(st.column.compression,Math.max(0,-l.Fz),'S_TENSION');stabilityChecks+=4;
}
const q=calculate(baseline),z=calculate({...baseline,weldPlaneZ:0});near(q.weld.wrench.Mx-z.weld.wrench.Mx,25*baseline.loads.Fy,'W_PLANE');near(q.weld.wrench.My-z.weld.wrench.My,-25*baseline.loads.Fx,'W_PLANE');assert.deepEqual(q.empiricalDesign.grip,z.empiricalDesign.grip);assert.deepEqual(calculate(JSON.parse(JSON.stringify(baseline))),q);
const bad=calculate({...baseline,welds:[...shapes[4],...shapes[4]]});assert.equal(bad.weld,null);assert.deepEqual(bad.empiricalDesign.grip,q.empiricalDesign.grip);
const p={plates:[{x:0,y:0,width:100,depth:10}],z:0,allow:200};const c=calculate({...baseline,empiricalPlate:p,empiricalStability:{local:[{plate:1,widthAxis:'x',clearWidth:101,E:210000,nu:.3,k:4}]}});assert.ok(c.empiricalDesign.stability.local[0].warning);assert.ok(c.empiricalDesign.plate);assert.deepEqual(c.empiricalDesign.grip,q.empiricalDesign.grip);
console.log(JSON.stringify({weldCases,weldChecks,bendCases,bendChecks,stabilityChecks,rankOneCases:8,criticalFalsifiers:6,generalFalsifiers:2}));
