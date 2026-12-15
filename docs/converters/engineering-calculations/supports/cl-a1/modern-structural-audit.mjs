// Source-derived audit only, not an actual geometry selection or a design rating.
import {sourceReceipt} from './source-authority.mjs';
const finite=v=>typeof v==='number'&&Number.isFinite(v),pos=v=>finite(v)&&v>0;
// A source trial may only select an unambiguous, provenance-matched nominal row.
export function selectModernRecord(db,nps){
 const x=db?.modernAudit,source=db?.sources?.find(s=>s.id===x?.sourceId);
 if(!pos(nps)||x?.schema!=='CL-A1.modern-audit.v1'||!source||source.sha256!==x.sourceSha256||!Array.isArray(x.records))return null;
 const originals=(db.historicalStructural??[]).filter(r=>r.nps===nps),matches=x.records.filter(r=>r?.nps===nps);
 if(originals.length!==1||matches.length!==1)return null;
 const original=originals[0],record=matches[0];
 return record.id===original.id&&original.sourceId===source.id&&record.sourceSha256===source.sha256&&x.records.filter(r=>r?.id===original.id).length===1?record:null;
}
export function modernStructuralAudit(db){
 const originals=db?.historicalStructural??[],x=db?.modernAudit;
 if(!db)return null;
 const source=db.sources?.find(s=>s.id===x?.sourceId);
 const valid=x?.schema==='CL-A1.modern-audit.v1'&&source&&source.sha256===x.sourceSha256&&Array.isArray(x.records);
 const records=valid?x.records:[],byId=new Map();
 for(const r of records){if(!r||typeof r!=='object')continue;const list=byId.get(r.id)??[];list.push(r);byId.set(r.id,list);}
 const rows=originals.map(original=>{const matches=byId.get(original.id)??[],r=matches[0],out={id:original.id,nps:original.nps,source:sourceReceipt(db,original),originalResults:original.results,warnings:[]};
 try{
 if(!valid)throw Error('Modern audit evidence absent or source identity invalid; original record retained.');
 if(matches.length!==1)throw Error(matches.length?'Duplicate modern audit records; no ambiguous recalculation.':'Modern audit record missing; original record retained.');
 if(r.sourceSha256!==source.sha256||original.sourceId!==source.id||original.nps!==r.nps)throw Error('Modern source record identity mismatch.');
 const v=k=>r.cells?.[k]?.cell===k?r.cells[k].value:null,L=r.loadRow,G=r.geometryRow,A=r.axialRow,C=r.combinedRow,W=r.weldRow;
 if(![L,G,A,C,W].every(Number.isInteger)||[v('C'+L),v('B'+G),v('C'+A),v('B'+C),v('C'+W)].some(n=>n!==r.nps))throw Error('Nominal row identity mismatch.');
 const area=v('U'+G),fy=v('K12'),gamma=v('K23'),height=v('K16'),vertical=v('L'+L),longitudinal=v('N'+L),circumferential=v('P'+L);
 if(![area,fy,gamma,height].every(pos)||![vertical,longitudinal,circumferential].every(finite))throw Error('Recorded gross area, material, lever or factored loads unavailable.');
 const limit=fy/gamma,capacity=area*limit/1000,originalCapacity=v('F'+A),combinedCapacity=v('G'+C);
 Object.assign(out,{source:sourceReceipt(db,original),geometryLocator:'Final!U'+G,recordedArea:area,stressLimit:limit,vertical,longitudinal,circumferential,lever:height,capacity,axialStress:-1000*vertical/area,axialUtilization:Math.abs(vertical)/capacity,originalCapacity,combinedCapacity,exactMx:longitudinal*height/1000,exactMz:circumferential*height/1000,storedMx:v('R'+L),storedMz:v('T'+L),types:{load:v('E'+L),geometry:v('D'+G),bending:v('E'+A),combined:v('D'+C),weld:v('E'+W)},originalResults:original.results});
 if(new Set(Object.values(out.types)).size!==1)out.warnings.push('Conflicting shoe classification across source tables. Actual arrangement not established.');
 if(finite(originalCapacity)&&Math.abs(originalCapacity-capacity)>1e-8)out.warnings.push('Original axial capacity differs from recorded-area × fy / gammaM0.');
 if(finite(combinedCapacity)&&Math.abs(combinedCapacity-capacity)>1e-8)out.warnings.push('Original combined-check axial denominator differs from recorded-area calculation.');
 if(v('E'+C)!==vertical)out.warnings.push('Combined check uses different vertical design load from the matching nominal row.');
 out.warnings.push('Axial yield screen based on recorded gross area only. Actual plate locations, net area, stiffeners and weld layout not established; no bending/weld/shear capacity or overall safe verdict inferred from error or cached Safe cells.');
 }catch(e){out.warnings.push(e.message)}return out;});
 const orphanIds=[...byId.keys()].filter(id=>!originals.some(r=>r.id===id));
 return {rows,orphanIds,warning:'Original workbook values are audit evidence, not authoritative geometry or capacity. Corrected values use independent dimensional equations; explicit plate geometry is required for full normal-stress recovery.'};
}
