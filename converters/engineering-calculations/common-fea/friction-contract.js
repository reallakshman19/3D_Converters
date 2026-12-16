/* Common fixed-cap scalar/vector friction contract. Explicit N/mm and N; no defaults. */
/* COMMON-FEA:fixedCapFriction:BEGIN */
function fixedCapFriction(trialElastic,k,cap){
 // Positive generalized force opposes relative displacement in the assembled residual.
 // Inputs are elastic trial displacement (mm), stiffness (N/mm) and fixed cap (N).
 // This is not a coupled normal/tangential tangent.
 if(!Array.isArray(trialElastic)||![1,2].includes(trialElastic.length)||!trialElastic.every(Number.isFinite)||!Number.isFinite(k)||k<=0||!Number.isFinite(cap)||cap<0)return null;
 const n=trialElastic.length,d=Math.hypot(...trialElastic),limit=cap/k;
 if(!Number.isFinite(d)||!Number.isFinite(limit))return null;
 const zero=()=>Array.from({length:n},()=>0),matrix=f=>Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>f(i,j)));
 if(cap===0)return {force_N:zero(),plasticIncrement_mm:trialElastic.slice(),tangent_N_mm:matrix(()=>0),capDerivative:null,recoverable_Nmm:0,dissipation_Nmm:0,potential_Nmm:0,state:'zero-cap',boundary:'cap held fixed; opening versus zero friction requires normal-contact data'};
 const u=d===0?zero():trialElastic.map(v=>v/d),on=d===limit,slip=d>limit;
 const q=slip?u.map(v=>v*cap):trialElastic.map(v=>k*v);
 const plastic=slip?trialElastic.map((v,i)=>v-q[i]/k):zero();
 const recoverable=q.reduce((s,v)=>s+v*v,0)/(2*k),dissipation=q.reduce((s,v,i)=>s+v*plastic[i],0);
 const tangent=on?null:slip?matrix((i,j)=>cap/d*((i===j?1:0)-u[i]*u[j])):matrix((i,j)=>i===j?k:0);
 return {force_N:q,plasticIncrement_mm:plastic,tangent_N_mm:tangent,capDerivative:on?null:slip?u:zero(),recoverable_Nmm:recoverable,dissipation_Nmm:dissipation,potential_Nmm:recoverable+dissipation,state:on?'yield-boundary':slip?'slip':'stick',boundary:on?'No unique full Jacobian; one-sided directional response required':null};
}
/* COMMON-FEA:fixedCapFriction:END */
/* COMMON-FEA:auditFrictionHistory:BEGIN */
function auditFrictionHistory(steps,upperKt,lowerKt,weights,replayedInstallation){
 // Audit only actual accepted contacts; reconstruct prior traction by patch identity.
 // PU-A1 contact force is opposite to the positive generalized resistance convention.
 const f=Number.isFinite,seen=new Map(),stageCounts={},counts={stick:0,slip:0,'yield-boundary':0,'zero-cap':0,open:0,unassessed:0},limits={traction_N:0,dissipationIncrement_Nmm:0,negativeDissipation_Nmm:0},rows=[];
 let previousD=0,covered=0;
 for(const [i,s] of steps.entries()){
  let known=!(i===0&&replayedInstallation),sum=0,n=0;const next=new Map();
  const contacts=s.contacts??[],ids=new Set();
  if(!contacts.length)known=false;
  for(const p of contacts){
   if(ids.has(p.i)){known=false;counts.unassessed++;continue;}ids.add(p.i);
   if(f(p.tangent))next.set(p.i,p.tangent);
   const k=p.i==='lower'?lowerKt:upperKt*weights[p.i],prior=i===0?(replayedInstallation?null:0):seen.get(p.i);
   if(![k,p.normal,p.mu,p.ds,p.tangent,prior].every(f)||k<=0||p.normal<0||p.mu<0){known=false;counts.unassessed++;continue;}
   const a=fixedCapFriction([p.ds-prior/k],k,p.mu*p.normal);
   if(!a){known=false;counts.unassessed++;continue;}
   counts[a.state]++;if(p.normal===0)counts.open++;
   n++;limits.traction_N=Math.max(limits.traction_N,Math.abs(a.force_N[0]+p.tangent));sum+=a.dissipation_Nmm;
   limits.negativeDissipation_Nmm=Math.max(limits.negativeDissipation_Nmm,Math.max(0,-a.dissipation_Nmm));
  }
  if(known&&f(s.dissipation_Nmm)&&f(previousD)){const delta=s.dissipation_Nmm-previousD;limits.dissipationIncrement_Nmm=Math.max(limits.dissipationIncrement_Nmm,Math.abs(sum-delta));covered++;rows.push({index:i,stage:s.stage,patches:n,reconstructed_Nmm:sum,solverIncrement_Nmm:delta});}
  else rows.push({index:i,stage:s.stage,patches:n,reconstructed_Nmm:null,solverIncrement_Nmm:null,reason:'Previous accepted traction or complete contact observation unavailable'});
  stageCounts[s.stage]=(stageCounts[s.stage]??0)+n;previousD=s.dissipation_Nmm;seen.clear();for(const [key,v] of next)seen.set(key,v);
 }
 return {schema:'fixed-cap-friction-audit-1',coveredSteps:covered,totalSteps:steps.length,counts,limits,stageCounts,rows,scope:'Accepted end-step fixed-cap reconstruction. Potential = recoverable tangential energy + end-step plastic dissipation; not total assembly work, variable-normal-cap consistent tangent, or physical validation. Transferred installation may have unknown initial traction.'};
}
/* COMMON-FEA:auditFrictionHistory:END */
if(typeof module!=='undefined'&&module.exports)module.exports={fixedCapFriction,auditFrictionHistory};
