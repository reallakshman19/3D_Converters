// Axially continuous linear cylindrical wall; retain station modal DOFs and
// statically condense the interior. Separate beam carries n=1 and mean axial/twist.
// All numerical and boundary inputs are explicit. Units N, mm, MPa.
import {solveScaledSPD} from './local-contact.mjs';
const finite=v=>typeof v==='number'&&Number.isFinite(v),positive=v=>finite(v)&&v>0;
const zeros=n=>Array(n).fill(0),matrix=n=>Array.from({length:n},()=>zeros(n));
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0);
const addOuter=(K,a,b,k)=>{for(const [i,v] of a)for(const [j,w] of b)K[i][j]+=k*v*w};
const scale=(a,c)=>a.map(([i,v])=>[i,v*c]);
// Four-point Gauss integration is exact for the polynomial strain products.
const quadrature=[[-.8611363115940526,.3478548451374538],[-.3399810435848563,.6521451548625461],[.3399810435848563,.6521451548625461],[.8611363115940526,.3478548451374538]];
function mesh(x,s){
 const {leftExtension,rightExtension,shellElements,shellLeftEnd,shellRightEnd}=s;
 if(![leftExtension,rightExtension].every(positive)||!Number.isInteger(shellElements)||shellElements<1||shellElements>48||![shellLeftEnd,shellRightEnd].every(v=>['free','clamped'].includes(v)))throw Error('Continuous wall: enter positive end extensions, 1–48 axial elements per interval and explicit free/clamped end restraints.');
 const breaks=[x[0]-leftExtension,...x,x[1]+rightExtension],nodes=[breaks[0]];
 for(let j=0;j<3;j++)for(let i=1;i<=shellElements;i++)nodes.push(breaks[j]+(breaks[j+1]-breaks[j])*i/shellElements);
 return {nodes,stations:[shellElements,2*shellElements],ends:[shellLeftEnd,shellRightEnd]};
}
function strainBasis(r,n,L,t,i,nodeCount){
 const d=n?4:2,a=d*i,b=d*(i+1),mid=d*nodeCount+2*i,ids=[a,a+1,b,b+1],t2=t*t,t3=t2*t;
 const w=ids.map((id,j)=>[id,[1-3*t2+2*t3,L/r*(t-2*t2+t3),3*t2-2*t3,L/r*(-t2+t3)][j]]);
 const dx=ids.map((id,j)=>[id,[(-6*t+6*t2)/L,(1-4*t+3*t2)/r,(6*t-6*t2)/L,(-2*t+3*t2)/r][j]]);
 const dd=ids.map((id,j)=>[id,[(-6+12*t)/L**2,(-4+6*t)/(L*r),(6-12*t)/L**2,(-2+6*t)/(L*r)][j]]);
 if(!n)return {w,kx:scale(dd,-1)};
 const q=[(1-t)*(1-2*t),4*t*(1-t),t*(2*t-1)],qp=[(-3+4*t)/L,(4-8*t)/L,(4*t-1)/L];
 const v=[a+2,mid,b+2].map((id,j)=>[id,q[j]]),vp=[a+2,mid,b+2].map((id,j)=>[id,qp[j]]),u=[a+3,mid+1,b+3].map((id,j)=>[id,q[j]]),up=[a+3,mid+1,b+3].map((id,j)=>[id,qp[j]]);
 return {w,v,u,ex:up,et:[...scale(w,1/r),...scale(v,n/r)],gamma:[...vp,...scale(u,-n/r)],kx:scale(dd,-1),kt:[...scale(w,n*n/r**2),...scale(v,n/r**2)],twist:[...scale(vp,1/r),...scale(dx,2*n/r)]};
}
export function wallHarmonic(g,grid,n){
 const {radius:R,pipeThickness:t,pipeE:E,pipeNu:nu}=g,r=R-t/2,ri=R-t;
 if(![R,t,E].every(positive)||t>=R||!finite(nu)||nu<=-1||nu>=.5||!(n===0||Number.isInteger(n)&&n>=2))throw Error('Invalid continuous wall geometry/material or harmonic.');
 const nodes=grid.nodes,N=nodes.length,d=n?4:2,nd=d*N+(n?2*(N-1):0),K=matrix(nd),A=E*t/(1-nu*nu),D=E*t**3/(12*(1-nu*nu)),C=R/E*((R*R+ri*ri)/(R*R-ri*ri)-nu),mean=2*Math.PI*R/C;
 const pair=(a,b,k,weight)=>{addOuter(K,a,a,k*weight);addOuter(K,b,b,k*weight);addOuter(K,a,b,k*nu*weight);addOuter(K,b,a,k*nu*weight)};
 for(let i=0;i<N-1;i++){
 const L=nodes[i+1]-nodes[i];if(!positive(L))throw Error('Continuous wall axial nodes must increase.');
 for(const [q,w] of quadrature){const b=strainBasis(r,n,L,(1+q)/2,i,N),weight=w*L/2;
 if(n===0){addOuter(K,b.w,b.w,mean*weight);addOuter(K,b.kx,b.kx,2*Math.PI*r*D*weight)}
 else {const a=Math.PI*r*weight;pair(b.ex,b.et,A,a);pair(b.kx,b.kt,D,a);addOuter(K,b.gamma,b.gamma,a*A*(1-nu)/2);addOuter(K,b.twist,b.twist,a*D*(1-nu)/2);}
 }
 }
 const keep=grid.stations.flatMap(i=>n?[d*i,d*i+2,d*i+3]:[d*i]),fixed=grid.ends.flatMap((v,j)=>v==='clamped'?Array.from({length:d},(_,k)=>d*(j?N-1:0)+k):[]),excluded=new Set([...keep,...fixed]),internal=Array.from({length:nd},(_,i)=>i).filter(i=>!excluded.has(i));
 const lifts=keep.map(id=>{const f=K.map(row=>-row[id]),u=solveScaledSPD(K,f,internal);if(!u)throw Error('Continuous wall internal stiffness is singular; check mesh and restraint.');u[id]=1;return u;});
 const condensed=keep.map(i=>lifts.map(v=>dot(K[i],v)));
 // Symmetry enforced only at floating-point roundoff; no fictitious spring.
 for(let i=0;i<keep.length;i++)for(let j=0;j<i;j++)condensed[i][j]=condensed[j][i]=(condensed[i][j]+condensed[j][i])/2;
 return {n,grid,g,keep,K:condensed,lifts,recover(values){return Array.from({length:nd},(_,i)=>lifts.reduce((a,v,j)=>a+v[i]*values[j],0))},sample(values,element,t){const u=this.recover(values),b=strainBasis(r,n,nodes[element+1]-nodes[element],t,element,N);return Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v.reduce((a,[id,c])=>a+c*u[id],0)]))}};
}
export function continuousWall(parts,x,s,first){
 if(s.wallContinuity==null||s.wallContinuity===''||s.wallContinuity==='strips')return null;
 if(s.wallContinuity!=='continuous')throw Error('Unknown axial wall model.');
 const g=parts[0].b.geometry,n=parts[0].b.local.shellModes;
 if(parts.some(p=>!p.m.wall||p.b.local.shellModes!==n||p.b.geometry.pipeNu!==g.pipeNu))throw Error('Continuous wall requires two modal bands on a common material and harmonic order.');
 const grid=mesh(x,s);if(s.leftExtension<parts[0].b.geometry.width/2||s.rightExtension<parts[1].b.geometry.width/2)throw Error('Continuous wall end extensions must cover each contact half-width.');
 if(x[1]-x[0]<(parts[0].b.geometry.width+parts[1].b.geometry.width)/2)throw Error('Continuous wall requires nonoverlapping band contact strips.');
 const blocks=[],warping=[[],[]];let next=first;
 for(const harmonic of [0,...Array.from({length:n-1},(_,j)=>j+2)]){
 const model=wallHarmonic(g,grid,harmonic);
 for(const phase of harmonic?['cos','sin']:['mean']){
 const ids=parts.flatMap((p,j)=>{const modes=p.m.wall.modes.filter(q=>q.n===harmonic&&q.phase===phase).map(q=>p.offset+q.id);if(harmonic){const id=next++;warping[j].push({id,n:harmonic,phase});modes.push(id)}return modes});
 blocks.push({model,phase,ids});
 }
 }
 return {blocks,warping,next,grid,g,warning:'Axially continuous linear modal wall; contact integrated at band centre stations. Mean radial/axial bending uses plane-stress cylinder compliance; mean axial/twist and n=1 are carried by the beam. Non-axisymmetric membrane/bending/twist and axial warping retained. Thin-wall midsurface kinematics, no through-wall indentation, pressure stiffening, full end/liner 3D geometry or mean Poisson coupling to beam. End restraint and axial mesh are explicit.'};
}
export function wallAxialShape(m,j,theta){return m?m.warping[j].map(q=>[q.id,Math[q.phase](q.n*theta)]):[]}
export function continuousResult(m,u,j,contacts){
 const g=m.g,station=m.grid.stations[j],coefficients=[],samples=[];
 for(const b of m.blocks){const n=b.model.n,values=b.ids.map(i=>u[i]),k=b.model.K.map(row=>dot(row,values)),d=n?3:1;
 for(let i=0;i<d;i++)coefficients.push({n,phase:b.phase,component:['radial','tangent','axial'][i],displacement:values[j*d+i],generalizedReaction:k[j*d+i]});
 // At a concentrated band force station use both one-sided strain samples.
 samples.push({n,phase:b.phase,left:b.model.sample(values,station-1,1),right:b.model.sample(values,station,0)});
 }
 const r=g.radius-g.pipeThickness/2,ri=g.radius-g.pipeThickness,t=g.pipeThickness,E=g.pipeE,nu=g.pipeNu,C=g.radius/E*((g.radius**2+ri**2)/(g.radius**2-ri**2)-nu),mean=coefficients[0].displacement,pressure=-mean/C,meanInner=-2*pressure*g.radius**2/(g.radius**2-ri**2),meanOuter=-pressure*(g.radius**2+ri**2)/(g.radius**2-ri**2),points=[];
 for(const p of contacts){const theta=p.theta;for(const side of ['left','right']){let w=0,ex=0,et=0,gamma=0,kx=0,kt=0,twist=0;
 for(const b of samples){const q=b[side],a=b.n?Math[b.phase](b.n*theta):1,beta=b.phase==='cos'?Math.sin(b.n*theta):-Math.cos(b.n*theta);w+=q.w*a;kx+=q.kx*a;if(b.n){ex+=q.ex*a;et+=q.et*a;kt+=q.kt*a;gamma+=q.gamma*beta;twist+=q.twist*beta}}
 const stress=(z,base)=>{const axial=E/(1-nu*nu)*(ex+z*kx+nu*(et+z*kt)),hoop=base+E/(1-nu*nu)*(et+z*kt+nu*(ex+z*kx)),shear=E/(2*(1+nu))*(gamma+z*twist);return {axial,hoop,shear,equivalent:Math.sqrt(Math.max(0,axial*axial+hoop*hoop-axial*hoop+3*shear*shear))}};
 const inner=stress(-t/2,meanInner),outer=stress(t/2,meanOuter);points.push({angle:theta*180/Math.PI,side,radialDisplacement:w,innerHoop:inner.hoop,outerHoop:outer.hoop,inner,outer});}}
 return {coefficients,meanDisplacement:mean,meanPressure:null,mode2Ovality:4*Math.hypot(...coefficients.filter(q=>q.n===2&&q.component==='radial').map(q=>q.displacement)),points,peakSampledHoop:Math.max(...points.flatMap(p=>[Math.abs(p.innerHoop),Math.abs(p.outerHoop)])),peakSampledEquivalent:Math.max(...points.flatMap(p=>[p.inner.equivalent,p.outer.equivalent])),maxSampledRadialRatio:Math.max(...points.map(p=>Math.abs(p.radialDisplacement)))/r,warning:m.warning};
}
