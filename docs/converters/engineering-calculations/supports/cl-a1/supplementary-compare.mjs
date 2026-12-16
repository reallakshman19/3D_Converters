import {sectionCut} from './section-cut.mjs';
import {equilibratedCut} from './equilibrated-cut.mjs';
import {auditInterfaceEnergy} from './energy-audit.mjs';
const metric=(name,unit,ref,fea,basis,equation)=>({name,unit,ref,fea,difference:Number.isFinite(ref)&&ref!==0?100*(fea-ref)/Math.abs(ref):null,basis,equation});
export function compareSupplementary(f,r){
 const v=f.validation,c=f.input,M=[],diagnostics={};let complete=false;
 if(v.kind==='joint-cut'){
  const a=sectionCut(c,r,v.x),q=equilibratedCut(c,r,v.x,v.band),tipX=c.length+(c.model==='fillet'?c.baseThickness:0),ref=[c.Fx,c.Fy,c.M+c.Fy*(tipX-v.x)];
  for(const [i,key,unit,eq] of [[0,'axial','N','∫σxx dA'],[1,'shear','N','∫τxy dA'],[2,'moment','N·mm','−∫yσxx dA']]){
   M.push(metric('Direct cut '+key,unit,ref[i],[a.N,a.V,a.M][i],'Independent end-load free body; direct stress integration',eq));
   M.push(metric('Virtual work '+key,unit,ref[i],q.wrench[i],'Discrete equilibrium diagnostic, not stress recovery','∫σ:ε(v) dV'));
  }
  M.push(metric('Peak Gauss VM','MPa',null,r.peakVM,'Stored numerical comparison only; mesh sensitive','von Mises stress'));
  diagnostics.cut=a;diagnostics.virtual=q;diagnostics.balance=r.balance;complete=M.every(m=>Number.isFinite(m.fea));
 }else if(v.kind==='signed-substeps'||v.kind==='adaptive-history'){
  const a=auditInterfaceEnergy(r),steps=r.steps.filter(s=>s.accepted),end=v.kind==='adaptive-history'?(r.adaptive?.endpoints??[]).map(i=>r.steps[i]):steps.filter((s,i)=>(i+1)%v.subdivisions===0);
  for(const [i,s] of end.entries())for(const [key,unit,eq] of [['normal','N','Σ normal force'],['axialForce','N','Σ axial traction force'],['torque','N·mm','Σ r × tangential force'],['cumulativeDissipation','N·mm','Σ q · Δu (raw signed work)']]) M.push(metric(`Endpoint ${i+1} ${key}`,unit,c.mu===0&&['axialForce','torque','cumulativeDissipation'].includes(key)?0:null,s[key],'Stored numerical comparison only; zero friction is an independent limit',eq));
  M.push(metric('Accepted targets','count',c.path.length,v.kind==='adaptive-history'?end.length:steps.length,'Requested signed history','count accepted'),metric('Worst raw local work','N·mm',null,a.worst,'Diagnostic, not irreversible dissipation','min(q · Δu)'),metric('Negative other points','count',null,a.negativeOther,'Near-cone, low-cap or resolved-slide diagnostic','count negative work'),metric('Contact consistency violations','count',0,a.violations,'Explicit cone/stick/alignment diagnostic','count violations'));
  diagnostics.energy=a;diagnostics.endpoints=end.map(s=>({rotation:s.rotation,axial:s.axial,normal:s.normal,axialForce:s.axialForce,torque:s.torque,cumulativeDissipation:s.cumulativeDissipation}));diagnostics.localWorkWarning=a.strictLocalWork?null:'Raw negative point work retained; physical energy closure unresolved.';if(v.kind==='adaptive-history'){diagnostics.adaptive=r.adaptive;M.push(metric('Trial increments','count',null,r.adaptive.trials,'Adaptive numerical diagnostic','count trials'),metric('Unresolved estimate segments','count',0,r.adaptive.limited,'Explicit adaptive error objective, not physical acceptance','count limited'),metric('Refinement decisions','count',null,r.adaptive.refinements,'Adaptive numerical diagnostic','count refinements'));}complete=!!r.converged&&(v.kind==='adaptive-history'?end.length===c.path.length:steps.length===c.path.length)&&M.every(m=>Number.isFinite(m.fea));
 }else throw Error('Unknown supplementary validation kind');
 return {id:f.id,module:f.module,name:f.name,source:f.source,inputs:c,settings:f.settings??null,validation:v,complete,metrics:M,diagnostics};
}
