import {initializeLinks,refreshLinkedBand,followMaterialSeries,linkedValue,pressurePaths} from './linked-inputs.mjs';
import {refreshLoadTrial} from './design-trials.mjs';
const missing=v=>v==null||v==='';
const loadKeys=['Fx','Fy','Fz','Mx','My','Mz'];
// Explicit preliminary basis, not actual geometry, service demand or tightening instructions.
export function populateSourceTrials(state,db,{force=false}={}){
 if(!db||state.serviceModel!=='empirical')return false;
 let activated=false;
 for(const b of state.bands??[]){
  const l=initializeLinks(b);
  if(l.nps==null||(!force&&!b.sourcePopulationPending))continue;
  // Before changing any basis, detect and retain existing user values, including zero.
  followMaterialSeries(b,db,state.source?.pipeMaterial);
  const fill=p=>{if(!missing(linkedValue(b,p)))return false;delete l.manual[p];delete l.expected[p];return true;};
  if(fill('actualFit.clampID'))l.clampIdBasis='midpoint';
  const fit=['actualFit.bendRadius','actualFit.weldLeg'].map(fill);if(fit.some(Boolean))l.fitTrial=true;
  const materials=['actualFit.bandMaterial','actualFit.fastenerMaterial'].map(fill);if(materials.some(Boolean))l.materialTrial=true;
  const pressures=pressurePaths.map(fill);if(pressures.some(Boolean))l.pressureMode='selected';
  const install=[0,1].flatMap(i=>['count','K','prev'].map(k=>`empirical.groups.${i}.${k}`)).map(fill);if(install.some(Boolean))l.installTrial=true;
  // The coarse-thread basis is visible and editable. Actual allowables are never inferred.
  for(let i=0;i<2;i++){const q=b.empirical.groups[i],prefix=`empirical.groups.${i}.`;if(q.areaMode==null&&fill(prefix+'area')){q.areaMode=missing(q.pitch)?'coarse':'metric';if(q.areaMode==='coarse')fill(prefix+'pitch');}}
  if(l.historicalStrengthScreen==null&&b.empirical.groups.some(q=>missing(q.allow)))l.historicalStrengthScreen=true;
  refreshLinkedBand(b,db);delete b.sourcePopulationPending;activated=true;
 }
 // A shared load trial uses one source case, never a sum over bands. Existing selected
 // load basis and nonblank manual values remain authoritative.
 if((force||activated)&&!state.serviceLoadTrial&&state.bands?.length&&state.bands.every(b=>b.linkedInputs?.nps!=null)&&(!state.sourceLoadPopulationDone||force)){
  if(loadKeys.some(k=>missing(state.loads[k]))||state.offset.some(missing))refreshLoadTrial(state,db,'workbook');
  state.sourceLoadPopulationDone=true;
 }
 return activated;
}
