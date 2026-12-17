import assert from 'node:assert/strict';
import {wallHarmonic} from '../converters/engineering-calculations/supports/cl-a1/continuous-wall.mjs';
import {buildShoeNetwork,solveShoeNetwork} from '../converters/engineering-calculations/supports/cl-a1/shoe-network.mjs';
import {solveCoupled,buildAssembly} from '../converters/engineering-calculations/supports/cl-a1/coupled-contact.mjs';
import {calculate,transfer} from '../converters/engineering-calculations/supports/cl-a1/mechanics.mjs';
import {bands,z,settings,dep,leg,g,keys} from './cl-a1-b3-fixtures.mjs';
const near=(a,b,tol=1e-7,label='comparison')=>assert.ok(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),`${label}: ${a} != ${b}`);
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0),vec=(w)=>keys.map(k=>w[k]),wr=a=>Object.fromEntries(keys.map((k,i)=>[k,a[i]])),add=(a,b)=>a.map((v,i)=>v+b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const axial=[];
// Independent closed-form energy identities: reciprocity, uniform mean
// contraction under distributed equilibrium, axial interaction across stations.
for(const n of [0,2,3,4]){const nodes=Array.from({length:17},(_,i)=>-200+i*25),grid={nodes,stations:[4,12],ends:['free','free']},model=wallHarmonic(g,grid,n),N=n?6:2;
 for(let i=0;i<N;i++)for(let j=0;j<N;j++)near(model.K[i][j],model.K[j][i]);
 const f=Array(N).fill(0);f[0]=1000;const u=dep.spd(model.K,f,f.map((_,i)=>i));assert.ok(u&&u.every(Number.isFinite),'B4C_ORACLE_WALL_STIFFNESS');
 assert.ok(Math.abs(u[n?3:1])>1e-12,'B4C_ORACLE_AXIAL_TRANSFER');
 const q=model.recover(u);for(let i=0;i<N;i++)near(q[model.keep[i]],u[i]);
 axial.push({n,first:u[0],remote:u[n?3:1]});}
const baseMember={width:40,depth:10,E:200000,G:77000,allow:250,samples:12,terms:60,axisX:1,axisY:0,axisZ:0};
// 24 independent cantilever load/deformation comparisons, in different orientations.
const structural=[];
for(const [L,w,d,axes] of [[200,40,10,[[1,0,0],[0,1,0],[0,0,1]]],[150,10,40,[[0,1,0],[0,0,1],[1,0,0]]],[300,20,20,[[0,0,1],[1,0,0],[0,1,0]]],[180,65,15,[[.8,-.6,0],[0,0,-1],[.6,.8,0]]]]){
 const [x,y,a]=axes,origin=[12,-7,21],tip=add(origin,a.map(v=>v*L)),toGlobal=v=>Array.from({length:3},(_,i)=>axes.reduce((s,row,j)=>s+row[i]*v[j],0));
 const cfg={nodes:[{id:'A',x:origin[0],y:origin[1],z:origin[2],restraint:'fixed'},{id:'B',x:tip[0],y:tip[1],z:tip[2],restraint:'free'}],members:[{...baseMember,from:'A',to:'B',width:w,depth:d,axisX:x[0],axisY:x[1],axisZ:x[2]}],ports:[{scope:'all',node:'B'}]},m=buildShoeNetwork(cfg),A=w*d,Ix=w*d**3/12,Iy=d*w**3/12,aa=Math.max(w,d)/2,bb=Math.min(w,d)/2;
 let S=0;for(let i=1;i<2000;i+=2)S+=Math.tanh(i*Math.PI*aa/(2*bb))/i**5;const J=16*aa*bb**3/3*(1-192*bb/(Math.PI**5*aa)*S);
 for(let k=0;k<6;k++){const q=Array(6).fill(0);q[k]=k%2?-600:1200;const [Fx,Fy,Fz,Mx,My,Mz]=q,{E,G}=baseMember,expected=[Fx*L**3/(3*E*Iy)+My*L**2/(2*E*Iy),Fy*L**3/(3*E*Ix)-Mx*L**2/(2*E*Ix),Fz*L/(E*A),-Fy*L**2/(2*E*Ix)+Mx*L/(E*Ix),Fx*L**2/(2*E*Iy)+My*L/(E*Iy),Mz*L/(G*J)];
 const global=wr([...toGlobal(q.slice(0,3)),...toGlobal(q.slice(3))]),r=solveShoeNetwork(m,{all:global},tip,transfer),u=r.nodes[1].displacement,actual=[...axes.map(v=>dot(v,u.slice(0,3))),...axes.map(v=>dot(v,u.slice(3)))];
 actual.forEach((v,i)=>near(v,expected[i],2e-7,'B4C_ORACLE_CANTILEVER'));
 const root=vec(transfer(wr(q),[0,0,L]));vec(r.members[0].endWrenches[0]).forEach((v,i)=>near(v,root[i],2e-7,'B4C_ORACLE_MEMBER_END'));vec(r.members[0].endWrenches[1]).forEach((v,i)=>near(v,q[i],2e-7));Object.values(r.balance).forEach(v=>near(v,0,2e-6,'B4C_ORACLE_WRENCH'));
 structural.push({L,width:w,depth:d,load:keys[k],maxDisplacementError:Math.max(...actual.map((v,i)=>Math.abs(v-expected[i])))});}
}
// Symmetric two-column frame with three cap nodes; sharing comes from stiffness.
const node=(id,x,y,z,restraint)=>({id,x,y,z,restraint}),member=(from,to,axisX=1,axisY=0,axisZ=0,other={})=>({...baseMember,from,to,axisX,axisY,axisZ,...other});
const shoe={nodes:[node('L',-50,0,0,'fixed'),node('R',50,0,0,'fixed'),node('LT',-50,0,150,'free'),node('RT',50,0,150,'free'),node('C',0,0,150,'free')],members:[member('L','LT'),member('R','RT'),member('LT','C',0,1,0),member('C','RT',0,1,0)],ports:[{scope:'all',node:'C'}]};
const r=solveShoeNetwork(buildShoeNetwork(shoe),{all:{...z,Fz:-2000}},[0,0,150],transfer);near(r.supports[0].wrench.Fz,1000);near(r.supports[1].wrench.Fz,1000);near(r.nodes[2].displacement[2],r.nodes[3].displacement[2]);assert.ok(r.members.every(v=>Number.isFinite(v.peak)));
const asym=structuredClone(shoe);asym.members[0].width*=2;const ra=solveShoeNetwork(buildShoeNetwork(asym),{all:{...z,Fz:-2000}},[0,0,150],transfer);assert.ok(Math.abs(ra.supports[0].wrench.Fz-ra.supports[1].wrench.Fz)>10,'B4C_ORACLE_STIFFNESS_SHARING');
assert.throws(()=>buildShoeNetwork({...shoe,ports:[{scope:'all',node:'C'},{scope:'band1',node:'LT'}]}),/double-counted/);
const tipLoad={...z,Fx:750,Fy:250,Fz:-1200},tipOffset=[18,-12,160],ecc=solveShoeNetwork(buildShoeNetwork(shoe),{all:tipLoad},tipOffset,transfer);vec(ecc.applied).forEach((v,i)=>near(v,vec(transfer(tipLoad,tipOffset))[i],1e-7,'B4C_ORACLE_PORT_OFFSET'));for(const v of Object.values(ecc.balance))near(v,0,1e-6,'B4C_ORACLE_PORT_OFFSET');
const noSupport=structuredClone(shoe);noSupport.nodes.forEach(n=>n.restraint='free');assert.throws(()=>buildShoeNetwork(noSupport),/restraint/);
// Continuous service with real assembled axial warping, equilibrated installation
// and signed load reversal. Reordering stations must not alter physical history.
const bs=bands(6).map(b=>({...b,local:{...b.local,pipeWallModel:'modal',shellWidth:50,shellModes:3,forceTolerance:.001}}));
const s={...settings,wallContinuity:'continuous',leftExtension:100,rightExtension:100,shellElements:8,shellLeftEnd:'free',shellRightEnd:'free',loadPath:[leg({Fx:1000,Fz:-200,My:10000},2),leg({Fx:-500,Fz:100},2),leg({},2)]};
const c=solveCoupled(bs,z,s,dep),strip=solveCoupled(bs,z,{...s,wallContinuity:'strips'},dep);assert.equal(c.status,'conditional',JSON.stringify(c.failed));assert.equal(c.path.length,7);assert.ok(c.stations.every(v=>v.installed.continuous),'B4C_ORACLE_REINSTALL');assert.ok(Math.abs(c.stations[0].installed.normal-strip.stations[0].installed.normal)>1,'B4C_ORACLE_CONTACT_FEEDBACK');
const assembly=buildAssembly(bs,s,dep.radialModel,dep.radialSolve,dep.target);assert.ok(assembly.patches.every(p=>p.axial.length>3),'B4C_ORACLE_WARPING_PROJECTION');
let maxWallResidual=0;for(const row of c.path)for(const station of row.pipeWall){const k=bs.findIndex(b=>b.local.stationX===station.x);for(const q of station.result.coefficients){let f=q.generalizedReaction;for(const p of row.patches.filter(v=>v.part===k)){const angle=p.id%7*Math.PI/6+Math.floor(p.id/7)*Math.PI,a=q.n===0?1:Math[q.phase](q.n*angle),t=q.phase==='cos'?Math.sin(q.n*angle):-Math.cos(q.n*angle);f+=q.component==='radial'?a*p.normal:q.component==='tangent'?t*p.force[1]:a*p.force[0];}maxWallResidual=Math.max(maxWallResidual,Math.abs(f));}}
assert.ok(maxWallResidual<.05,'B4C_ORACLE_WALL_BALANCE '+maxWallResidual);for(const v of Object.values(c.residual))near(v,0,.05);
assert.deepEqual(c.path,solveCoupled(bs.slice().reverse(),z,s,dep).path);assert.deepEqual(c,solveCoupled(JSON.parse(JSON.stringify(bs)),z,s,dep));
const alternative=solveCoupled(bs.map(b=>({...b,local:{...b.local,shellWidth:80}})),z,s,dep);assert.equal(alternative.status,'conditional');near(alternative.stations[0].installed.normal,c.stations[0].installed.normal,1e-6,'B4C_ORACLE_NO_DOUBLE_STIFFNESS');for(let j=0;j<c.path.length;j++)for(let k=0;k<c.path[j].patches.length;k++)for(let q=0;q<2;q++)near(alternative.path[j].patches[k].force[q],c.path[j].patches[k].force[q],2e-4,'B4C_ORACLE_INSTALL_REFERENCE');
const perBand={...shoe,ports:[{scope:'band1',node:'LT'},{scope:'band2',node:'RT'}],welds:[{node:'L',allow:180,segments:[{x1:-20,y1:-10,x2:20,y2:-10,throat:4},{x1:20,y1:-10,x2:20,y2:10,throat:4},{x1:20,y1:10,x2:-20,y2:10,throat:4},{x1:-20,y1:10,x2:-20,y2:-10,throat:4}]}]};
const input={bands:bs,loads:z,offset:[0,0,150],serviceModel:'coupled',coupled:s,section:{},welds:[],shoeNetwork:perBand},out=calculate(input);assert.ok(out.shoeNetwork.achieved&&!out.shoeNetwork.requested&&out.shoeNetwork.achievedEnvelope.peak>0);assert.ok(out.shoeNetwork.achieved.welds[0].maximum>=0);for(const a of Object.values(out.shoeNetwork.achieved.balance))near(a,0,.01);assert.equal(out.shoeNetwork.path.length,c.path.length);vec(out.shoeNetwork.achieved.applied).forEach((v,i)=>near(v,vec(transfer(c.path.at(-1).transferredWrench,input.offset))[i],.005,'B4C_ORACLE_PORT_ALLOCATION'));const loaded=calculate({...input,coupled:{...s,loadPath:[leg({Fx:1000,Fz:-200,My:10000},2)]}});vec(loaded.shoeNetwork.achieved.applied).forEach((v,i)=>near(v,vec(transfer(loaded.coupled.transferredWrench,input.offset))[i],.005,'B4C_ORACLE_PORT_ALLOCATION'));
const bad=calculate({...input,shoeNetwork:{...perBand,members:[]}});assert.ok(bad.shoeNetwork.warnings.length&&bad.coupled.status==='conditional','B4C_ORACLE_NONBLOCKING');
console.log(JSON.stringify({axial,structuralCount:structural.length,structural,maxWallResidual,stripInstalled:strip.stations[0].installed.normal,continuousInstalled:c.stations[0].installed.normal,continuousFinal:c.stations[0].normal,ovality:c.stations[0].pipeWall.mode2Ovality,referenceWidthDifference:alternative.stations[0].installed.normal-c.stations[0].installed.normal,parallelReactions:r.supports.map(v=>v.wrench.Fz),unequalReactions:ra.supports.map(v=>v.wrench.Fz),achievedNetworkPeak:out.shoeNetwork.achievedEnvelope.peak}));
