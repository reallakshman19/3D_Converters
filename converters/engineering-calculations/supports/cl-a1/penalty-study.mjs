import {solveVector,validateVector,vectorWorkerProgram} from './vector-friction.mjs';
import {meshContact,buildContact,evaluateContact,contactCG,dotv,norm} from './contact-continuum.mjs';
// Compare one factor at a time, preserving signed histories and physical input.
export function summarizeVector(r,c){
 const a=r.steps.filter(s=>s.accepted),peak=(v)=>Math.max(0,...v.map(Math.abs));
 return {converged:r.converged,accepted:a.length,requested:c.path.length,peakAxial:peak(a.map(s=>s.axialForce)),peakTorque:peak(a.map(s=>s.torque)),peakNormal:peak(a.map(s=>s.normal)),maxPenetration:Math.max(0,...a.flatMap(s=>s.traction.map(p=>-p.gap))),maxCapViolation:Math.max(0,...a.flatMap(s=>s.traction.map(p=>Math.max(0,Math.hypot(...p.force)-p.cap)/Math.max(1,p.cap)))),maxAxialResidual:Math.max(0,...a.map(s=>Math.max(Math.abs(s.axialDrive+s.axialForce),Math.abs(s.axialDrive+s.axialClampReaction))/Math.max(1,s.normal,Math.abs(s.axialDrive)))),maxTorqueResidual:Math.max(0,...a.map(s=>Math.abs(s.torque+s.driveMoment)/Math.max(1,s.normal*c.pipeRo,Math.abs(s.torque)))),minDissipation:Math.min(0,...a.flatMap(s=>s.traction.map(p=>p.dissipation))),history:a.map(s=>({rotation:s.rotation,axial:s.axial,force:s.axialForce,torque:s.torque,normal:s.normal,dissipation:s.cumulativeDissipation}))};
}
export function solvePenaltyStudy(c,pairs){
 const errors=validateVector(c);if(errors.length)throw Error(errors.join('; '));
 if(!Array.isArray(pairs)||pairs.length!==5||pairs.some(p=>!Array.isArray(p)||p.length!==2||p.some(x=>!Number.isFinite(x)||x<=0))||new Set(pairs.map(p=>p.join(','))).size!==5)throw Error('Enter five distinct positive [normal, tangential] stiffness pairs.');
 const [kn,kt]=pairs[2];if(pairs[0][1]!==kt||pairs[4][0]!==kn||pairs[1][0]!==kn||pairs[3][1]!==kt||!(pairs[0][0]<kn&&pairs[3][0]>kn&&pairs[1][1]<kt&&pairs[4][1]>kt))throw Error('Use order: low normal, low tangential, reference, high normal, high tangential; vary one factor only.');
 const records=pairs.map(([kn,kt])=>{const x={...c,kn,kt};try{return {kn,kt,...summarizeVector(solveVector(x),x)}}catch(e){return {kn,kt,converged:false,error:e.message}}});
 return {schema:'CL-A1.FEA02D.sensitivity.v1',inputs:c,pairs,records,sensitivity:factorRanges(records,c)};
}
export function factorRanges(records,c){
 const sensitivity={};for(const [name,lo,hi] of [['normal',0,3],['tangential',1,4]]){sensitivity[name]={};for(const k of ['peakAxial','peakTorque','peakNormal','maxPenetration']){const a=records[lo][k],b=records[hi][k],ref=records[2][k],scale=k==='peakTorque'?records[2].peakNormal*c.pipeRo:k==='maxPenetration'?c.pipeRo:records[2].peakNormal;const valid=[a,b,ref,scale].every(Number.isFinite),absolute=valid?Math.abs(b-a):null; // 1e-8 matches equilibrium residual scale, not a capacity criterion.
 sensitivity[name][k]=valid&&Math.abs(ref)>1e-8*Math.abs(scale)?100*absolute/Math.abs(ref):null;sensitivity[name][k+'Absolute']=absolute;}}
 return sensitivity;
}

