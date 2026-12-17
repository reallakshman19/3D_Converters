import {validateSplit} from '../supports/cl-a1/split-continuum.mjs';
import {validateContact} from '../supports/cl-a1/contact-continuum.mjs';
import {liveDesignTransfer} from '../supports/cl-a1/fea-live-design.mjs';

export const CLAMP_SCHEMA='fea-workbench.clamp-analysis/1';
export const clampNames={split:'Split Clamp',normal:'Normal Contact'};
const num=(key,label,unit,rule)=>({key,label,unit,rule});
const pick=(key,label,options)=>({key,label,options});
const fields={
  geometry:[num('ri','Free clamp inner radius','mm','positive'),num('ro','Clamp outer radius','mm','positive'),num('width','Axial band width','mm','positive')],
  pipe:[num('pipeRo','Pipe outer radius','mm','positive'),num('pipeRi','Pipe inner radius','mm','positive')],
  material:[num('E','Clamp modulus','MPa','positive'),num('nu','Clamp Poisson ratio','ratio','poisson'),pick('mode','Plane model',[['stress','Plane stress'],['strain','Plane strain']])],
  pipeMaterial:[num('pipeE','Pipe modulus','MPa','positive'),num('pipeNu','Pipe Poisson ratio','ratio','poisson'),num('pipePi','Pipe bore pressure','MPa','nonnegative')],
  contact:[num('splitGap','Free split clearance','mm','positive'),num('closeLeft','Left bolt closure','mm'),num('closeRight','Right bolt closure','mm'),
    num('kLeft','Left bolt stiffness','N/mm','positive'),num('kRight','Right bolt stiffness','N/mm','positive'),num('kn','Normal penalty stiffness','N/mm³','positive')],
  split:[num('pi','Clamp inner pressure','MPa','nonnegative'),num('po','Clamp outer pressure','MPa','nonnegative'),num('fLeft','Left cut-face force','N'),num('fRight','Right cut-face force','N'),
    pick('profile','Cut-face traction profile',[['uniform','Uniform'],['inverse-square','Inverse-square']])],
  beta:[num('betaLeft','Left inverse-square coefficient','N'),num('betaRight','Right inverse-square coefficient','N')],
  pipeMode:[pick('pipeMode','Pipe representation',[['free-fit','Clamp only (no pipe solve)'],['explicit-pipe','Independent pipe pressure trial']])],
  pipePo:[num('pipePo','Pipe external pressure','MPa','nonnegative')],
  mesh:[num('nt','Angular elements per half','count','integer'),num('nr','Clamp radial elements','count','integer')],
  pipeMesh:[num('pipeNr','Pipe radial elements','count','integer')],
  integration:[pick('integration','Contact integration',[['nodal','Nodal'],['segment','Segment']])],
};
const all=Object.fromEntries(Object.values(fields).flat().map(f=>[f.key,f]));
const finite=Number.isFinite;
const clean=v=>typeof v==='string'?v.slice(0,180):'';

