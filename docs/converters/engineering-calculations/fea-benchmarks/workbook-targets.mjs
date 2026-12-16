import {runWorkbookCase,validateBenchmarkData} from '../supports/cl-a1/xlsx-benchmarks.mjs';

const named=(inputs,label)=>inputs.find(x=>x.label===label);
const numericCell=c=>Number.isFinite(c?.value)&&c.value>=0&&typeof c.cell==='string'&&c.cell.length>0;
function pressureContext(data,record){
  const {source,sheet,inputs}=runWorkbookCase(data,record);
  const od=named(inputs,'Original OD'),width=named(inputs,'Band width');
  const targets=['Minimum pressure','Installation pressure'].map(label=>named(inputs,label));
  if(typeof record.id!=='string'||!record.id.trim()||!numericCell(od)||!numericCell(width)||!targets.every(numericCell)||!(od.value>0&&width.value>0)||
    !targets.every(x=>x.unit==='MPa')||![sheet,source.fileName,source.revision].every(x=>typeof x==='string'&&x.trim()))
    throw Error('Missing pressure target, source identity or geometry.');
  return {id:record.id,nps:record.nps,lookupNps:record.lookupNps??null,source:{
    fileName:source.fileName,revision:source.revision,sha256:source.sha256,sheet,
  },od,width,targets,role:'target',authority:'Historical workbook design targets; not an achieved pressure measurement.'};
}
export function workbookTargets(raw){
  if(!Array.isArray(raw?.records)||raw.records.length>1000)throw Error('Select a CL-A1 workbook evidence JSON with up to 1,000 original rows.');
  const data=validateBenchmarkData(raw),rows=[],rejected=[];
  for(const record of data.records.filter(r=>r.kind==='torque')){
    try{rows.push(pressureContext(data,record));}
    catch(error){rejected.push({id:record.id,reason:error.message});}
  }
  return {rows,rejected,excluded:data.records.filter(r=>r.kind!=='torque').length};
}
export function workbookTargetContext(record,actual){
  if(!actual||actual.kind!=='pressure')return {status:'awaiting-fea',note:'Run Normal Contact to see current geometry alongside the target.'};
  const size=[['pipe OD',2*actual.basis.pipeRo,record.od.value],['band width',actual.basis.width,record.width.value]];
  const mismatches=size.filter(([,a,b])=>!(Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(b)))).map(([k])=>k);
  return mismatches.length?{status:'different-geometry',note:'Different '+mismatches.join(' and ')+'. Historical context only.',mismatches}:
    {status:'geometry-only',note:'OD and width match. These are workbook targets, not achieved or measured seating pressure.'};
}
