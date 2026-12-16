import assert from 'node:assert/strict';
import {solveLocalBand,buildRadialModel,solveScaledSPD} from '../converters/engineering-calculations/supports/cl-a1/local-contact.mjs';
import {solveCoupled} from '../converters/engineering-calculations/supports/cl-a1/coupled-contact.mjs';
const g={radius:100,width:50,bandThickness:8,bandE:200000,pipeThickness:10,pipeE:200000},bolt={k:100000,area:100,loss:0,eccentricity:16,delta:.15,force:10000},i={mode:'closure',gap:0,serviceGapChange:0},sec={width:50,thickness:10,E:200000},pair={upper:sec,lower:sec,toeLever:35,toeGap:0,toeStiffness:100000},s={segmentsPerHalf:6,splitAngleDeg:0,shoeAngleDeg:0,shoeHalfWidthDeg:0,foundationStiffness:100,forceTolerance:1e-5,maxIterations:120,serviceMode:'displacement',serviceY:0,serviceZ:0,earModel:'opposed',earPairs:[pair,pair]},target=b=>b.force;
const near=(a,b,t=.002)=>Number.isFinite(a)&&Math.abs(a-b)<=t;
const receipt=[];
function check(name,ok,data){assert.ok(ok,name+': '+JSON.stringify(data));receipt.push({name,data});}
// Independent fixed-root cantilever Green's function, two unequal ears, common toe.
function analytical(b,p,delta){
 const a=g.bandThickness/2+b.eccentricity,t=p.toeLever;
 const flex=(x,y)=>[p.upper,p.lower].reduce((v,z)=>v+Math.min(x,y)**2*(3*Math.max(x,y)-Math.min(x,y))/(6*z.E*(z.width*z.thickness**3/12)),0);
 const A=1/b.k+flex(a,a),C=flex(a,t),D=flex(t,t)+(p.toeStiffness?1/p.toeStiffness:Infinity);
 let F=Math.max(0,delta/A),Q=0;
 if(p.toeStiffness&&C*F>p.toeGap){F=Math.max(0,(delta-C*p.toeGap/D)/(A-C*C/D));Q=Math.max(0,(C*F-p.toeGap)/D)}
 return {F,Q,M:F*a-Q*t};
}
const run=(b=bolt,p=pair)=>solveLocalBand(g,[[b],[{...bolt,delta:0,force:0}]],i,{...s,earPairs:[p,pair]},target);
for(let n=0;n<20;n++){
 const b={...bolt,delta:.025+.013*n,k:65000+4000*n},p={...pair,toeGap:n%2?.25:0,lower:{...sec,thickness:8+n%5}},r=run(b,p),a=analytical(b,p,b.delta),v=r.installed?.bolts?.[0],t=r.installed?.earPairs?.[0];
 check('preload-'+n,r.status==='conditional'&&near(v?.force,a.F)&&near(t?.toeReaction,a.Q)&&t.ear.every(e=>near(Math.abs(e.rootMoment),Math.abs(a.M),.03)),{actual:v?.force,toe:t?.toeReaction,expected:a});
}
for(let n=0;n<12;n++){
 const b={...bolt,delta:.12+n*.004,loss:n%3===0?.3:.01+n*.003},p={...pair,toeGap:n%2?0:.12},r=run(b,p),a=analytical(b,p,b.delta-b.loss);
 check('settlement-'+n,r.status==='conditional'&&near(r.service?.bolts?.[0]?.force,a.F)&&near(r.service?.earPairs?.[0]?.toeReaction,a.Q)&&r.service.earPairs.every(x=>x.toeReaction>=0&&x.toeGap*x.toeReaction===0),{actual:r.service?.bolts?.[0]?.force,expected:a});
}
for(let n=0;n<6;n++){
 const b={...bolt,eccentricity:8+3*n},p={...pair,lower:{...sec,width:35+n*3}},r=run(b,p),a=analytical(b,p,b.delta);
 check('eccentric-'+n,r.status==='conditional'&&near(r.service?.bolts?.[0]?.force,a.F)&&near(r.service?.earPairs?.[0]?.toeReaction,a.Q),{actual:r.service?.bolts?.[0]?.force,expected:a});
}
// Scalar equilibrium oracle for two parallel bolts; first is locked, second target applied.
for(let n=0;n<12;n++){
 const b1={...bolt,k:80000+n*2000,force:2000+n*120},b2={...bolt,k:110000-n*1500,force:3500+n*80},p={...pair,toeGap:n%2?.1:0},order=n%2?'2,1,3':'1,2,3',bs=[b1,b2],first=n%2?1:0,second=1-first;
 const a=g.bandThickness/2+b1.eccentricity,t=p.toeLever,I=sec.width*sec.thickness**3/12,Caa=2*a**3/(3*sec.E*I),Cab=2*a*a*(3*t-a)/(6*sec.E*I),D=2*t**3/(3*sec.E*I)+1/p.toeStiffness;
 const deformation=F=>Caa*F-Cab*Math.max(0,(Cab*F-p.toeGap)/D),lock=bs[first].force/bs[first].k+deformation(bs[first].force);
 let lo=0,hi=bs[first].force+bs[second].force+10000;
 for(let q=0;q<80;q++){const mid=(lo+hi)/2,res=mid-bs[second].force-Math.max(0,bs[first].k*(lock-deformation(mid)));if(res>0)hi=mid;else lo=mid}
 const expected=[0,0];expected[second]=bs[second].force;expected[first]=(lo+hi)/2-bs[second].force;
 const r=solveLocalBand(g,[[b1,b2],[{...bolt,delta:0,force:0}]],{...i,mode:'force',tighteningOrder:order},{...s,earPairs:[p,pair]},target),v=r.service?.bolts;
 check('sequence-'+n,r.status==='conditional'&&r.installed.history?.length===3&&expected.every((x,j)=>near(v?.[j]?.force,x,.005)),{actual:v?.map(x=>x.force),expected});
}
const fullS={...s,shoeAngleDeg:270},both=solveLocalBand(g,[[bolt],[bolt]],i,fullS,target),open=solveLocalBand(g,[[bolt],[bolt]],i,{...fullS,earPairs:[{...pair,toeGap:10},{...pair,toeGap:10}]},target);
check('CF-pressure-feedback',both.status==='conditional'&&open.status==='conditional'&&Math.abs(both.normal-open.normal)>1&&both.service.earPairs.some(x=>x.toeReaction>0),{closed:both.normal,open:open.normal});
check('GF-equilibrium',both.status==='conditional'&&Math.hypot(...both.service.forceBalance)<.002&&both.service.contacts.every(c=>c.pressure>=0&&c.gap*c.pressure===0),{balance:both.service?.forceBalance});
check('GF-serialization',JSON.stringify(both)===JSON.stringify(solveLocalBand(g,[[bolt],[bolt]],i,JSON.parse(JSON.stringify(fullS)),target)),{});
const bands=[-250,250].map(stationX=>({geometry:g,splits:[[bolt],[bolt]],installation:i,contactModel:'local',local:{...fullS,stationX,tangentStiffness:30},mu:.3})),loads={Fx:1000,Fy:200,Fz:-500,Mx:10000,My:25000,Mz:10000},settings={referenceX:0,pipeG:77000,steps:4,maxNewton:80,maxOuter:50,forceTolerance:.0001,relaxation:.65},deps={radialModel:buildRadialModel,radialSolve:solveLocalBand,target,spd:solveScaledSPD};
const coupled=solveCoupled(bands,loads,settings,deps);
check('CF-coupled-service',coupled.status==='conditional'&&coupled.stations.every(x=>x.earPairs.length===2&&x.earPairs.every(p=>p.toeReaction>=0&&p.toeReaction*p.toeGap===0)&&x.contacts.every(c=>Math.hypot(...c.frictionForce)<=c.cap+.001))&&Object.values(coupled.residual).every((v,j)=>Math.abs(v)<(j<3?.002:.2)),{status:coupled.status,residual:coupled.residual});
check('GF-station-permutation',JSON.stringify(coupled.transferredWrench)===JSON.stringify(solveCoupled(bands.slice().reverse(),loads,settings,deps).transferredWrench),{});
console.log('B2 50 analytical comparisons and 5 integrated/general checks passed',JSON.stringify(receipt.filter(r=>!(/^(preload|sequence|settlement|eccentric)-/.test(r.name)))));
