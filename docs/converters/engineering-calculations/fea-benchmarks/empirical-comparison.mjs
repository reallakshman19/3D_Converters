import {slipSummary} from './rotation-case.mjs';

export const referenceSchema='fea-workbench.reference/1';
export const quantities={
  pressure:{id:'nominal-mean-seating-pressure',label:'Nominal mean seating pressure',unit:'MPa',
    definition:'Integrated normal contact force divided by full nominal pipe circumference × band width. Open area is included; this is not peak or active-area pressure.'},
  rotation:{id:'first-sampled-local-slip-torque',label:'Torque at first sampled local sliding',unit:'N·m',
    definition:'Signed interface torque at the first sampled increment with a positive-contact point accumulating more than 10⁻¹⁰ mm of slip in a monotonic, twist-only run. This is not gross slip or exact onset between samples.'},
};
const classes={empirical:'Empirical calculation',analytical:'Independent analytical',publishedFEA:'Published FEA',
  measured:'Physical measurement',conditional:'Conditional physical comparison',replay:'Stored numerical replay'};
export const evidenceLabel=key=>Object.hasOwn(classes,key)?classes[key]:null;
const shape=['ri','ro','pipeRi','pipeRo','width','splitGap','pipePi','E','nu','pipeE','pipeNu','kLeft','kRight','closeLeft','closeRight','mode'];
function installation(input,forces){
  const out=Object.fromEntries(shape.filter(k=>Object.hasOwn(input,k)).map(k=>[k,input[k]]));
  return {...out,leftBoltN:forces.left,rightBoltN:forces.right};
}
function available(kind,basis,value,details){
  return {kind,quantity:quantities[kind],basis,value,details};
}
export function pressureComparable(run){
  if(run?.kind!=='cl-normal'||run.data?.warning||run.data?.diagnostics?.converged!==true)return null;
  const {input,data}=run;
  const area=2*Math.PI*input.pipeRo*input.width;
  if(!Number.isFinite(area)||area<=0||!Number.isFinite(data.values.normal)||data.values.normal<0)return null;
  return available('pressure',
    {...installation(input,data.values),loading:'installation-only',areaConvention:'full-nominal-pipe-circumference'},
    data.values.normal/area,{normalN:data.values.normal,areaMm2:area});
}
export function rotationComparable(run){
  if(run?.kind!=='cl-rotation'||!run.verification?.matched||!(run.input?.mu>0))return null;
  const {accepted,firstSliding,stopped}=slipSummary(run.data);
  const h=run.input.history;
  if(stopped||!firstSliding||firstSliding.index===0||accepted.length!==h.length||h[0]!==0)return null;
  const {index,step}=firstSliding;
  const direction=Math.sign(step.rotation);
  if(!direction||h.slice(1).some((v,i)=>direction*(v-h[i])<=0)||
    !accepted.every((s,i)=>s.rotation===h[i])||!Number.isFinite(step.torque))return null;
  const basis={...installation(run.case.installation.input,run.verification.actual),loading:'signed-monotonic-twist-only',
    mu:run.input.mu,kt:run.input.kt,normalN:run.verification.actual.normal,historyRad:[...h],
    onsetCriterion:'first-sampled-local-sliding',slidingAtRad:step.rotation};
  const before=accepted[index-1];
  return available('rotation',basis,step.torque/1000,{nonSlidingRad:before.rotation,slidingRad:step.rotation});
}
export function referenceTemplate(actual){
  return {schema:referenceSchema,quantity:actual.quantity.id,unit:actual.quantity.unit,
    caseBasis:actual.basis,confirmedBasis:false,evidenceClass:null,source:null,locator:null,
    role:'response',value:null,uncertaintyAbs:null,absoluteTolerance:null};
}
const optionalNonnegative=v=>v==null||(Number.isFinite(v)&&v>=0);
function readBasis(basis){
  const entries=Object.entries(basis);
  if(entries.length>64||entries.some(([k,v])=>k.length>80||
    !(Number.isFinite(v)||typeof v==='string'&&v.length<=100||Array.isArray(v)&&v.length<=100&&v.every(Number.isFinite))))
    throw Error('Reference conditions must be explicit scalar inputs or a bounded numeric history.');
  return Object.fromEntries(entries.map(([k,v])=>[k,Array.isArray(v)?v.slice():v]));
}
export function readReference(x){
  if(x?.schema!==referenceSchema||!evidenceLabel(x.evidenceClass)||
    !['response','target','imposed'].includes(x.role)||!Number.isFinite(x.value)||
    ![x.source,x.locator,x.quantity,x.unit].every(v=>typeof v==='string'&&v.trim()&&v.length<=500)||
    !x.caseBasis||typeof x.caseBasis!=='object'||Array.isArray(x.caseBasis)||
    !optionalNonnegative(x.uncertaintyAbs)||!optionalNonnegative(x.absoluteTolerance))
    throw Error('Provide a valid reference record with a source, locator, evidence class, and numeric value.');
  return {schema:x.schema,quantity:x.quantity,unit:x.unit,caseBasis:readBasis(x.caseBasis),
    confirmedBasis:x.confirmedBasis===true,evidenceClass:x.evidenceClass,source:x.source.trim(),locator:x.locator.trim(),
    role:x.role,value:x.value,uncertaintyAbs:x.uncertaintyAbs??null,absoluteTolerance:x.absoluteTolerance??null};
}
const equal=(a,b)=>a===b||Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>v===b[i]);
export function assessReference(actual,ref){
  if(!actual)return {status:'unavailable',reason:'No current comparable result. Run this check first.'};
  if(!ref)return {status:'unavailable',reason:'No reference loaded. The analysis result is still available.'};
  if(!ref.confirmedBasis)return {status:'unmatched',reason:'Confirm the reference conditions from its source, not by copying the FEA inputs.'};
  if(ref.quantity!==actual.quantity.id||ref.unit!==actual.quantity.unit)
    return {status:'unmatched',reason:'Different response definition or units. No percentage was calculated.'};
  const differences=Object.keys(actual.basis).filter(k=>!equal(actual.basis[k],ref.caseBasis[k]));
  if(differences.length)return {status:'unmatched',reason:'The reference and current run differ in: '+differences.join(', ')+'.',differences};
  if(actual.kind==='pressure'&&ref.value<0)return {status:'unmatched',reason:'Seating pressure must use a nonnegative compression convention.'};
  if(ref.role!=='response')return {status:'context',reason:'This reference is a target or imposed input, not an independent response.'};
  if(['conditional','replay'].includes(ref.evidenceClass))
    return {status:'context',reason:'This record is conditional or a replay, not a scored like-for-like reference.'};
  const delta=actual.value-ref.value;
  // Near zero, percentage is suppressed inside an explicit absolute comparison band.
  const nearZero=ref.value===0||Math.abs(ref.value)<= (ref.absoluteTolerance??0);
  const percent=nearZero?null:100*delta/Math.abs(ref.value);
  const within=nearZero?(ref.absoluteTolerance===null?null:Math.abs(delta)<=ref.absoluteTolerance):Math.abs(percent)<=10;
  return {status:'compared',delta,percent,within,band:nearZero?'absolute':'10% relative'};
}
