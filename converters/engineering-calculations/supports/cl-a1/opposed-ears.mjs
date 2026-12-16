// Physical opposed elastic ears. The actual band endpoint DOFs are their roots.
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const positive=x=>finite(x)&&x>0;
const project=(c,u)=>c.reduce((s,[i,v])=>s+v*u[i],0);
export function attachOpposedEars(nodes,pairs,splits,g,phi,settings,frame){
 const extra=[],earFrames=[],bolts=[],toes=[],earPairs=[];
 if(settings.earModel!=='opposed')return null;
 if(!Array.isArray(settings.earPairs)||settings.earPairs.length!==2)throw Error('Enter both opposed-ear assemblies.');
 for(const [j,group] of splits.entries()){
  const config=settings.earPairs[j],{upper,lower,toeLever,toeGap,toeStiffness}=config??{};
  const arms=group.map(b=>g.bandThickness/2+b.eccentricity);
  if(![upper,lower].every(e=>e&&[e.width,e.thickness,e.E].every(positive))||
   !arms.every(positive)||!positive(toeLever)||toeLever<=Math.max(...arms)||!finite(toeGap)||!finite(toeStiffness)||toeStiffness<0)
   throw Error('Split '+(j+1)+': supply both ear sections, aligned bolt lever arms, toe beyond bolts, signed gap and explicit nonnegative toe stiffness.');
  const theta=phi+j*Math.PI,cy=Math.cos(theta),sz=Math.sin(theta),c=-sz,s=cy;
  const stations=[...new Set([...arms,toeLever])].sort((a,b)=>a-b);
  const roots=pairs[j],sides=[];
  for(const [side,properties] of [upper,lower].entries()){
   const root=nodes[roots[side]],indices=new Map(),segments=[];let a=root;
   for(const x of stations){
    const b={id:nodes.length+extra.length,y:root.y+x*cy,z:root.z+x*sz};
    extra.push(b);indices.set(x,b.id);
    const e=frame(a,b,{width:properties.width,bandThickness:properties.thickness,bandE:properties.E});
    earFrames.push(e);segments.push(e);a=b;
   }
   sides.push({root:root.id,indices,segments,properties});
  }
  const coefficients=x=>{const a=sides[0].indices.get(x),b=sides[1].indices.get(x);return [[3*a,-c],[3*a+1,-s],[3*b,c],[3*b+1,s]]};
  group.forEach((b,k)=>bolts.push({...b,group:j,index:k,lever:arms[k],c:coefficients(arms[k])}));
  const toe={group:j,kind:'toe',c:coefficients(toeLever).map(([i,v])=>[i,-v]),k:toeStiffness,offset:-toeGap,lever:toeLever};
  toes.push(toe);earPairs.push({group:j,sides,toe});
 }
 return {extra,earFrames,bolts,toes,earPairs};
}
export function recoverEars(model,u){
 return (model.earPairs??[]).map(p=>{
  const closure=p.toe.offset+project(p.toe.c,u),Q=p.toe.k*Math.max(0,closure);
  return {group:p.group,toeReaction:Q,toeGap:Math.max(0,-closure),toeCompression:Math.max(0,closure),signedToeGap:-closure,ear:p.sides.map(side=>{
   const {width,thickness}=side.properties;
   const forces=side.segments.map(e=>{const ue=e.ids.map(i=>u[i]),local=e.T.map(row=>row.reduce((sum,v,i)=>sum+v*ue[i],0));return e.k.map(row=>row.reduce((sum,v,i)=>sum+v*local[i],0))});
   const root=forces[0],moments=forces.flatMap(v=>[v[2],v[5]]),shears=forces.flatMap(v=>[v[1],v[4]]);
   const bending=Math.max(...moments.map(Math.abs))/(width*thickness**2/6),shear=1.5*Math.max(...shears.map(Math.abs))/(width*thickness);
   return {rootAxial:root[0],rootShear:root[1],rootMoment:root[2],maxBending:bending,maxShear:shear,elasticEquivalent:Math.hypot(bending,Math.sqrt(3)*shear)};
  })};
 });
}
