import {action,el} from './ring-input-view.mjs';
import {fmt} from './dimension-canvas.mjs';
import {compareOperatingCases,matchingTwistCase} from './operating-comparison.mjs';

function rows(host,headings,data){
  const table=el(host,'table');
  const head=el(el(table,'thead'),'tr');
  headings.forEach(name=>{el(head,'th',name).scope='col';});
  const body=el(table,'tbody');
  for(const values of data){
    const tr=el(body,'tr');
    values.forEach((value,i)=>{
      const td=el(tr,'td');
      const label=el(td,'span',headings[i]);label.className='fea-mobile-value-label';label.setAttribute('aria-hidden','true');
      el(td,'span',value);
    });
  }
}
function serviceCard(card,row,combined){
  el(card,'p',row.accepted+' of '+row.requested+' tested steps accepted.');
  const first=row.firstSliding;
  if(row.settings.mu===0)el(card,'p','Friction off (μ = 0); no slip onset inferred.');
  else if(first){
    const motion=fmt(first.step.rotation)+' rad twist'+(combined?' and '+fmt(first.step.axial)+' mm axial':'');
    el(card,'p','First sampled sliding: step '+(first.index+1)+' ('+motion+').');
  }else el(card,'p',row.accepted?'No sliding in accepted steps.':'No service step accepted.');
  if(row.torque!==null)el(card,'p','Peak absolute interface torque: '+fmt(row.torque)+' N·m.');
  if(row.axial!==null)el(card,'p','Peak absolute axial interface force: '+fmt(row.axial)+' N.');
}
function resultCard(parent,key,title,question,row,open){
  const card=el(parent,'section');card.className='ring-canvas';
  el(card,'h4',title);el(card,'p',question);
  if(!row||!['complete','partial'].includes(row.status)){
    el(card,'p',row?.message??'No current result.').className='ring-stale';
  }else if(key==='normal'){
    const {normal,left,right}=row.installation.reference;
    el(card,'p','Total normal contact: '+fmt(normal)+' N.');
    el(card,'p','Left bolt: '+fmt(left)+' N. Right bolt: '+fmt(right)+' N.');
  }else{
    if(row.status==='partial')el(card,'p','Incomplete history. Results below are for the accepted prefix only.').className='ring-stale';
    serviceCard(card,row,key==='combined');
  }
  action(card,'Open '+title,()=>open(key));
}
function interpretation(state){
  if(state.rotation.settings.mu===0)return 'Friction is off in both runs; the comparison does not measure slip onset.';
  const a=state.rotation.firstSliding?.index,b=state.combined.firstSliding?.index;
  if(a===undefined&&b===undefined)return 'Neither run showed sliding at the tested steps.';
  if(a===undefined)return 'Sliding was sampled only in the Combined Slip run.';
  if(b===undefined)return 'Sliding was sampled only in the twist-only run.';
  return 'Sliding was sampled '+(a===b?'at the same step in both runs.':b<a?'earlier with axial movement and twist.':'later with axial movement and twist.');
}

export function renderOperatingComparison(host,state,open,copyTwist){
  host.replaceChildren();
  el(host,'h3','Compare checks for one joint');
  el(host,'p','Use the installation result to see how the clamp seated. Compare the two slip runs to see what adding axial motion changed at the same tested twist steps.');
  const cards=el(host,'div');cards.className='fea-operating-cards';
  resultCard(cards,'normal','Normal Contact','Did tightening seat the clamp?',state.normal,open);
  resultCard(cards,'rotation','Rotational Slip','Did twist alone start sliding?',state.rotation,open);
  resultCard(cards,'combined','Combined Slip','What happened with axial movement and twist?',state.combined,open);
  const detail=el(host,'section');detail.className='ring-results';
  const comparison=compareOperatingCases(state);
  if(comparison.rows){
    el(detail,'h4','Like-for-like service comparison');
    el(detail,'p','Installation, friction inputs and signed twist steps match. '+interpretation(state));
    if(comparison.rows.every(r=>r.axial===0))el(detail,'p','Zero-axial-motion control: no axial movement was applied. This does not test the effect of adding axial motion.');
    const steps=el(detail,'details');el(steps,'summary','Show signed reactions at each tested step');
    rows(steps,['Step','Twist (rad)','Added axial movement (mm)','Twist only (N·m)','Combined torque (N·m)','Combined axial force (N)'],
      comparison.rows.map((r,i)=>[String(i+1),...Object.values(r).map(fmt)]));
  }else{
    el(detail,'h4','No like-for-like comparison yet');
    el(detail,'p',comparison.reason);
    const next=matchingTwistCase(state.combined);
    if(next)action(detail,'Copy Combined Slip twist into Rotational Slip',()=>copyTwist(next));
  }
  el(detail,'p','These are calculated responses to the entered motions, not a holding-load rating, code check or physical validation.');
}
