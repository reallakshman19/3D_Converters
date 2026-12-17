import assert from 'node:assert/strict';
import {pipeRing,radialShape,tangentShape,ringResult} from '../converters/engineering-calculations/supports/cl-a1/pipe-ring.mjs';
import {sectionCut,rectangleTorsion} from '../converters/engineering-calculations/supports/cl-a1/shoe-cuts.mjs';
import {solveCoupled} from '../converters/engineering-calculations/supports/cl-a1/coupled-contact.mjs';
import {calculate} from '../converters/engineering-calculations/supports/cl-a1/mechanics.mjs';
import {g,z,settings,dep,bands,leg} from './cl-a1-b3-fixtures.mjs';
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),`${a} != ${b}`);
const receipts=[];
// Independent analytical ring references: uniform pressure and diametral harmonic loads.
// Integrate loads by midpoint quadrature, solve modal diagonal equilibrium independently.
for(const t of [2,5,10])for(const harmonic of [0,2,3,4]){
 const geom={...g,pipeThickness:t},s={pipeWallModel:'modal',shellWidth:50,shellModes:5,segmentsPerHalf:24},m=pipeRing(geom,s,0),R=g.radius,a=R-t,r=(R+a)/2,p=.001,b=s.shellWidth;
 const points=Array.from({length:720},(_,j)=>({theta:(j+.5)*2*Math.PI/720})),f=m.modes.map(()=>0);
 for(const point of points)for(const [id,v] of radialShape(m,point.theta))f[id]-=p*Math.cos(harmonic*point.theta)*R*b*2*Math.PI/720*v;
 const u=f.map(()=>0);for(const block of m.blocks){const [i,j]=block.ids;if(j===undefined){u[i]=f[i]/block.K[0][0];continue}const [[A,B],[,D]]=block.K,det=A*D-B*B;u[i]=(D*f[i]-B*f[j])/det;u[j]=(A*f[j]-B*f[i])/det;}
 const result=ringResult(m,u,points),expected=harmonic===0?-p*R/g.pipeE*((R*R+a*a)/(R*R-a*a)-g.pipeNu):-p*R*b*r**3/(g.pipeE*(b*t**3/12)*(harmonic*harmonic-1)**2)*(1+t*t/(12*r*r));
 const index=m.modes.find(q=>q.n===harmonic&&q.phase!=='sin'&&q.component==='radial').id;near(u[index],expected);assert.ok(u.every((v,j)=>j===index||(harmonic>0&&j===index+1)||Math.abs(v)<1e-9));
 if(harmonic===0){near(result.meanPressure,p);near(result.points[0].innerHoop,-2*p*R*R/(R*R-a*a))}else{const at=points[0].theta;const B=-(1+t*t/(12*r*r)*harmonic**2)/(harmonic*(1+t*t/(12*r*r)))*expected;near(u[index+1],B);near(result.points[0].bending,g.pipeE*t/2*(harmonic**2*expected+harmonic*B)*Math.cos(harmonic*at)/r**2);}
 receipts.push({type:'ring',t,harmonic,actual:u[index],expected});
}
// 24 section oracles: pure axial, bending X/Y, transverse X/Y, combined signed bending.
for(const [width,depth] of [[40,10],[10,40],[20,20],[65,15]])for(const mode of ['axial','Mx','My','Fx','Fy','combined']){
 const A=width*depth,Ix=width*depth**3/12,Iy=depth*width**3/12,c={width,depth,allow:200,samples:20,terms:80},l={...z};let expected;
 if(mode==='axial'){l.Fz=-1200;expected=1200/A}else if(mode==='Mx'){l.Mx=-24000;expected=24000*depth/2/Ix}else if(mode==='My'){l.My=16000;expected=16000*width/2/Iy}else if(mode==='Fx'||mode==='Fy'){l[mode]=-600;expected=Math.sqrt(3)*1.5*600/A}else{Object.assign(l,{Fz:-1200,Mx:24000,My:-16000});expected=1200/A+24000*depth/2/Ix+16000*width/2/Iy;}
 const r=sectionCut(l,c);near(r.peak.equivalent,expected);if(mode==='combined'){near(r.peak.normal,-expected);assert.ok(r.peak.y===-depth/2&&r.peak.x===-width/2,'B4_ORACLE_SIGNED_POINT');}receipts.push({type:'cut',width,depth,mode,actual:r.peak.equivalent,expected});
}
// Published classical square torsion coefficient, stress sign and orientation.
const sq=rectangleTorsion(20,20,100);near(sq.J/20**4,.140577,.00001);near(Math.abs(sq.shear(0,10,1000)[0])*20**3/1000,4.807,.001);
for(const [w,d] of [[40,10],[10,40]]){const tor=rectangleTorsion(w,d,100);let torque=0;const N=100;for(let i=0;i<N;i++)for(let j=0;j<N;j++){const x=w*((i+.5)/N-.5),y=d*((j+.5)/N-.5),[tx,ty]=tor.shear(x,y,1234);torque+=(x*ty-y*tx)*w*d/N**2}assert.ok(Math.abs(torque-1234)<1.234,'B4_ORACLE_TORSION_WRENCH');}
const modal=bs=>bs.map(b=>({...b,local:{...b.local,pipeWallModel:'modal',shellWidth:50,shellModes:3,forceTolerance:.001}}));
const bs=modal(bands(6)),loadPath=[leg({Fx:1000,Fz:-200,My:10000},2),leg({Fx:-500,Fz:100},2),leg({},2)],s={...settings,loadPath};
const r=solveCoupled(bs,z,s,dep),rigid=solveCoupled(bands(6),z,s,dep);assert.equal(r.status,'conditional',JSON.stringify(r.failed));assert.equal(rigid.status,'conditional');assert.ok(Math.abs(r.stations[0].installed.normal-rigid.stations[0].installed.normal)>1,'B4_ORACLE_FEEDBACK');assert.ok(r.stations.every(v=>v.pipeWall.mode2Ovality>0));
// Modal equilibrium including tangential virtual work at each accepted increment.
let maxResidual=0;
for(const row of r.path)for(const station of row.pipeWall){const k=bs.findIndex(b=>b.local.stationX===station.x),m=pipeRing(bs[k].geometry,bs[k].local,0),patches=row.patches.filter(p=>p.part===k);for(const q of station.result.coefficients){let f=q.generalizedReaction;for(const p of patches){const theta=p.id%7*Math.PI/6+Math.floor(p.id/7)*Math.PI;f+=p.normal*(radialShape(m,theta).find(x=>x[0]===m.modes.find(v=>v.n===q.n&&v.phase===q.phase&&v.component===q.component).id)?.[1]??0)+p.force[1]*(tangentShape(m,theta).find(x=>x[0]===m.modes.find(v=>v.n===q.n&&v.phase===q.phase&&v.component===q.component).id)?.[1]??0)}maxResidual=Math.max(maxResidual,Math.abs(f));}}
assert.ok(maxResidual<.025,'B4_ORACLE_MODAL_BALANCE '+maxResidual);
assert.deepEqual(r.path,solveCoupled(bs.slice().reverse(),z,s,dep).path);assert.deepEqual(r,solveCoupled(JSON.parse(JSON.stringify(bs)),z,s,dep));
const cut={name:'web',scope:'all',width:40,depth:10,x:0,y:0,z:-80,allow:200,samples:12,terms:40};
const c={bands:bs,loads:z,serviceModel:'coupled',coupled:s,offset:[0,0,0],section:{},welds:[],shoeCuts:[cut,{...cut,scope:'band1'}]},cr=calculate(c);assert.equal(cr.shoeCuts[0].requested.wrench.Fx,0);assert.ok(cr.shoeCuts[0].achievedEnvelope.peak.equivalent>0);assert.ok(cr.shoeCuts[1].achievedEnvelope&&!cr.shoeCuts[1].requested);const first=r.path[1].stationWrenches[0].wrench;const sum=r.path[1].stationWrenches.reduce((a,v)=>a+v.wrench.Fx,0);near(sum,r.path[1].transferredWrench.Fx);assert.ok(Number.isFinite(first.Fx));const peak=cr.shoeCuts[1].achievedEnvelope,step=r.path.find(v=>v.leg===peak.leg&&v.step===peak.step),actual=step.stationWrenches.find(v=>v.x===bs[0].local.stationX).wrench;assert.ok(Math.abs(peak.wrench.Fx-actual.Fx)<1e-8,'B4_ORACLE_STATION');
const missing=calculate({...c,shoeCuts:[{...cut,width:null}]});assert.ok(missing.shoeCuts[0].warning&&missing.coupled.status==='conditional');
console.log(JSON.stringify({ring:12,cuts:24,receipts,torsionJ:sq.J,rigidNormal:rigid.path[0].normal,modalNormal:r.path[0].normal,maxResidual,ovality:r.stations.map(s=>s.pipeWall.mode2Ovality),achievedCut:cr.shoeCuts[0].achievedEnvelope.peak.equivalent}));
