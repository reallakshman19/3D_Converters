import {shape,stress,material} from './continuum-fea.mjs';
// Evaluate at a specified physical interior point. Element identity and parametric coordinates
// are returned; reject boundary ambiguity, never substitute a nearest Gauss point.
export function fixedStressProbe(c,r,point){
 if(!Array.isArray(point)||point.length!==2||!point.every(Number.isFinite))throw Error('Explicit finite physical observation point required');const found=[];
 for(const [k,ids] of r.elements.entries()){
  const xy=ids.map(i=>r.nodes[i]);if(point.some((v,i)=>v<Math.min(...xy.map(p=>p[i]))||v>Math.max(...xy.map(p=>p[i]))))continue;
  let x=0,y=0,converged=false;for(let it=0;it<15;it++){
   const N=[(1-x)*(1-y),(1+x)*(1-y),(1+x)*(1+y),(1-x)*(1+y)].map(v=>v/4),dx=[-(1-y),1-y,1+y,-(1+y)].map(v=>v/4),dy=[-(1-x),-(1+x),1+x,1-x].map(v=>v/4),sum=(a,i)=>a.reduce((s,v,j)=>s+v*xy[j][i],0),rx=sum(N,0)-point[0],ry=sum(N,1)-point[1],a=sum(dx,0),b=sum(dy,0),e=sum(dx,1),d=sum(dy,1),det=a*d-b*e;
   if(!(det>0))break;const u=(d*rx-b*ry)/det,v=(-e*rx+a*ry)/det;x-=u;y-=v;if(Math.hypot(u,v)<1e-12){converged=true;break;}
  }
  if(!converged||Math.max(Math.abs(x),Math.abs(y))>=1-1e-9)continue;const weld=r.regions[k]==='weld',mat=weld?material({...c,E:c.weldE,nu:c.weldNu}):material(c),sig=stress(shape(x,y,xy).B,ids.flatMap(i=>[r.u[2*i],r.u[2*i+1]]),mat),[sx,sy,txy]=sig,sz=c.mode==='strain'?(weld?c.weldNu:c.nu)*(sx+sy):0,vm=Math.sqrt(((sx-sy)**2+(sy-sz)**2+(sz-sx)**2)/2+3*txy*txy);found.push({xy:point.slice(),element:k,region:r.regions[k],natural:[x,y],stressMPa:sig,vm});
 }
 if(found.length!==1)throw Error('Observation point must be strictly inside exactly one element');return found[0];
}
