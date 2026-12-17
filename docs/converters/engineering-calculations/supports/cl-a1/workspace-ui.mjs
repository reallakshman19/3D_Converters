import {mountWorkspaceNavigation} from './workspace-navigation.mjs';
import {mountDesignPath,revealDesignInput} from './design-path.mjs';

// View-only workspace navigation and compact results. No calculation or source-data ownership.
export function setupWorkspaceUI(doc,options={}){
 const tabs=[...doc.querySelectorAll('[data-workspace-tab]')],panels=[...doc.querySelectorAll('[data-workspace-panel]')];
 const tools=doc.querySelector('.sticky-tools');
 const nav=mountWorkspaceNavigation(doc,select);
 function select(name,focus=false){
  if(!tabs.some(t=>t.dataset.workspaceTab===name))return;
  nav(name);
  for(const t of tabs){const yes=t.dataset.workspaceTab===name;t.setAttribute('aria-selected',String(yes));t.tabIndex=yes?0:-1;}
  for(const p of panels)p.hidden=p.dataset.workspacePanel!==name;
  if(tools)tools.hidden=!['design','results'].includes(name);
  const quick=doc.getElementById('quick-results');if(quick)quick.hidden=name!=='results';
  const exportButton=doc.getElementById('export');if(exportButton)exportButton.hidden=name!=='results';
  if(focus){
   const p=panels.find(x=>!x.hidden);p?.setAttribute('tabindex','-1');p?.focus({preventScroll:true});
  }
 }
 for(const t of tabs){
  t.onclick=()=>select(t.dataset.workspaceTab);
  t.onkeydown=e=>{
   const group=tabs.filter(x=>!x.hidden),i=group.indexOf(t);
   if(i<0)return;
   const n=group.length,target=e.key==='ArrowRight'?(i+1)%n:e.key==='ArrowLeft'?(i+n-1)%n:e.key==='Home'?0:e.key==='End'?n-1:null;
   if(target!==null){e.preventDefault();group[target].click();group[target].focus();}
  };
 }
 for(const b of doc.querySelectorAll('[data-open-workspace]'))b.onclick=()=>select(b.dataset.openWorkspace,true);
 mountDesignPath(doc,select,options);
 select('design');
}
// Distinguish calculated demand, criterion availability, and physical adequacy.
const nonnegative=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const positive=v=>nonnegative(v)&&v>0;
export function assessmentState(demand,ratio,limit,lowerBound=false){
 if(!nonnegative(demand))return {kind:'not-calculated',text:'Demand unavailable — check geometry and loads'};
 if(limit!=null&&!positive(limit))return {kind:'invalid-criterion',text:'Enter a positive stress limit (MPa)'};
 if(!positive(limit)||!nonnegative(ratio))return {kind:'criterion-not-entered',text:'Stress calculated — enter project stress limit'};
 if(ratio>1)return {kind:'exceeded',text:lowerBound?'Lower bound exceeds limit':'Elastic stress limit exceeded'};
 return {kind:'screened',text:lowerBound?'Lower bound within limit — peak not established':'Within entered elastic limit — not a code check'};
}
export function historicalSectionScreen(result,state){
 const nps=state?.bands?.[0]?.linkedInputs?.nps;
 if(!positive(nps)||!state.bands.every(b=>b.linkedInputs?.nps===nps))return null;
 const rows=result.empiricalDesign?.modernAudit?.rows?.filter(r=>r.nps===nps&&positive(r.stressLimit)&&r.source?.sha256);
 const demand=result.empiricalDesign?.plate?.peak;
 if(rows?.length!==1||!nonnegative(demand))return null;
 const r=rows[0];return {limit:r.stressLimit,ratio:demand/r.stressLimit,source:r.source};
}
export function renderStrengthInputs(host,state,{el,grid,field}){
 const panel=el('section');panel.id='project-strength-criteria';panel.className='catalogue-card';host.append(panel);
 panel.append(el('h3','Project structural strength criteria'),el('p','Enter independent shoe-section and weld stress limits from the applicable material, temperature and design method. Blank is an unassessed criterion, not a failed calculation. Historical yield is not a weld allowable.'));
 const g=grid(panel);field(g,state,'weldAllow','Weld equivalent stress limit (MPa)');
 if(state.empiricalPlate)field(g,state.empiricalPlate,'allow','Actual section elastic stress limit (MPa)');
 else panel.append(el('p','Select or enter shoe geometry to enable the section criterion.'));
}
export function showQuickResults(host,result,fmt,state){
 host.replaceChildren();const doc=host.ownerDocument,add=(label,value)=>{const d=doc.createElement('div'),l=doc.createElement('small'),v=doc.createElement('strong');l.textContent=label;v.textContent=value;d.append(l,v);host.append(d);return d};
 if(!result){add('Calculation state','Enter inputs / calculate');return;}
 const util=v=>v==='unbounded'?'Unbounded':nonnegative(v)?fmt(v*100)+'%':'Not assessed';
 const value=(v,unit)=>nonnegative(v)?fmt(v)+' '+unit:'Not calculated';
 if(result.mode==='empirical'){
  const e=result.empiricalDesign,g=e.grip?.combined;
  add('Minimum pressure grip utilization',util(g?.minUtilization));add('Maximum pressure grip utilization',util(g?.maxUtilization));
  add('Weld equivalent stress',result.weld?value(result.weld.maximum,'MPa'):!state?.welds?.length?'Select weld geometry':'Check weld geometry / loads');
  add('Section equivalent lower bound',e.combined?value(e.combined.lowerBound,'MPa'):!state?.empiricalPlate?.plates?.length?'Select shoe section':'Check cut Z / loads');
  const w=assessmentState(result.weld?.maximum,result.weld?.utilization,state?.weldAllow),s=assessmentState(e.combined?.lowerBound,e.combined?.utilization,state?.empiricalPlate?.allow,true);
  add('Weld assessment',`${w.text}${nonnegative(result.weld?.utilization)?' · '+util(result.weld.utilization):''}`);
  add('Section assessment',`${s.text}${nonnegative(e.combined?.utilization)?' · '+util(e.combined.utilization):''}`);
  const h=historicalSectionScreen(result,state);if(h)add('Historical section normal-stress comparison',`${util(h.ratio)} of ${fmt(h.limit)} MPa (reference only)`);
  const b=doc.createElement('button');b.type='button';b.textContent='Edit project strength criteria';b.onclick=()=>{doc.querySelector('[data-workspace-tab="design"]')?.click();revealDesignInput(doc,doc.getElementById('project-strength-criteria')?.querySelector('input')??doc.getElementById('project-strength-criteria'));};host.append(b);
  if(e.envelope){add('Min pressure — largest known screen',util(e.envelope.summary.min.governing?.utilization));add('Max pressure — largest known screen',util(e.envelope.summary.max.governing?.utilization));}
  const gripExceeded=[g?.minUtilization,g?.maxUtilization].some(v=>v==='unbounded'||nonnegative(v)&&v>1);
  const boltExceeded=e.bands?.some(b=>b.result?.installation?.bolts?.some(v=>nonnegative(v.utilization)&&v.utilization>1));
  const bandExceeded=e.bands?.some(b=>['minUtilization','maxUtilization','installationUtilization'].some(k=>nonnegative(b.result?.bandMembrane?.[k])&&b.result.bandMembrane[k]>1));
  const exceeded=bandExceeded||w.kind==='exceeded'||s.kind==='exceeded'||gripExceeded||boltExceeded||['min','max'].some(k=>e.envelope?.summary[k]?.exceededCases?.length);
  const trial=state?.shoeTemplate?.trialBasis?'Historical shoe geometry trial; ':'';
  const load=state?.serviceLoadTrial?.mode==='workbook'?'workbook load trial; ':'';
  add('Interpretation',`${exceeded?'At least one entered screen exceeds its limit. ':''}${trial}${load}grip covers axial/torsional demand only; no overall structural rating.`);
 }else{add('Service model',result.mode??'Reference');add('Grip utilization',util(result.contact?.utilization));add('Weld equivalent stress',value(result.weld?.maximum,'MPa'));add('Section equivalent stress',value(result.section?.equivalent,'MPa'));add('Interpretation','Conditional elastic/contact screens — no overall structural rating');}
}
