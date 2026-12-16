/* Reusable explicit mechanical response and accepted-state work operators. N, mm, MPa, rad. */
/* COMMON-FEA:signedRodFibres:BEGIN */
function signedRodFibres(N,M,A,I,a,R){
 // Signed moment convention: positive M tensions the inner fibre.
 if(![N,M,A,I,a].every(Number.isFinite)||A<=0||I<=0||a<=0||!(R===null||Number.isFinite(R)&&R>a))return null;
 const axial=N/A;let inner,outer,neutralRadius=null;
 if(R===null){inner=M*a/I;outer=-inner;}
 else {const e=a*a/(2*(R+Math.sqrt(R*R-a*a)));neutralRadius=R-e;
  inner=M*(a-e)/(A*e*(R-a));outer=M*(-a-e)/(A*e*(R+a));}
 return {axial_MPa:axial,innerNormal_MPa:axial+inner,outerNormal_MPa:axial+outer,peakAbsNormal_MPa:Math.max(Math.abs(axial+inner),Math.abs(axial+outer)),neutralRadius_mm:neutralRadius,convention:'Positive signed section moment tensions inner fibre. Normal stress only; existing conservative combined screen retained.'};
}
/* COMMON-FEA:signedRodFibres:END */
/* COMMON-FEA:terminalBiaxialStress:BEGIN */
function terminalBiaxialStress(N,V,Mplane,Mtrans,d,A,I,limit){
 // Nominal circular section at the equivalent rod/seat cut. Transverse
 // moment is the recovered bearing reaction, not applied torque or thread shear.
 if(![N,V,Mplane,Mtrans,d,A,I].every(Number.isFinite)||d<=0||A<=0||I<=0)return null;
 const axial=N/A,bend=Math.hypot(Mplane,Mtrans)*d/(2*I),shear=4*Math.abs(V)/(3*A),normal=[axial-bend,axial+bend],peak=Math.max(...normal.map(Math.abs)),screen=Math.hypot(peak,Math.sqrt(3)*shear);
 return {axial_N:N,shear_N:V,planarMoment_Nmm:Mplane,transverseMoment_Nmm:Mtrans,diameter_mm:d,area_mm2:A,inertia_mm4:I,axial_MPa:axial,bending_MPa:bend,shear_MPa:shear,minNormal_MPa:normal[0],maxNormal_MPa:normal[1],peakNormal_MPa:peak,stress_MPa:screen,utilization:Number.isFinite(limit)&&limit>0?screen/limit:null};
}
/* COMMON-FEA:terminalBiaxialStress:END */
/* COMMON-FEA:externalIncrementWork:BEGIN */
function externalIncrementWork(previous,current){
 // Integrate matching physical application points; missing nonzero endpoint is unknown.
 const valid=v=>v&&Array.isArray(v.F)&&Array.isArray(v.p)&&v.F.length===2&&v.p.length===2&&[...v.F,...v.p].every(Number.isFinite);
 const p=new Map(),q=new Map(),unknown=[];let work=0;
 for(const [items,map] of [[previous,p],[current,q]])for(const v of items){
  if(!valid(v)||typeof v.key!=='string'||map.has(v.key)){unknown.push(v?.key??'invalid');continue;}
  map.set(v.key,v);
 }
 for(const [key,b] of q){const a=p.get(key);if(!a){if(b.F.some(x=>x!==0))unknown.push(key);continue;}
  work+=(a.F[0]+b.F[0])/2*(b.p[0]-a.p[0])+(a.F[1]+b.F[1])/2*(b.p[1]-a.p[1]);
 }
 for(const [key,a] of p)if(!q.has(key)&&a.F.some(x=>x!==0))unknown.push(key);
 return {work_Nmm:work,unmatchedKeys:[...new Set(unknown)]};
}
/* COMMON-FEA:externalIncrementWork:END */
/* COMMON-FEA:ringSampleGrid:BEGIN */
function ringSampleGrid(owner,nmax,sample){
 // One bounded cache per isolated worker, exact sampling angles and order.
 const last=owner.sampleGrid;if(last&&last.nmax===nmax&&last.sample===sample)return last;
 const stride=nmax-1,cos=new Float64Array(sample*stride),sin=new Float64Array(sample*stride);
 for(let i=0;i<sample;i++){const a=2*Math.PI*i/sample;for(let n=2;n<=nmax;n++){const k=i*stride+n-2;cos[k]=Math.cos(n*a);sin[k]=Math.sin(n*a);}}
 return owner.sampleGrid={nmax,sample,stride,cos,sin};
}
/* COMMON-FEA:ringSampleGrid:END */
if(typeof module!=='undefined'&&module.exports)module.exports={signedRodFibres,externalIncrementWork,ringSampleGrid};
