// Reduced-order circumferential wall strip: mean thick-cylinder contraction,
// independent radial and tangential harmonics with membrane/bending coupling.
// n=1 translations and uniform twist belong to the pipe beam; higher modes
// are local effective-width strips, not an axially continuous shell.
const finite=v=>typeof v==='number'&&Number.isFinite(v),pos=v=>finite(v)&&v>0;
export function pipeRing(g,s,first){
 if(s.pipeWallModel==null||s.pipeWallModel===''||s.pipeWallModel==='rigid')return null;
 if(s.pipeWallModel!=='modal')throw Error('Unrecognized parent pipe wall model; select the rigid reference or modal wall.');
 const {radius:R,pipeThickness:t,pipeE:E,pipeNu:nu}=g,{shellWidth:b,shellModes:n}=s;
 if(![R,t,E,b].every(pos)||t>=R||!finite(nu)||nu<=-1||nu>=.5||!Number.isInteger(n)||n<2||n>=s.segmentsPerHalf)throw Error('Modal pipe wall needs explicit effective axial strip width, valid pipe properties and harmonic order 2 to less than elements per half-band.');
 const a=R-t,r=R-t/2,A=b*t,I=b*t**3/12,C=R/E*((R*R+a*a)/(R*R-a*a)-nu),meanK=2*Math.PI*R*b/C;
 const modes=[{id:first,n:0,phase:'mean',component:'radial'}],blocks=[{ids:[first],K:[[meanK]]}],M=Math.PI*E*A/r,B=Math.PI*E*I/r**3;
 for(let j=2;j<=n;j++)for(const phase of ['cos','sin']){
  const i=first+modes.length;modes.push({id:i,n:j,phase,component:'radial'},{id:i+1,n:j,phase,component:'tangent'});
  // w=a cos(nθ), v=b sin(nθ); rotated pair w=a sin, v=-b cos.
  // ε=(w+v')/r, Δκ=(v'-w'')/r². Energy gives symmetric 2x2 block.
  blocks.push({ids:[i,i+1],K:[[M+B*j**4,j*(M+B*j*j)],[j*(M+B*j*j),j*j*(M+B)]]});
 }
 return {R,t,E,b,r,C,modes,blocks,first};
}
export function radialShape(m,theta){return m?m.modes.filter(q=>q.component==='radial').map(q=>[q.id,q.n===0?1:Math[q.phase](q.n*theta)]):[];}
export function tangentShape(m,theta){return m?m.modes.filter(q=>q.component==='tangent').map(q=>[q.id,q.phase==='cos'?Math.sin(q.n*theta):-Math.cos(q.n*theta)]):[];}
export function ringResult(m,u,contacts){
 if(!m)return null;
 const forces=new Map();for(const b of m.blocks)b.ids.forEach((id,i)=>forces.set(id,b.ids.reduce((sum,k,j)=>sum+b.K[i][j]*u[k],0)));
 const coefficients=m.modes.map(q=>({...q,displacement:u[q.id],generalizedReaction:forces.get(q.id)}));
 const mean=coefficients[0].displacement,pressure=-mean/m.C,a=m.R-m.t,meanInner=-2*pressure*m.R**2/(m.R**2-a*a),meanOuter=-pressure*(m.R**2+a*a)/(m.R**2-a*a);
 const points=contacts.map(p=>{const theta=p.theta,w=radialShape(m,theta).reduce((v,[i,c])=>v+c*u[i],0);let extension=0,curvature=0;
  for(let i=1;i<coefficients.length;i+=2){const q=coefficients[i],v=coefficients[i+1],shape=Math[q.phase](q.n*theta);extension+=(q.displacement+q.n*v.displacement)*shape/m.r;curvature+=(q.n*q.n*q.displacement+q.n*v.displacement)*shape/m.r**2;}
  const membrane=m.E*extension,bending=m.E*m.t/2*curvature;return {angle:theta*180/Math.PI,radialDisplacement:w,membrane,bending,innerHoop:meanInner+membrane-bending,outerHoop:meanOuter+membrane+bending};});
 return {coefficients,meanDisplacement:mean,meanPressure:pressure,mode2Ovality:4*Math.hypot(...coefficients.filter(q=>q.n===2&&q.component==='radial').map(q=>q.displacement)),points,peakSampledHoop:Math.max(...points.flatMap(p=>[Math.abs(p.innerHoop),Math.abs(p.outerHoop)])),maxSampledRadialRatio:Math.max(...points.map(p=>Math.abs(p.radialDisplacement)))/m.R,warning:'Independent effective-width circumferential strip per band: mean thick-cylinder contraction and extensible elastic ring harmonics; not an axially coupled shell, local indentation or 3D peak stress. Check small displacement and thin-wall suitability. Foundation stiffness must represent interface only, not duplicate pipe flexibility.'};
}
