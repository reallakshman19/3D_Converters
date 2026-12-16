// Bounded inverse displacement search. Every evaluation starts at original installation.
// Reaction attainment is not force-controlled stability or ultimate resistance.
export function solveInverseDemand(c,s,o,solveConstrainedVector){
 const vector=v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite),norm=v=>Math.hypot(...v),dot=(a,b)=>a[0]*b[0]+a[1]*b[1],sub=(a,b)=>a.map((v,i)=>v-b[i]);
 if(!o||!vector(o.target)||!vector(o.seed)||!vector(o.stiffness)||o.stiffness.some(k=>k<=0)||![o.relativeTolerance,o.absoluteToleranceN,o.maxMoveMM,o.trustMM,o.probeMM].every(x=>Number.isFinite(x)&&x>0)||![o.parts,o.maxTrials].every(Number.isInteger)||o.parts<1||o.parts>99||o.maxTrials<1||o.maxTrials>100||norm(o.seed)>o.maxMoveMM||!Number.isFinite(c.pipeRo)||c.pipeRo<=0)throw Error('Explicit target, seed, stiffness, positive tolerances, displacement bounds, probe and trial limits required.');
 const target=[o.target[0],o.target[1]/c.pipeRo],scale=Math.max(norm(target),o.absoluteToleranceN/o.relativeTolerance),limit=o.relativeTolerance*scale;
 const trials=[];let best=null,J=[[o.stiffness[0],0],[0,o.stiffness[1]]],trust=o.trustMM,probeAxis=0;
 const bound=d=>norm(d)>o.maxMoveMM?d.map(v=>v*o.maxMoveMM/norm(d)):d;
 const evaluate=d=>{const path=Array.from({length:o.parts+1},(_,i)=>[-d[1]*i/(o.parts*c.pipeRo),-d[0]*i/o.parts]);const result=solveConstrainedVector({...c,path},s.tol,s.forceTol,s.maxUpdates,s.stickTol,s.coneTol,s.relaxation);const e=result.steps.at(-1);const ok=result.converged&&e?.accepted&&result.steps.length===path.length;const reaction=ok?[e.axialForce,e.torque/c.pipeRo]:null;const errorN=reaction?norm(sub(target,reaction)):null;const row={d:d.slice(),path,reaction,errorN,relativeError:errorN===null?null:errorN/scale,converged:!!ok,result};trials.push(row);return row;};
 let next=o.seed.slice();while(trials.length<o.maxTrials){
  // Never accept a rejected trial as an initial contact state for the next solve.
  const trial=evaluate(next);const old=best;if(trial.converged&&(!best||trial.errorN<best.errorN)){best=trial;if(old){const dx=sub(best.d,old.d),dy=sub(best.reaction,old.reaction),den=dot(dx,dx);if(den>Number.EPSILON**2){const z=dy.map((v,i)=>v-dot(J[i],dx));J=J.map((row,i)=>row.map((v,j)=>v+z[i]*dx[j]/den));}}trust=Math.min(o.trustMM,trust*1.5);}else trust/=2;
  if(best&&best.errorN<=limit)break;
  if(!best){next=bound(next.map(v=>v/2));if(trials.some(t=>norm(sub(t.d,next))<1e-14))break;continue;}
  const res=sub(target,best.reaction),det=J[0][0]*J[1][1]-J[0][1]*J[1][0],jacScale=Math.max(...J.flat().map(Math.abs));let step=Math.abs(det)>1e-12*jacScale**2?[(res[0]*J[1][1]-res[1]*J[0][1])/det,(J[0][0]*res[1]-J[1][0]*res[0])/det]:res.map((v,i)=>v/o.stiffness[i]);
  if(!step.every(Number.isFinite))break;
  const n=norm(step);if(n>trust)step=step.map(v=>v*trust/n);next=bound(best.d.map((v,i)=>v+step[i]));
  if(trials.some(t=>norm(sub(t.d,next))<1e-12)){let found=false;for(let k=0;k<4;k++){const i=(probeAxis++)%4,d=best.d.slice();d[i%2]+=(i<2?1:-1)*Math.min(o.probeMM,trust);const p=bound(d);if(!trials.some(t=>norm(sub(t.d,p))<1e-12)){next=p;found=true;break;}}if(!found)break;}
 }
 return {schema:'CL-A1.inverse-demand.v1',target:o.target.slice(),settings:structuredClone(o),scaleN:scale,limitN:limit,trials,bestIndex:best?trials.indexOf(best):null,matched:!!best&&best.errorN<=limit,limitation:'Independent displacement-path evaluations; matched reactions do not establish force-controlled stability or physical resistance. Unmatched target is not a capacity failure.'};
}
