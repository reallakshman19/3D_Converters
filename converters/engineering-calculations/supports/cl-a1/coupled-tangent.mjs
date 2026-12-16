// Assemble dR/du for the inner augmented residual with fixed normal/tangential
// multiplier iterates, but with the friction disk radius following current N.
// This is generally nonsymmetric. It is not the derivative of the converged
// multiplier update or a material stability matrix, and must not enter CG.
export function addCapCoupling(rows,points,contacts,traction,c,shifted){
 let projected=0,activeNormal=0;
 for(let j=0;j<points.length;j++){
  const p=points[j],N=contacts[j].force,cap=c.mu*N,z=traction[j].relative.map((v,i)=>p.kt*(v-shifted[j][i])),length=Math.hypot(...z);
  if(N>0)activeNormal++;
  if(!(N>0&&length>cap&&length>0))continue;
  projected++;
  for(let a=0;a<2;a++)for(const [i,w] of p.ops[a])for(const [k,b] of p.v){const x=-w*c.mu*p.k*z[a]/length*b;rows[i].set(k,(rows[i].get(k)||0)+x);}
 }
 return {rows,projected,activeNormal};
}
