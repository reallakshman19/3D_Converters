/* Portable accepted-state transport and local equilibrium recovery. */
/* COMMON-FEA:historyCodec:BEGIN */
function historyCodec(){
 const schema='accepted-stage-checkpoint-1',engine='PU-A1-RG-history-1';
 const clone=x=>JSON.parse(JSON.stringify(x));
 const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
 const identity=x=>JSON.stringify(stable(x));
 // Corruption detection, not authentication; actual equilibrium is rechecked by the application.
 const checksum=x=>{let h=2166136261;for(let i=0;i<x.length;i++)h=Math.imul(h^x.charCodeAt(i),16777619);return (h>>>0).toString(16).padStart(8,'0');};
 function create(caseIdentity,payload){const body=clone(payload);return {schema,engine,identity:identity(caseIdentity),payload:body,checksum:checksum(JSON.stringify(body))};}
 function read(caseIdentity,receipt){
  try{
   if(!receipt||receipt.schema!==schema||receipt.engine!==engine)return {ok:false,reason:'Checkpoint schema or solver version differs'};
   if(receipt.identity!==identity(caseIdentity))return {ok:false,reason:'Mechanical case or analysis settings changed'};
   if(checksum(JSON.stringify(receipt.payload))!==receipt.checksum)return {ok:false,reason:'Checkpoint payload integrity differs'};
   const p=clone(receipt.payload);
   if(!p||!Array.isArray(p.completed)||!p.completed.length||!Array.isArray(p.steps)||!p.steps.length||!p.state||!p.boundary||!Array.isArray(p.warnings)||!Number.isInteger(p.cutbacks)||p.cutbacks<0)return {ok:false,reason:'Checkpoint history is incomplete'};
   return {ok:true,payload:p};
  }catch(e){return {ok:false,reason:'Checkpoint cannot be decoded: '+String(e)};}
 }
 return {create,read,identity};
}
/* COMMON-FEA:historyCodec:END */
/* COMMON-FEA:memberEquilibriumAudit:BEGIN */
function memberEquilibriumAudit(nodes,residuals,loads,elements,referenceIndex){
 if(!nodes.length)return null;
 const free=residuals.filter((_,i)=>i!==referenceIndex);
 return {schema:'member-local-equilibrium-1',nodes:nodes.map(p=>p.slice()),referenceIndex,loads:loads.map(x=>({...x,force_N:x.force_N.slice()})),elements:elements.map(x=>({...x})),residuals:residuals.map(r=>r.slice()),maxFreeForce_N:Math.max(0,...free.flatMap(r=>[Math.abs(r[0]),Math.abs(r[1])])),maxFreeMoment_Nmm:Math.max(0,...free.map(r=>Math.abs(r[2]))),referenceAction_N_Nmm:residuals[referenceIndex]?.slice()??null,scope:'Local M1 free-node force/moment residual; centre action is the generalized kinematic reference reaction, not a separate physical support. Nut and guide transfer remains planar force-only.'};
}
/* COMMON-FEA:memberEquilibriumAudit:END */
if(typeof module!=='undefined'&&module.exports)module.exports={historyCodec,memberEquilibriumAudit};
