// One action that applies every historical R50 source trial for one nominal size.
// It only fills blanks: entered values, measured installation and project limits stay.
import {changeSelection,initializeLinks} from './linked-inputs.mjs';
import {populateSourceTrials} from './preliminary-inputs.mjs';
import {syncAssembly,structuralTrial,applyStructuralTrial} from './design-basis.mjs';
import {selectModernRecord} from './modern-structural-audit.mjs';
import {historicalStructuralBasis} from './structural-criteria.mjs';
const pos=v=>typeof v==='number'&&Number.isFinite(v)&&v>0;
// Section and weld limits read from the matching R50 workbook row (Final!K12, K13, K23, K24).
// The weld correlation factor is not in the workbook; it comes from the historical calculation.
export function historicalLimits(db,nps){
 const r=selectModernRecord(db,nps);if(!r)return null;
 const v=k=>r.cells?.[k]?.cell===k?r.cells[k].value:null,fy=v('K12'),fu=v('K13'),gammaM0=v('K23'),gammaM2=v('K24');
 if(![fy,fu,gammaM0,gammaM2].every(pos))return null;
 const {betaW}=historicalStructuralBasis;
 return {basis:'historical',fy,gammaM0,fu,betaW,gammaM2,section:fy/gammaM0,weld:fu/(Math.sqrt(3)*betaW*gammaM2),cells:['Final!K12','Final!K13','Final!K23','Final!K24']};
}
// What R50 can fill for one size, so the size list can say what is missing before loading.
export function historicalCoverage(db,nps){
 const limits=!!historicalLimits(db,nps),shoe=!!(selectModernRecord(db,nps)&&db?.geometryAudit?.sketches?.some(s=>s.nps?.includes(nps)));
 const gaps=[!shoe&&'no shoe',!limits&&'no stress limits'].filter(Boolean);
 return {limits,shoe,label:'NPS '+nps+(gaps.length?' ('+gaps.join(', ')+')':'')};
}
export function historicalSizes(db){return db?[...new Set(db.drawing.map(r=>r.nps))].sort((a,b)=>a-b):[];}
export function applyAllHistory(state,db,{nps,blankBand}={}){
 if(!db)return {ok:false,message:'The R50 catalogue is not loaded yet.'};
 const size=pos(nps)?nps:state.bands?.[0]?.linkedInputs?.nps??state.bands?.[0]?.nominalSizeHint;
 if(!pos(size))return {ok:false,message:'Choose a nominal pipe size first, then use all historical data.'};
 if(!historicalSizes(db).includes(size))return {ok:false,message:`R50 has no clamp drawing for NPS ${size}. Enter the clamp dimensions yourself.`};
 const done=[],missing=[];
 if(state.serviceModel!=='empirical'){state.serviceModel='empirical';done.push('switched to the empirical design method');}
 if(!state.bands?.length&&blankBand)state.bands=[blankBand()];
 state.inputPopulationMode='trial';state.assemblyBasis='drawing';
 state.source??={};
 if(!state.source.pipeMaterial){state.source.pipeMaterial='CS';done.push('pipe material carbon steel (assumed, so change it if your pipe differs)');}
 const first=state.bands[0];initializeLinks(first);
 if(first.linkedInputs.nps!==size){changeSelection(first,db,'nps',size);first.sourcePopulationPending=true;}
 delete first.nominalSizeHint;
 syncAssembly(state,db,blankBand);populateSourceTrials(state,db,{force:true});syncAssembly(state,db,blankBand);
 done.push(`${state.bands.length===2?'two bands':'one band'} from the NPS ${size} drawing, with drawing fit and bolts`);
 const has=p=>state.bands.every(b=>{const v=p.split('.').reduce((o,k)=>o?.[k],b);return typeof v==='number'&&Number.isFinite(v);});
 const typed=[['mu','friction coefficient'],['empirical.pmin','minimum service pressure'],['empirical.pmax','maximum service pressure'],['empirical.pinstall','installation pressure target'],['empirical.groups.0.K','nut factor'],['empirical.groups.0.allow','bolt stress limit']];
 const filled=typed.filter(([p])=>has(p)).map(([,n])=>n),blank=typed.filter(([p])=>!has(p)).map(([,n])=>n);
 if(filled.length)done.push(filled.join(', '));
 if(blank.length)missing.push(`${blank.join(', ')} (type ${blank.length===1?'it':'them'}, or load your own R50 file)`);
 const loads=Object.values(state.loads??{}).some(v=>typeof v==='number'&&Number.isFinite(v));
 if(state.serviceLoadTrial?.mode==='workbook'&&loads)done.push('workbook loads');else missing.push('loads (R50 has no workbook loads for this size)');
 const hasShoe=state.empiricalPlate?.plates?.length||state.welds?.length||state.shoeTemplate?.type;
 if(hasShoe)done.push('your shoe and weld geometry (kept)');
 else if(applyStructuralTrial(state,db))done.push('historical shoe and weld geometry');
 else missing.push(structuralTrial(state,db)?'shoe and weld geometry (select it in Design)':'shoe and weld geometry (R50 has none for this size)');
 const limits=historicalLimits(db,size);
 if(!limits)missing.push('stress limits (R50 has none for this size, so set project limits)');
 else if(state.structuralCriterion?.basis==='project')done.push('your project stress criteria (kept)');
 else{
  const {basis,fy,gammaM0,fu,betaW,gammaM2}=limits;
  state.structuralCriterion={...state.structuralCriterion,basis,fy,gammaM0,fu,betaW,gammaM2};
  done.push(`historical stress limits: section ${round(limits.section)} MPa, weld ${round(limits.weld)} MPa`);
 }
 const message=`Loaded for NPS ${size}: ${done.join('; ')}.`+(missing.length?` Still needed: ${missing.join('; ')}.`:' All R50 data for this size is in.');
 return {ok:true,nps:size,done,missing,limits,message};
}
const round=v=>Math.round(v*10)/10;
