import {action,el} from './ring-input-view.mjs';
import {clampRequest,readClampCase} from './clamp-case.mjs';
import {readRotationCase} from './rotation-case.mjs';
import {loadHandoff,saveHandoff,linkableCombined} from './clamp-handoff.mjs';

export function mountHandoffWorkbench(root,id,controller,outcomes,go){
  const win=root.ownerDocument.defaultView;
  const panel=el(root,'section');panel.className='ring-canvas';panel.dataset.clampHandoff='';
  el(panel,'h3','CL-A1 selected-band copy');
  const status=el(panel,'p');status.setAttribute('aria-live','polite');
  const say=text=>{status.textContent=text;};
  let record;
  try{record=loadHandoff(win.localStorage,id);}catch{}
  if(!record){say('This local copy is unavailable. Return to CL-A1 and prepare a new selected-band copy.');return;}
  const {source}=record;
  el(panel,'p','Band '+(source.band+1)+' · '+Object.keys(source.input).length+' design values copied · original is read-only here.');
  el(panel,'p','Start with Normal Contact to resolve the installation. Fill missing numerical settings independently, then transfer to Combined Slip. Check Split 1 = left and Split 2 = right. Torque and service loads are not converted into closure or movement.');
  el(panel,'p','The source stays open in its own tab. Save a draft before reloading, or link a completed result to see it in CL-A1.');
  const bar=el(panel,'div');bar.className='fea-benchmarks-actions';
  const normal=()=>controller('normal'),combined=()=>controller('combined');
  function persist(result=record.result){
    const draft={normal:normal().caseSnapshot(),combined:combined().caseSnapshot()};
    const next={...record,draft,result};saveHandoff(win.localStorage,next);record=next;
  }
  action(bar,'Save Workbench copy',()=>{try{persist();say('Editable copy saved in this browser.');}catch(e){say(e.message);}});
  action(bar,'Link completed result to CL-A1',()=>{
    try{
      const candidate=linkableCombined(record,outcomes.combined,clampRequest(normal().caseSnapshot()).input);
      if(!candidate)throw Error('Run Combined Slip to completion with the current Normal Contact installation, then link it.');
      persist(candidate);say('Result linked. Return to the original CL-A1 tab to see the receipt.');
    }catch(e){say(e.message);}
  });
  try{
    const n=record.draft?.normal??{schema:'fea-workbench.clamp-analysis/1',module:'normal',input:source.input,sources:source.sources};
    normal().useHandoff(readClampCase(n,'normal'));
    if(record.draft?.combined)combined().useHandoff(readRotationCase(record.draft.combined,true));
    if(record.result)say('A previously linked result is saved. Rerun the current copy to link a new result.');
    go(record.draft?.combined?.installation?'combined':'normal');
  }catch(e){say('Saved copy cannot be loaded: '+e.message);}
  return {mu:source.mu};
}
