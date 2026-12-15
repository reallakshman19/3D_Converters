// Exact union of explicitly entered axis-aligned rectangular plates in a cut normal to Z.
// Elastic normal stress only: no assumed torsional constant, shear distribution or buckling resistance.
const finite=v=>typeof v==='number'&&Number.isFinite(v),pos=v=>finite(v)&&v>0;
const sum=(a,f)=>a.reduce((s,v)=>s+f(v),0);
export function plateSection(plates){
 if(!Array.isArray(plates)||!plates.length||plates.some(p=>!p||![p.x,p.y].every(finite)||![p.width,p.depth].every(pos)))throw Error('Enter actual plate centre coordinates and positive section dimensions.');
 const rects=plates.map(p=>({x0:p.x-p.width/2,x1:p.x+p.width/2,y0:p.y-p.depth/2,y1:p.y+p.depth/2}));
 const xs=[...new Set(rects.flatMap(p=>[p.x0,p.x1]))].sort((a,b)=>a-b),ys=[...new Set(rects.flatMap(p=>[p.y0,p.y1]))].sort((a,b)=>a-b),cells=[];
 for(let i=1;i<xs.length;i++)for(let j=1;j<ys.length;j++){
  const [x0,x1,y0,y1]=[xs[i-1],xs[i],ys[j-1],ys[j]],x=(x0+x1)/2,y=(y0+y1)/2,w=x1-x0,d=y1-y0;
  if(rects.some(p=>x>p.x0&&x<p.x1&&y>p.y0&&y<p.y1))cells.push({x0,x1,y0,y1,x,y,w,d,A:w*d});
 }
 const A=sum(cells,p=>p.A),cx=sum(cells,p=>p.A*p.x)/A,cy=sum(cells,p=>p.A*p.y)/A;
 const Ix=sum(cells,p=>p.A*(p.d*p.d/12+(p.y-cy)**2)),Iy=sum(cells,p=>p.A*(p.w*p.w/12+(p.x-cx)**2)),Ixy=sum(cells,p=>p.A*(p.x-cx)*(p.y-cy)),det=Ix*Iy-Ixy*Ixy;
 if(![A,Ix,Iy,det].every(pos))throw Error('Degenerate or numerically unresolved plate section.');
 return {A,cx,cy,Ix,Iy,Ixy,det,cells,filledRectangle:cells.length===(xs.length-1)*(ys.length-1),overlapArea:sum(plates,p=>p.width*p.depth)-A};
}
export function checkPlateSection(load,config,transfer){
 if(!config||!pos(config.allow)||!finite(config.z))throw Error('Enter actual cut Z and elastic normal stress limit.');
 const s=plateSection(config.plates),l=transfer(load,[-s.cx,-s.cy,-config.z]);
 // Integral sigma*x = -My, integral sigma*y = Mx.
 const a=(-l.My*s.Ix-l.Mx*s.Ixy)/s.det,b=(l.Mx*s.Iy+l.My*s.Ixy)/s.det;
 const points=s.cells.flatMap(p=>[p.x0,p.x1].flatMap(x=>[p.y0,p.y1].map(y=>({x,y,stress:l.Fz/s.A+a*(x-s.cx)+b*(y-s.cy)}))));
 const min=Math.min(...points.map(p=>p.stress)),max=Math.max(...points.map(p=>p.stress)),peak=Math.max(Math.abs(min),Math.abs(max));
 const {cells,...properties}=s;
 return {...properties,wrench:l,gradient:{x:a,y:b},normalMin:min,normalMax:max,peak,utilization:peak/config.allow,axialElasticLimit:s.A*config.allow,points,warning:'Elastic normal stress at actual rectangular plate union; all entered plates assumed fully connected at the cut. Shear, torsion, local buckling, weld and connection capacity are separate, not inferred from area or polar inertia.'};
}
