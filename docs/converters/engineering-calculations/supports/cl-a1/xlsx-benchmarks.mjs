import {reconcileWorkbookStructure} from './benchmark-reconciliation.mjs';
// Original cached XLSX inputs; use the same production empirical kernels as the design.
import {pressureBand} from './empirical-design.mjs';
import {torqueReference} from './source-data.mjs';
import {modernStructuralAudit} from './modern-structural-audit.mjs';
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const equal=(a,b)=>finite(a)&&finite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(b));
const checked=(label,cell,computed,unit)=>({label,cell:cell?.cell??null,original:cell?.value??null,computed:finite(computed)?computed:null,unit,status:!finite(cell?.value)||!finite(computed)?'UNAVAILABLE':equal(computed,cell.value)?'MATCH':'DIFFERENT'});
const input=(label,cell,unit)=>({label,cell:cell?.cell??null,value:cell?.value??null,unit});
export function validateBenchmarkData(d){
 if(d?.schema!=='CL-A1.xlsx-benchmarks.v1'||!Array.isArray(d.records)||!d.records.length||!Array.isArray(d.sources))throw Error('Use the original XLSX benchmark evidence JSON.');
 if(new Set(d.records.map(r=>r.id)).size!==d.records.length||new Set(d.sources.map(s=>s.id)).size!==d.sources.length)throw Error('Duplicate benchmark identity.');
 for(const r of d.records){const s=d.sources.find(s=>s.id===r.sourceId);if(!s||!/^[a-f0-9]{64}$/i.test(s.sha256)||!['torque','structure'].includes(r.kind)||!finite(r.nps)||!r.cells)throw Error('Invalid benchmark identity or source.');}
 // Only torque records need the historical torque basis; structural records do not use it.
 if((d.basis||d.records.some(r=>r.kind==='torque'))&&(!finite(d.basis?.nutFactor)||d.basis.nutFactor<=0||!finite(d.basis?.stressCriterion)||d.basis.stressCriterion<=0||d.basis.torqueRounding!==5||d.basis.stressRounding!==10))throw Error('Historical workbook basis is missing or unsupported.');
 return d;
}
export function runWorkbookCase(d,r){
 const source=d.sources.find(s=>s.id===r.sourceId),c=k=>r.cells[String(k)],v=k=>c(k)?.value;
 const out={id:r.id,kind:r.kind,nps:r.nps,dn:r.dn??null,lookupNps:r.lookupNps??null,source,sheet:r.sheet,inputs:[],checks:[],warnings:[],derived:[]};
 if(r.kind==='torque'){
  const fields=[['Nominal DN',10,'mm'],['Original OD',11,'mm'],['Band width',18,'mm'],['Workbook bolt count',20,''],['Maximum pressure',21,'MPa'],['Minimum pressure',22,'MPa'],['Friction coefficient',29,''],['Installation pressure',36,'MPa'],['Workbook group area',38,'mm²'],['Bolt diameter',39,'mm']];
  out.inputs=fields.map(([l,k,u])=>input(l,c(k),u));out.inputs.push(input('Historical nut factor',{cell:d.basisCells?.torqueFormula?.cell,value:d.basis.nutFactor},''));
  if(!fields.every(([,k])=>finite(v(k))))throw Error('Missing original torque input; no substitution.');
  if(v(11)!==r.lookupOd)throw Error('Original OD lookup mismatch.');
  const h={id:r.id,dn:r.dn,od:v(11),width:v(18),count:v(20),pmax:v(21),pmin:v(22),mu:v(29),pinstall:v(36),groupArea:v(38),bolt:v(39),torqueRounded:v(46)};
  const p=pressureBand({geometry:{radius:h.od/2,width:h.width},mu:h.mu,empirical:{pmin:h.pmin,pmax:h.pmax,pinstall:h.pinstall}}),t=torqueReference(h,d.basis);
  if(t.status!=='HISTORICAL_REFERENCE')throw Error('Invalid historical torque inputs.');
  const round=Math.ceil(t.torque/d.basis.torqueRounding)*d.basis.torqueRounding,stress=Math.ceil(1000*round/(d.basis.nutFactor*h.bolt*h.groupArea)/d.basis.stressRounding)*d.basis.stressRounding;
  out.checks=[['Maximum normal',26,p.max.normal,'N'],['Minimum normal',27,p.min.normal,'N'],['Maximum friction',31,p.max.axial,'N'],['Minimum friction',32,p.min.axial,'N'],['Installation total two-split force',41,p.installation?.totalTwoSplitForce,'N'],['Historical group force',41,t.force,'N'],['Historical group stress',42,t.stress,'MPa'],['Historical group torque',44,t.torque,'N·m'],['Rounded group torque',46,round,'N·m'],['Rounded group stress',47,stress,'MPa']].map(([l,k,a,u])=>checked(l,c(k),a,u));
  out.warnings.push('Historical worksheet group-area / group-force convention. Do not treat rounded group torque as an individual bolt tightening requirement.');
  if(stress>d.basis.stressCriterion)out.warnings.push('Original rounded group stress exceeds the historical screen. A numerical match does not mean acceptable design.');
  if(r.nps!==r.lookupNps)out.warnings.push(`Original nominal heading NPS ${r.nps}; actual lookup NPS ${r.lookupNps}. Do not substitute actual pipe geometry.`);
 }else{
  const {loadRow:L,geometryRow:G,axialRow:A,combinedRow:C,weldRow:W}=r;
  const original={id:r.id,nps:r.nps,sourceId:r.sourceId,revision:source.revision,locator:`Final!AQ${L}:AR${L}`,results:{AQ:c('AQ'+L),AR:c('AR'+L)}};
  const row=modernStructuralAudit({sources:[source],historicalStructural:[original],modernAudit:{schema:'CL-A1.modern-audit.v1',sourceId:source.id,sourceSha256:source.sha256,records:[{...r,sourceSha256:source.sha256}]}}).rows[0];
  out.inputs=[['Recorded gross area','U'+G,'mm²'],['Yield strength','K12','MPa'],['Material factor','K23',''],['Lever arm','K16','mm'],['Factored vertical load','L'+L,'kN'],['Factored longitudinal load','N'+L,'kN'],['Factored circumferential load','P'+L,'kN']].map(([l,k,u])=>input(l,c(k),u));
  out.checks=[checked('Gross axial resistance',c('F'+A),row.capacity,'kN'),checked('Combined-check axial denominator',c('G'+C),row.capacity,'kN'),checked('Longitudinal moment',c('R'+L),row.exactMx,'kN·m'),checked('Circumferential moment',c('T'+L),row.exactMz,'kN·m'),checked('Original combined result AQ',c('AQ'+L),null,''),checked('Original combined result AR',c('AR'+L),null,'')];
  out.reconciliation=reconcileWorkbookStructure(r);
  out.derived=[{label:'Recalculated gross axial stress',value:row.axialStress??null,unit:'MPa'},{label:'Recalculated gross axial utilization',value:row.axialUtilization??null,unit:''}];out.warnings.push(...row.warnings);
 }
 out.summary={matches:out.checks.filter(x=>x.status==='MATCH').length,differences:out.checks.filter(x=>x.status==='DIFFERENT').length,unavailable:out.checks.filter(x=>x.status==='UNAVAILABLE').length};return out;
}
export function runWorkbookBenchmarks(d){validateBenchmarkData(d);const rows=d.records.map(r=>{try{return runWorkbookCase(d,r)}catch(e){return {id:r.id,kind:r.kind,nps:r.nps,error:e.message,checks:[],summary:{matches:0,differences:0,unavailable:0}}}});return {schema:'CL-A1.xlsx-benchmark-receipt.v1',sources:d.sources,corrections:d.corrections??[],custody:d.custody,originalErrorCount:d.originalErrorCount,rows,summary:Object.fromEntries(['torque','structure'].map(k=>{const a=rows.filter(r=>r.kind===k);return [k,{cases:a.length,errors:a.filter(r=>r.error).length,...Object.fromEntries(['matches','differences','unavailable'].map(s=>[s,a.reduce((n,r)=>n+r.summary[s],0)]))}]}))};}
