import {sectionCut} from './section-cut.mjs';
import {equilibratedCut} from './equilibrated-cut.mjs';
// Section-wise minimum L2 traction adjustment to the discrete virtual-work wrench.
// This is an equilibrium-compatible estimate, NOT a statically admissible 2D field.
// It cannot certify local peak stress, free surface traction or weld capacity.
export function recoverSection(c,r,x,band){
 const raw=sectionCut(c,r,x,true),eq=equilibratedCut(c,r,x,band);
 if(!eq.reference)throw Error('Transition intersects applied hole traction; no independent free-body reference for this section');
 const {area:A,centroid:y0,Ic:I}=raw;if(!(I>0))throw Error('Nonpositive section inertia');
 const [dN,dV,dM]=eq.wrench.map((v,i)=>v-[raw.N,raw.V,raw.M][i]);
 const a=dN/A,b=-(dM+y0*dN)/I,t=dV/A;
 let N=0,V=0,M=0,raw2=0,change2=0,rawPeak=0,recoveredPeak=0;
 const samples=raw.samples.map(p=>{const ds=a+b*(p.y-y0),sx=p.sx+ds,txy=p.txy+t;N+=sx*p.dA;V+=txy*p.dA;M-=p.y*sx*p.dA;raw2+=(p.sx*p.sx+p.txy*p.txy)*p.dA;change2+=(ds*ds+t*t)*p.dA;rawPeak=Math.max(rawPeak,Math.hypot(p.sx,p.txy));recoveredPeak=Math.max(recoveredPeak,Math.hypot(sx,txy));return {...p,recoveredSx:sx,recoveredTxy:txy,correctionSx:ds,correctionTxy:t};});
 return {x,band,raw:{...raw,samples:undefined},virtual:eq,reference:eq.reference,recovered:[N,V,M],correction:{normalConstant:a,normalSlope:b,shearConstant:t,rmsMPa:Math.sqrt(change2/A),relativeL2:raw2>0?Math.sqrt(change2/raw2):null},rawPeak,recoveredPeak,samples,limitation:'Least-L2 sectional traction projection of actual Q4 stress onto the discrete virtual-work force/moment resultants. Resultant agreement is imposed, not independent stress accuracy. Raw stress and correction retained; no pointwise equilibrium, surface traction, material interface or capacity proof.'};
}
