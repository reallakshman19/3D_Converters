/* Progressive inclined seat: independent annulus integration and actual assembly paths. */
const fs=require('node:fs'),cp=require('node:child_process');
const app="converters/engineering-calculations/supports/pu-a1-r10.html",base="e1461877a81835f374e559c2b3d52875dd043406";
const verify=function verify(current,baseline,fixture){
 const clone=x=>JSON.parse(JSON.stringify(x)),ex=(h,id)=>h.match(new RegExp('<script[^>]*id="'+id+'"[^>]*>([\\s\\S]*?)<\\/script>'))[1],worker=h=>new Function("self","structuredClone",ex(h,"rg-worker-source")+"\nreturn RGSolver;")({},clone),a=worker(current),b=worker(baseline),checks=[],rows=[],assemblies=[],test=(id,pass,detail)=>checks.push({id,pass:!!pass,detail});
 function input(L,R,k=100,Kr=1e5){const c=clone(fixture);c.analysis.segments=8;c.materials.transverseK=Kr;c.materials.transverseSeatK=k;c.materials.seatCoupling="Progressive inclined seat";c.materials.seatTiltLeft_deg=L;c.materials.seatTiltRight_deg=R;return c;}
 function independent(P,s,j){
  const {ri_mm:ri,ro_mm:ro,seatK_N_mm3:k,rodRotationalK_Nmm_rad:Kr,EI_Nmm2:EI,lever_mm:L}=s,theta0=s.initialTilt_rad[j],Kf=EI/L,Caa=L**3/(3*EI),Cat=L**2/(2*EI),theta=theta0+P*Cat,S=Kr>0?1/Kf+1/Kr:0,n=2048,dx=2*ro/n,pts=Array.from({length:n},(_,i)=>{const x=-ro+(i+.5)*dx;return [x,2*(Math.sqrt(Math.max(0,ro*ro-x*x))-Math.sqrt(Math.max(0,ri*ri-x*x)))*dx];});
  function at(beta){let lo=-Math.abs(beta)*ro,hi=P/(k*Math.PI*(ro*ro-ri*ri))+Math.abs(beta)*ro;for(let i=0;i<40;i++){let d=(lo+hi)/2,F=0;for(const [x,w] of pts)F+=Math.max(0,k*(d+beta*x))*w;if(F>P)hi=d;else lo=d;}let d=(lo+hi)/2,M=0,F=0,U=0;for(const [x,w] of pts){const p=Math.max(0,k*(d+beta*x));F+=p*w;M+=p*x*w;U+=p*p*w/(2*k);}return {d,M,F,U};}
  let q;if(Kr===0)q=at(0);else{let lo=Math.min(0,theta),hi=Math.max(0,theta);for(let i=0;i<40;i++){const v=(lo+hi)/2,z=at(v);if(v+S*z.M>theta)hi=v;else lo=v;}q=at((lo+hi)/2);}
  return {d:P*Caa-q.M*Cat+q.d+(Kr>0?Math.abs(theta0)*ro:0),M:q.M,energy:.5*(P*P*Caa-2*P*q.M*Cat+q.M*q.M/Kf+(Kr>0?q.M*q.M/Kr:0))+q.U};
 }
 for(const [i,[angle,k,Kr]] of [[0,100,1e5],[.2,100,1e5],[-.2,100,1e5],[.5,10000,1e9],[-.5,10000,1e9],[.5,100,0]].entries()){
  const m=a.model(input(angle,angle,k,Kr));for(const P of [50,500,2000,5000]){let v=m.seatProfile(P,0),q=independent(P,m.seatCompliance,0),h=P*1e-4,p=m.seatProfile(P+h,0),l=m.seatProfile(P-h,0),dd=(p.displacement_mm-l.displacement_mm)/(2*h),du=(p.energy_Nmm-l.energy_Nmm)/(2*h);rows.push({i,angle,k,Kr,P,d:v.displacement_mm,M:v.moment_Nmm,area:v.contactFraction,pressure:v.maxPressure_MPa,tangent:v.tangent_mm_N,energy:v.energy_Nmm,forceResidual:v.forceResidual_N,angleResidual:v.angleResidual_rad,quadratureRelative:Math.max(Math.abs(v.displacement_mm-q.d)/Math.max(1e-6,Math.abs(q.d)),Math.abs(v.moment_Nmm-q.M)/Math.max(1,Math.abs(q.M)),Math.abs(v.energy_Nmm-q.energy)/Math.max(1e-6,q.energy)),derivativeRelative:Math.abs(dd-v.tangent_mm_N)/v.tangent_mm_N,workRelative:Math.abs(du-P*v.tangent_mm_N)/Math.max(1e-8,P*v.tangent_mm_N)});}
 }
 test("CF1-six substructures / 24 independent pressure integrations",rows.length===24&&rows.every(r=>r.quadratureRelative<.003&&Math.abs(r.forceResidual)<1e-5&&Math.abs(r.angleResidual)<1e-8),rows);
 test("CF2-local tangent and energy derivative",rows.every(r=>r.tangent>0&&r.derivativeRelative<.0001&&r.workRelative<.0001),rows);
 test("CF3-zero inclination / partial and full contact",rows.filter(r=>r.i===0).every(r=>Math.abs(r.d/r.P-a.model(input(0,0)).seatCompliance.compliance_mm_N)<1e-12)&&rows.some(r=>r.area<.9)&&rows.some(r=>r.area===1)&&rows.some(r=>r.M<0),rows.map(r=>[r.i,r.P,r.area]));
 for(const [i,[L,R,k,Kr]] of [[0,0,100,1e5],[.2,-.2,100,1e5],[.1,.4,100,1e5],[-.3,.3,1000,1e6],[.3,.3,100,0],[.2,-.2,100,1e5]].entries()){
  let c=input(L,R,k,Kr);if(i===5){c.loads.mode="rotation";c.loads.vertical_kN=.05;c.loads.reverse="yes";c.analysis.maxAngle_deg=.05;}
  let legacy=clone(c);legacy.materials.seatCoupling="Coupled axial compliance";delete legacy.materials.seatTiltLeft_deg;delete legacy.materials.seatTiltRight_deg;
  let r=a.run(c),old=b.run(legacy),now=a.run(legacy),maxCompat=0,maxForce=0,maxOpen=0,minEnergy=Infinity,profiles=0;
  for(const x of r.steps??[]){const z=x.sectionAudit?.seatFeedback;if(!z?.profiles)continue;profiles+=z.profiles.length;maxCompat=Math.max(maxCompat,...z.compatibilityError_mm.map(Math.abs));maxForce=Math.max(maxForce,x.forceError_N);minEnergy=Math.min(minEnergy,z.energy_Nmm);for(let j=0;j<2;j++)if(x.seatOpen[j])maxOpen=Math.max(maxOpen,Math.abs(z.displacement_mm[j]),Math.abs(x.leg_N[j]));}
  assemblies.push({i,L,R,status:r.status,steps:r.steps?.length,profiles,maxCompat,maxForce,maxOpen,minEnergy,work:r.energy?.relative??null,legacyExact:JSON.stringify(old)===JSON.stringify(now),oldLeg:old.steps?.at(-1)?.leg_N,newLeg:r.steps?.at(-1)?.leg_N,area:r.final?.sectionAudit?.seatFeedback?.profiles?.map(p=>p.contactFraction),stress:r.steps?.at(-1)?.maxStress_MPa});
 }
 test("CF4-six complete actual assembly paths",assemblies.every(r=>r.status==="Completed selected path"&&r.profiles>0&&r.maxCompat<1e-6&&r.maxForce<.01&&r.minEnergy>=-1e-9&&r.maxOpen<.001&&r.work<.02),assemblies);
 let invalid=input(null,.2),bad=a.run(invalid);test("CF5-explicit missing angle warning",bad.status==="Completed selected path"&&bad.final?.sectionAudit?.seatFeedback?.active===false&&bad.warnings.some(s=>s.includes("Requested coupled seat unassessed")),bad.warnings);
 test("GF1-six legacy mechanical results exactly preserved",assemblies.every(r=>r.legacyExact),assemblies.map(r=>r.legacyExact));
 const c=input(.2,-.2),r=a.run(c),p=a.run(c,()=>{},{pauseAfter:"Gravity"}),z=a.run(c,()=>{},{resume:p.checkpoint}),norm=q=>{const {checkpointReplay,warnings,...rest}=q;return JSON.stringify(rest)};
 test("GF2-progressive accepted state checkpoint replay",p.status==="Paused at accepted stage"&&z.checkpointReplay?.ok&&norm(r)===norm(z),z.checkpointReplay);
 return {schema:"progressive-seat-verification-1",scope:"Actual reduced elastic model and independent quadrature, not experimental validation",checks,rows,assemblies,passed:checks.filter(x=>x.pass).length,total:checks.length};
};
const r=verify(fs.readFileSync(app,'utf8'),cp.execFileSync('git',['show',base+':'+app],{encoding:'utf8',maxBuffer:5000000}),JSON.parse(fs.readFileSync(__dirname+'/history-fixture.json','utf8')));console.log(JSON.stringify(r,null,2));if(r.passed!==r.total)process.exitCode=1;
