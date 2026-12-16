import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
function auditB5(html){
 const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)],src=id=>scripts.find(s=>s[1].includes('id="'+id+'"'))[2];for(const s of scripts)new Function(s[2]);
 const A=new Function("self",src("worker-source")+";return {DATA}")({}),RG=new Function("self","structuredClone",src("rg-worker-source")+";return {RGSolver,RG}")({},v=>JSON.parse(JSON.stringify(v)));
 const x=A.DATA.initial,rows=[],checks={CF01:[],CF02:[],CF03:[],CF04:[],CF05:[],GF01:[],GF02:[],GF03:[]};
  function cfg(wall,pressure,bc){return {geometry:{...x,section:"L80x80x8",sectionData:A.DATA.sections.find(s=>s[0]==="L80x80x8"),fit_mode:"Fitted",memberModel:"Flexible beam",physical_bolts:1,nbolt:1,carrierWall:wall,carrierWidth:40,carrierHarmonics:32,carrierPi:pressure,carrierPo:0,carrierPressureEnds:"Closed ends",carrierTemperature:80,carrierSpanLeft:1000,carrierSpanRight:1500,carrierBendingBC:"Simply supported",carrierTorsionBC:bc,carrierBaseN:500,carrierBaseMx:30000,carrierBaseMy:-10000,carrierBaseT:2000},materials:{E:200000,memberE:210000,memberSm:141,nu:.3,Sy:248.211263,Sm:148.9267578,density:7850,memberDensity:7850,eff_ext:x.eff_ext,eff_int:x.eff_int,tau_ext:x.tau_ext,tau_int:x.tau_int,washerSm:141,carrierE:200000,carrierNu:.3,carrierSm:120},preload:{method:"force",force_kN:2,left_N:null,right_N:null,schedule:"simultaneous",installFriction:"frictionless"},loads:{payload:.15,positions:[350,500,750],weights:[100,0,0],gravity:9.80665,memberGravityFraction:1,plateGravityFraction:1,loadY:-x.carrier_od/2,vertical_kN:0,torque_kNm:0,mode:"payload",direction:"positive",reverse:"no"},contact:{muUpper:.6,muLower:.6,kn:1000,kt:1000,lowerKn:100000,lowerKt:100000,guideClearance_mm:0},analysis:{segments:24,steps:8,iterations:80,forceTol:.001,minStep:1e-5,maxAngle_deg:1,rotationLimit_deg:.5,eventStep:.001,saturationLimit:.98,plateauTol_pct:2,plateauSpan_deg:.25}}}
 const check=(id,ok,label)=>checks[id].push({ok:!!ok,label});
 const eq=[...new Set(html.match(/EQ-\d\d/g))].sort();
 for(const fit of ["Nominal","Fitted"])for(const model of ["Rigid reference","Flexible beam"])for(const kind of ["baseline","blank wall","unrestrained","thin wall","short thread"].slice(0,model==="Rigid reference"?4:5)){
  const c=cfg(5,2,"Both restrained");c.geometry.fit_mode=fit;c.geometry.memberModel=model;c.analysis.segments=12;c.loads.payload=.05;c.analysis.steps=4;
  if(kind==="blank wall")delete c.geometry.carrierWall;
  if(kind==="unrestrained")c.geometry.carrierTorsionBC="Unrestrained";
  if(kind==="thin wall")c.geometry.carrierWall=3;
  if(kind==="short thread")c.geometry.engagement=3;
  const v=RG.RGSolver.run(c),s=v.steps.at(-1),label=[fit,model,kind].join(" / "),a=s?.carrierAudit;
  const f=Math.max(0,...v.steps.map(z=>z.forceError_N)),m=Math.max(0,...v.steps.map(z=>Math.abs(z.momentError_Nmm)));
  check("CF01",!!s&&f<=.05&&m<=10,label);
  check("CF02",v.steps.every(z=>z.seatOpen.every((o,j)=>!o||Math.abs(z.leg_N[j])<=c.analysis.forceTol)),label);
  const localOver=v.steps.some(z=>z.carrierAudit?.local?.screenUtilization>1),globalOver=v.steps.some(z=>z.carrierAudit?.global?.combined?.utilization>1);
  check("CF03",(!localOver||v.warnings.some(w=>w.includes("Carrier local hoop screen exceeded")))&&(!globalOver||v.warnings.some(w=>w.includes("Carrier global elastic screen exceeded"))),label);
  check("CF04",kind!=="blank wall"||v.steps.every(z=>z.carrierAudit?.local==null&&z.carrierAudit?.global==null&&z.carrierAudit?.pressure==null),label);
  check("CF05",kind!=="unrestrained"||v.steps.every(z=>Math.abs(z.carrierAudit?.torque_Nmm??0)<.01||z.carrierAudit?.global?.combined==null),label);
  check("GF03",v.steps.every(z=>(z.carrierAudit?.warnings||[]).every(w=>v.warnings.some(q=>q.startsWith("Carrier path: "+w+" First observed: ")))),label);
  const encoded=JSON.stringify({case:c,result:v}),decoded=JSON.parse(encoded);
  check("GF01",decoded.result.status===v.status&&decoded.result.steps.length===v.steps.length&&JSON.stringify(decoded.result.warnings)===JSON.stringify(v.warnings)&&JSON.stringify(decoded.result.final?.carrierAudit)===JSON.stringify(v.final?.carrierAudit),label);
  const keys=Object.keys(v.steps[0]||{});
  check("GF02",v.steps.every(z=>keys.every(k=>Object.hasOwn(z,k)))&&eq.length===24,label);
  rows.push({label,status:v.status,termination:v.termination,steps:v.steps.length,forceResidual_N:f,momentResidual_Nmm:m,localOver,globalOver,warnings:v.warnings,carrierWarnings:a?.warnings,finalPayload:s?.payload_kN});
 }
 return {rows,checks,eq,scope:"Actual RG kernel; JSON serialization and CSV field schema only, not browser/export UI. B4 12 separate exact-path replay plus these 18 configurations."};
}

const path=process.argv[2]||fileURLToPath(new URL('../converters/engineering-calculations/supports/pu-a1-r10.html',import.meta.url));
console.log(JSON.stringify(auditB5(readFileSync(path,'utf8')),null,2));
