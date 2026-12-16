const finite=v=>typeof v==='number'&&Number.isFinite(v);
export function distributeTwoBands(loads,stations){
 if(!Array.isArray(stations)||stations.length!==2||!stations.every(finite)||stations[0]===stations[1]||!['Fy','Fz','My','Mz'].every(k=>finite(loads[k])))throw Error('Two distinct signed band stations and Fy, Fz, My, Mz are required.');
 const [a,b]=stations,dy=(loads.Mz-a*loads.Fy)/(b-a),dz=(-loads.My-a*loads.Fz)/(b-a);
 return [{serviceY:loads.Fy-dy,serviceZ:loads.Fz-dz},{serviceY:dy,serviceZ:dz}];
}
export function checkDistribution(bands,results,loads){
 if(!bands.length||bands.some((b,i)=>b.contactModel!=='local'||!finite(b.local?.stationX)||!results[i]?.service?.converged)||!['Fy','Fz','My','Mz'].every(k=>finite(loads[k])))return null;
 const total=results.reduce((v,r,i)=>{const [y,z]=r.service.pipeReaction,x=bands[i].local.stationX;return {Fy:v.Fy+y,Fz:v.Fz+z,My:v.My-x*z,Mz:v.Mz+x*y}}, {Fy:0,Fz:0,My:0,Mz:0});
 return {total,residual:Object.fromEntries(Object.keys(total).map(k=>[k,total[k]-loads[k]])),warning:'Checks summed band reactions against the global transverse wrench; independent band sections do not enforce axial pipe compatibility.'};
}
