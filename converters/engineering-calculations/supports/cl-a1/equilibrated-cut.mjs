import {shape,stress,material} from './continuum-fea.mjs';
// Discrete virtual-work resultant, not a pointwise stress reconstruction.
// A continuous nodal ramp is zero at supports and one at the loaded end.
// Three weighted rigid motions test translation and rotation equilibrium.
export function equilibratedCut(c,r,x,band){
 if(!Number.isFinite(x)||!Number.isFinite(band)||band<=0||x-band/2<=0||x+band/2>=r.tipX)throw Error('Enter positive transition width strictly within the modeled span');
 const a=x-band/2,b=x+band/2,weights=r.nodes.map(([X])=>Math.min(1,Math.max(0,(X-a)/band))),g=1/Math.sqrt(3),wrench=[0,0,0];let samples=0;
 if(r.fixedNodes.some(i=>weights[i]!==0))throw Error('Transition includes a restrained node');
 for(const [j,ids] of r.elements.entries()){
  const w=ids.map(i=>weights[i]);if(w.every(v=>v===w[0]))continue;
  const xy=ids.map(i=>r.nodes[i]),u=ids.flatMap(i=>[r.u[2*i],r.u[2*i+1]]),D=material(r.regions[j]==='weld'?{...c,E:c.weldE,nu:c.weldNu}:c);
  const fields=[w.flatMap(v=>[v,0]),w.flatMap(v=>[0,v]),w.flatMap((v,i)=>[-v*xy[i][1],v*(xy[i][0]-x)])];
  for(const xi of [-g,g])for(const eta of [-g,g]){const {B,det}=shape(xi,eta,xy),s=stress(B,u,D);for(let k=0;k<3;k++){const eps=B.map(row=>row.reduce((z,v,i)=>z+v*fields[k][i],0));wrench[k]+=c.width*det*s.reduce((z,v,i)=>z+v*eps[i],0);}samples++;}
 }
 if(!samples)throw Error('No transition elements intersect cut');
 // Tip forces always fully included. Bearing loads may be partly included;
 // no reference is assigned for a transition intersecting loaded hole edges.
 let reference=null;if(c.model!=='hole'||(c.bearingPressure===0&&c.bearingIntegration!=='elastic-pin')||a>=c.holeX+c.holeRadius)reference=[r.endWrench[0],r.endWrench[1],r.endWrench[2]-x*r.endWrench[1]];
 else if(b<=c.holeX-c.holeRadius)reference=[r.applied[0],r.applied[1],r.applied[2]-x*r.applied[1]];
 return {x,band,transition:[a,b],wrench,reference,delta:reference?wrench.map((v,i)=>v-reference[i]):null,samples,limitation:'Discrete virtual-work equilibrium over an interpolated nodal transition, not an exact physical section stress or independent stress validation. Direct section integration and raw Gauss peaks remain separate. Reference withheld for transitions intersecting a loaded hole.'};
}
