import {adaptiveErrorDetail} from './adaptive-estimator.mjs';
import {validateVector,buildVector,vectorEval} from './vector-friction.mjs';
import {meshContact,contactCG,dotv,norm} from './contact-continuum.mjs';
import {solveAugmentedInstallation,penaltyWorkerProgram,summarizeVector,factorRanges} from './penalty-study.mjs';
export function solveConstrainedVector(input,tol,forceTol,maxUpdates,stickTol,coneTol,relaxation,adaptive=null){if(adaptive!==null&&(!Number.isFinite(adaptive.relTol)||adaptive.relTol<=0||!Number.isFinite(adaptive.absForce)||adaptive.absForce<=0||!Number.isInteger(adaptive.maxDepth)||adaptive.maxDepth<0||adaptive.maxDepth>8||!Number.isInteger(adaptive.maxTrials)||adaptive.maxTrials<3||adaptive.maxTrials>10000||adaptive.strategy!==undefined&&adaptive.strategy!=='reuse-diagnose'))throw Error('Enter explicit positive adaptive relative/force tolerances, depth 0–8 and trial budget 3–10000');if(!Number.isFinite(relaxation)||relaxation<=0||relaxation>=2)throw Error('Explicit projected multiplier relaxation strictly between 0 and 2 required');if(![stickTol,coneTol].every(x=>Number.isFinite(x)&&x>0))throw Error('Explicit tangential gap and cone force tolerances required');const errors=validateVector(input);if(errors.length)throw Error(errors.join('; '));const c={...input,integration:'nodal'},base=solveAugmentedInstallation(c,tol,forceTol,maxUpdates);if(!base.converged||base.freeMotionWarning)return {schema:'CL-A1.FEA02F.v1',base,steps:[],converged:false,tol,forceTol,maxUpdates,warning:'Installation equilibrium unresolved'};const m=meshContact(c),{K,f,offset,pipe,axialPorts}=buildVector(c,m);let u=new Float64Array(f.length);u.set(base.u);
 const groups=[m.pairs,m.seams],orig=groups.map(list=>list.map(p=>p.g0));
 let lambda=[base.contact,base.seams].map(list=>list.map(p=>p.force));const points=m.pairs.map(p=>{const x=Math.cos(p.angle),y=Math.sin(p.angle),ops=[[[p.v[0][0],-y],[p.v[1][0],x],[p.v[2][0],y],[p.v[3][0],-x]],[[offset+(p.v[0][0]>>1),1],[offset+(p.v[2][0]>>1),-1]]];return {...p,ops,ref:ops.map(op=>dotv(op,u)),kt:c.kt*p.area};});let old=points.map(()=>[0,0]),committedRelative=points.map(()=>[0,0]),committedQ=points.map(()=>[0,0]),caps=Float64Array.from(base.contact,p=>c.mu*p.force),steps=[],dissipation=0;const ref=Math.max(1,norm(f),...base.bolts.map(p=>p.force),...base.contact.map(p=>p.force));
 function advance(rotation,axial){let trial=Float64Array.from(u),working=Float64Array.from(caps),accepted=false,ev,outer=0,innerCount=0,capResidual=Infinity,penetration=Infinity,activeGap=Infinity,multiplierChange=Infinity,physicalGaps=null,workingLambda=lambda.map(a=>a.slice()),candidateLambda=null,workingQ=committedQ.map(q=>q.slice()),tangentialResidual=Infinity,coneExcess=Infinity,stickResidual=Infinity,slipAlignment=Infinity;for(const i of m.fixed){const j=i>>1;if(i<offset&&j>=pipe.nodeFirst&&j<pipe.nodeFirst+pipe.nodeCount){const [x,y]=m.nodes[j];trial[i]=rotation*(i%2?x:-y);}}for(const i of axialPorts)trial[i]=axial;
  for(;outer<maxUpdates;outer++){
   for(let a=0;a<groups.length;a++)for(let i=0;i<groups[a].length;i++)groups[a][i].g0=orig[a][i]-workingLambda[a][i]/groups[a][i].k;
   const shifted=points.map((p,j)=>committedRelative[j].map((v,k)=>v-workingQ[j][k]/p.kt));let innerOK=false;for(let n=0;n<60;n++){innerCount++;ev=vectorEval(K,f,m,trial,points,shifted,working,true);if(norm(ev.free)/ref<1e-8){innerOK=true;break;}let du;try{du=contactCG(ev.rows,ev.free.map(x=>-x),m.fixed);}catch{break;}const slope=ev.free.reduce((s,x,i)=>s+x*du[i],0);let ok=false;for(let a=1;a>=2**-25;a/=2){const v=trial.map((x,i)=>x+a*du[i]),next=vectorEval(K,f,m,v,points,shifted,working,false);if(next.energy<=ev.energy+1e-4*a*slope+1e-12*Math.max(1,Math.abs(ev.energy))){trial=v;ok=true;break;}}if(!ok)break;}if(!innerOK)break;
   candidateLambda=[ev.contacts,ev.seams].map(list=>list.map(p=>p.force));
   physicalGaps=groups.map((list,a)=>list.map((p,i)=>orig[a][i]+dotv(p.v,trial)));
   penetration=Math.max(0,...physicalGaps.flat().map(g=>-g));
   activeGap=Math.max(0,...physicalGaps.flatMap((list,a)=>list.map((g,i)=>candidateLambda[a][i]>forceTol*ref?Math.abs(g):0)));
   multiplierChange=Math.max(0,...candidateLambda.flatMap((list,a)=>list.map((v,i)=>Math.abs(v-workingLambda[a][i]))))/ref;
   const updated=Float64Array.from(ev.contacts,p=>c.mu*p.force);
   capResidual=Math.max(...updated.map((x,j)=>Math.abs(x-working[j])))/Math.max(1,...updated);
   // Physical incremental relative motion, not the artificial penalty slip variable.
   const nextQ=ev.traction.map(p=>p.force);
   coneExcess=Math.max(0,...nextQ.map((q,j)=>Math.hypot(...q)-updated[j]));
   const defects=nextQ.map((q,j)=>{const d=ev.traction[j].relative.map((v,k)=>v-committedRelative[j][k]), cap=updated[j],r=Math.hypot(...q);if(cap<=coneTol)return {stick:0,align:0};if(r<cap-coneTol)return {stick:Math.hypot(...d),align:0};const n=q.map(v=>v/Math.max(r,Number.EPSILON)),proj=d.reduce((s,v,k)=>s+v*n[k],0);return {stick:0,align:Math.hypot(...d.map((v,k)=>v-Math.max(0,proj)*n[k]))};});
   stickResidual=Math.max(0,...defects.map(d=>d.stick));slipAlignment=Math.max(0,...defects.map(d=>d.align));tangentialResidual=Math.max(0,...nextQ.map((q,j)=>Math.hypot(...q.map((v,k)=>v-workingQ[j][k]))))/ref;
   if(capResidual<=c.capTolerance&&coneExcess<=coneTol&&penetration<=tol&&activeGap<=tol&&multiplierChange<=forceTol&&tangentialResidual<=forceTol&&stickResidual<=stickTol&&slipAlignment<=stickTol){accepted=true;break;}
   workingLambda=candidateLambda.map((list,a)=>list.map((v,i)=>Math.max(0,workingLambda[a][i]+relaxation*(v-workingLambda[a][i]))));working=updated;workingQ=nextQ.map((q,j)=>{const z=q.map((v,k)=>workingQ[j][k]+relaxation*(v-workingQ[j][k]));const r=Math.hypot(...z);return r>updated[j]?z.map(v=>v*updated[j]/r):z;});}
  if(!accepted){steps.push({rotation,axial,accepted:false,outer,innerCount,capResidual,penetration,activeGap,multiplierChange,tangentialResidual,coneExcess,stickResidual,slipAlignment,warning:'Unresolved increment; previous committed state retained.'});return false;}
  const traction=ev.traction.map((p,j)=>{const n=ev.contacts[j],ds=p.relative.map((v,k)=>v-committedRelative[j][k]),slip=old[j].map((v,k)=>v+ds[k]);return {angle:points[j].angle,side:points[j].side,area:points[j].area,normal:n.force,gap:physicalGaps[0][j],force:p.force,cap:c.mu*n.force,relative:p.relative,slip,slipIncrement:ds,dissipation:p.force.reduce((s,v,k)=>s+v*ds[k],0)};});let torque=0,interfaceMomentDefect=0,axialForce=0;for(const [j,p] of points.entries()){const q=traction[j].force;for(const [i,a] of p.ops[0]){const xy=m.nodes[i>>1],moment=-q[0]*a*(i%2?xy[0]:-xy[1]);interfaceMomentDefect+=moment;if((i>>1)>=pipe.nodeFirst)torque+=moment;}axialForce+=q[1];}let driveMoment=0;for(const i of m.fixed)if(i<offset&&(i>>1)>=pipe.nodeFirst){const [x,y]=m.nodes[i>>1];driveMoment+=ev.r[i]*(i%2?x:-y);}const axialDrive=axialPorts.reduce((s,i)=>s+ev.r[i],0),axialClampReaction=[...m.fixed].filter(i=>i>=offset&&!axialPorts.includes(i)).reduce((s,i)=>s+ev.r[i],0),increment=traction.reduce((s,p)=>s+p.dissipation,0);dissipation+=increment;
  steps.push({rotation,axial,accepted:true,outer:outer+1,innerCount,capResidual,penetration,activeGap,multiplierChange,tangentialResidual,coneExcess,stickResidual,slipAlignment,seams:candidateLambda[1].map((force,i)=>({force,gap:physicalGaps[1][i]})),bolts:ev.bolts,residual:norm(ev.free)/ref,normal:traction.reduce((s,p)=>s+p.normal,0),torque,driveMoment,interfaceMomentDefect,axialForce,axialDrive,axialClampReaction,sliding:traction.filter(p=>Math.hypot(...p.slipIncrement)>1e-10&&p.normal>0).length,dissipation:increment,cumulativeDissipation:dissipation,traction,u:Array.from(trial.slice(0,offset)),uz:Array.from(trial.slice(offset))});u=trial;old=traction.map(p=>p.slip);caps=working;lambda=candidateLambda;committedRelative=traction.map(p=>p.relative);committedQ=traction.map(p=>p.force);return true;
 }
 // Accepted-state snapshots share only immutable arrays; advance replaces them, never mutates them.
 const snapshot=()=>({u,old,caps,lambda,committedRelative,committedQ,dissipation,steps:steps.slice()});
 const restore=s=>{({u,old,caps,lambda,committedRelative,committedQ,dissipation}=s);steps=s.steps.slice();};
 let audit=null;
 if(!adaptive){for(const [rotation,axial] of c.path)if(!advance(rotation,axial))break;}
 else{
  const reuse=adaptive.strategy==='reuse-diagnose';
  audit={settings:{...adaptive},trials:0,rejectedBranches:0,refinements:0,limited:0,endpoints:[],decisions:[],maxAcceptedError:0,...(reuse?{reusedTrials:0}: {})};
  const compare=(a,b)=>{const err=(x,y,scale=adaptive.absForce)=>Math.abs(x-y)/(scale+adaptive.relTol*Math.max(Math.abs(x),Math.abs(y)));let e=Math.max(err(a.normal,b.normal),err(a.axialForce,b.axialForce),err(a.torque/c.pipeRo,b.torque/c.pipeRo));for(let j=0;j<a.traction.length;j++){const x=a.traction[j].force,y=b.traction[j].force;e=Math.max(e,Math.hypot(x[0]-y[0],x[1]-y[1])/(adaptive.absForce/a.traction.length+adaptive.relTol*Math.max(Math.hypot(...x),Math.hypot(...y))));}return e;};
  const trial=target=>{if(audit.trials>=adaptive.maxTrials)return false;audit.trials++;return advance(...target);};
  function segment(start,end,depth,leg,cachedFull=null){
   const baseState=snapshot(),mid=start.map((v,k)=>(v+end[k])/2);
   // Left child's full target is exactly parent's midpoint from the same base.
   // Never reuse the right child: its initial state may change during left refinement.
   let fullOK,fullState;
   if(reuse&&cachedFull){restore(cachedFull);fullOK=true;fullState=cachedFull;audit.reusedTrials++;}
   else{fullOK=trial(end);fullState=fullOK?snapshot():null;}
   const full=fullOK?steps.at(-1):null;restore(baseState);if(fullOK)audit.rejectedBranches++;
   const midOK=trial(mid),midState=reuse&&midOK?snapshot():null,halfOK=midOK&&trial(end),fine=halfOK?steps.at(-1):null;
   const detail=reuse&&full&&fine?adaptiveErrorDetail(full,fine,c.pipeRo,adaptive,coneTol):null;
   const err=detail?detail.error:full&&fine?compare(full,fine):null;
   const record=outcome=>audit.decisions.push({leg,depth,start,end,error:err,outcome,...(reuse?{detail}: {})});
   if(halfOK&&err!==null&&err<=1){audit.maxAcceptedError=Math.max(audit.maxAcceptedError,err);record('accepted two halves');return true;}
   if(depth<adaptive.maxDepth&&audit.trials+(midState?5:6)<=adaptive.maxTrials){restore(baseState);audit.rejectedBranches++;audit.refinements++;record('refined');if(segment(start,mid,depth+1,leg,midState)&&segment(mid,end,depth+1,leg))return true;restore(baseState);return false;}
   audit.limited++;record(halfOK?'fine estimate unresolved':fullOK?'full only; estimate unresolved':'unresolved increment');
   if(halfOK)return true;if(fullState){restore(fullState);return true;}restore(baseState);return false;
  }
  let start=[0,0];for(const [i,end] of c.path.entries()){if(!segment(start,end,0,i)){steps.push({rotation:end[0],axial:end[1],accepted:false,warning:'Adaptive trial budget or equilibrium unresolved; preceding original endpoint retained.'});break;}audit.endpoints.push(steps.length-1);start=end;}
  audit.errorControlled=audit.endpoints.length===c.path.length&&audit.limited===0;
 }
 return {schema:'CL-A1.FEA02F.v1',base,steps,converged:(audit?audit.endpoints.length===c.path.length:steps.length===c.path.length)&&steps.every(p=>p.accepted),...(audit?{adaptive:audit}:{}),tol,forceTol,maxUpdates,stickTol,coneTol,relaxation,limitation:'Projected over-relaxed augmented normal, split-stop and tangential constraint pilot; raw signed interface work is retained (not silently clipped); stick/sliding consistency and local Coulomb excess measured explicitly. Guided small-strain in-plane plus anti-plane shear cross-section; bore axial displacement prescribed, both clamp outer apices axially restrained; fixed nodal contact identity. No axial variation, full 3D effects or field capacity.'};}

