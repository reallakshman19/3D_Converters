import {sectionCut} from './shoe-cuts.mjs';
// Cauchy-Schwarz / orthogonal projection of shear onto constant translations and rotation.
// RMS equivalent stress is a rigorous lower bound on peak, never an upper bound.
export function combinedSection(section,config){
 if(!section)return null;
 const {A,Ix,Iy,Ixy,gradient:g,wrench:l}=section;
 const normalMeanSquare=(l.Fz/A)**2+(g.x*g.x*Iy+2*g.x*g.y*Ixy+g.y*g.y*Ix)/A;
 const shearMeanSquare=(l.Fx*l.Fx+l.Fy*l.Fy)/(A*A)+l.Mz*l.Mz/(A*(Ix+Iy));
 const rms=Math.sqrt(Math.max(0,normalMeanSquare)+3*shearMeanSquare);
 const lowerBound=Math.max(section.peak,rms);
 const out={rms,lowerBound,utilization:Number.isFinite(config.allow)&&config.allow>0?lowerBound/config.allow:null,rectangle:null,warnings:[],warning:'Conditional on the elastic beam normal stress field, equilibrium lower bound on peak equivalent stress, not an upper bound. Exceedance proves the entered elastic limit cannot be met by this section; a smaller ratio does not establish resistance.'};
 if(config.combined==null)return out;
 try{
  const xmin=Math.min(...section.points.map(p=>p.x)),xmax=Math.max(...section.points.map(p=>p.x)),ymin=Math.min(...section.points.map(p=>p.y)),ymax=Math.max(...section.points.map(p=>p.y));
  const width=xmax-xmin,depth=ymax-ymin;
  // Full rectangular occupancy: no tolerance that can silently fill holes or gaps.
  if(!section.filledRectangle){throw Error('Actual plate union is not a proven filled rectangle; no rectangular shear/torsion approximation applied.');}
  out.rectangle=sectionCut(l,{width,depth,allow:config.allow,samples:config.combined.samples,terms:config.combined.terms});
  out.rectangle.warning+=' Only the sampled peak of this beam model; not a bound on the exact continuum peak.';
 }catch(e){out.warnings.push(e.message)}
 return out;
}
