import {toePrying,ligamentChecks} from './lug-contact.mjs';

const finite=v=>typeof v==='number'&&Number.isFinite(v);
const pos=v=>finite(v)&&v>0;
export function evaluateLug(boltForces,geometry){
 const {rootWidth,thickness,lever,allow,boltAllow}=geometry;
 if(![rootWidth,thickness,allow,boltAllow].every(pos)||!finite(lever)||lever<0||!Array.isArray(boltForces)||!boltForces.length||boltForces.some(b=>!finite(b.force)||!finite(b.stress)||b.force<0))throw Error('Enter actual lug root width, thickness, bolt-axis lever arm and stress limits.');
 const F=boltForces.reduce((s,b)=>s+b.force,0),M=F*lever,A=rootWidth*thickness,Z=rootWidth*thickness**2/6;
 const bending=M/Z,shear=F/A,equivalent=Math.hypot(bending,Math.sqrt(3)*shear);
 return {force:F,rootMoment:M,rootArea:A,sectionModulus:Z,bending,shear,equivalent,utilization:equivalent/allow,boltUtilization:Math.max(...boltForces.map(b=>b.stress/boltAllow)),warning:'Elastic transverse cantilever ear-root screen using retained bolt resultant; no prying contact, hole net section, bearing, tear-out or fatigue authority.'};
}
export function evaluateWeb(reaction,geometry){
 const {height,width,thickness,E,unsupportedLength,effectiveLengthFactor,allow}=geometry;
 if(![height,width,thickness].every(pos)||!reaction||!['Fx','Fy','Fz','Mx','My','Mz'].every(k=>finite(reaction[k])))throw Error('Enter actual rectangular web geometry and signed wrench.');
 const A=width*thickness,Ix=width*thickness**3/12,Iy=thickness*width**3/12,Zx=Ix/(thickness/2),Zy=Iy/(width/2),compression=Math.max(0,-reaction.Fz),euler=[E,unsupportedLength,effectiveLengthFactor].every(pos)?Math.PI**2*E*Math.min(Ix,Iy)/(effectiveLengthFactor*unsupportedLength)**2:null;
 const bending=Math.abs(reaction.Mx)/Zx+Math.abs(reaction.My)/Zy,normal=Math.abs(reaction.Fz)/A+bending,shear=1.5*Math.hypot(reaction.Fx,reaction.Fy)/A;
 return {A,Ix,Iy,Zx,Zy,euler,compression,bucklingRatio:pos(euler)?compression/euler:null,normal,shear,equivalent:Math.hypot(normal,Math.sqrt(3)*shear),stressRatio:pos(allow)?Math.hypot(normal,Math.sqrt(3)*shear)/allow:null,warning:'Elastic Euler column and rectangular section screen only. Applied web torsion Mz not included here; use full section and weld-group checks. Not a local plate buckling or code reduction check.'};
}
export function localStructure(band,result){
 const out={lugs:[],warnings:[]};
 const paired=result.service?.earPairs??[];
 if(result.bolts&&Array.isArray(band.lugs))result.bolts.forEach((v,j)=>{
 const g=band.lugs[j]||{},row={split:j+1};
 if(paired.length){row.paired=paired.find(x=>x.group===j);row.warning='Coupled opposed-ear result; one-way prying/root screen intentionally not superimposed.';}
 else try{Object.assign(row,evaluateLug(v,g))}catch(e){out.warnings.push('Split '+(j+1)+': '+e.message)}
 if(!paired.length&&g.toeLever!=null)try{row.toe=toePrying(v,g)}catch(e){out.warnings.push('Split '+(j+1)+' toe: '+e.message)}
 if(g.holeDiameter!=null)try{row.ligament=ligamentChecks(g)}catch(e){out.warnings.push('Split '+(j+1)+' ligament: '+e.message)}
 out.lugs.push(row);
 });
 if(result.service?.converged&&result.service?.frameStress?.length)out.peakFrameNormal=Math.max(...result.service.frameStress.map(v=>v.normalBound));
 return out;
}
