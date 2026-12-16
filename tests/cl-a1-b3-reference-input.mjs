// Provide the exact shared discrete assembly for a separately implemented
// fully coupled nonlinear equilibrium reference; no production iteration reused.
import {buildAssembly,solveCoupled} from '../converters/engineering-calculations/supports/cl-a1/coupled-contact.mjs';
import {settings,dep,bands,paths,z} from './cl-a1-b3-fixtures.mjs';
const records=[];
for(const n of [6,12,18])for(const index of [0,2,4,6]){
 const [name,opposed,loadPath]=paths[index],bs=bands(n,opposed),s={...settings,loadPath};
 const m=buildAssembly(bs,s,dep.radialModel,dep.radialSolve,dep.target),r=solveCoupled(bs,z,s,dep);
 records.push({name,mesh:n,settings:s,m:{K:m.K,u:m.u,fixed:m.fixed,beam:m.beam,nd:m.nd,radius:m.radius,patches:m.patches,bolts:m.bolts,toes:m.toes},production:{status:r.status,path:r.path.map(p=>({leg:p.leg,step:p.step,requestedWrench:p.requestedWrench,referenceDisplacement:p.referenceDisplacement,normal:p.normal,patches:p.patches.map(q=>({part:q.part,id:q.id,normal:q.normal,force:q.force,plasticSlip:q.plasticSlip}))}))}});
}
console.log(JSON.stringify(records));
