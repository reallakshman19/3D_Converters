import {replayEmpiricalSource} from './empirical-source-replay.mjs';
export function renderSourceReplay(host,library,ui){
 const {el,table,warning,fmt,download}=ui,d=el('details');d.append(el('summary','Empirical benchmark replay'));host.append(d);
 d.append(el('p','Recalculate original source records without changing the actual design case. Export separate numerical receipts.'));
 const run=el('button','Run source benchmark replay'),out=el('div');run.type='button';d.append(run,out);
 run.onclick=()=>{out.replaceChildren();try{
  const r=replayEmpiricalSource(library);warning(out,r.authority);
  table(out,[['Historical torque / pressure replay',`${r.summary.historical.matched} / ${r.summary.historical.records} matched`],['Historical pressure / torque comparisons',`${r.summary.historical.matchingChecks} / ${r.summary.historical.checks}`],['Legacy directional replay',`${r.summary.legacy.matched} / ${r.summary.legacy.records} matched`],['Legacy comparisons',`${r.summary.legacy.matchingChecks} / ${r.summary.legacy.checks}`],['Modern gross-area recalculations',`${r.summary.modern.recalculated} / ${r.summary.modern.records}`],['Modern original-value differences (not failures)',r.summary.modern.differentChecks],['Modern unavailable comparisons',r.summary.modern.unavailableChecks],['Retained original error cells',r.summary.originalErrorCells]]);
  const exportButton=el('button','Export source benchmark receipts');exportButton.type='button';exportButton.onclick=()=>download('CL-A1-empirical-source-replay.json',r);out.append(exportButton);
  for(const [name,rows] of [['Historical pressure and torque',r.historical],['Legacy directional',r.legacy],['Corrected modern gross-area',r.modern]]){
   const group=el('details');group.append(el('summary',name+' ('+rows.length+')'));out.append(group);
   for(const row of rows){const item=el('details');item.append(el('summary',(row.nps!=null?'NPS '+row.nps:'DN '+row.dn)+' — '+row.status));group.append(item);table(item,[['Source record',row.source.id],['Source locator',row.source.locator],['Original source SHA-256',row.source.sha256],...row.checks.map(v=>[v.name+' ('+v.unit+')',`${fmt(v.computed)} / original ${fmt(v.original)} · ${v.status}`])]);if(row.corrected)table(item,[['Corrected gross axial stress (MPa)',row.corrected.axialStress],['Corrected gross axial utilization',row.corrected.axialUtilization]]);for(const w of row.warnings)warning(item,w);}
  }for(const w of r.warnings)warning(out,w);
 }catch(e){warning(out,e.message)}};
}