// Each sensitivity row retains the full accepted/failed service history. No range from incomplete rows.
export function solveConstrainedStudy(c,pairs,tol,forceTol,maxUpdates,stickTol,coneTol,relaxation){
 if(!Array.isArray(pairs)||pairs.length!==5||pairs.some(p=>!Array.isArray(p)||p.length!==2||p.some(x=>!Number.isFinite(x)||x<=0)))throw Error('Five positive stiffness pairs required.');
 const [kn,kt]=pairs[2];if(pairs[0][1]!==kt||pairs[4][0]!==kn||pairs[1][0]!==kn||pairs[3][1]!==kt||!(pairs[0][0]<kn&&pairs[3][0]>kn&&pairs[1][1]<kt&&pairs[4][1]>kt))throw Error('Vary one factor at a time: low normal, low tangential, reference, high normal, high tangential.');
 const records=pairs.map(([kn,kt])=>{const x={...c,kn,kt};try{const result=solveConstrainedVector(x,tol,forceTol,maxUpdates,stickTol,coneTol,relaxation),summary=summarizeVector(result,x);return {kn,kt,...summary,result};}catch(e){return {kn,kt,converged:false,error:e.message};}});
 const full=records.every(r=>r.converged);return {schema:'CL-A1.FEA02F.study.v1',inputs:c,pairs,tol,forceTol,maxUpdates,stickTol,coneTol,relaxation,records,converged:full,sensitivity:full?factorRanges(records,c):null};
}
export function constrainedVectorWorkerProgram(){return penaltyWorkerProgram().split('self.onmessage=')[0]+'\n'+[adaptiveErrorDetail,solveConstrainedVector,solveConstrainedStudy].map(f=>f.toString()).join('\n')+'\nself.onmessage=e=>{try{const {kind,c,pairs,tol,forceTol,maxUpdates,stickTol,coneTol,relaxation,adaptive}=e.data;self.postMessage({result:kind===\'study\'?solveConstrainedStudy(c,pairs,tol,forceTol,maxUpdates,stickTol,coneTol,relaxation):solveConstrainedVector(c,tol,forceTol,maxUpdates,stickTol,coneTol,relaxation,adaptive??null)})}catch(err){self.postMessage({error:err.message})}};';}
