import {validateLocal} from '../supports/cl-a1/local-continuum.mjs';
import {liveDesignTransfer} from '../supports/cl-a1/fea-live-design.mjs';
import {structureCases} from './cl-structure-cases.mjs';

export const LOCAL_SCHEMA='fea-workbench.local-strip/1';
export const localGroups=[
  ['Strip geometry',[['length','Free length','mm'],['depth','In-plane depth','mm'],['width','Out-of-plane width','mm']]],
  ['Material & plane model',[['E','Young’s modulus','MPa'],['nu','Poisson ratio','ratio']]],
  ['Signed tip loads',[['Fx','Axial force Fx','N'],['Fy','Transverse force Fy','N'],['M','End moment Mz','N·mm']]],
  ['Mesh',[['nx','Elements along length','count'],['ny','Elements through depth','count']]],
];
const keys=localGroups.flatMap(([,fields])=>fields.map(([key])=>key));
const finite=Number.isFinite;
const regions=['ear','web'];
const designKeys=['length','depth','width','E'];
export function newLocalCase(region=''){
  return {schema:LOCAL_SCHEMA,name:'',input:{region,mode:'',...Object.fromEntries(keys.map(k=>[k,null]))},sources:{}};
}
export function readLocalCase(raw){
  if(raw?.schema!==LOCAL_SCHEMA||!raw.input||typeof raw.input!=='object')throw Error('Open an editable Local Structure case.');
  const {region,mode}=raw.input;
  if(!['',...regions].includes(region)||!['','stress','strain'].includes(mode))throw Error('Unknown local region or plane model.');
  const c=newLocalCase(region);c.input.mode=mode;c.name=typeof raw.name==='string'?raw.name.slice(0,100):'';
  for(const k of keys){
    const v=raw.input[k];
    if(v!=null&&!finite(v))throw Error('Invalid numeric field: '+k);
    c.input[k]=v??null;
  }
  for(const k of [...keys,'mode']){
    const s=raw.sources?.[k];
    if(s&&['Example','CL-A1 design'].includes(s.kind)&&typeof s.label==='string'&&
      (finite(s.value)||(k==='mode'&&['stress','strain'].includes(s.value))))c.sources[k]={kind:s.kind,label:s.label.slice(0,220),value:s.value};
  }
  return c;
}
export function localIssues(c){
  const x=c.input, errors={};
  if(!regions.includes(x.region))errors.region='Choose ear or web.';
  if(!['stress','strain'].includes(x.mode))errors.mode='Choose a plane model.';
  for(const key of keys){
    const n=x[key];
    if(!finite(n))errors[key]='Enter a number.';
    else if(['length','depth','width','E'].includes(key)&&!(n>0))errors[key]='Must be positive.';
    else if(key==='nu'&&!(n>-1&&n<.5))errors[key]='Must be greater than −1 and less than 0.5.';
    else if(key==='nx'&&(!Number.isInteger(n)||n<4||n>160))errors[key]='Use a whole number from 4 to 160.';
    else if(key==='ny'&&(!Number.isInteger(n)||n<2||n>32))errors[key]='Use a whole number from 2 to 32.';
  }
  return errors;
}
export function localRequest(raw){
  const c=readLocalCase(raw);
  const errors=Object.entries(localIssues(c));
  if(errors.length)throw Error('Complete the highlighted required fields.');
  const {input}=c;
  const issues=validateLocal(input);
  if(issues.length)throw Error(issues.join(' '));
  if(!finite(input.Fy*input.length+input.M)||
    ![input.depth*input.width,input.width*input.depth**3/12].every(n=>finite(n)&&n>0))throw Error('Geometry or applied end actions are outside finite numerical range.');
  return {kind:'cl-local',case:c,input};
}
export function localExamples(){
  return structureCases().filter(f=>f.solver==='cl-local'&&regions.includes(f.input.region));
}
export function localExample(id){
  const f=localExamples().find(x=>x.id===id);if(!f)throw Error('Choose an ear or web example.');
  const c=newLocalCase(f.input.region);
  for(const k of [...keys,'mode']){
    c.input[k]=f.input[k];c.sources[k]={kind:'Example',label:f.id,value:f.input[k]};
  }
  return c;
}
export function localDesign(raw,design,options){
  const c=readLocalCase(raw);
  if(!regions.includes(c.input.region))throw Error('Choose the local region before importing dimensions.');
  // Map geometry only through the existing CL-A1 transfer. Do not pass axes or import allowables.
  const {receipt}=liveDesignTransfer(design,'fea-local',{band:options.band,split:options.split,plate:options.plate},c.input);
  let count=0;
  for(const row of receipt.rows.filter(row=>designKeys.includes(row.field))){
    const {field:key,value,source}=row;
    if(value!==null){
      count++;c.input[key]=value;c.sources[key]={kind:'CL-A1 design',label:(receipt.benchmark?'Historical trial · ':'')+source,value};
    }else if(c.sources[key]?.kind==='CL-A1 design'&&c.input[key]===c.sources[key].value){
      c.input[key]=null;delete c.sources[key];
    }
  }
  return {case:c,count,warnings:receipt.warnings,trial:!!receipt.benchmark};
}
