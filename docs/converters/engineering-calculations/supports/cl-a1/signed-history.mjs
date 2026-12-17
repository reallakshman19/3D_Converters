// Signed absolute load targets, each reached from the last committed state.
export const wrenchKeys=['Fx','Fy','Fz','Mx','My','Mz'];
export function loadProgram(loads,s){
 const explicit=s.loadPath!=null&&s.loadPath!=='';
 const raw=explicit?s.loadPath:[{...loads,steps:s.steps}];
 if(!Array.isArray(raw)||!raw.length)throw Error('Signed path requires a nonempty array of absolute wrench targets.');
 const legs=raw.map((v,i)=>{
  if(!v||!wrenchKeys.every(k=>Number.isFinite(v[k]))||!Number.isInteger(v.steps)||v.steps<1)throw Error('Path leg '+(i+1)+': enter six finite signed loads and positive integer steps.');
  return {target:wrenchKeys.map(k=>v[k]),steps:v.steps};
 });
 const requested=legs.at(-1).target;
 return {explicit,legs,requested};
}
export const asWrench=v=>Object.fromEntries(wrenchKeys.map((k,i)=>[k,v[i]]));
export function* increments(legs){
 let from=Array(6).fill(0);yield {leg:0,step:0,factor:0,load:from.slice()};
 for(const [i,l] of legs.entries()){
  for(let step=1;step<=l.steps;step++){const factor=step/l.steps;yield {leg:i+1,step,factor,load:from.map((v,j)=>v+(l.target[j]-v)*factor)};}
  from=l.target;
 }
}
// Plastic displacement is signed; accumulated sliding distance and end-step
// dissipation are distinct, and exclude open/zero-friction reset motions.
export function historyReceipt(m,sol,previous,accumulated,work,tol){
 let active=0,sliding=0,open=0,frictionless=0;
 const patches=m.patches.map((p,i)=>{
  const t=sol.q.friction[i],N=sol.q.normal[i],cap=p.mu*N;
  const delta=t.history.map((v,j)=>v-previous[i][j]),length=Math.hypot(...delta);
  const closed=N>tol,frictional=closed&&cap>tol,slid=frictional&&p.kt*length>tol;
  if(closed)active++;else open++;
  if(closed&&!frictional)frictionless++;
  if(slid)sliding++;
  if(N>0&&cap>0&&length>0){accumulated[i]+=length;work[i]+=Math.max(0,t.q[0]*delta[0]+t.q[1]*delta[1]);}
  return {part:p.part,id:p.id,normal:N,cap,force:t.q.slice(),relative:[p.axial,p.tangent].map((c,j)=>c.reduce((sum,[k,v])=>sum+v*sol.u[k],0)-p.base[j]),plasticSlip:t.history.slice(),slidingDistance:accumulated[i],dissipation:work[i],state:!closed?'open':!frictional?'frictionless':slid?'sliding':'stick'};
 });
 const frictional=active-frictionless;
 return {active,open,frictionless,sliding,stick:frictional-sliding,classification:!frictional?'no-frictional-contact':sliding===0?'stick':sliding===frictional?'all-active-frictional-patches-sliding':'progressive-slip',slidingDistance:accumulated.reduce((a,b)=>a+b,0),dissipation:work.reduce((a,b)=>a+b,0),meanSlidingDistance:m.patches.reduce((a,p,i)=>a+p.area*accumulated[i],0)/m.patches.reduce((a,p)=>a+p.area,0),patches};
}
