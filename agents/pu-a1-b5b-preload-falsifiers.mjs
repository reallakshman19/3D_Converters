import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
function auditPreload(html){
 const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)],src=id=>scripts.find(s=>s[1].includes('id="'+id+'"'))[2],clone=v=>JSON.parse(JSON.stringify(v));
 const A=new Function("self",src("worker-source")+";return {DATA}")({}), x=A.DATA.initial;
 const P=new Function("self","structuredClone",src("rg-worker-source")+"\n"+src("pl-math-source")+"\n"+src("pl-coupled-source")+";return {PLCoupled,PLMath,PLReplay}")({},clone);
 const R=new Function("self","structuredClone",src("rg-worker-source")+";return {RGSolver,PLReplay}")({},clone);
  function cfg(wall,pressure,bc){return {geometry:{...x,section:"L80x80x8",sectionData:A.DATA.sections.find(s=>s[0]==="L80x80x8"),fit_mode:"Fitted",memberModel:"Flexible beam",physical_bolts:1,nbolt:1,carrierWall:wall,carrierWidth:40,carrierHarmonics:32,carrierPi:pressure,carrierPo:0,carrierPressureEnds:"Closed ends",carrierTemperature:80,carrierSpanLeft:1000,carrierSpanRight:1500,carrierBendingBC:"Simply supported",carrierTorsionBC:bc,carrierBaseN:500,carrierBaseMx:30000,carrierBaseMy:-10000,carrierBaseT:2000},materials:{E:200000,memberE:210000,memberSm:141,nu:.3,Sy:248.211263,Sm:148.9267578,density:7850,memberDensity:7850,eff_ext:x.eff_ext,eff_int:x.eff_int,tau_ext:x.tau_ext,tau_int:x.tau_int,washerSm:141,carrierE:200000,carrierNu:.3,carrierSm:120},preload:{method:"force",force_kN:2,left_N:null,right_N:null,schedule:"simultaneous",installFriction:"frictionless"},loads:{payload:.15,positions:[350,500,750],weights:[100,0,0],gravity:9.80665,memberGravityFraction:1,plateGravityFraction:1,loadY:-x.carrier_od/2,vertical_kN:0,torque_kNm:0,mode:"payload",direction:"positive",reverse:"no"},contact:{muUpper:.6,muLower:.6,kn:1000,kt:1000,lowerKn:100000,lowerKt:100000,guideClearance_mm:0},analysis:{segments:24,steps:8,iterations:80,forceTol:.001,minStep:1e-5,maxAngle_deg:1,rotationLimit_deg:.5,eventStep:.001,saturationLimit:.98,plateauTol_pct:2,plateauSpan_deg:.25}}}
 const seed=scripts.find(s=>s[2].includes("const seed=()=>({schemaVersion:'PL-R01'")).map? scripts.find(s=>s[2].includes("const seed=()=>({schemaVersion:'PL-R01'"))[2].split("\n").find(l=>l.includes("const seed=()=>({schemaVersion:'PL-R01'")):null;
 const base=new Function(seed+";return seed()")(),rows=[],replays=[],scalar=[];
 for(const model of ["Rigid reference","Flexible beam"]){
  const rg=cfg(5,0,"Both restrained");rg.geometry.memberModel=model;rg.analysis.segments=12;rg.analysis.steps=4;rg.loads.payload=.05;
  let receipt;
  for(const mode of ["target","turn","unknown"]){
   const c={...clone(base),rg:clone(rg),model:"coupled",d:rg.geometry.rod_d,pitch:rg.geometry.pitch,mode:mode==="unknown"?"target":mode,initial:mode==="unknown"?"unknown":"force",F0:1000,initialRight:1000,target:1500,targetRight:1500,angle:0,rightAngle:0,autoReduce:false,installFriction:"frictionless"};
   const v=P.PLCoupled.run(c),f=v.steps||[],known=mode!=="unknown";
   const checks=known?{CF01:!!v.completed,CF02:f.every(s=>s.seatOpen.every((o,i)=>!o||s.leg_N[i]<=.001)),CF03:f.every(s=>s.forceError_N<=.05&&Math.abs(s.momentError_Nmm)<=10),...(mode==="target"?{CF04:v.F?.every(z=>Math.abs(z-1500)<=.1)}:{CF05:v.F?.every((z,i)=>Math.abs(z-v.F0[i])<=.1)}),GF01:!!v.installedState,GF02:v.installedState?.forces.every((z,i)=>z===v.F[i])}:{GF03:f.length===0&&!v.installedState&&v.warnings.some(w=>w.includes("Unknown initial force remains unknown"))};
   rows.push({model,mode,F:v.F??null,F0:v.F0??null,angle:v.angle??null,completed:v.completed??null,steps:f.length,receipt:!!v.installedState,maxForce:f.length?Math.max(...f.map(s=>s.forceError_N)):null,maxMoment:f.length?Math.max(...f.map(s=>Math.abs(s.momentError_Nmm))):null,warnings:v.warnings,checks});
   if(mode==="target")receipt=v.installedState;
  }
  for(const changed of [false,true]){
   const q=clone(rg);q.preload.left_N=receipt.forces[0];q.preload.right_N=receipt.forces[1];q.preload.installFriction=receipt.installFriction;q.portProvenance={preloadTransfer:{installedState:clone(receipt)}};
   if(changed)q.geometry.carrierWall=6;
   const v=R.RGSolver.run(q),installation=v.steps.filter(s=>s.stage==="Installation");
   replays.push({model,changed,steps:v.steps.length,status:v.status,replay:v.installedReplay,installCount:installation.length,installedLeg:v.installed?.leg_N,checks:{GF04:v.installedReplay?.ok===!changed,GF05:changed?installation.length>1:installation.length===1,CF06:!!v.installed&&v.installed.leg_N.every((f,i)=>Math.abs(f-receipt.forces[i])<=.01)}});
  }
 }
 for(const initial of ["force","unknown"]){const c={...clone(base),initial,autoReduce:false},v=P.PLMath.calculate(c);scalar.push({initial,F0:v.F0,F:v.F,angle:v.angle,warnings:v.warnings,check:initial==="force"?Math.abs(v.F-c.target)<=1e-7:!Number.isFinite(v.F0)&&!Number.isFinite(v.angle)});}
 return {rows,replays,scalar,scope:"Exact production kernels, not browser; zero-turn test and target use known 1 kN per leg; unknown starting state remains unassessed."};
}

const path=process.argv[2]||fileURLToPath(new URL('../converters/engineering-calculations/supports/pu-a1-r10.html',import.meta.url));
console.log(JSON.stringify(auditPreload(readFileSync(path,'utf8')),null,2));
