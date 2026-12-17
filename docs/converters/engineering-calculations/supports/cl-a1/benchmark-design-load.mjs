// Explicit, source-attributed historical trials. No measured installation or project allowable is invented.
import {runWorkbookCase} from './xlsx-benchmarks.mjs';
import {initializeLinks,markManual,refreshLinkedBand,fitDerived} from './linked-inputs.mjs';
import {applyDrawingGeometry,applyScheduleGeometry,historicalIdentity,sourceReceipt} from './source-authority.mjs';
import {coarseThreadPitch,historicalStrengthReference} from './bolt-strength-reference.mjs';
import {historicalStructuralBasis} from './structural-criteria.mjs';
import {structuralTrial} from './design-basis.mjs';
import {refreshTemplate} from './structural-template.mjs';
const pos=v=>Number.isFinite(v)&&v>0,finite=Number.isFinite;
const unique=a=>a.length===1?a[0]:null;
const val=(r,k)=>r?.cells?.[String(k)]?.value;
const loc=(r,k)=>`${r.sheet}!${r.cells[String(k)]?.cell??k}`;
const src=(data,r)=>data?.sources?.find(s=>s.id===r?.sourceId);
const get=(o,p)=>p.split('.').reduce((v,k)=>v?.[k],o);
function stamp(b,path,value,origin){markManual(b,path,value);b.benchmarkInputs??={};b.benchmarkInputs[path]={value,origin};}
function sourceMatch(db,data,id){const s=data?.sources?.find(x=>x.id===id),d=db?.sources?.find(x=>x.id===id);return !!s&&!!d&&s.sha256===d.sha256;}
function verifiedHistorical(db,data,r){if(!db||!sourceMatch(db,data,r.sourceId))return null;const h=unique(db.historical.filter(x=>x.id===r.id));if(!h)return null;const lookup=historicalIdentity(db,h).lookup;if(!lookup||lookup.nps!==r.lookupNps||lookup.od!==val(r,11)||h.width!==val(r,18)||h.bolt!==val(r,39)||h.count!==val(r,20)||h.groupArea!==val(r,38))return null;return {h,lookup};}
function addNote(state,message){state.benchmarkOrigin.notes.push(message);}
function makeTorqueBand(r,data,db,state,{supplement}){
 const v=k=>val(r,k),n=v(20),a=v(38),d=v(39),K=data.basis.nutFactor;
 let b={geometry:{radius:v(11)/2,width:v(18)},installation:{mode:'closure'},mu:v(29),splits:[[],[]],empirical:{pmin:v(22),pmax:v(21),pinstall:v(36),groups:[{},{}]},actualFit:{boltDiameter:d},sourcePopulationPending:false};
 const h=verifiedHistorical(db,data,r),sameSize=r.nps===r.lookupNps;
 if(h)b=applyScheduleGeometry(b,h.lookup,db);
 // Drawing thickness is a supplemental nominal trial only when the original width agrees.
 const drawing=supplement&&sameSize&&db?unique(db.drawing.filter(x=>x.nps===r.nps)):null;
 const fitOK=!!drawing&&drawing.width===v(18),hardwareOK=fitOK&&drawing.bolt===d;
 if(fitOK)b=applyDrawingGeometry(b,drawing,db,null);
 const l=initializeLinks(b);l.nps=h?.lookup.nps??r.lookupNps??r.nps;l.seriesBasis='manual';l.pressureMode=h?'selected':'manual';l.profileId=h?.h.id??null;
 if(h){b.empirical.referenceId=h.h.id;b.empiricalReferenceId=h.h.id;}
 // Preserve original workbook values when catalogue inputs disagree or refresh.
 for(const [path,k,value] of [['geometry.radius',11,v(11)/2],['geometry.width',18,v(18)],['mu',29,v(29)],['empirical.pmin',22,v(22)],['empirical.pmax',21,v(21)],['empirical.pinstall',36,v(36)],['actualFit.boltDiameter',39,d]])stamp(b,path,value,loc(r,k)+(path==='geometry.radius'?' ÷ 2':''));
 // Prevent implicit fallback to a different drawing diameter or width on refresh.
 for(const path of ['geometry.bandThickness','actualFit.holeDiameter','actualFit.boltLength','actualFit.holeSpacing','actualFit.bendRadius','actualFit.weldLeg','actualFit.clampID','actualFit.bandMaterial','actualFit.fastenerMaterial'])markManual(b,path,null);
 if(fitOK){const ref=sourceReceipt(db,drawing),origin=`Rev 02 nominal drawing trial · ${ref.locator}`;stamp(b,'geometry.bandThickness',drawing.thickness,origin);const f=fitDerived(b,db);if(pos(f.bendMin))stamp(b,'actualFit.bendRadius',f.bendMin,origin+' · 1.5 × E');if(pos(f.weldReference))stamp(b,'actualFit.weldLeg',f.weldReference,origin+' · min(t,6)');if(f.bandMaterial)stamp(b,'actualFit.bandMaterial',f.bandMaterial,origin);if(hardwareOK){for(const [path,k] of [['actualFit.holeDiameter','hole'],['actualFit.boltLength','length'],['actualFit.holeSpacing','F']])if(pos(drawing[k]))stamp(b,path,drawing[k],origin);if(f.fastenerMaterial)stamp(b,'actualFit.fastenerMaterial',f.fastenerMaterial,origin);}
  addNote(state,`Supplemental Rev 02 nominal band thickness ${drawing.thickness} mm${hardwareOK?', compatible hole/bolt dimensions and material designations':''}; drawing trials, not measured geometry.${hardwareOK?'':' Drawing bolt diameter differs; drawing-specific hole, bolt length and grade not transferred.'}`);
 }else if(drawing)addNote(state,`Drawing width ${drawing.width} mm differs from workbook ${v(18)} mm; drawing band thickness/hardware not adopted.`);
 if(!sameSize)addNote(state,`Workbook heading NPS ${r.nps} resolves to NPS ${r.lookupNps}; no same-size drawing or shoe supplementation.`);
 if(Number.isInteger(n)&&n>0&&n%2===0&&pos(a)&&pos(d)&&pos(K)){
  for(let i=0;i<2;i++){const pre=`empirical.groups.${i}.`;b.empirical.groups[i].areaMode='manual';stamp(b,pre+'count',n/2,loc(r,20)+' ÷ 2 · equal split trial');stamp(b,pre+'d',d,loc(r,39));stamp(b,pre+'area',a/n,`${loc(r,38)} ÷ ${loc(r,20)} · historical minor-area basis`);stamp(b,pre+'K',K,`${data.basisCells?.torqueFormula?.cell??'Workbook torque formula'} · historical factor`);stamp(b,pre+'prev',0,'Original linear torque formula has zero intercept · trial, not measured');const pitch=coarseThreadPitch(d);if(supplement&&pos(pitch))stamp(b,pre+'pitch',pitch,'Nominal metric coarse pitch trial only; workbook minor area retained');}
  addNote(state,`Historical ${n}-bolt group allocated symmetrically as ${n/2} per split (explicit equal-sharing trial); individual minor area ${Number((a/n).toPrecision(8))} mm². Zero prevailing torque reproduces the original formula, not measured tightening. Group torque is not an individual tightening setting.`);
 }else addNote(state,'Workbook bolt count/area cannot support a positive, equal two-split allocation. Individual inputs remain unresolved.');
 const screen=historicalStrengthReference(db);if(screen&&data.basis.stressCriterion===screen.limit){l.historicalStrengthScreen=true;for(const q of b.empirical.groups){q.allow=screen.limit;q.allowBasis='historical-workbook';}for(let i=0;i<2;i++){const p=`empirical.groups.${i}.allow`;delete l.manual[p];l.expected[p]=screen.limit;}}
 if(screen)addNote(state,'225 MPa historical bolt screen is distinct from actual grade- and temperature-dependent allowables.');
 refreshLinkedBand(b,db);return b;
}
function loadStructure(state,r,db,data,{geometryTrial}){
 const v=k=>val(r,k),L=r.loadRow,G=r.geometryRow;
 const values=[v('N'+L),v('P'+L),v('L'+L),v('K16')];if(values.every(finite)){
  state.loads={Fx:values[0]*1000,Fy:values[1]*1000,Fz:-values[2]*1000,Mx:0,My:0,Mz:0};state.offset=[0,0,values[3]];
  addNote(state,`Factored structural workbook loads from ${r.sheet}!N${L}, P${L}, L${L}; +X longitudinal, +Y circumferential, −Z vertical, no applied couples; lever ${values[3]} mm from K16. Historical sign convention, not project service loads.`);
 }
 const criteria=[v('K12'),v('K23'),v('K13'),v('K24')];
 if(criteria.every(pos)){state.structuralCriterion={...historicalStructuralBasis,fy:criteria[0],gammaM0:criteria[1],fu:criteria[2],gammaM2:criteria[3]};addNote(state,'Historical section yield and weld factors populated separately; not project allowables.');}
 // These are dimensional records, not proof of actual shoe topology. Optional existing trial is opt-in.
 const w=v('R'+G),t=v('L'+G),throat=v('K15'),area=v('U'+G);const b=state.bands[0],nps=r.nps;
 const sk=sourceMatch(db,data,r.sourceId)?db.geometryAudit?.sketches?.find(s=>s.nps.includes(nps)):null;
 const depth=sk?Number(sk.description?.match(/(?:width (\d+(?:\.\d+)?) mm|(\d+(?:\.\d+)?) mm transverse)/)?.slice(1).find(Boolean)):null;
 if(pos(w)&&pos(t)){state.shoeTemplate={width:w,web:t,...(pos(depth)?{depth}:{}),...(pos(throat)?{throat}:{}),dimensionSource:{sourceId:r.sourceId,sourceSha256:src(data,r)?.sha256,locator:`${r.sheet}!R${G}, L${G}, K15`,nps},widthSource:sk?{member:sk.member,sha256:sk.sha256,description:sk.description,nps}:null,trialBasis:'Workbook nominal section dimensions only; select actual topology and weld path.'};addNote(state,`Shoe length ${w} mm, web thickness ${t} mm${pos(depth)?', historical sketch width '+depth+' mm':''}, effective throat ${throat??'unknown'} mm populated as reference dimensions. Actual topology, weld path and section moduli not established.`);}
 if(geometryTrial&&b.linkedInputs?.nps===nps&&sourceMatch(db,data,r.sourceId)&&pos(area)&&Math.abs(2*w*t-area)<1e-8*Math.max(1,area)){
  const trial=structuralTrial(state,db);if(trial&&pos(throat)){state.shoeTemplate={...trial,throat,throatBasis:`Workbook ${r.sheet}!K15`,trialBasis:'Explicit twin-web/composite/four-longitudinal-weld benchmark trial, not actual CL-S1/S2 geometry.'};state.empiricalPlate={plates:[],z:0};refreshTemplate(state,{apply:true,applyWeld:true});addNote(state,'User-selected illustrative twin-web trial applied; separate corrected geometry calculation is not the unavailable original combined result.');}
 }
}
export function makeBenchmarkDesign(record,receipt,library,data,{supplement=true,geometryTrial=false}={}){
 if(!data||!record||receipt.id!==record.id)throw Error('Original benchmark evidence required for loading.');
 const state={schema:'CL-A1.R02',serviceModel:'empirical',inputPopulationMode:'manual',assemblyBasis:'independent',source:{reference:`Historical XLSX benchmark: ${record.id}`,variant:'Historical benchmark trial — not actual assembly'},bands:[],loads:{},offset:[null,null,null],section:{},welds:[],weldAllow:null,benchmarkOrigin:{id:record.id,kind:record.kind,nps:record.nps,sourceId:record.sourceId,sourceSha256:receipt.source.sha256,sheet:record.sheet,supplement,geometryTrial,notes:[],sources:[{id:record.id,sourceId:record.sourceId,sha256:receipt.source.sha256}]}};
 if(library)state.sourceLibrary=library;
 let torque=record.kind==='torque'?record:null,structure=record.kind==='structure'?record:null;
 if(supplement){if(!torque)torque=unique(data.records.filter(x=>x.kind==='torque'&&x.nps===record.nps&&x.lookupNps===record.nps));if(!structure&&record.nps===record.lookupNps)structure=unique(data.records.filter(x=>x.kind==='structure'&&x.nps===record.nps));}
 for(const r of [torque,structure].filter(r=>r&&r.id!==record.id)){const rr=runWorkbookCase(data,r);state.benchmarkOrigin.sources.push({id:r.id,sourceId:r.sourceId,sha256:rr.source.sha256});addNote(state,`Supplemental same-size ${r.kind} workbook case ${r.id}; original selected receipt remains separate.`);}
 if(torque)state.bands.push(makeTorqueBand(torque,data,library,state,{supplement}));else{
  const b={geometry:{},installation:{mode:'closure'},mu:null,splits:[[],[]],empirical:{groups:[{},{}]},actualFit:{},sourcePopulationPending:false};const l=initializeLinks(b);l.nps=supplement?record.nps:null;l.seriesBasis='manual';markManual(b,'geometry.radius',null);state.bands.push(b);refreshLinkedBand(b,library);addNote(state,'No unambiguous same-size torque workbook case; no pressure or pipe OD inferred.');
 }
 if(structure)loadStructure(state,structure,library,data,{geometryTrial});else addNote(state,'No matching structural service loads; enter actual loads and offset.');
 addNote(state,'Actual pipe material, wall thickness, design temperature, interface, measured free ID, bolt preload and project allowables remain unknown unless independently entered. One equivalent band reproduces the workbook effective contact area; actual assembly band count is not inferred.');
 return state;
}