// Augmented Lagrangian pilot for NORMAL INSTALLATION only. Reference nodal
// operators and projected split stops; multiplier updates outside elastic Newton.
// The shifted gap is only an evaluation device, never reported as physical gap.
export function solveAugmentedInstallation(input,tol,forceTol,maxUpdates){
 const c={...input,integration:'nodal'},errors=validateVector(c);if(errors.length)throw Error(errors.join('; '));
 if(!(Number.isFinite(tol)&&tol>0&&Number.isFinite(forceTol)&&forceTol>0&&forceTol<1&&Number.isInteger(maxUpdates)&&maxUpdates>0&&maxUpdates<=200))throw Error('Explicit positive gap tolerance, relative force tolerance <1 and 1–200 multiplier updates required.');
 const m=meshContact(c),{K,f}=buildContact(c,m),groups=[m.pairs,m.seams],orig=groups.map(list=>list.map(p=>p.g0));
 let u=new Float64Array(f.length),lambda=groups.map(list=>list.map(()=>0)),ev,converged=false,updates=[],ref=Math.max(1,norm(f),Math.abs(c.closeLeft*c.kLeft),Math.abs(c.closeRight*c.kRight));
 for(let j=0;j<maxUpdates;j++){
  for(let a=0;a<groups.length;a++)for(let i=0;i<groups[a].length;i++)groups[a][i].g0=orig[a][i]-lambda[a][i]/groups[a][i].k;
  let inner=false;for(let n=0;n<80;n++){ev=evaluateContact(K,f,m,u,true);if(norm(ev.free)/ref<1e-8){inner=true;break;}let du;try{du=contactCG(ev.rows,ev.free.map(x=>-x),m.fixed)}catch{break;}const slope=ev.free.reduce((s,x,i)=>s+x*du[i],0);let accepted=false;for(let a=1;a>=2**-28;a/=2){const v=u.map((x,i)=>x+a*du[i]),t=evaluateContact(K,f,m,v,false);if(t.energy<=ev.energy+1e-4*a*slope+1e-12*Math.max(1,Math.abs(ev.energy))){u=v;accepted=true;break;}}if(!accepted)break;}
  ev=evaluateContact(K,f,m,u,false);inner=inner||norm(ev.free)/ref<1e-8;
  const next=[ev.contacts,ev.seams].map(list=>list.map(p=>p.force));const gaps=groups.map((list,a)=>list.map((p,i)=>orig[a][i]+dotv(p.v,u)));
  const penetration=Math.max(0,...gaps.flat().map(g=>-g)),activeGap=Math.max(0,...gaps.flatMap((list,a)=>list.map((g,i)=>next[a][i]>forceTol*ref?Math.abs(g):0))),change=Math.max(0,...next.flatMap((list,a)=>list.map((v,i)=>Math.abs(v-lambda[a][i]))))/ref;
  updates.push({update:j+1,inner,penetration,activeGap,relativeMultiplierChange:change,residual:norm(ev.free)/ref,normal:next[0].reduce((a,b)=>a+b,0),bolt:ev.bolts.reduce((s,p)=>s+p.force,0)});lambda=next;
  if(!inner)break;if(penetration<=tol&&activeGap<=tol&&change<=forceTol){converged=true;break;}
 }
 const contact=groups[0].map((p,i)=>({angle:p.angle,side:p.side,area:p.area,gap:orig[0][i]+dotv(p.v,u),force:lambda[0][i],pressure:lambda[0][i]/p.area}));
 const seams=groups[1].map((p,i)=>({name:p.name,gap:orig[1][i]+dotv(p.v,u),force:lambda[1][i]}));
 const freeMotionWarning=!ev.bolts.some(p=>p.force>0)&&!seams.some(p=>p.force>0)&&!contact.some(p=>p.side===0&&p.force>0);
 return {schema:'CL-A1.FEA02D.augmented-install.v1',converged:converged&&!freeMotionWarning,freeMotionWarning,inputs:c,tol,forceTol,maxUpdates,updates,contact,seams,bolts:ev.bolts,normal:contact.reduce((s,p)=>s+p.force,0),bolt:ev.bolts.reduce((s,p)=>s+p.force,0),u:Array.from(u),limitation:'Installation-only nodal augmented normal contact pilot. No friction continuation, tangential constraint enforcement, updated normals or field capacity.'};
}
export function penaltyWorkerProgram(){return vectorWorkerProgram().split('self.onmessage=')[0]+'\n'+[summarizeVector,solvePenaltyStudy,factorRanges,solveAugmentedInstallation].map(f=>f.toString()).join('\n')+'\nself.onmessage=e=>{try{const {kind,c,pairs,tol,forceTol,maxUpdates}=e.data;self.postMessage({result:kind===\'study\'?solvePenaltyStudy(c,pairs):solveAugmentedInstallation(c,tol,forceTol,maxUpdates)})}catch(err){self.postMessage({error:err.message})}};';}
