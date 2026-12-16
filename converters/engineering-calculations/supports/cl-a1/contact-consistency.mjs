// Natural residual of the incremental Coulomb contact law; no clipping of work.
// k is the numerical augmentation stiffness (N/mm), not measured compliance.
export function auditContactProjection(result,kt){
 if(!Number.isFinite(kt)||kt<=0)throw Error('Explicit positive augmentation stiffness required');
 const {stickTol,coneTol}=result;if(![stickTol,coneTol].every(v=>Number.isFinite(v)&&v>0))throw Error('Explicit receipt tolerances required');
 const classes=Object.fromEntries(['interior','transition','slide','lowCap'].map(k=>[k,{points:0,negative:0,negativeWork:0,positiveWork:0,worstWork:0,maxResidualMM:0}]));let maxResidualMM=0,worst=null,negative=0,points=0,raw=0;
 for(const [step,s] of result.steps.entries()){if(!s.accepted)continue;for(const [point,p] of s.traction.entries()){
  const q=p.force,d=p.slipIncrement,cap=p.cap,k=kt*p.area;if(![...q,...d,cap,k].every(Number.isFinite)||cap<0||k<=0)throw Error('Invalid contact point');
  const r=Math.hypot(...q),move=Math.hypot(...d),z=q.map((v,j)=>v+k*d[j]),zn=Math.hypot(...z),projected=zn>cap?z.map(v=>v*cap/zn):z;
  const residual=Math.hypot(...q.map((v,j)=>v-projected[j]))/k,work=q.reduce((v,x,j)=>v+x*d[j],0),type=cap<=coneTol?'lowCap':r<cap-coneTol?'interior':move>stickTol?'slide':'transition',a=classes[type];
  points++;raw+=work;a.points++;a.maxResidualMM=Math.max(a.maxResidualMM,residual);if(work<0){negative++;a.negative++;a.negativeWork+=work;a.worstWork=Math.min(a.worstWork,work);}else a.positiveWork+=work;
  if(worst===null||residual>maxResidualMM){maxResidualMM=residual;worst={step,point,type,residualMM:residual,work,force:q,increment:d,cap,area:p.area};}
 }}
 for(const a of Object.values(classes))a.negativeFraction=a.points?a.negative/a.points:null;
 return {points,negative,raw,maxResidualMM,worst,classes,limitation:'Natural Coulomb residual ||q−Proj_C(q+kΔu)||/k in mm. Uses actual accepted traction and physical relative increment. Negative work counts and magnitudes remain separate. Residual is a diagnostic, not a new acceptance gate, dissipation decomposition, or physical validation.'};
}
