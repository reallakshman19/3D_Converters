// One shared input set for all CL-A1 FEA checks. Pure data and mapping, no solver.
// Each check still receives exactly the case object it would get from its own panel.
export const MASTER_GROUPS=[
 ['pipe','Carrier pipe'],['clamp','Clamp band'],['loads','Pressures and split loads'],['install','Bolt closure and contact'],
 ['friction','Friction and slip history'],['local','Ear, web or weld strip'],['joint','Bolt hole, gusset or fillet'],['mesh','2D model and mesh']
];
const sel=(...o)=>o.map(v=>Array.isArray(v)?v:[v,v]);
const MODE=sel(['stress','Plane stress'],['strain','Plane strain']);
// [key,label,group,options]  options: undefined = number, 'json' = array, list = select
export const MASTER_FIELDS=[
 ['pipeRo','Pipe outer radius Rₒₚ (mm)','pipe'],['pipeRi','Pipe inner radius Rᵢₚ (mm)','pipe'],
 ['pipeE','Pipe Young modulus Eₚ (MPa)','pipe'],['pipeNu','Pipe Poisson ratio νₚ','pipe'],
 ['pipePi','Pipe internal pressure pᵢₚ (MPa)','pipe'],['pipePo','Pipe external (contact) pressure pₒₚ (MPa)','pipe'],
 ['clampRi','Clamp free inner radius Rᵢ꜀ (mm)','clamp'],['clampRo','Clamp outer radius Rₒ꜀ (mm)','clamp'],
 ['width','Axial band width b (mm)','clamp'],['clampE','Clamp Young modulus E꜀ (MPa)','clamp'],['clampNu','Clamp Poisson ratio ν꜀','clamp'],
 ['clampPi','Clamp inner pressure pᵢ꜀ (MPa)','loads'],['clampPo','Clamp outer pressure pₒ꜀ (MPa)','loads'],
 ['fLeft','Left cut-face force Fₗ (N)','loads'],['fRight','Right cut-face force Fᵣ (N)','loads'],
 ['profile','Cut-face traction profile','loads',sel(['uniform','Uniform distributed force'],['inverse-square','Inverse-square profile'])],
 ['betaLeft','Left traction coefficient βₗ (MPa·mm²)','loads'],['betaRight','Right traction coefficient βᵣ (MPa·mm²)','loads'],
 ['pipeMode','Pipe in the split-load check','loads',sel(['free-fit','Clamp only'],['explicit-pipe','Separate carrier pipe'])],
 ['splitGap','Free split clearance gₛ (mm)','install'],['kn','Normal penalty stiffness kₙ (N/mm³)','install'],
 ['kLeft','Left split stiffness kₗ (N/mm)','install'],['kRight','Right split stiffness kᵣ (N/mm)','install'],
 ['closeLeft','Left prescribed shortening Δₗ (mm)','install'],['closeRight','Right prescribed shortening Δᵣ (mm)','install'],
 ['integration','Normal contact integration (tightening check)','install',sel(['segment','Segment'],['nodal','Nodal'])],
 ['mu','Friction coefficient μ','friction'],['kt','Tangential penalty stiffness kₜ (N/mm³)','friction'],
 ['capTolerance','Friction cap tolerance (≤ 0.01)','friction'],
 ['history','Twist history: signed rotations (rad), as a list','friction','json'],
 ['path','Shift and twist path: [rotation (rad), axial displacement (mm)] pairs','friction','json'],
 ['localRegion','Strip region','local',sel(['ear','Ear root strip'],['web','Shoe web strip'],['weld','Weld-throat strip'])],
 ['localLength','Free length L (mm)','local'],['localDepth','In-plane depth h (mm)','local'],['localWidth','Out-of-plane width b (mm)','local'],
 ['localFx','End axial force Fx (N)','local'],['localFy','End transverse force Fy (N)','local'],['localM','End moment Mz (N·mm)','local'],
 ['localNx','Elements along length','local'],['localNy','Elements across depth','local'],['localLimit','Elastic stress limit (MPa, optional)','local'],
 ['jointModel','Joint geometry','joint',sel(['hole','Perforated ear plate'],['gusset','Tapered gusset or web'],['fillet','Double-fillet T-joint'])],
 ['jointLength','Plate length (mm)','joint'],['jointDepth','Plate depth (mm)','joint'],['jointWidth','Plate thickness b (mm)','joint'],
 ['jointFx','End axial force Fx (N)','joint'],['jointFy','End transverse force Fy (N)','joint'],['jointM','End moment Mz (N·mm)','joint'],
 ['jointMesh','Mesh density','joint'],['jointLimit','Elastic stress limit (MPa, optional)','joint'],
 ['holeRadius','Hole radius rₕ (mm)','joint'],['holeX','Hole centre from root xₕ (mm)','joint'],['holeY','Hole centre offset yₕ (mm)','joint'],
 ['bearingPressure','Peak bearing pressure pₕ (MPa)','joint'],['bearingAngle','Bearing direction θₕ (deg)','joint'],['radialMesh','Radial mesh around hole','joint'],
 ['bearingIntegration','Bearing integration','joint',sel(['polygon','Polygon edges (legacy)'],['circular','Circular pressure'],['elastic-pin','Elastic pin contact'])],
 ['angularBlend','Angular blend','joint'],['clearance','Pin radial clearance (mm)','joint'],
 ['pinControl','Pin core control','joint',sel(['travel','Driven travel'],['force','Prescribed force'])],
 ['pinTravel','Pin travel (mm)','joint'],['pinForceX','Pin force Fx (N)','joint'],['pinForceY','Pin force Fy (N)','joint'],['pinForceTol','Pin force tolerance','joint'],
 ['pinCoreFraction','Pin core fraction','joint'],['pinE','Pin Young modulus (MPa)','joint'],['pinNu','Pin Poisson ratio','joint'],['pinMesh','Pin mesh','joint'],
 ['pinMaxUpdates','Pin contact max updates','joint'],['pinGapTol','Pin gap tolerance','joint'],['pinWorkTol','Pin work tolerance','joint'],
 ['tipDepth','Gusset tip depth hₜ (mm)','joint'],['baseDepth','Fillet base depth (mm)','joint'],['baseThickness','Fillet base thickness (mm)','joint'],
 ['leg','Fillet leg (mm)','joint'],['weldE','Weld Young modulus (MPa)','joint'],['weldNu','Weld Poisson ratio','joint'],
 ['mode','2D model for all checks','mesh',MODE],
 ['annNt','Pipe wall: circumferential elements','mesh'],['annNr','Pipe wall: radial elements','mesh'],
 ['splitNt','Split loads: elements per half','mesh'],['splitNr','Split loads: clamp radial elements','mesh'],['splitPipeNr','Split loads: pipe radial elements','mesh'],
 ['contactNt','Tightening and slip: elements per half','mesh'],['contactNr','Tightening and slip: clamp radial elements','mesh'],
 ['contactPipeNr','Tightening and slip: pipe radial elements','mesh']
];
const pipe={pipeRi:'pipeRi',pipeRo:'pipeRo',pipeE:'pipeE',pipeNu:'pipeNu',pipePi:'pipePi'};
const clamp={ri:'clampRi',ro:'clampRo',width:'width',E:'clampE',nu:'clampNu',mode:'mode'};
const contact={...clamp,...pipe,splitGap:'splitGap',kn:'kn',kLeft:'kLeft',kRight:'kRight',closeLeft:'closeLeft',closeRight:'closeRight',
 nt:'contactNt',nr:'contactNr',pipeNr:'contactPipeNr',mu:'mu',kt:'kt',capTolerance:'capTolerance',path:'path'};
