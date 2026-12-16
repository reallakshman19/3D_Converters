// Run from repository root: node converters/engineering-calculations/supports/pu-a1-external/mechanism-verification.cjs
const fs=require("node:fs");
function benchmark(html){
const w=html.match(/<script id="rg-worker-source"[^>]*>([\s\S]*?)<\/script>/)?.[1];if(!w)throw Error("Production worker missing");
const get=(a,b)=>w.slice(w.indexOf("function "+a+"("),w.indexOf("function "+b+"("));
const {carrierAudit,transverseSeat,sectionChecks}=new Function(get("carrierAudit","sectionChecks")+get("transverseSeat","hardwareAudit")+get("sectionChecks","ringFeedback")+";return {carrierAudit,transverseSeat,sectionChecks}")();
const pi=Math.PI,rel=(a,b)=>Math.abs(a-b)/Math.max(Math.abs(b),1e-12),rows=[],checks=[];
const check=(id,pass)=>checks.push({id,pass:!!pass});
// Explicit analytical test fixtures; no default or experimental-input claims.
function ring(R,t,B,E,P,n=128,angle=0){return carrierAudit({geometry:{carrier_od:2*R,carrierWall:t,carrierWidth:B,carrierHarmonics:n,carrierPi:0,carrierPo:0,carrierPressureEnds:"Open ends"},materials:{carrierE:E}},[angle,angle+pi].map(a=>({x:R*Math.cos(a),y:R*Math.sin(a),normal:P,tangent:0})));}
for(const [i,[R,t,B,E,P]] of [[100,4,50,200000,100],[150,6,80,193000,300],[200,8,100,210000,500]].entries()){
const ref=(pi/4-.5)*P*(R-t/2)**3/(E*B*t**3/12),a=ring(R,t,B,E,P),v=a.local.diameterSpread_mm;
rows.push({id:"RING-"+(i+1),method:"carrierAudit",quantity:"diameter spread",unit:"mm",inputs:{R,t,B,E,P,harmonics:128},reference:ref,app:v,error_pct:100*(v/ref-1),basis:"Castigliano analytical"});
check("ring-reference-"+i,rel(v,ref)<1e-5);check("ring-force-"+i,Math.hypot(...a.force_N)<1e-9);check("ring-linearity-"+i,rel(ring(R,t,B,E,P*2).local.diameterSpread_mm,2*v)<1e-10);check("ring-rotation-"+i,rel(ring(R,t,B,E,P,128,pi/2).local.diameterSpread_mm,v)<1e-10);check("ring-convergence-"+i,rel(v,ref)<rel(ring(R,t,B,E,P,8).local.diameterSpread_mm,ref));
}
// Independent strip quadrature; does not use production disk-moment formulas.
function seatReference(P,theta,Kf,Kr,k,ri,ro){
const dx=2*ro/4096,xs=Array.from({length:4096},(_,i)=>-ro+(i+.5)*dx),areas=xs.map(x=>2*(Math.sqrt(Math.max(0,ro*ro-x*x))-Math.sqrt(Math.max(0,ri*ri-x*x)))*dx);
function contact(beta){let lo=-k*beta*ro,hi=P/(pi*(ro*ro-ri*ri))+k*beta*ro;
function integral(p0){let f=0,m=0,a=0;for(let i=0;i<xs.length;i++){const p=Math.max(0,p0+k*beta*xs[i]);f+=p*areas[i];m+=p*areas[i]*xs[i];if(p>0)a+=areas[i];}return {f,m,a,p0};}
for(let j=0;j<45;j++){const mid=(lo+hi)/2;if(integral(mid).f>P)hi=mid;else lo=mid;}return integral((lo+hi)/2);}
let lo=0,hi=Math.abs(theta);for(let j=0;j<45;j++){const b=(lo+hi)/2,v=contact(b);if(b+v.m*(1/Kf+1/Kr)>Math.abs(theta))hi=b;else lo=b;}
const b=(lo+hi)/2,v=contact(b);return {force_N:v.f,moment_Nmm:Math.sign(theta)*v.m,maxPressure_MPa:Math.max(0,v.p0+k*b*ro),contactFraction:v.a/(pi*(ro*ro-ri*ri))};}
const P=10000,Kf=1e8,Kr=2e8,k=1000,ri=8,ro=16;
for(const [i,theta] of [0,.001,.02].entries()){
const a=transverseSeat(P,theta,Kf,Kr,k,ri,ro),b=seatReference(P,theta,Kf,Kr,k,ri,ro);
rows.push({id:"SEAT-"+(i+1),method:"transverseSeat",quantity:"peak pressure",unit:"MPa",inputs:{P,theta,Kf,Kr,k,ri,ro},reference:b.maxPressure_MPa,app:a.maxPressure_MPa,error_pct:100*(a.maxPressure_MPa/b.maxPressure_MPa-1),contactFraction:a.contactFraction,detail:{production:a,independent:b},basis:"independent strip quadrature"});
check("seat-force-"+i,rel(a.force_N,P)<1e-10&&rel(b.force_N,P)<1e-8);check("seat-angle-"+i,Math.abs(a.angleResidual_rad)<1e-10);check("seat-pressure-"+i,rel(a.maxPressure_MPa,b.maxPressure_MPa)<1e-3&&a.minPressure_MPa>=0);check("seat-moment-"+i,Math.abs(a.moment_Nmm-b.moment_Nmm)<Math.max(1,Math.abs(b.moment_Nmm)*1e-3));check("seat-area-"+i,Math.abs(a.contactFraction-b.contactFraction)<.003);}
const s=transverseSeat(P,.02,Kf,Kr,k,ri,ro),rev=transverseSeat(P,-.02,Kf,Kr,k,ri,ro);
check("seat-lift-off",!s.fullContact&&s.contactFraction<1&&s.minPressure_MPa===0);check("seat-reversal",Math.abs(s.moment_Nmm+rev.moment_Nmm)<1e-8&&s.maxPressure_MPa===rev.maxPressure_MPa);check("seat-zero-force",transverseSeat(0,.02,Kf,Kr,k,ri,ro).contactFraction===0);
// Prescribed section actions (not assembly loads); independently integrate the curved neutral axis.
for(const [i,[d,N,V,M,curved]] of [[16,5000,1000,20000,true],[16,5000,2000,30000,false],[12,5000,2000,30000,false]].entries()){
const A=pi*d*d/4,I=pi*d**4/64,r=60,a=d/2,root=12,m={els:[{i:0,j:1,d,A,I}],arc:curved?[0,1]:[],root,r};
const key=curved?"crown":d===root?"thread":"shank",out=sectionChecks({geometry:{sectionData:null},materials:{Sm:150}},m,{},[],[],[{i:0,j:1,N,V,M1:M,M2:M}])[key];
let inv=0,ar=0;const dx=2*a/16384;for(let j=0;j<16384;j++){const x=-a+(j+.5)*dx,dA=2*Math.sqrt(a*a-x*x)*dx;inv+=dA/(r+x);ar+=dA;}
const rn=ar/inv,ec=r-rn,coef=curved?Math.max(Math.abs(rn/(r-a)-1),Math.abs(rn/(r+a)-1))/(A*ec):a/I,ref=Math.hypot(Math.abs(N)/A+Math.abs(M)*coef,Math.sqrt(3)*4*Math.abs(V)/(3*A));
rows.push({id:"SECTION-"+(i+1),method:"sectionChecks",quantity:key+" nominal elastic stress",unit:"MPa",inputs:{d,N,V,M,r,studyStress_MPa:150},reference:ref,app:out.stress_MPa,error_pct:100*(out.stress_MPa/ref-1),basis:"independent nominal section action"});check("section-"+key,rel(out.stress_MPa,ref)<1e-5);}
check("general-finite",rows.every(r=>Number.isFinite(r.error_pct)));check("general-unique-ids",new Set(rows.map(r=>r.id)).size===rows.length);
return {schema:"PU-A1-mechanism-verification-1",scope:"Analytical component verification; no physical assembly or fracture validation",rows,checks,passed:checks.filter(c=>c.pass).length,total:checks.length};
}
const result=benchmark(fs.readFileSync("converters/engineering-calculations/supports/pu-a1-r10.html","utf8"));
console.log(JSON.stringify(result,null,2));if(result.passed!==result.total)process.exitCode=1;
