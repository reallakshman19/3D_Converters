import {solveAnnulus,validateAnnulus} from './continuum-fea.mjs';
// Uniform pressure is prescribed, so the traction integral is an input check, not independent grip prediction.
export function comparePressureContinuum(rows,trial){
 const {wallRatio,E,nu,pi,nt,nr,mode}=trial;
 if(typeof wallRatio!=='number'||!(wallRatio>0&&wallRatio<1))throw Error('Enter a wall/radius ratio strictly between zero and one for the explicit trial.');
 const out=[];for(const r of rows){if(r.kind!=='torque')continue;const v=k=>r.cells[k]?.value,ro=v(11)/2,ri=ro*(1-wallRatio),b=v(18),mu=v(29);
  for(const [scenario,key,normalKey,gripKey] of [['min',22,27,32],['max',21,26,31]]){
   const po=v(key),c={ri,ro,E,nu,pi,po,nt,nr,mode},errors=validateAnnulus(c);if(errors.length)throw Error(errors.join('; '));
   const f=solveAnnulus(c),A=(pi*ri**2-po*ro**2)/(ro**2-ri**2),B=(pi-po)*ri**2*ro**2/(ro**2-ri**2),u=r=>mode==='strain'?(1+nu)*((1-2*nu)*A*r+B/r)/E:((1-nu)*A*r+(1+nu)*B/r)/E;
   let err=0,ref=0;for(const s of f.samples){const sr=A-B/s.r**2,st=A+B/s.r**2;err+=(s.sr-sr)**2+(s.st-st)**2;ref+=sr**2+st**2;}
   const polygon=Array.from({length:nt},(_,j)=>{const a=f.nodes[nr*nt+j],d=f.nodes[nr*nt+(j+1)%nt];return Math.hypot(a[0]-d[0],a[1]-d[1]);}).reduce((s,x)=>s+x,0),normal=2*Math.PI*ro*b*po;
   out.push({id:r.id,nps:r.nps,lookupNps:r.lookupNps,scenario,inputs:c,bandWidth:b,mu,excelNormal:v(normalKey),analyticalNormal:normal,prescribedMeshNormal:po*b*polygon,excelGrip:v(gripKey),analyticalGrip:mu*normal,meshGripProjection:mu*po*b*polygon,innerDisplacement:f.innerDisplacement,analyticInnerDisplacement:u(ri),outerDisplacement:f.outerDisplacement,analyticOuterDisplacement:u(ro),stressRmsRelative:ref>0?Math.sqrt(err/ref):err===0?0:null,peakVM:f.peakVM,linearResidual:f.residual});
  }
 }
 return {schema:'CL-A1.xlsx-pressure-continuum.v1',trial:{...trial},rows:out,scope:'Independent Q4 annulus vs Lamé at identical prescribed workbook pressure. Mesh normal and friction are imposed traction integral/projection; no bolt compatibility, achieved pressure, slip or actual physical capacity established.'};
}
// Same production functions in dedicated worker; no alternate numerical implementation.
import {workerProgram} from './continuum-fea.mjs';
export function workbookPressureWorker(){return workerProgram().split('self.onmessage=')[0]+'\n'+comparePressureContinuum.toString()+'\nself.onmessage=e=>{try{self.postMessage({result:comparePressureContinuum(e.data.rows,e.data.trial)})}catch(err){self.postMessage({error:err.message})}};';}