const jointKeys=['holeRadius','holeX','holeY','bearingPressure','bearingAngle','radialMesh','bearingIntegration','angularBlend','clearance','pinControl',
 'pinTravel','pinForceX','pinForceY','pinForceTol','pinCoreFraction','pinE','pinNu','pinMesh','pinMaxUpdates','pinGapTol','pinWorkTol','tipDepth',
 'baseDepth','baseThickness','leg','weldE','weldNu'];
// case key -> master key, per check (benchmark port id)
export const CHECK_MAPS={
 annulus:{ri:'pipeRi',ro:'pipeRo',E:'pipeE',nu:'pipeNu',pi:'pipePi',po:'pipePo',mode:'mode',nt:'annNt',nr:'annNr'},
 split:{...clamp,pi:'clampPi',po:'clampPo',fLeft:'fLeft',fRight:'fRight',profile:'profile',betaLeft:'betaLeft',betaRight:'betaRight',pipeMode:'pipeMode',
  nt:'splitNt',nr:'splitNr',...pipe,pipePo:'pipePo',pipeNr:'splitPipeNr'},
 normal:{...contact,integration:'integration'},
 friction:{...contact,history:'history'},
 vector:{...contact},
 local:{region:'localRegion',length:'localLength',depth:'localDepth',width:'localWidth',E:'clampE',nu:'clampNu',mode:'mode',
  Fx:'localFx',Fy:'localFy',M:'localM',nx:'localNx',ny:'localNy',limit:'localLimit'},
 joint:{model:'jointModel',length:'jointLength',depth:'jointDepth',width:'jointWidth',E:'clampE',nu:'clampNu',mode:'mode',
  Fx:'jointFx',Fy:'jointFy',M:'jointM',mesh:'jointMesh',limit:'jointLimit',...Object.fromEntries(jointKeys.map(k=>[k,k]))}
};
const pinKeys=['clearance','pinControl','pinCoreFraction','pinE','pinNu','pinMesh','pinMaxUpdates','pinGapTol','pinWorkTol'];
const holeKeys=['holeRadius','holeX','holeY','bearingPressure','bearingAngle','radialMesh','bearingIntegration','angularBlend',...pinKeys,'pinTravel','pinForceX','pinForceY','pinForceTol'];
// A case key is sent only when the check's own choices make it meaningful.
const RELEVANT={
 split:(k,m)=>k.startsWith('beta')?m.profile==='inverse-square':k.startsWith('pipe')&&k!=='pipeMode'?m.pipeMode==='explicit-pipe':true,
 joint:(k,m)=>{
  if(holeKeys.includes(k)){
   if(m.jointModel!=='hole')return false;
   if(k==='angularBlend')return ['circular','elastic-pin'].includes(m.bearingIntegration);
   if(pinKeys.includes(k)||k==='pinTravel'||k.startsWith('pinForce'))return m.bearingIntegration==='elastic-pin'&&(k==='pinTravel'?m.pinControl!=='force':k.startsWith('pinForce')?m.pinControl==='force':true);
   return true;
  }
  if(k==='tipDepth')return m.jointModel==='gusset';
  if(['baseDepth','baseThickness','leg','weldE','weldNu'].includes(k))return m.jointModel==='fillet';
  return true;
 }
};
// [port id, result sub-tab, short label, failure question]
export const CHECKS=[
 ['annulus','fea','Pipe wall','Will the pipe ring deform under pressure?'],
 ['split','fea-split','Clamp ring','What reactions follow from known split loads?'],
 ['normal','fea-contact','Bolt seating','Does tightening seat the clamp against the pipe?'],
 ['friction','fea-friction','Twist slip','Does twisting alone start sliding?'],
 ['vector','fea-vector','Shift and twist slip','What changes when the pipe shifts and twists?'],
 ['local','fea-local','Ear, web or weld','How much does an ear, web or weld strip bend?'],
 ['joint','fea-joint','Hole, gusset or fillet','What does the bolt hole, gusset or weld geometry change?']
];
const has=v=>v!==null&&v!==undefined&&v!==''&&!(typeof v==='number'&&!Number.isFinite(v));
export function caseFromMaster(check,m){
 const map=CHECK_MAPS[check],keep=RELEVANT[check]??(()=>true),c={};
 if(!map)throw Error('Unknown FEA check: '+check);
 for(const [k,mk] of Object.entries(map))if(has(m[mk])&&keep(k,m))c[k]=structuredClone(m[mk]);
 return c;
}
export function masterFromCase(check,c,m={}){
 const map=CHECK_MAPS[check];if(!map)throw Error('Unknown FEA check: '+check);
 for(const [k,mk] of Object.entries(map))if(has(c?.[k]))m[mk]=structuredClone(c[k]);
 return m;
}
// Master keys a check reads, in master field order, for the "used by" note and the missing list.
export function masterKeysFor(check){const used=new Set(Object.values(CHECK_MAPS[check]));return MASTER_FIELDS.map(f=>f[0]).filter(k=>used.has(k));}
export function checksUsing(key){return CHECKS.filter(([id])=>Object.values(CHECK_MAPS[id]).includes(key)).map(x=>x[2]);}
export function parseMasterValue(field,text){
 const kind=field[3];if(text===''||text==null)return null;
 if(kind==='json'){const v=JSON.parse(text);if(!Array.isArray(v))throw Error(field[1]+' must be a list');return v;}
 if(Array.isArray(kind))return kind.some(([v])=>v===text)?text:null;
 const n=Number(text);return Number.isFinite(n)?n:null;
}
// Shown to ten figures, so 13335.000000000002 reads 13335; the stored value is unchanged (R10.13.12).
export function formatMasterValue(field,v){if(v==null)return '';if(field[3]==='json')return JSON.stringify(v);return typeof v==='number'&&Number.isFinite(v)&&!Number.isInteger(v)?String(Number(v.toPrecision(10))):String(v);}
