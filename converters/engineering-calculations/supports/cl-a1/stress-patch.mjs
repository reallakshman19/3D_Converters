import {shape,stress,material} from './continuum-fea.mjs';
import {fixedStressProbe} from './fixed-stress-probe.mjs';
// Local affine least squares on actual Q4 element-centre stresses, restricted to
// a face-connected same-material vertex star. No reference stress enters fit.
export function recoverPatchStress(c,r,point){
 const raw=fixedStressProbe(c,r,point),cell=r.elements[raw.element],region=raw.region;
 const candidates=new Set(r.elements.flatMap((ids,i)=>r.regions[i]===region&&ids.some(j=>cell.includes(j))?[i]:[]));
 const patch=[raw.element];candidates.delete(raw.element);
 for(let k=0;k<patch.length;k++)for(const i of candidates){if(r.elements[i].filter(j=>r.elements[patch[k]].includes(j)).length===2){patch.push(i);candidates.delete(i);}}
 const samples=[];const mat=region==='weld'?material({...c,E:c.weldE,nu:c.weldNu}):material(c);
 for(const k of patch){const ids=r.elements[k],xy=ids.map(i=>r.nodes[i]),u=ids.flatMap(i=>[r.u[2*i],r.u[2*i+1]]);const p=[0,1].map(j=>xy.reduce((s,v)=>s+v[j],0)/4),{B,det}=shape(0,0,xy);samples.push({d:p.map((v,j)=>v-point[j]),w:4*det,s:stress(B,u,mat)});}
 const scale=Math.max(...samples.map(p=>Math.hypot(...p.d)));if(!(scale>0))throw Error('Degenerate recovery patch');
 const a=Array.from({length:3},()=>Array(6).fill(0));for(const p of samples){const v=[1,...p.d.map(x=>x/scale)];for(let i=0;i<3;i++){for(let j=0;j<3;j++)a[i][j]+=p.w*v[i]*v[j];for(let j=0;j<3;j++)a[i][j+3]+=p.w*v[i]*p.s[j];}}
 const ref=Math.max(...a.map((row,i)=>Math.abs(row[i])));for(let k=0;k<3;k++){let i=k;for(let j=k+1;j<3;j++)if(Math.abs(a[j][k])>Math.abs(a[i][k]))i=j;[a[i],a[k]]=[a[k],a[i]];const pivot=a[k][k];if(Math.abs(pivot)<=1e-12*ref)throw Error('Unresolved stress patch fit');a[k]=a[k].map(v=>v/pivot);for(let j=0;j<3;j++)if(j!==k){const f=a[j][k];a[j]=a[j].map((v,i)=>v-f*a[k][i]);}}
 const sig=a[0].slice(3),[sx,sy,txy]=sig,sz=c.mode==='strain'?(region==='weld'?c.weldNu:c.nu)*(sx+sy):0,vm=Math.sqrt(((sx-sy)**2+(sy-sz)**2+(sz-sx)**2)/2+3*txy*txy);
 return {...raw,recoveredStressMPa:sig,recoveredVM:vm,patchElements:patch,sampleCount:samples.length,method:'Same-region face-connected affine element-center patch; area weighted; diagnostic only'};
}
