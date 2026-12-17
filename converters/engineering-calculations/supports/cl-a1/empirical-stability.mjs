// Independent elastic stability screens; no inferred plate restraint or code reduction factor.
const finite=v=>typeof v==='number'&&Number.isFinite(v),pos=v=>finite(v)&&v>0;
export function plateStability(section,config,options){
 if(!options)return null;
 const out={local:[],column:null,warnings:[]};
 if(!section){out.warnings.push('Actual plate section and signed wrench required for elastic stability.');return out;}
 const stress=(x,y)=>section.wrench.Fz/section.A+section.gradient.x*(x-section.cx)+section.gradient.y*(y-section.cy);
 if(options.local!=null&&!Array.isArray(options.local))out.warnings.push('Invalid local plate stability collection.');
 for(const [i,v] of (Array.isArray(options.local)?options.local:[]).entries()){
  const row={index:i};try{
   if(!v||!Number.isInteger(v.plate)||v.plate<1||v.plate>config.plates.length||!['x','y'].includes(v.widthAxis)||![v.clearWidth,v.E,v.k].every(pos)||!finite(v.nu)||v.nu<=-1||v.nu>=.5)throw Error('Enter actual plate index, width direction, clear width, E, Poisson ratio and elastic buckling coefficient k.');
   const p=config.plates[v.plate-1],width=v.widthAxis==='x'?p.width:p.depth,t=v.widthAxis==='x'?p.depth:p.width;
   if(v.clearWidth>width)throw Error('Clear buckling width exceeds selected plate dimension.');
   const corners=[p.x-p.width/2,p.x+p.width/2].flatMap(x=>[p.y-p.depth/2,p.y+p.depth/2].map(y=>stress(x,y)));
   const compression=Math.max(0,-Math.min(...corners)),critical=v.k*Math.PI**2*v.E/(12*(1-v.nu**2))*(t/v.clearWidth)**2;
   Object.assign(row,{plate:v.plate,widthAxis:v.widthAxis,clearWidth:v.clearWidth,thickness:t,compression,critical,utilization:compression/critical});
  }catch(e){row.warning=e.message}out.local.push(row);
 }
 if(options.column!=null){try{
  const v=options.column;if(![v.E,v.effectiveLength].every(pos))throw Error('Enter actual effective column length and E.');
  const imax=(section.Ix+section.Iy+Math.hypot(section.Ix-section.Iy,2*section.Ixy))/2,imin=section.det/imax;
  const compression=Math.max(0,-section.wrench.Fz),critical=Math.PI**2*v.E*imin/v.effectiveLength**2;
  out.column={imin,imax,compression,critical,utilization:compression/critical};
 }catch(e){out.warnings.push(e.message)}}
 out.warning='Elastic ideal-plate uniform-compression buckling and ideal Euler column screens. Local screen uses maximum compressive normal stress over the selected plate and explicit k; not a code class/reduction, imperfection, shear buckling or combined column interaction check.';
 return out;
}
