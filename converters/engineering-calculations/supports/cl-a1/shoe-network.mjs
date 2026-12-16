// Explicit 3D elastic shoe/connection submodel. No invented parallel sharing.
// Global load ports are fed by actual transferred station wrenches; member local
// z is along its length, local x is the supplied projected orientation vector.
import {solveScaledSPD} from './local-contact.mjs';
import {rectangleTorsion,cutBasis,evaluateCut} from './shoe-cuts.mjs';
const keys=['Fx','Fy','Fz','Mx','My','Mz'],finite=v=>typeof v==='number'&&Number.isFinite(v),positive=v=>finite(v)&&v>0;
const zero=n=>Array(n).fill(0),matrix=n=>Array.from({length:n},()=>zero(n)),dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],sub=(a,b)=>a.map((v,i)=>v-b[i]),norm=a=>Math.hypot(...a),unit=a=>a.map(v=>v/norm(a));
const xyz=o=>[o.x,o.y,o.z],asWrench=a=>Object.fromEntries(keys.map((k,i)=>[k,a[i]]));
function frame(m,a,b){
 const d=sub(xyz(b),xyz(a)),L=norm(d),{width,depth,E,G,allow,samples,terms}=m,ref=[m.axisX,m.axisY,m.axisZ];
 if(![L,width,depth,E,G,allow].every(positive)||!ref.every(finite)||norm(ref)===0||!Number.isInteger(samples)||samples<2||samples%2||samples>80||!Number.isInteger(terms)||terms<5||terms>150)throw Error('Member needs nonzero length, positive section/material/limit, orientation and explicit sample/series resolution.');
 const z=unit(d),x0=sub(ref,z.map(v=>dot(ref,z)*v));if(norm(x0)<1e-8*norm(ref))throw Error('Member section orientation is parallel to its length.');
 const x=unit(x0),y=cross(z,x),axes=[x,y,z],A=width*depth,Ix=width*depth**3/12,Iy=depth*width**3/12,J=rectangleTorsion(width,depth,terms).J,k=matrix(12);
 for(const [i,v] of [[2,E*A/L],[5,G*J/L]]){k[i][i]=k[i+6][i+6]=v;k[i][i+6]=k[i+6][i]=-v}
 const B=[[12,6*L,-12,6*L],[6*L,4*L*L,-6*L,2*L*L],[-12,-6*L,12,-6*L],[6*L,2*L*L,-6*L,4*L*L]];
 for(const [indices,I,sign] of [[[0,4,6,10],Iy,1],[[1,3,7,9],Ix,-1]])for(let i=0;i<4;i++)for(let j=0;j<4;j++)k[indices[i]][indices[j]]=E*I/L**3*B[i][j]*(i%2?sign:1)*(j%2?sign:1);
 const T=matrix(12);for(const off of [0,3,6,9])for(let i=0;i<3;i++)for(let j=0;j<3;j++)T[off+i][off+j]=axes[i][j];
 const global=T.map((_,i)=>T.map((_,j)=>T.reduce((v,row,a)=>v+row[i]*dot(k[a],T.map(r=>r[j])),0)));
 return {L,A,Ix,Iy,J,axes,k,T,global,member:m,basis:cutBasis(m)};
}
export function buildShoeNetwork(config){
 if(!config||!Array.isArray(config.nodes)||!Array.isArray(config.members)||!Array.isArray(config.ports)||config.nodes.length<2||!config.members.length)throw Error('Enter actual shoe nodes, connecting members and load ports.');
 const nodes=config.nodes,ids=new Map();nodes.forEach((n,i)=>{if(typeof n?.id!=='string'||!n.id.trim()||ids.has(n.id)||!xyz(n).every(finite)||!['free','fixed'].includes(n.restraint))throw Error('Each node needs a unique ID, actual coordinates and explicit free/fixed restraint.');ids.set(n.id,i)});
 const fixed=nodes.flatMap((n,i)=>n.restraint==='fixed'?Array.from({length:6},(_,j)=>6*i+j):[]),free=Array.from({length:6*nodes.length},(_,i)=>i).filter(i=>!fixed.includes(i)),K=matrix(6*nodes.length);
 if(!fixed.length)throw Error('Enter actual support restraints; free rigid-body motion is not a support reaction.');
 const members=config.members.map((m,i)=>{const a=ids.get(m?.from),b=ids.get(m?.to);if(a===undefined||b===undefined||a===b)throw Error('Member '+(i+1)+' has missing or coincident node IDs.');const f=frame(m,nodes[a],nodes[b]),dofs=[...Array.from({length:6},(_,j)=>6*a+j),...Array.from({length:6},(_,j)=>6*b+j)];for(let j=0;j<12;j++)for(let k=0;k<12;k++)K[dofs[j]][dofs[k]]+=f.global[j][k];return {...f,dofs,a,b,index:i}});
 const scopes=config.ports.map(p=>p?.scope).sort().join(',');if(scopes!=='all'&&scopes!=='band1,band2')throw Error('Use exactly one whole-assembly port, or one port for each of the two bands; no double-counted or missing port loads.');
 const ports=config.ports.map(p=>{const i=ids.get(p.node);if(i===undefined)throw Error('Load port node is not in the shoe network.');return {...p,i}});
 return {nodes,members,ports,K,fixed,free};
}
export function solveShoeNetwork(m,portLoads,offset,transfer){
 if(!Array.isArray(offset)||offset.length!==3||!offset.every(finite))throw Error('Enter the common load reference offset.');
 const f=zero(m.K.length),applied=zero(6),addAt=(target,w,r)=>{const v=transfer(w,r);keys.forEach((k,i)=>target[i]+=v[k])};
 for(const p of m.ports){const w=portLoads[p.scope];if(!w||!keys.every(k=>finite(w[k])))throw Error('Achieved port wrench unavailable; no assumed division of requested load.');const v=transfer(w,sub(offset,xyz(m.nodes[p.i])));keys.forEach((k,i)=>f[6*p.i+i]+=v[k]);addAt(applied,w,offset)}
 const u=m.free.length?solveScaledSPD(m.K,f,m.free):zero(m.K.length);if(!u)throw Error('Shoe connection network has an unrestrained mechanism or singular section.');
 const r=m.K.map((row,i)=>dot(row,u)-f[i]),reactions=zero(6),supports=m.nodes.flatMap((n,i)=>{if(n.restraint!=='fixed')return [];const w=asWrench(r.slice(6*i,6*i+6));addAt(reactions,w,xyz(n));return [{id:n.id,wrench:w}]});
 const members=m.members.map(a=>{const local=a.T.map(row=>dot(row,a.dofs.map(i=>u[i]))),force=a.k.map(row=>dot(row,local)),ends=[asWrench(force.slice(0,6).map(v=>-v)),asWrench(force.slice(6))],checks=ends.map(v=>evaluateCut(v,a.basis));return {index:a.index,from:m.nodes[a.a].id,to:m.nodes[a.b].id,length:a.L,axes:a.axes,endWrenches:ends,endChecks:checks,peak:Math.max(...checks.map(v=>v.peak.equivalent)),utilization:Math.max(...checks.map(v=>v.utilization))}});
 const scale=Math.max(1,...m.members.map(a=>a.L)),residual=Math.max(0,...m.free.map(i=>Math.abs(r[i])/(i%6>=3?scale:1)));
 return {applied:asWrench(applied),supports,reaction:asWrench(reactions),balance:asWrench(applied.map((v,i)=>v+reactions[i])),residual,nodes:m.nodes.map((n,i)=>({id:n.id,displacement:u.slice(6*i,6*i+6)})),members,warning:'Small-displacement 3D Euler–Bernoulli frame of explicitly entered rectangular members, rigid joints and fixed/free nodes. Actual weld flexibility, plate buckling, base anchor/contact, distributed clamp support deformation and stress concentrations are not resolved. This downstream shoe submodel does not feed flexibility back into clamp restraint.'};
}
export function recoverShoeNetwork(c,coupled,transfer,weldGroup){
 if(c.shoeNetwork==null)return null;
 const out={warnings:[]};try{const config=c.shoeNetwork,m=buildShoeNetwork(config),whole=m.ports.length===1,scopeLoads=row=>whole?{all:row.transferredWrench}:Object.fromEntries([0,1].map(j=>['band'+(j+1),row.stationWrenches?.find(v=>v.x===c.bands?.[j]?.local?.stationX)?.wrench]));
 const calc=loads=>{const r=solveShoeNetwork(m,loads,c.offset,transfer);r.welds=(config.welds??[]).map(w=>{try{const s=r.supports.find(a=>a.id===w.node);if(!s)throw Error('Weld check requires an actual fixed-node support reaction.');return {node:w.node,...weldGroup(asWrench(keys.map(k=>-s.wrench[k])),w.segments,w.allow)}}catch(e){return {node:w.node,warning:e.message}}});return r;};
 for(const row of coupled?.path??[]){try{const r=calc(scopeLoads(row));out.achieved=r;const receipt={leg:row.leg,step:row.step,peak:Math.max(...r.members.map(v=>v.peak)),members:r.members.map(v=>({index:v.index,peak:v.peak})),welds:r.welds.map(v=>({node:v.node,maximum:v.maximum,warning:v.warning}))};(out.path??=[]).push(receipt);if(!out.achievedEnvelope||receipt.peak>out.achievedEnvelope.peak)out.achievedEnvelope=receipt;}catch(e){out.warnings.push('Achieved network: '+e.message);break}}
 if(whole){const targets=coupled?.requestedLegs?.map(v=>v.wrench)??[coupled?.requestedWrench??(!coupled?c.loads:null)];for(const [i,w] of targets.entries())if(w){try{const r=calc({all:w});out.requested=r;const peak=Math.max(...r.members.map(v=>v.peak));if(!out.requestedEnvelope||peak>out.requestedEnvelope.peak)out.requestedEnvelope={leg:i+1,peak};}catch(e){out.warnings.push('Requested network: '+e.message);break}}}
 else if(!out.achieved)out.warnings.push('No achieved band wrenches available; requested station sharing not invented.');
 if(!out.achieved&&!out.requested&&!out.warnings.length)out.warnings.push('No available wrench for the shoe network.');
 }catch(e){out.warnings.push(e.message)}return out;
}
