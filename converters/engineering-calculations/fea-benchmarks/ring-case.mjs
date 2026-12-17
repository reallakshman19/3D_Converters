import {checkInputs} from './comparison.mjs';
export const RING_SCHEMA='fea-workbench.pipe-ring/1';
export const MESH_PRESETS=Object.freeze({pressure:[96,12],platen:[96,24]});
const keys=['od','wall','E','nu','pi','po','width','load','patch','nt','nr'];
const cleanText=(v,n=180)=>typeof v==='string'?v.slice(0,n):'';
const finite=v=>typeof v==='number'&&Number.isFinite(v);
export function newRingCase(){
  return {schema:RING_SCHEMA,name:'',origin:{},input:{...Object.fromEntries(keys.map(k=>[k,null])),loadType:'',mode:'',mesh:''}};
}
function sourceRecord(v){
  if(!v||!finite(v.value)||v.value<=0||!['catalog','design'].includes(v.kind))return null;
  return {kind:v.kind,value:v.value,record:cleanText(v.record),revision:cleanText(v.revision),source:cleanText(v.source)};
}
export function parseRingCase(raw){
  if(!raw||raw.schema!==RING_SCHEMA||!raw.input||typeof raw.input!=='object'||Array.isArray(raw.input))throw Error('Not an editable Pipe Ring case.');
  const c=newRingCase();
  c.name=cleanText(raw.name,100);
  for(const k of keys){
    const v=raw.input[k];
    if(v!==undefined&&v!==null&&!finite(v))throw Error('Invalid numeric field: '+k);
    c.input[k]=v??null;
  }
  for(const [k,allowed] of Object.entries({loadType:['','pressure','platen'],mode:['','stress','strain'],mesh:['','standard','manual']})){
    const value=raw.input[k]??'';if(!allowed.includes(value))throw Error('Unsupported '+k);c.input[k]=value;
  }
  const od=sourceRecord(raw.origin?.od),design=raw.origin?.design;
  if(od)c.origin.od=od;
  const verifiedFields=['od','wall','E','nu','pi'];
  if(design&&Number.isInteger(design.band)&&design.band>0&&design.fields&&typeof design.fields==='object'){
    c.origin.design={band:design.band,fields:Object.fromEntries(verifiedFields.filter(k=>finite(design.fields[k])).map(k=>[k,design.fields[k]]))};
  }
  if(raw.origin?.benchmark)c.origin.benchmark=cleanText(raw.origin.benchmark);
  return c;
}
export function meshFor(c){
  const t=c.input;
  return t.mesh==='standard'?(MESH_PRESETS[t.loadType]??[null,null]):[t.nt,t.nr];
}
export function ringIssues(c){
  const x=c.input;
  const issues={};
  if(!x.loadType)issues.loadType='Choose a load model.';
  if(!finite(x.od)||x.od<=0)issues.od='Enter or select a positive outside diameter.';
  if(!finite(x.wall)||x.wall<=0||finite(x.od)&&x.wall>=x.od/2)issues.wall='Enter a positive actual wall smaller than half the OD.';
  if(!finite(x.E)||x.E<=0)issues.E='Enter a positive elastic modulus.';
  if(!finite(x.nu)||x.nu<=-1||x.nu>=.5)issues.nu='Enter a Poisson ratio between −1 and 0.5 (exclusive).';
  if(!x.mode)issues.mode='Select a plane model.';
  for(const k of ['pi',...(x.loadType==='pressure'?['po']:x.loadType==='platen'?['load']:[])]){
    if(!finite(x[k])||x[k]<0)issues[k]='Enter a nonnegative value or explicitly choose Not applied.';
  }
  if(x.loadType==='platen'){
    if(!finite(x.width)||x.width<=0)issues.width='Enter a positive loaded ring width.';
    if(!finite(x.patch)||x.patch<0||x.patch>90)issues.patch='Enter a loaded half-footprint from 0 to 90 degrees.';
  }
  if(!x.mesh)issues.mesh='Select and review a mesh preset or enter mesh counts.';
  if(x.mesh==='manual'){
    if(!Number.isInteger(x.nt)||x.nt>(256)||x.nt<(x.loadType==='pressure'?16:4)||x.loadType==='pressure'&&x.nt%4!==0)
      issues.nt=x.loadType==='pressure'?'Use 16–256 circumferential elements, a multiple of 4.':'Use 4–256 circumferential elements in the quarter.';
    if(!Number.isInteger(x.nr)||x.nr>24||x.nr<(x.loadType==='pressure'?1:2))issues.nr='Enter a radial count within the displayed model bounds.';
  }
  return issues;
}
export function ringRequest(c){
  const bad=ringIssues(c);
  if(Object.keys(bad).length)throw Error(Object.values(bad).join(' '));
  const x=c.input,[nt,nr]=meshFor(c),ro=x.od/2,ri=ro-x.wall;
  const base={ri,ro,E:x.E,nu:x.nu,nt,nr};
  const kind=x.loadType==='pressure'?'cl-pressure':'pu-platen';
  const input=kind==='cl-pressure'?{...base,pi:x.pi,po:x.po,mode:x.mode}:
    {...base,B:x.width,P:x.load,patch_deg:x.patch,pressure:x.pi,mode:x.mode==='stress'?'plane-stress':'plane-strain'};
  checkInputs(kind,input);
  return {kind,input};
}
export function copyRingBenchmark(f){
  const c=newRingCase(),a=f.input,p=f.solver==='cl-pressure';
  c.name=f.title;c.origin.benchmark=f.id;
  Object.assign(c.input,{loadType:p?'pressure':'platen',mode:['stress','plane-stress'].includes(a.mode)?'stress':'strain',
    od:2*a.ro,wall:a.ro-a.ri,E:a.E,nu:a.nu,pi:p?a.pi:a.pressure,po:p?a.po:null,width:p?null:a.B,load:p?null:a.P,
    patch:p?null:a.patch_deg,mesh:'manual',nt:a.nt,nr:a.nr});
  return c;
}
export function ringFieldSource(c,k){
  if(k==='od'&&c.origin.od)return c.input.od===c.origin.od.value?'Imported '+c.origin.od.kind+' · '+c.origin.od.record:'User override · '+c.origin.od.record;
  if(c.origin.design&&Object.hasOwn(c.origin.design.fields,k))return c.input[k]===c.origin.design.fields[k]?'CL-A1 design · Band '+c.origin.design.band:'User override · CL-A1 design';
  return finite(c.input[k])?'Entered value':'Not entered';
}
