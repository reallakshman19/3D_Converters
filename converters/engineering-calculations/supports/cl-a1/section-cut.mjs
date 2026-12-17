import {shape,stress,material} from './continuum-fea.mjs';
// Integrate actual Q4 tractions at a physical vertical section. At a coincident
// element edge use the right-hand element only. No nodal smoothing or peak clipping.
export function sectionCut(c,r,x,collect=false){
 if(!Number.isFinite(x)||x<=0||x>=r.tipX)throw Error('Enter section coordinate strictly inside the mesh');
 const eps=1e-9*Math.max(1,r.tipX,c.depth),gp=[[-Math.sqrt(3/5),5/9],[0,8/9],[Math.sqrt(3/5),5/9]];let N=0,V=0,M=0,A=0,Q=0,I=0,intervals=0,peak=0;const samples=[];
 for(const [j,ids] of r.elements.entries()){
  const xy=ids.map(i=>r.nodes[i]),xs=xy.map(p=>p[0]);if(x<Math.min(...xs)-eps||x>=Math.max(...xs)-eps)continue;
  const yy=[];for(let k=0;k<4;k++){const [a,b]=[xy[k],xy[(k+1)%4]],dx=b[0]-a[0];if(Math.abs(dx)<eps){if(Math.abs(x-a[0])<eps)yy.push(a[1],b[1]);continue;}const t=(x-a[0])/dx;if(t>=-1e-10&&t<=1+1e-10)yy.push(a[1]+t*(b[1]-a[1]));}
  if(yy.length<2)continue;const lo=Math.min(...yy),hi=Math.max(...yy),half=(hi-lo)/2;if(half<=eps)continue;intervals++;
  const D=material(r.regions[j]==='weld'?{...c,E:c.weldE,nu:c.weldNu}:c),u=ids.flatMap(i=>[r.u[2*i],r.u[2*i+1]]);
  for(const [g,w] of gp){const y=(lo+hi)/2+g*half;let a=0,b=0,ok=false;for(let k=0;k<20;k++){const n=[(1-a)*(1-b),(1+a)*(1-b),(1+a)*(1+b),(1-a)*(1+b)].map(v=>v/4),da=[-(1-b),1-b,1+b,-(1+b)].map(v=>v/4),db=[-(1-a),-(1+a),1+a,1-a].map(v=>v/4),sum=(v,m)=>v.reduce((s,z,i)=>s+z*xy[i][m],0),rx=x-sum(n,0),ry=y-sum(n,1);if(Math.hypot(rx,ry)<eps){ok=true;break;}const j00=sum(da,0),j01=sum(db,0),j10=sum(da,1),j11=sum(db,1),det=j00*j11-j01*j10;if(!(det>0))break;a+=(j11*rx-j01*ry)/det;b+=(-j10*rx+j00*ry)/det;}if(!ok||Math.abs(a)>1+1e-6||Math.abs(b)>1+1e-6)throw Error('Section point inversion failed');
   const [sx,sy,txy]=stress(shape(a,b,xy).B,u,D),dA=c.width*half*w;if(collect)samples.push({y,dA,sx,sy,txy,region:r.regions[j]});N+=sx*dA;V+=txy*dA;M-=sx*y*dA;A+=dA;Q+=y*dA;I+=y*y*dA;peak=Math.max(peak,Math.abs(sx));}
 }
 if(!(A>0))throw Error('No section material intersects coordinate');const centroid=Q/A,Ic=I-Q*Q/A;return {x,area:A,centroid,Ic,N,V,M,centroidMoment:M+centroid*N,meanNormal:N/A,meanShear:V/A,peakAbsNormal:peak,intervals,...(collect?{samples}:{}),limitation:'Direct elastic stress integration along physical cut, one-sided at coincident element edges. Not a weld hot-spot stress or buckling/capacity check.'};
}
