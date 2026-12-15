import {wallHarmonic} from '../converters/engineering-calculations/supports/cl-a1/continuous-wall.mjs';
import {solveScaledSPD} from '../converters/engineering-calculations/supports/cl-a1/local-contact.mjs';
const out=[];
for(const t of [2,5,10])for(const n of [0,2,3,4]){
 const g={radius:100,pipeThickness:t,pipeE:200000,pipeNu:.3},breaks=[-200,-100,100,200],ends=n===3?['clamped','free']:n===4?['clamped','clamped']:['free','free'],force=n?[100,20,-30,-40,30,15]:[1000,-300],results=[];
 for(const m of [4,8,16]){const nodes=[breaks[0]];for(let j=0;j<3;j++)for(let i=1;i<=m;i++)nodes.push(breaks[j]+(breaks[j+1]-breaks[j])*i/m);
 const model=wallHarmonic(g,{nodes,stations:[m,2*m],ends},n),q=solveScaledSPD(model.K,force,force.map((_,i)=>i));if(!q)throw Error('Singular harmonic');results.push({elements:m,displacement:q,energy:q.reduce((a,v,i)=>a+v*force[i]/2,0)});}
 out.push({g,n,breaks,ends,force,results});
}
console.log(JSON.stringify(out));
