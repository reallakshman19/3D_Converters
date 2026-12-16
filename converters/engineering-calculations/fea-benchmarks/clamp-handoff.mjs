// A local, selected-band handoff. No full CL-A1 design or library is stored by this module.
export const handoffSchema='fea-workbench.cl-a1-handoff/1';
export const handoffRequest='cl-a1:prepare-fea-copy';
export const handoffReply='cl-a1:fea-copy-prepared';
export const handoffPrefix='3d-converters.fea-handoff.';
const idOk=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v);
const hashOk=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const fields=['ri','ro','width','E','nu','pipeRi','pipeRo','pipeE','pipeNu','pipePi','splitGap','kLeft','kRight','closeLeft','closeRight'];
export const handoffKey=id=>handoffPrefix+id;

export function readHandoffSource(raw){
  if(!idOk(raw?.sourceId)||!hashOk(raw.sourceHash)||!Number.isInteger(raw.band)||raw.band<0||raw.band>99||
     !raw.input||typeof raw.input!=='object'||!Array.isArray(raw.rows)||raw.rows.length>fields.length)
    throw Error('Invalid selected-band snapshot.');
  const input={},sources={};
  for(const key of fields){
    const value=raw.input[key];if(value==null)continue;
    if(!Number.isFinite(value))throw Error('Invalid source value: '+key);
    const row=raw.rows.find(r=>r?.field===key&&r.value===value&&typeof r.source==='string'&&r.source.trim());
    if(!row)throw Error('Missing source for '+key+'.');
    input[key]=value;sources[key]={kind:'Design',value,label:row.source.slice(0,180)};
  }
  if(raw.mu!=null&&(!Number.isFinite(raw.mu)||raw.mu<0))throw Error('Invalid source friction coefficient.');
  return {sourceId:raw.sourceId,sourceHash:raw.sourceHash,band:raw.band,input,sources,mu:raw.mu??null};
}
export function createHandoff(id,raw){
  if(!idOk(id))throw Error('Invalid draft identifier.');
  return {schema:handoffSchema,id,source:readHandoffSource(raw),draft:null,result:null};
}
export function handoffId(url){
  const id=new URL(url).searchParams.get('feaDraft');return idOk(id)?id:null;
}
export function loadHandoff(storage,id){
  if(!idOk(id))return null;
  try{
    const text=storage.getItem(handoffKey(id));if(!text||text.length>100000)return null;
    const x=JSON.parse(text);
    if(x.schema!==handoffSchema||x.id!==id)return null;
    const s=x.source;
    if(!s?.sources||typeof s.sources!=='object')return null;
    const rows=Object.entries(s.sources).map(([field,p])=>({field,value:p?.value,source:p?.label}));
    return {...x,source:readHandoffSource({...s,rows})};
  }catch{return null;}
}
export function saveHandoff(storage,record){
  const text=JSON.stringify(record);
  if(!idOk(record.id)||record.schema!==handoffSchema||text.length>100000)throw Error('Cannot save this Workbench copy.');
  storage.setItem(handoffKey(record.id),text);
}
export async function designHash(design,crypto){
  // Source libraries stay private and need not be copied or included in the hash.
  const {sourceLibrary,...designValues}=design;
  const bytes=new TextEncoder().encode(JSON.stringify(designValues));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
}
export function resultContext(current,record){
  const s=record.source,r=record.result;
  if(!r||r.sourceId!==s.sourceId||r.sourceHash!==s.sourceHash||r.band!==s.band||
     !Number.isInteger(r.accepted)||r.accepted<1||!Number.isFinite(r.peakAbsTorqueNm)||!Number.isFinite(r.peakAbsAxialForceN)||!Array.isArray(r.overrides))return null;
  const same=current.sourceId===s.sourceId&&current.sourceHash===s.sourceHash&&current.band===s.band;
  return {current:same,result:r};
}
export function linkableCombined(record,combined,normalInput){
  if(combined?.status!=='complete'||!normalInput||!Array.isArray(combined.steps)||
    !combined.installation?.input||Object.keys(normalInput).length!==Object.keys(combined.installation.input).length||
    !Object.entries(normalInput).every(([k,v])=>combined.installation.input[k]===v))return null;
  const {source}=record,applied=combined.installation.input;
  const overrides=Object.keys(source.input).filter(k=>source.input[k]!==applied[k]);
  if(source.mu!==null&&source.mu!==combined.settings.mu)overrides.push('mu');
  return {sourceId:source.sourceId,sourceHash:source.sourceHash,band:source.band,
    installation:{input:applied,forces:combined.installation.reference},friction:combined.settings,
    history:combined.motion,steps:combined.steps,accepted:combined.accepted,
    firstSampledSliding:combined.firstSliding?combined.firstSliding.index+1:null,
    peakAbsTorqueNm:combined.torque,peakAbsAxialForceN:combined.axial,overrides};
}
