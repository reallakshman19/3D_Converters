import {normalizeSource,sourceReceipt} from './source-authority.mjs';
import {applyHistoricalPressure,pressureBand} from './empirical-design.mjs';
import {torqueReference} from './source-data.mjs';
import {legacyReference} from './legacy-section-reference.mjs';
import {modernStructuralAudit} from './modern-structural-audit.mjs';
const finite=v=>typeof v==='number'&&Number.isFinite(v);
// Same numerical comparison precision as the existing source replay, not an engineering tolerance.
function comparison(name,computed,original,unit){
 const available=finite(computed)&&finite(original);
 return {name,unit,computed:finite(computed)?computed:null,original:finite(original)?original:null,status:!available?'UNAVAILABLE':Math.abs(computed-original)<=1e-8*Math.max(1,Math.abs(original))?'MATCH':'DIFFERENT'};
}
export function replayEmpiricalSource(source){
 const db=normalizeSource(source),historical=[],legacy=[],modern=[];
 for(const h of db.historical){
  const row={source:sourceReceipt(db,h),nps:h.nps,dn:h.dn,status:'UNRESOLVED',checks:[],warnings:[]};
  try{
   const b=applyHistoricalPressure({geometry:{},empirical:{}},db,h.id),p=pressureBand(b),t=torqueReference(h,db.historicalBasis);
   row.checks=[['Minimum normal',p.min.normal,h.normalMin,'N'],['Maximum normal',p.max.normal,h.normalMax,'N'],['Minimum friction',p.min.axial,h.frictionMin,'N'],['Maximum friction',p.max.axial,h.frictionMax,'N'],['Two-split installation force',p.installation.totalTwoSplitForce,h.groupForce,'N'],['Historical group force',t.force,h.groupForce,'N'],['Historical group stress',t.stress,h.stress,'MPa'],['Historical group torque',t.torque,h.torqueExact,'N·m'],['Historical rounded torque',Math.ceil(t.torque/5)*5,h.torqueRounded,'N·m'],['Historical rounded stress',Math.ceil(1000*Math.ceil(t.torque/5)*5/(db.historicalBasis.nutFactor*h.bolt*h.groupArea)/10)*10,h.stressRounded,'MPa']].map(v=>comparison(...v));
   row.odSource=b.odReference;row.status=row.checks.every(v=>v.status==='MATCH')?'REPLAY_MATCH':row.checks.some(v=>v.status==='DIFFERENT')?'REPLAY_DIFFERENCE':'UNRESOLVED';
   if(t.aboveHistoricalCriterion)row.warnings.push('Original rounded torque exceeds the historical stress criterion. Not a recommended torque.');
  }catch(e){row.warnings.push(e.message)}historical.push(row);
 }
 for(const h of db.legacy){const r=legacyReference(h),checks=(r.checks??[]).map(v=>comparison(v.name,v.value,v.original,['longitudinalStress','circumferentialStress','compressionStress'].includes(v.name)?'MPa':v.name.endsWith('Area')?'mm²':v.name.endsWith('Zx')||v.name.endsWith('Zy')?'mm³':'N'));
  legacy.push({source:sourceReceipt(db,h),dn:h.dn,status:!checks.length?'UNRESOLVED':checks.every(v=>v.status==='MATCH')?'REPLAY_MATCH':checks.some(v=>v.status==='DIFFERENT')?'REPLAY_DIFFERENCE':'UNRESOLVED',checks,warnings:[r.warning],historicalMinimum:r.minimum??null});}
 const audited=modernStructuralAudit(db);
 for(const r of audited?.rows??[]){const checks=[comparison('Original axial capacity',r.capacity,r.originalCapacity,'kN'),comparison('Original combined denominator',r.capacity,r.combinedCapacity,'kN'),comparison('Stored longitudinal moment',r.exactMx,r.storedMx,'kN·m'),comparison('Stored circumferential moment',r.exactMz,r.storedMz,'kN·m')];
  modern.push({source:r.source??{id:r.id},nps:r.nps,status:finite(r.capacity)?'RECALCULATED_GROSS_AREA':'UNRESOLVED',checks,corrected:{capacity:r.capacity??null,axialStress:r.axialStress??null,axialUtilization:r.axialUtilization??null,exactMx:r.exactMx??null,exactMz:r.exactMz??null},originalResults:r.originalResults??null,warnings:r.warnings});}
 const count=rows=>({records:rows.length,matched:rows.filter(r=>r.status==='REPLAY_MATCH').length,recalculated:rows.filter(r=>r.status==='RECALCULATED_GROSS_AREA').length,unresolved:rows.filter(r=>r.status==='UNRESOLVED').length,different:rows.filter(r=>r.status==='REPLAY_DIFFERENCE').length,checks:rows.reduce((n,r)=>n+r.checks.length,0),matchingChecks:rows.reduce((n,r)=>n+r.checks.filter(v=>v.status==='MATCH').length,0),differentChecks:rows.reduce((n,r)=>n+r.checks.filter(v=>v.status==='DIFFERENT').length,0),unavailableChecks:rows.reduce((n,r)=>n+r.checks.filter(v=>v.status==='UNAVAILABLE').length,0)});
 return {schema:'CL-A1.empirical-source-replay.v1',sourceSchema:db.schema,sources:db.sources,historical,legacy,modern,summary:{historical:count(historical),legacy:count(legacy),modern:count(modern),originalErrorCells:db.structuralErrors.length},warnings:[...(audited?.warning?[audited.warning]:[]),...(audited?.orphanIds?.length?['Unmatched modern audit IDs (excluded from source record count): '+audited.orphanIds.join(', ')]:[]),...(!audited?['Corrected modern audit not available in this source library.']:[])],authority:'Source arithmetic replay only. Original workbook matches do not validate actual shoe capacity. Corrected modern gross-area results are not expected to match erroneous workbook entries; no actual geometry, hardware or tightening recommendation is applied to the design.'};
}
