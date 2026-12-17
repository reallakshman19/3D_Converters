import {validateJoint} from '../supports/cl-a1/joint-geometry.mjs';
import {liveDesignTransfer} from '../supports/cl-a1/fea-live-design.mjs';
import {structureCases} from './cl-structure-cases.mjs';

const schema='fea-workbench.joint-geometry/1',finite=Number.isFinite;
const plate=[['length','Free length','mm'],['depth','Root depth','mm'],['width','Out-of-plane thickness','mm']];
const hole=[['holeRadius','Hole radius','mm'],['holeX','Hole center X','mm'],['holeY','Hole center Y','mm']];
const bearing=[['bearingPressure','Peak bearing pressure','MPa'],['bearingAngle','Bearing direction','deg']];
const travel=[['clearance','Radial pin clearance','mm'],['pinTravel','Pin-core travel','mm'],['bearingAngle','Pin travel direction','deg'],
  ['pinE','Pin Young’s modulus','MPa'],['pinNu','Pin Poisson ratio',''],['pinCoreFraction','Constrained core radius fraction',''],
  ['pinMesh','Pin radial elements','count'],['pinMaxUpdates','Maximum contact updates','count'],
  ['pinGapTol','Gap tolerance','mm'],['pinWorkTol','Complementarity tolerance','N·mm']];
export function jointGroups(c){
  const {model,bearingIntegration}=c.input;
  return [
    ['Geometry',[...plate,...(model==='hole'?hole:model==='gusset'?[['tipDepth','Free-end depth','mm']]:[])]],
    ...(model==='hole'&&bearingIntegration?[['Hole loading',bearingIntegration==='elastic-pin'?travel:bearing]]:[]),
    ['Plate material',[['E','Young’s modulus','MPa'],['nu','Poisson ratio','']]],
    ['Signed end actions',[['Fx','End Fx','N'],['Fy','End Fy','N'],['M','End Mz','N·mm']]],
    ['Mesh',[['mesh','Mesh subdivisions','count']]],
  ];
}
export function newJointCase(model=''){
  return {schema,input:{model,mode:'',bearingIntegration:''},sources:{}};
}
export function readJointCase(raw){
  if(raw?.schema!==schema||!raw.input)throw Error('Choose an editable Joint Geometry case.');
  const {model,mode,bearingIntegration}=raw.input;
  if(!['','hole','gusset'].includes(model)||!['','stress','strain'].includes(mode)||
    !['','circular','elastic-pin'].includes(bearingIntegration))throw Error('Unknown joint geometry or loading mode.');
  const c=newJointCase(model);
  c.input.mode=mode;c.input.bearingIntegration=model==='hole'?bearingIntegration:'';
  for(const [key] of jointGroups(c).flatMap(([,f])=>f)){
    const n=raw.input[key];if(n!=null&&!finite(n))throw Error('Invalid numeric input: '+key);
    c.input[key]=n??null;
    const s=raw.sources?.[key];
    if(s&&typeof s.label==='string'&&finite(s.value))c.sources[key]={label:s.label.slice(0,240),value:s.value};
  }
  return c;
}
export function jointRequest(raw){
  const c=readJointCase(raw),input={...c.input};
  if(!input.model||!input.mode||(input.model==='hole'&&!input.bearingIntegration))throw Error('Choose geometry, plane model and any hole loading mode.');
  const missing=jointGroups(c).flatMap(([,list])=>list).filter(([k])=>!finite(input[k]));
  if(missing.length)throw Error('Required: '+missing.map(([,label])=>label).join(', ')+'.');
  if(input.model!=='hole')delete input.bearingIntegration;
  if(input.bearingIntegration==='elastic-pin'){
    input.bearingPressure=0;input.pinControl='travel';
    if(input.pinMaxUpdates>256)throw Error('Use at most 256 contact updates in the workbench.');
  }
  const issues=validateJoint(input);
  if(issues.length)throw Error(issues.join(' '));
  return {kind:'cl-joint',input,case:c};
}
export const jointExamples=()=>structureCases().filter(f=>f.solver==='cl-joint'&&['hole','gusset'].includes(f.input.model));
export function jointExample(id){
  const f=jointExamples().find(x=>x.id===id);
  if(!f)throw Error('Choose a bolt-hole or gusset example.');
  const input={bearingIntegration:'',...f.input},sources={};
  for(const [k,value] of Object.entries(input))if(finite(value))sources[k]={label:'Example '+id,value};
  return readJointCase({schema,input,sources});
}
export function jointDesign(raw,design,options){
  const c=readJointCase(raw);
  const {receipt}=liveDesignTransfer(design,'fea-joint',{band:options.band,split:options.split,plate:options.plate},c.input);
  let count=0;
  for(const {field:k,value,source} of receipt.rows){
    if(!['E','depth','width','holeX','holeRadius'].includes(k))continue;
    if(value!==null){
      const label=(receipt.benchmark?'Historical trial · ':'')+'CL-A1 design: '+source;
      c.input[k]=value;c.sources[k]={label,value};count++;
    }else if(c.sources[k]?.label.includes('CL-A1 design:')&&c.input[k]===c.sources[k].value){
      c.input[k]=null;delete c.sources[k];
    }
  }
  return {case:c,count,warnings:receipt.warnings};
}
export function jointReference(input){
  const {Fx,Fy,M,length,model,bearingIntegration}=input;
  if(bearingIntegration==='elastic-pin')return null;
  const load=model==='hole'?Math.PI/2*input.bearingPressure*input.holeRadius*input.width:0;
  const angle=(input.bearingAngle??0)*Math.PI/180,bx=load*Math.cos(angle),by=load*Math.sin(angle);
  return {bearingX:bx,bearingY:by,rx:-(Fx+bx),ry:-(Fy+by),
    mz:-(M+length*Fy+(input.holeX??0)*by-(input.holeY??0)*bx)};
}
