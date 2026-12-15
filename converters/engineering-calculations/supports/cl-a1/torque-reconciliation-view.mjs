export function renderTorqueReconciliation(host,result,{el,table,warning}){
 host.append(el('h3','Installation torque — source reconciliation'));
 for(const [i,band] of result.empiricalDesign.bands.entries()){
  const t=band.torqueReconciliation;if(!t)continue;
  const d=el('details');d.open=true;d.append(el('summary','Band '+(i+1)+' — drawing vs pressure target'));host.append(d);
  table(d,[['Drawing torque reference only (N·m)',t.drawingReference],['Drawing torque basis','Unresolved'],['Selected installation pressure (MPa)',t.targetPressure],...t.splitTargets.flatMap(x=>[['Split '+x.split+' calculated torque per bolt (N·m)',x.perBolt],['Split '+x.split+' calculated tensile stress (MPa)',x.stress]])]);
  if(t.historical){const h=t.historical;table(d,[['Historical group torque (N·m)',h.groupTorque],['Historical rounded group torque (N·m)',h.roundedGroupTorque],['Historical equal-share arithmetic (N·m)',h.equalShareTorque],['Historical OD / width / bolt (mm)',`${h.od} / ${h.width} / ${h.bolt}`],['Historical source',h.source.locator]]);}
  for(const c of t.headingConflicts)warning(d,`Historical heading NPS ${c.headingNps} resolves to NPS ${c.lookupNps??'unknown'} in original lookup. No automatic substitution.`);
  const sensitivity=el('details');sensitivity.append(el('summary','Drawing torque interpretation — hypothetical only'));d.append(sensitivity);
  for(const h of t.hypotheses){sensitivity.append(el('h3',h.name==='drawing-as-individual'?'If drawing value were per bolt':'If drawing value were sum of individual torques for this band'));table(sensitivity,[['Hypothetical torque per bolt (N·m)',h.perBolt],...h.splits.flatMap(s=>[['Split '+s.split+' ideal pressure (MPa)',s.idealSplitPressure],['Split '+s.split+' tensile stress (MPa)',s.tensileStress]])]);}
  warning(d,t.authority);
 }
}
