import {normalizeSource,historicalIdentity,applyDrawingGeometry,applyScheduleGeometry} from './source-authority.mjs';
import {legacyReference} from './legacy-section-reference.mjs';
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const near=(a,b)=>finite(a)&&finite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(b));
function parseSource(text){
 let data;try{data=JSON.parse(text)}catch{const marker='const CL_DATA = ',start=text.indexOf(marker),end=text.indexOf(";\n'use strict';",start);if(start<0||end<0)throw Error('Use source authority JSON or original R01 HTML.');data=JSON.parse(text.slice(start+marker.length,end))}
 return normalizeSource(data);
}
function reconcile(data){
 const historical=data.historical.map(row=>({row,...historicalIdentity(data,row)}));
 return data.drawing.map(d=>{
  const candidates=historical.filter(h=>h.lookup?h.lookup.nps===d.nps:h.row.nps===d.nps);
  const h=candidates.map(v=>v.row),schedule=(data.schedule??[]).filter(s=>s.nps===d.nps);
  return {drawing:d,historical:h,schedule,association:'SEARCH_CANDIDATES_ONLY',flags:[...(h.length===0?['No historical schedule designation candidate']:[]),...(h.length>1?['Multiple historical records']:[]),...candidates.flatMap(({row:r,flags})=>[...flags,...(r.bolt!==d.bolt?['Hardware diameter differs']:[]),...(r.torqueRounded!==d.torque?['Torque values differ; basis unverified']:[]),...(r.width!==d.width?['Band width differs']:[]),...(r.count!==d.boltsPerBand?['Bolt count interpretation differs']:[])]),'Nominal designation is a search hint, never proof of actual OD, material series, arrangement or revision equivalence.']};
 });
}
function torqueReference(h,basis){
 const {nutFactor:K,stressCriterion:criterion}=basis;
 if(![h.od,h.width,h.groupArea,h.bolt,K,criterion].every(v=>finite(v)&&v>0)||![h.pinstall,h.pmin,h.pmax,h.mu,h.torqueRounded].every(v=>finite(v)&&v>=0))return {dn:h.dn,id:h.id,status:'INVALID_SOURCE',criterion,torqueBasis:'Invalid or missing source inputs; no historical arithmetic claimed.',comparisons:[],arithmeticMatch:false,aboveHistoricalCriterion:false};
 const force=h.od*h.width*h.pinstall,stress=force/h.groupArea,torque=K*force*h.bolt/1000;
 const normalMin=Math.PI*h.od*h.width*h.pmin,normalMax=Math.PI*h.od*h.width*h.pmax,friction=normalMin*h.mu,frictionMax=normalMax*h.mu;
 const comparisons=[['normalMax',normalMax,h.normalMax],['normalMin',normalMin,h.normalMin],['frictionMax',frictionMax,h.frictionMax],['frictionMin',friction,h.frictionMin],['groupForce',force,h.groupForce],['groupTorque',torque,h.torqueExact]].map(([name,value,original])=>({name,value,original:original??null,status:!finite(original)?'NOT_AVAILABLE':near(value,original)?'MATCH':'DIFFERENT'}));
 const roundedStress=1000*h.torqueRounded/(K*h.bolt*h.groupArea),equalShareTorque=finite(h.count)&&h.count>0?torque/h.count:null;
 return {dn:h.dn,id:h.id,status:'HISTORICAL_REFERENCE',force,stress,torque,friction,normalMin,normalMax,frictionMax,equalShareTorque,roundedStress,criterion,torqueBasis:'Historical group-force formula; equal-sharing individual equivalent only, no field torque recommendation.',comparisons,arithmeticMatch:near(force,h.groupForce)&&near(stress,h.stress)&&near(torque,h.torqueExact)&&near(friction,h.frictionMin),aboveHistoricalCriterion:finite(roundedStress)&&roundedStress>criterion};
}
function sourceDiagnostics(data){
 const rows=reconcile(data),basis=data.historicalBasis??{nutFactor:.2,stressCriterion:225,formula:'R01 historical worksheet replay only'};
 const hist=data.historical.map(h=>({...torqueReference(h,basis),identity:historicalIdentity(data,h),original:h}));
 const legacy=data.legacy.map(r=>{
  const modes=[['friction',r.friction],['weld',r.weld],['attachment',r.attachment]],valid=modes.every(v=>finite(v[1])),minimum=valid?Math.min(...modes.map(v=>v[1])):null;
  return {dn:r.dn,id:r.id,cachedOnly:true,minimum,governing:valid?modes.filter(v=>v[1]===minimum).map(v=>v[0]):[],reference:legacyReference(r)};
 });
 const structural=(data.historicalStructural??[]).map(r=>({...r,status:Object.values(r.results??{}).some(v=>v?.type==='e'||typeof v?.value==='string'&&v.value.startsWith('#'))?'INVALID_SOURCE':'UNVERIFIED_SOURCE'}));
 const comparisons=hist.flatMap(r=>r.comparisons),legacyChecks=legacy.flatMap(r=>r.reference.checks??[]);
 return {rows,hist,legacy,structural,errors:data.structuralErrors??[],basis,counts:{drawing:rows.length,schedule:(data.schedule??[]).length,historical:hist.length,legacy:legacy.length,arithmeticMatches:hist.filter(r=>r.arithmeticMatch).length,torqueComparisons:comparisons.filter(v=>v.status!=='NOT_AVAILABLE').length,torqueComparisonMatches:comparisons.filter(v=>v.status==='MATCH').length,invalidHistoricalRows:hist.filter(r=>r.status==='INVALID_SOURCE').length,criterionExceedances:hist.filter(r=>r.aboveHistoricalCriterion).length,hardwareDifferences:rows.filter(r=>r.flags.includes('Hardware diameter differs')).length,torqueDifferences:rows.filter(r=>r.flags.includes('Torque values differ; basis unverified')).length,nominalConflicts:hist.filter(r=>r.identity.flags.includes('Nominal heading differs from schedule designation.')).length,metallicOdDifferences:hist.filter(r=>r.identity.flags.includes('Historical OD differs from metallic schedule OD.')).length,invalidStructuralRows:structural.filter(r=>r.status==='INVALID_SOURCE').length,sourceErrorCells:(data.structuralErrors??[]).length,legacyReconstructed:legacy.filter(r=>r.reference.status==='HISTORICAL_RECONSTRUCTION').length,legacyChecks:legacyChecks.length,legacyMatches:legacyChecks.filter(v=>v.match).length}};
}
export {parseSource,reconcile,sourceDiagnostics,applyDrawingGeometry,applyScheduleGeometry,torqueReference};
