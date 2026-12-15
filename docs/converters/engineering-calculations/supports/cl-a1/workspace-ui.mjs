// View-only workspace navigation and compact results. No calculation or source-data ownership.
export function setupWorkspaceUI(doc){
 const tabs=[...doc.querySelectorAll('[data-workspace-tab]')],panels=[...doc.querySelectorAll('[data-workspace-panel]')];
 function select(name){for(const t of tabs){const yes=t.dataset.workspaceTab===name;t.setAttribute('aria-selected',String(yes));t.tabIndex=yes?0:-1;}for(const p of panels)p.hidden=p.dataset.workspacePanel!==name;}
 for(const [i,t] of tabs.entries()){t.onclick=()=>select(t.dataset.workspaceTab);t.onkeydown=e=>{const target=e.key==='ArrowRight'?(i+1)%tabs.length:e.key==='ArrowLeft'?(i+tabs.length-1)%tabs.length:e.key==='Home'?0:e.key==='End'?tabs.length-1:null;if(target!==null){e.preventDefault();tabs[target].click();tabs[target].focus()}};}
 for(const b of doc.querySelectorAll('[data-open-workspace]'))b.onclick=()=>select(b.dataset.openWorkspace);
 select('design');
}
export function showQuickResults(host,result,fmt,state){
 host.replaceChildren();const doc=host.ownerDocument,add=(label,value)=>{const d=doc.createElement('div'),l=doc.createElement('small'),v=doc.createElement('strong');l.textContent=label;v.textContent=value;d.append(l,v);host.append(d)};
 if(!result){add('Calculation state','Enter inputs / calculate');return;}
 const util=v=>v==='unbounded'?'Unbounded':typeof v==='number'&&Number.isFinite(v)?fmt(v*100)+'%':'Unknown';
 const value=(v,unit)=>typeof v==='number'&&Number.isFinite(v)?fmt(v)+' '+unit:'Unknown';
 if(result.mode==='empirical'){
  const e=result.empiricalDesign,g=e.grip?.combined;
  add('Minimum pressure grip utilization',util(g?.minUtilization));add('Maximum pressure grip utilization',util(g?.maxUtilization));
  add('Weld equivalent stress',result.weld?value(result.weld.maximum,'MPa'):!state?.welds?.length?'Select weld geometry':'Check weld geometry / loads');add('Section equivalent lower bound',e.combined?value(e.combined.lowerBound,'MPa'):!state?.empiricalPlate?.plates?.length?'Select shoe section':'Check cut Z / loads');if(result.weld||e.combined)add('Strength assessment',result.weld?.utilization==null||e.combined?.utilization==null?'Stress available; missing or unselected criterion':'Conditional elastic screening');
  if(e.envelope){add('Min pressure — largest known screen',util(e.envelope.summary.min.governing?.utilization));add('Max pressure — largest known screen',util(e.envelope.summary.max.governing?.utilization));}
 }else{add('Service model',result.mode??'Reference');add('Grip utilization',util(result.contact?.utilization));add('Weld equivalent stress',value(result.weld?.maximum,'MPa'));add('Section equivalent stress',value(result.section?.equivalent,'MPa'));}
 add('Interpretation','Conditional screens — see results');
}
