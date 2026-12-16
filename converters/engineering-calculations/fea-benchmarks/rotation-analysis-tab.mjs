import {action,el} from './ring-input-view.mjs';
import {createRunner} from './runner.mjs';
import {filePicker,saveJson} from './ring-file-controls.mjs';
import {fmt} from './dimension-canvas.mjs';
import {checkRebuiltInstallation,installationSnapshot,newRotationCase,readRotationCase,rotationRequest,slipSummary} from './rotation-case.mjs';
import {renderRotationOutput} from './rotation-output.mjs';

function layout(root){
  const bar=el(root,'div');bar.className='ring-command-bar';
  const files=el(bar,'div'),actions=el(bar,'div');files.className=actions.className='fea-benchmarks-actions';
  const status=el(root,'p','No installation selected.');status.setAttribute('role','status');
  const axes=el(root,'div');axes.className='ring-workspace';
  const setup=el(axes,'section');setup.className='ring-canvas';el(setup,'h3','1. Start from the installed clamp');
  const installed=el(setup,'div');
  const input=el(axes,'section');input.className='ring-inspector';el(input,'h3','2. Enter friction and pipe rotation');
  const output=el(root,'section');output.className='ring-results';el(output,'h3','3. Inspect rotational slip');
  return {files,actions,status,setup,installed,input,output:el(output,'div')};
}
function formatSnapshot(host,source){
  host.replaceChildren();
  if(!source){el(host,'p','Run Normal Contact with nodal integration, then choose Use in Rotational Slip. Or open a saved Normal Contact result below.');return;}
  el(host,'p','Nodal installation inputs copied. The solver rebuilds contact and checks it against these forces before reporting rotation.');
  const rows=el(host,'dl');rows.className='rotation-source';
  for(const [k,v] of [['Total normal contact',source.reference.normal],['Left bolt force',source.reference.left],['Right bolt force',source.reference.right]]){
    el(rows,'dt',k);el(rows,'dd',fmt(v)+' N');
  }
  el(host,'p','This is a snapshot, not a link to later Normal Contact edits. Transfer again if your installation changes.');
}
function fields(host,edit){
  const out={};const grid=el(host,'div');grid.className='ring-geometry-grid';
  for(const [key,name] of [['mu','Friction coefficient μ'],['kt','Tangential stiffness (N/mm³)'],['capTolerance','Cap iteration tolerance']]){
    const row=el(grid,'div');row.className='ring-number';
    const i=el(el(row,'label',name),'input');i.type='number';i.step='any';out[key]=i;
    i.oninput=()=>edit(key,i.value===''||!Number.isFinite(i.valueAsNumber)?null:i.valueAsNumber);
  }
  const history=el(el(host,'label','Signed pipe rotations (rad)'),'textarea');
  history.rows=4;history.maxLength=5000;history.oninput=()=>edit('history',history.value);out.history=history;
  el(host,'p','Enter absolute rotations in order, one per line or comma-separated. Positive and negative values can reverse direction. Each value must be within ±0.02 rad. Enter μ = 0 only when you want friction off.');
  return out;
}
function exportRotation(doc,run){
  const {data,...receipt}=run;
  const summary=slipSummary(data);
  saveJson(doc,'rotational-slip.result.json',{schema:'fea-workbench.rotational-slip-result/1',
    resolution:summary.stopped?(summary.accepted.length?'accepted-prefix':'diagnostic-only'):'calculated',...receipt,values:data.values,diagnostics:data.diagnostics,
    acceptedHistory:summary.accepted,stoppedAt:data.history.find(s=>!s.accepted)?.rotation??null,warning:data.warning});
}
export function renderRotationAnalysis(root,openNormal){
  const doc=root.ownerDocument,view=layout(root);
  let c=newRotationCase(),dirty=false,pending=null,result=null,stale=false;
  const say=msg=>{view.status.textContent=msg;};
  const runner=createRunner(data=>{
    const request=pending;pending=null;run.disabled=false;cancel.disabled=true;
    if(data.error){say('Could not calculate: '+data.error);return;}
    if(!request)return;
    const verification=checkRebuiltInstallation(request.case.installation.reference,data);
    result={...request,data,verification};stale=false;
    const summary=slipSummary(data);
    exp.disabled=!verification.matched;
    exp.textContent=summary.stopped?'Export accepted steps and diagnostics':'Export rotation result';
    say(!verification.matched?'Installation mismatch. No rotational result accepted.':
      summary.stopped?'Incomplete rotation history. Only accepted steps are shown.':'Calculated with a matching rebuilt installation.');
    renderRotationOutput(view.output,result);
  });
  function invalidate(message){
    runner.cancel();pending=null;run.disabled=false;cancel.disabled=true;exp.disabled=true;say(message);
    if(result&&!stale){stale=true;renderRotationOutput(view.output,result,{stale});}
  }
  const controls=fields(view.input,(key,value)=>{
    c={...c,[key]:value};dirty=true;
    invalidate('Inputs changed. Run again to calculate.');
  });
  function replace(next,message,changed){
    c=next;dirty=changed;result=null;stale=false;invalidate(message);
    for(const [key,field] of Object.entries(controls))field.value=c[key]??'';
    formatSnapshot(view.installed,c.installation);renderRotationOutput(view.output,null);
  }
  const confirm=()=>!dirty||doc.defaultView.confirm('Replace this unsaved Rotational Slip case?');
  function useInstallation(installation){
    if(!confirm())return false;
    replace(newRotationCase(installation),'Installation inputs copied. Enter friction and pipe rotation.',true);
    return true;
  }
  action(view.files,'New rotation case',()=>{if(confirm())replace(newRotationCase(),'New blank rotation case.',false);});
  const file=filePicker(view.files,'Open saved rotation case',raw=>{
    const next=readRotationCase(raw);if(confirm())replace(next,'Opened editable rotation case.',false);
  });
  file.closest('label').classList.add('ring-file-label');file.tabIndex=-1;
  action(view.files,'Open rotation case',()=>file.click());
  action(view.files,'Save rotation case',()=>{saveJson(doc,'rotational-slip.case.json',readRotationCase(c));dirty=false;say('Editable rotation case saved.');});
  if(openNormal)action(view.setup,'Open Normal Contact',openNormal);
  filePicker(view.setup,'Open saved Normal Contact result',raw=>useInstallation(installationSnapshot(raw)));
  root.addEventListener('fea-file-error',e=>say(e.detail));
  const run=action(view.actions,'Run Rotational Slip',()=>{
    try{
      pending=rotationRequest(c);
      exp.disabled=true;run.disabled=true;cancel.disabled=false;say('Rebuilding installation and calculating signed rotation…');
      runner.run(pending.kind,pending.input,{analysis:true});
    }catch(e){invalidate('Cannot run: '+e.message);}
  });
  const cancel=action(view.actions,'Cancel rotation run',()=>invalidate('Rotation run cancelled.'));cancel.disabled=true;
  const exp=action(view.actions,'Export rotation result',()=>{if(result&&!stale&&result.verification.matched)exportRotation(doc,result);});exp.disabled=true;
  formatSnapshot(view.installed,null);renderRotationOutput(view.output,null);
  return {useInstallation,close:()=>runner.cancel()};
}
