// A numerical value is effective only if the available authoritative lanes agree.
// The legacy normalized object is classification, not an implicit numeric edit lane.
const present=v=>v!==undefined&&v!==null&&String(v).trim()!=='';
const geometryKeys=['odMm','wallThicknessMm','reducerSmallOdMm','reducerSmallWallThicknessMm','branchOdMm','branchWallThicknessMm'];
const attributes=[...Array.from({length:9},(_,i)=>'TEMPERATURE-'+(i+1)),
  ...Array.from({length:9},(_,i)=>'PRESSURE-'+(i+1)),
  'CORROSION-ALLOWANCE','INSULATION-THICKNESS','FLUID-DENSITY-KG-M3','INSULATION-DENSITY-KG-M3','WEIGHT','CII-MATERIAL-NUMBER'];
function resolve(key,values,normalized){
  const entries=values.filter(([,v])=>present(v));
  if(present(normalized))entries.push(['normalized-classification (requires explicit engineering mapping)',normalized]);
  if(!entries.length)return null;
  if(entries.some(([lane,v])=>lane.startsWith('normalized')||!Number.isFinite(Number(v))))
    return {key,values:Object.fromEntries(entries),reason:'Unmapped or invalid numerical authority'};
  const first=Number(entries[0][1]);
  if(entries.some(([,v])=>Math.abs(Number(v)-first)>Math.max(1e-6,Math.abs(first)*1e-9)))
    return {key,values:Object.fromEntries(entries),reason:'Conflicting numerical authorities'};
  return null;
}
export function engineeringConflicts(comp){
  const raw=comp.rawAttributes||{},derived=comp.derived||{},normal=comp.normalized||{};
  let catalogue={};
  try{catalogue=JSON.parse(raw['CATALOGUE-FIELD-SOURCES']||'{}')||{};}catch{return [{key:'CATALOGUE-FIELD-SOURCES',reason:'Invalid catalogue authority JSON'}];}
  const issues=[];
  for(const key of attributes){
    const issue=resolve(key,[['raw',raw[key]],['derived',derived.engineeringAttributes?.[key]],...(key==='WEIGHT'?[['catalogue',catalogue.weight?.sourceValue]]:[])],normal[key]);
    if(issue)issues.push(issue);
  }
  for(const key of geometryKeys){
    const issue=resolve(key,[['raw',raw[key]],['derived',derived.engineeringGeometry?.[key]],...(comp.type==='PIPE'?[['catalogue',catalogue[key]?.sourceValue]]:[])],normal[key]);
    if(issue)issues.push(issue);
  }
  return issues;
}
