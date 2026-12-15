import {selectModernRecord} from './modern-structural-audit.mjs';
import {initializeLinks,followMaterialSeries,refreshLinkedBand,markManual} from './linked-inputs.mjs';
import {refreshTemplate} from './structural-template.mjs';
import {markLoadManual} from './design-trials.mjs';
import {sourceReceipt} from './source-authority.mjs';
const pos=v=>Number.isFinite(v)&&v>0,finite=Number.isFinite;
// Explicit assembly trial; no measured installation inputs are copied. A linked companion
// follows source identity only, and retains its own manual and measured values.
export function syncAssembly(state,db,blankBand){
 if(state.serviceModel!=='empirical'||state.assemblyBasis!=='drawing'||!db||!state.bands?.length)return;
 const first=state.bands[0],l=initializeLinks(first);followMaterialSeries(first,db,state.source?.pipeMaterial);
 const d=db.drawing.find(x=>x.id===first.drawingReference?.id&&x.nps===l.nps);
 if(state.bands.length===1&&(!d||d.bands!==2))return;
 if(state.bands.length===1){const b=blankBand();b.assemblyCompanion=true;state.bands.push(b);}
 if(state.bands.length!==2){state.assemblyBasis='independent';return;}const b=state.bands[1];b.assemblyCompanion=true;
 const v=initializeLinks(b);for(const k of ['nps','series','seriesBasis','drawingId','scheduleId','arrangement'])v[k]=l[k];
 // These are selected source-trial modes, not actual physical values or measurements.
 if(b.sourcePopulationPending)for(const k of ['clampIdBasis','fitTrial','materialTrial','pressureMode','profileId','installTrial','historicalStrengthScreen'])v[k]=l[k];
 refreshLinkedBand(b,db);
}
export function structuralTrial(state,db){
 const b=state.bands?.[0],nps=b?.linkedInputs?.nps;if(!nps||!state.bands.every(b=>b.linkedInputs?.nps===nps))return null;
 const r=selectModernRecord(db,nps),src=db?.historicalStructural?.find(s=>s.id===r?.id),s=db?.sources?.find(s=>s.id===src?.sourceId),sk=db?.geometryAudit?.sketches?.find(s=>s.nps.includes(nps));
 if(!r||!src||!s?.sha256||r.sourceSha256!==s.sha256||!sk)return null;
 const row=r.geometryRow,w=r.cells?.['R'+row]?.value,t=r.cells?.['L'+row]?.value,d=Number(sk.description?.match(/(?:width (\d+(?:\.\d+)?) mm|(\d+(?:\.\d+)?) mm transverse)/)?.slice(1).find(Boolean)),leg=b.actualFit?.weldLeg;
 if(![w,t,d,leg].every(pos)||2*t>=d)return null;
 return {type:'twin',x:0,y:0,width:w,depth:d,web:t,composite:true,weldMode:'x',throat:.7*leg,weldZ:0,dimensionSource:{...sourceReceipt(db,src),cells:['R'+row,'L'+row],nps},widthSource:{member:sk.member,sha256:sk.sha256,nps,description:sk.description},throatBasis:'Trial 0.7 × clamp weld leg; not actual shoe weld',trialBasis:'Historical dimensions; assumed twin webs, full composite connection, four longitudinal welds, reference-plane cut/weld and origin.'};
}
export function applyStructuralTrial(state,db){
 const t=structuralTrial(state,db);if(!t)return false;
 if(state.empiricalPlate?.plates?.length||state.welds?.length||state.shoeTemplate?.type)return false;
 state.shoeTemplate=t;state.empiricalPlate??={};if(!finite(state.empiricalPlate.z))state.empiricalPlate.z=0;
 refreshTemplate(state,{apply:true,applyWeld:true});return true;
}
// A user-entered profile is applied only to missing source values. No nearest-NPS lookup.
export function fillMissingProjectBasis(state){
 const p=state.projectBasis;if(!p)return 0;let count=0;
 for(const b of state.bands??[]){initializeLinks(b);for(const [k,v] of Object.entries({mu:p.mu,'empirical.pmin':p.pmin,'empirical.pmax':p.pmax,'empirical.pinstall':p.pinstall})){if(!finite(v)||v<0)continue;const o=k==='mu'?b:b.empirical,key=k==='mu'?'mu':k.split('.')[1];if(o[key]==null){markManual(b,k,v);count++;}}}
 for(const b of state.bands??[]){if(pos(p.bandStressAllow)&&b.empirical.bandStressAllow==null){markManual(b,'empirical.bandStressAllow',p.bandStressAllow);count++;}if(pos(p.boltStressAllow)){for(const [i,q] of b.empirical.groups.entries()){if(q.allow==null||q.allowBasis==='historical-workbook'){markManual(b,`empirical.groups.${i}.allow`,p.boltStressAllow);count++;}}}}
 for(const k of ['Fx','Fy','Fz','Mx','My','Mz'])if(state.loads[k]==null&&finite(p.loads?.[k])){markLoadManual(state,k);state.loads[k]=p.loads[k];count++;}for(let i=0;i<3;i++)if(state.offset[i]==null&&finite(p.offset?.[i])){markLoadManual(state,'offset.'+i);state.offset[i]=p.offset[i];count++;}
 return count;
}
export function torqueComparison(b,db,target){const d=db?.drawing?.find(d=>d.id===b.drawingReference?.id);return {drawingReference:finite(d?.torque)?d.torque:null,splitTargets:target?.bolts?.map(q=>({split:q.split,count:q.count,perBolt:q.torque}))??[],note:'Drawing torque reference basis unverified; not a per-bolt target or a substitute for the pressure calculation.'};}
