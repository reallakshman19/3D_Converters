// Historical prescribed-pressure reference, never an inferred preload or a rating.
import {normalizeSource,sourceReceipt,historicalIdentity,auditBandSource} from './source-authority.mjs';
import {torqueReference} from './source-data.mjs';
const finite=v=>typeof v==='number'&&Number.isFinite(v),positive=v=>finite(v)&&v>0;
const near=(a,b)=>finite(a)&&finite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
export function compareEmpirical(c,bands,coupled){
 const inputs=c.bands??[];if(!inputs.some(b=>b.empiricalReferenceId))return null;
 let db,issue;try{db=normalizeSource(c.sourceLibrary)}catch(e){issue=e.message}
 return inputs.map((b,i)=>{
  if(!b.empiricalReferenceId)return null;
  const out={inputIndex:i,referenceId:b.empiricalReferenceId,reference:null,computed:null,comparisons:null,warnings:[]};
  const r=bands[i],g=b.geometry??{},station=coupled?.stations?.find(s=>s.inputIndex===i);
  if(finite(r?.normal)&&r.normal>=0&&finite(b.mu)&&b.mu>=0&&positive(g.radius)&&positive(g.width)){
   out.computed={model:coupled?'coupled-contact':b.contactModel==='local'?'local-frame':'membrane',state:r.status,normal:r.normal,meanPressure:r.normal/(2*Math.PI*g.radius*g.width),fixedStateAxialBound:b.mu*r.normal,fixedStateTorsionBound:b.mu*r.normal*g.radius,achievedAxial:finite(station?.force?.[0])?station.force[0]:null};
   if(r.status==='partial')out.warnings.push('Computed values describe the last committed state, not the requested endpoint.');
  }else out.warnings.push('No committed contact result available; computed reference remains unknown.');
  const h=db?.historical.find(v=>v.id===b.empiricalReferenceId);
  if(!h){out.warnings.push('Selected historical record unavailable'+(issue?': '+issue:'.')+' Actual design calculation unchanged.');return out;}
  const id=historicalIdentity(db,h),source=sourceReceipt(db,h),ref=torqueReference(h,db.historicalBasis??{});
  out.reference={...source,od:h.od,width:h.width,mu:h.mu,pressureMin:h.pmin,pressureMax:h.pmax,lookupSeries:id.lookup?.series??null};
  if(ref.status!=='HISTORICAL_REFERENCE'||h.pmin>h.pmax){out.warnings.push('Historical pressure/torque source is invalid; no numerical reference inferred.');return out;}
  Object.assign(out.reference,{normalMin:ref.normalMin,normalMax:ref.normalMax,axialMin:ref.friction,axialMax:ref.frictionMax,torsionMin:ref.friction*h.od/2,torsionMax:ref.frictionMax*h.od/2});
  const audit=auditBandSource(b,db),sameSchedule=!!id.lookup&&b.odReference?.id===id.lookup.id&&!audit.warnings.some(w=>w.includes('OD reference')||w.includes('Actual pipe OD differs')||w.includes('OD schedule provenance'));
  out.matches={od:near(2*g.radius,h.od),width:near(g.width,h.width),mu:near(b.mu,h.mu),sourceSeries:sameSchedule};
  if(!Object.values(out.matches).every(Boolean))out.warnings.push('Historical OD, width, friction and verified original OD series must match for a numerical ratio; side-by-side values are different bases.');
  else if(out.computed){const ratio=(a,b)=>b>0?a/b:null;out.comparisons={normalToMin:ratio(out.computed.normal,ref.normalMin),normalToMax:ratio(out.computed.normal,ref.normalMax),axialBoundToMin:ratio(out.computed.fixedStateAxialBound,ref.friction),axialBoundToMax:ratio(out.computed.fixedStateAxialBound,ref.frictionMax)};}
  out.warnings.push('Historical prescribed-pressure arithmetic compared with the computed current contact state per band. Friction bounds are frozen-state limits, not achieved capacity, physical correlation, installation torque recommendations or approval. Material, liner, temperature and actual assembly applicability remain separate.');
  return out;
 });
}
export function renderEmpiricalComparison(host,rows,{el,table,warning,fmt}){
 if(!rows)return;
 const d=el('details');d.open=true;d.append(el('summary','Historical empirical reference versus computed contact'));host.append(d);
 for(const r of rows.filter(Boolean)){
  d.append(el('h3','Band '+(r.inputIndex+1)));
  if(r.reference){const a=r.reference;table(d,[['Source / locator',a.locator],['Reference OD / width / friction',`${fmt(a.od)} / ${fmt(a.width)} / ${fmt(a.mu)}`],['Historical prescribed pressure min / max (MPa)',`${fmt(a.pressureMin)} / ${fmt(a.pressureMax)}`],['Historical normal force min / max (N)',`${fmt(a.normalMin)} / ${fmt(a.normalMax)}`],['Historical axial friction bound min / max (N)',`${fmt(a.axialMin)} / ${fmt(a.axialMax)}`],['Historical torsion bound min / max (N·mm)',`${fmt(a.torsionMin)} / ${fmt(a.torsionMax)}`]]);}
  if(r.computed){const a=r.computed;table(d,[['Computed model / state',a.model+' / '+a.state],['Computed mean pressure (MPa)',a.meanPressure],['Computed normal force (N)',a.normal],['Computed fixed-state axial bound (N)',a.fixedStateAxialBound],['Computed fixed-state torsion bound (N·mm)',a.fixedStateTorsionBound],['Actually transferred axial force (N)',a.achievedAxial]]);}
  if(r.matches)table(d,Object.entries(r.matches).map(([k,v])=>['Matched '+k,v?'Yes':'No']));
  if(r.comparisons)table(d,Object.entries(r.comparisons).map(([k,v])=>[k+' (ratio)',v]));
  for(const w of r.warnings)warning(d,w);
 }
}
