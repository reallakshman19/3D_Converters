// Incremental radial installation. Untightened bolts are inactive. Previously
// installed connector settings remain locked rather than holding target force.
const finite=x=>typeof x==='number'&&Number.isFinite(x);
export function installSequence(model,base,installation,solve,summary,target){
 const n=model.bolts.length,settings=model.settings,mode=installation.mode;
 const order=String(installation.tighteningOrder??'').split(',').map(x=>x.trim());
 if(order.some(x=>!/^[1-9]\d*$/.test(x))||order.length!==n||new Set(order).size!==n||order.some(x=>Number(x)>n))throw Error('Enter tightening order as a comma-separated permutation of individual bolt numbers (split 1 then split 2).');
 const zero=Array(model.nd).fill(0),fixed=[...model.fixed,...model.pipe],locked=Array(n).fill(null),history=[];
 const springs=values=>[...base,...model.bolts.flatMap((b,j)=>values[j]===null?[]:[{...b,kind:'bolt',offset:values[j]}])];
 const solveAt=(values,u)=>solve(model,springs(values),zero,fixed,u);
 let accepted=solveAt(locked,zero);
 const failure=(step,reason)=>({failed:true,reason,step,history,locked:locked.slice(),last:accepted});
 if(!accepted.converged)return failure(0,accepted.reason);
 for(const [step,number] of order.entries()){
  const j=Number(number)-1,b=model.bolts[j];let value,sol,requested;
  if(mode==='closure'){
   requested=b.delta;if(!finite(requested)||requested<0)throw Error('Each bolt requires nonnegative imposed shortening.');
   value=requested;const trial=locked.slice();trial[j]=value;sol=solveAt(trial,accepted.u);
  }else if(mode==='force'||mode==='torque'){
   requested=target({...b,mode});
   const f=zero.slice();for(const [id,v] of b.c)f[id]-=v*requested;
   const forceState=solve(model,springs(locked),f,fixed,accepted.u);
   if(!forceState.converged)return failure(step+1,'Target force not equilibrated: '+forceState.reason);
   const extension=b.c.reduce((v,[id,c])=>v+c*forceState.u[id],0);
   value=requested/b.k-extension;const trial=locked.slice();trial[j]=value;sol=solveAt(trial,forceState.u);
  }else throw Error('Unknown installation mode.');
  if(!sol?.converged)return failure(step+1,sol?.reason??'No equilibrium');
  const trial=locked.slice();trial[j]=value;
  const receipt=summary(model,sol,springs(trial),[0,0]);
  const applied=receipt.bolts.find(v=>v.group===b.group&&v.index===b.index);
  if(mode!=='closure'&&Math.abs(applied.force-requested)>settings.forceTolerance*2)return failure(step+1,'Locking failed to reproduce target force.');
  locked[j]=value;accepted=sol;
  history.push({step:step+1,bolt:j+1,mode,requested,lockedShortening:value,forces:receipt.bolts.map(v=>({group:v.group,index:v.index,force:v.force})),normal:receipt.normal,toes:receipt.earPairs,residual:sol.residual});
 }
 return {failed:false,locked,history,solution:accepted};
}