export function clampGroups({module,input}){
  const normal=module==='normal',pipe=normal||input.pipeMode==='explicit-pipe';
  return [
    ['Geometry',[...fields.geometry,...(!normal?fields.pipeMode:[]),...(pipe?fields.pipe:[])]],
    ['Material & loads',[...fields.material,...(pipe?fields.pipeMaterial:[]),...(!normal?[...fields.split,...(pipe?fields.pipePo:[]),...(input.profile==='inverse-square'?fields.beta:[])]:[])]],
    ...(normal?[['Installation',fields.contact]]:[]),
    ['Mesh & advanced',[...fields.mesh,...(pipe?fields.pipeMesh:[]),...(normal?fields.integration:[])]],
  ];
}
export function newClampCase(module){
  if(!Object.hasOwn(clampNames,module))throw Error('Unknown clamp analysis.');
  return {schema:CLAMP_SCHEMA,module,input:{},sources:{}};
}
export function readClampCase(raw,module){
  if(raw?.schema!==CLAMP_SCHEMA||raw.module!==module||!raw.input||Array.isArray(raw.input)||typeof raw.input!=='object')
    throw Error('Choose an editable '+clampNames[module]+' case.');
  const c=newClampCase(module);
  for(const [k,f] of Object.entries(all)){
    const v=raw.input[k];if(v==null||v==='')continue;
    if(f.options?!f.options.some(([id])=>id===v):!finite(v))throw Error('Invalid '+f.label+'.');
    c.input[k]=v;
    const src=raw.sources?.[k];
    if(src&&['DB','Design','Fixture'].includes(src.kind)&&finite(src.value)){
      c.sources[k]={kind:src.kind,value:src.value,label:clean(src.label)};
    }
  }
  return c;
}
const tests={positive:v=>v>0,nonnegative:v=>v>=0,integer:Number.isInteger,poisson:v=>v>-1&&v<.5};
export function clampIssues(c){
  const x=c.input,issues={};
  for(const [,group] of clampGroups(c))for(const f of group){
    const v=x[f.key];
    if(f.options?!f.options.some(([id])=>id===v):!finite(v))issues[f.key]='Required.';
    else if(f.rule&&!tests[f.rule](v))issues[f.key]={positive:'Must be positive.',nonnegative:'Cannot be negative.',integer:'Use a whole number.',poisson:'Use −1 < ν < 0.5.'}[f.rule];
  }
  if(finite(x.ri)&&finite(x.ro)&&x.ro<=x.ri)issues.ro='Must exceed the free inner radius.';
  if((c.module==='normal'||x.pipeMode==='explicit-pipe')&&finite(x.pipeRi)&&finite(x.pipeRo)&&x.pipeRi>=x.pipeRo)issues.pipeRi='Must be less than the outer radius.';
  if(c.module==='normal'&&finite(x.splitGap)&&finite(x.ri)&&x.splitGap>=2*x.ri)issues.splitGap='Must be smaller than the free clamp diameter.';
  return issues;
}
export function clampRequest(c){
  const error=Object.entries(clampIssues(c))[0];
  if(error)throw Error(all[error[0]].label+': '+error[1]);
  const input=Object.fromEntries(clampGroups(c).flatMap(([,fs])=>fs.map(({key})=>[key,c.input[key]])));
  const normal=c.module==='normal';
  const limits=(normal?validateContact:validateSplit)(input);
  if(limits.length)throw Error(limits.join(' '));
  return {kind:normal?'cl-normal':'cl-split',input};
}
export function radialGap(c){
  const {ri,pipeRo,pipeMode}=c.input;
  return (c.module==='normal'||pipeMode==='explicit-pipe')&&finite(ri)&&ri>0&&finite(pipeRo)&&pipeRo>0?ri-pipeRo:null;
}
export function clampFixture(module,fixture){
  const c=newClampCase(module);
  if(fixture.module!==module)throw Error('Wrong module for this fixture.');
  for(const [key,value] of Object.entries(fixture.input)){
    if(!all[key])continue;
    c.input[key]=value;
    if(finite(value))c.sources[key]={kind:'Fixture',value,label:fixture.id};
  }
  return c;
}
export function clampDesign(c,design,band){
  const transfer=liveDesignTransfer(design,c.module==='normal'?'fea-contact':'fea-split',{band},{});
  const {patch,receipt}=transfer,input={...c.input},sources={...c.sources};
  for(const row of receipt.rows){
    const key=row.field;
    if(!all[key])continue;
    if(finite(patch[key])){
      input[key]=patch[key];sources[key]={kind:'Design',value:patch[key],label:'Band '+(band+1)+' · '+clean(row.source)};
    }else if(sources[key]?.kind==='Design'){
      if(input[key]===sources[key].value)delete input[key];
      delete sources[key];
    }
  }
  if(input.pipeRo!==c.input.pipeRo&&!finite(patch.pipeRi)&&sources.pipeRi?.kind!=='Design'){
    delete input.pipeRi;delete sources.pipeRi;
  }
  return {case:{...c,input,sources},warnings:receipt.warnings};
}
export function clampCatalog(c,record){
  if(!finite(record.value)||record.value<=0)throw Error('Catalog record has no positive OD.');
  const r=record.value/2;
  const input={...c.input,pipeRo:r},sources={...c.sources,pipeRo:{kind:'DB',value:r,label:clean(record.record+' · '+(record.revision??'')+' · OD ÷ 2')}};
  // Do not carry a different pipe's old bore into the selected catalog geometry.
  if(c.input.pipeRo!==r){delete input.pipeRi;delete sources.pipeRi;}
  return {...c,input,sources};
}
