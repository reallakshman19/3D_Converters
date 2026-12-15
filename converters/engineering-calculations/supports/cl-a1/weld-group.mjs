// Planar line-weld group: elastic resultant equilibrium, not a code weld resistance model.
const finite=v=>typeof v==='number'&&Number.isFinite(v),positive=v=>finite(v)&&v>0;
const sum=(a,f)=>a.reduce((s,v)=>s+f(v),0),cross=(a,b,c,d)=>a*d-b*c;
export function elasticWeldGroup(l,segments,allow,transfer){
 if(!positive(allow)||!Array.isArray(segments)||!segments.length)throw Error('Enter actual weld segments and allowable.');
 const rows=segments.map(s=>{
  if(!s||![s.x1,s.y1,s.x2,s.y2].every(finite)||!positive(s.throat))throw Error('Invalid weld coordinates/throat.');
  const dx=s.x2-s.x1,dy=s.y2-s.y1,L=Math.hypot(dx,dy);
  if(!positive(L))throw Error('Zero-length weld.');
  return {...s,dx,dy,L,A:L*s.throat,x:s.x1+dx/2,y:s.y1+dy/2};
 });
 // Ambiguous coincident throat lines are rejected, not counted twice. Adjacent endpoints are valid.
 for(let i=0;i<rows.length;i++)for(let j=0;j<i;j++){
  const a=rows[i],b=rows[j],ux=a.dx/a.L,uy=a.dy/a.L,ex=b.x1-a.x1,ey=b.y1-a.y1,tol=1e-10*Math.max(a.L,b.L);
  if(Math.abs(cross(ux,uy,b.dx,b.dy))<=tol&&Math.abs(cross(ux,uy,ex,ey))<=tol){
   const z1=ux*ex+uy*ey,z2=z1+ux*b.dx+uy*b.dy;
   if(Math.min(a.L,Math.max(z1,z2))-Math.max(0,Math.min(z1,z2))>tol)throw Error('Overlapping weld centre lines; enter distinct effective throat segments without duplicate length.');
  }
 }
 const A=sum(rows,s=>s.A),cx=sum(rows,s=>s.A*s.x)/A,cy=sum(rows,s=>s.A*s.y)/A;
 const xx=sum(rows,s=>s.A*((s.x-cx)**2+s.dx*s.dx/12)),yy=sum(rows,s=>s.A*((s.y-cy)**2+s.dy*s.dy/12)),xy=sum(rows,s=>s.A*((s.x-cx)*(s.y-cy)+s.dx*s.dy/12));
 const det=xx*yy-xy*xy,J=xx+yy,q=transfer(l,[-cx,-cy,0]);let a,b,rank=2;
 if(!positive(J))throw Error('Degenerate weld group.');
 if(det<=1e-12*J*J){
  const ref=rows.reduce((m,r)=>r.L>m.L?r:m),ux=ref.dx/ref.L,uy=ref.dy/ref.L,tol=1e-10*Math.sqrt(J/A);
  if(rows.some(s=>Math.abs(cross(ux,uy,s.x1-cx,s.y1-cy))>tol||Math.abs(cross(ux,uy,s.x2-cx,s.y2-cy))>tol))throw Error('Ill-conditioned noncollinear weld geometry; use an appropriate local model.');
  // Normal-stress moment integrals are [-My,Mx]. A line can carry only their projection along its axis.
  const tx=-q.My,ty=q.Mx,off=cross(ux,uy,tx,ty);
  if(Math.abs(off)>1e-10*Math.max(1,Math.hypot(tx,ty)))throw Error('Straight weld group cannot equilibrate the requested out-of-line bending moment in this line-throat model.');
  const m=ux*tx+uy*ty;a=m*ux/J;b=m*uy/J;rank=1;
 }else{a=(-q.My*yy-q.Mx*xy)/det;b=(q.Mx*xx+q.My*xy)/det;}
 const points=rows.flatMap(s=>[[s.x1,s.y1],[s.x2,s.y2]]).map(([X,Y])=>{
  const x=X-cx,y=Y-cy,normal=q.Fz/A+a*x+b*y,tx=q.Fx/A-q.Mz*y/J,ty=q.Fy/A+q.Mz*x/J;
  return {X,Y,normal,tx,ty,equivalent:Math.hypot(normal,Math.sqrt(3)*Math.hypot(tx,ty))};
 });
 const peak=points.reduce((m,v)=>v.equivalent>m.equivalent?v:m),maximum=peak.equivalent;
 return {A,cx,cy,xx,yy,xy,J,rank,wrench:q,peak,points,maximum,utilization:maximum/allow,warning:'Elastic line-weld equivalent stress screen with explicit effective throat and signed loads; not a code-specific directional weld interaction, fatigue, weld end concentration or connected plate resistance check.'};
}
