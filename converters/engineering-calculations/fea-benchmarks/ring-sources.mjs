import {PHASE4_DATASETS} from '../../../vendor/create-pipe-data-db.js';
import {normalizeSource} from '../supports/cl-a1/source-authority.mjs';
import {liveDesignTransfer} from '../supports/cl-a1/fea-live-design.mjs';
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const validDiameter=v=>finite(v)&&v>0;
export function bundledOd(){
  return PHASE4_DATASETS.pipeSchedules.filter(r=>validDiameter(r.odMm)).map(r=>({
    value:r.odMm,kind:'catalog',record:'NPS '+r.nps+' · '+r.standard+' · schedule '+r.schedule,
    revision:r.datasetVersion,source:r.source,
  }));
}
export function importedOd(raw){
  if(raw?.schema!=='CL-A1.source.v1')throw Error('Select a versioned CL-A1 source library JSON.');
  const lib=normalizeSource(raw);
  const rows=lib.schedule.filter(r=>validDiameter(r.od)).map(r=>{
    const s=lib.sources.find(x=>x.id===r.sourceId);
    return {kind:'catalog',value:r.od,record:'NPS '+r.nps+' · '+r.series+' · '+r.locator,revision:r.revision??s?.revision,source:s?.fileName??r.sourceId};
  });
  if(!rows.length)throw Error('No traceable outside-diameter records in this library.');
  return rows;
}
export function readDesign(raw){
  const design=raw?.inputs??raw;
  if(!design||design.schema!=='CL-A1.R02'||!Array.isArray(design.bands)||!design.bands.length||
    design.bands.length>100||!design.bands.every(x=>x&&typeof x.geometry==='object'))
    throw Error('Choose a saved CL-A1 R02 design case, then select its band.');
  return design;
}
export function pullRingDesign(design,band){
  const result=liveDesignTransfer(design,'fea',{band},{});
  const {ro,ri,E,nu,pi}=result.patch;
  const fields={od:finite(ro)?2*ro:null,wall:finite(ro)&&finite(ri)?ro-ri:null,E,nu,pi};
  return {fields:Object.fromEntries(Object.entries(fields).filter(([,v])=>finite(v))),
    warnings:result.receipt.warnings,band:band+1};
}
export function applyOd(c,record){
  // The catalogue's nominal wall, grade and pressure never alter this case.
  return {...c,input:{...c.input,od:record.value},origin:{...c.origin,od:record}};
}
export function applyRingPull(c,pull){
  const input={...c.input,...pull.fields};
  for(const [key,previous] of Object.entries(c.origin.design?.fields??{})){
    if(!Object.hasOwn(pull.fields,key)&&c.input[key]===previous)input[key]=null;
  }
  if(finite(pull.fields.od)&&pull.fields.od!==c.input.od&&!finite(pull.fields.wall))input.wall=null;
  const od=finite(pull.fields.od)?{kind:'design',value:pull.fields.od,record:'CL-A1 Band '+pull.band,revision:'R02',source:'Selected saved design'}:
    c.origin.od?.kind==='design'&&input.od===null?null:c.origin.od;
  return {...c,input,origin:{...c.origin,od,design:{band:pull.band,fields:pull.fields}}};
}
