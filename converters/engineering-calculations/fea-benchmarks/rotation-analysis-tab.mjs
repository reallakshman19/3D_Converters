import {mountEmpiricalComparison} from './empirical-comparison-view.mjs';
import {rotationComparable} from './empirical-comparison.mjs';
import {action,el} from './ring-input-view.mjs';
import {createRunner} from './runner.mjs';
import {filePicker,saveJson} from './ring-file-controls.mjs';
import {fmt} from './dimension-canvas.mjs';
import {checkRebuiltInstallation,installationSnapshot,newRotationCase,readRotationCase,rotationRequest,slipSummary,combinedFrictionUse} from './rotation-case.mjs';
import {serviceComparison} from './operating-comparison.mjs';
import {renderRotationOutput} from './rotation-output.mjs';

const rotation={name:'Rotational Slip',label:'rotation',slug:'rotational-slip',motion:'pipe rotation'};
const combinedSlip={name:'Combined Slip',label:'combined slip',slug:'combined-slip',motion:'twist and axial movement'};
function layout(root,mode){
  const bar=el(root,'div');bar.className='ring-command-bar';
  const files=el(bar,'div'),actions=el(bar,'div');files.className=actions.className='fea-benchmarks-actions';
  const status=el(root,'p','No installation selected.');status.setAttribute('role','status');
  const axes=el(root,'div');axes.className='ring-workspace';
  const setup=el(axes,'section');setup.className='ring-canvas';el(setup,'h3','1. Start from the installed clamp');
  const installed=el(setup,'div');
  const input=el(axes,'section');input.className='ring-inspector';el(input,'h3','2. Enter friction and '+mode.motion);
  const output=el(root,'section');output.className='ring-results';el(output,'h3','3. Inspect '+mode.name.toLowerCase());
  return {files,actions,status,setup,installed,input,output:el(output,'div')};
}
function formatSnapshot(host,source,mode){
  host.replaceChildren();
  if(!source){el(host,'p','Run Normal Contact with nodal integration, then choose Use in '+mode.name+'. Or open a saved Normal Contact result below.');return;}
  el(host,'p','Nodal installation inputs copied. The solver rebuilds contact and checks it against these forces before reporting slip.');
  const rows=el(host,'dl');rows.className='rotation-source';
  for(const [k,v] of [['Total normal contact',source.reference.normal],['Left bolt force',source.reference.left],['Right bolt force',source.reference.right]]){
    el(rows,'dt',k);el(rows,'dd',fmt(v)+' N');
  }
  if(mode===combinedSlip)el(host,'p','Axial movement limit for this pipe: ±'+fmt(.02*source.input.pipeRo)+' mm. Twist limit: ±0.02 rad.');
  el(host,'p','This is a snapshot, not a link to later Normal Contact edits. Transfer again if your installation changes.');
}
function fields(host,mode,edit){
  const out={};const grid=el(host,'div');grid.className='ring-geometry-grid';
  for(const [key,name] of [['mu','Friction coefficient μ'],['kt','Tangential stiffness (N/mm³)'],['capTolerance','Cap iteration tolerance']]){
    const row=el(grid,'div');row.className='ring-number';
    const i=el(el(row,'label',name),'input');i.type='number';i.step='any';out[key]=i;
    i.oninput=()=>edit(key,i.value===''||!Number.isFinite(i.valueAsNumber)?null:i.valueAsNumber);
  }
  const paired=mode===combinedSlip;
  const history=el(el(host,'label',paired?'Pipe motion pairs (rad, mm)':'Signed pipe rotations (rad)'),'textarea');
  history.rows=4;history.maxLength=5000;history.oninput=()=>edit('history',history.value);out.history=history;
  if(paired){
    history.placeholder='twist (rad), axial movement (mm)';
    el(host,'p','Enter one pair per line, comma or tab separated. Each row gives absolute pipe motion, not a change from the previous row. Keep signs and enter 0 for any direction that does not move.');
  }else el(host,'p','Enter absolute rotations in order, one per line or comma-separated. Positive and negative values can reverse direction. Each value must be within ±0.02 rad. Enter μ = 0 only when you want friction off.');
  return out;
}
function exportRotation(doc,run,mode){
  const {data,...receipt}=run;
  const summary=slipSummary(data);
  saveJson(doc,mode.slug+'.result.json',{schema:'fea-workbench.'+mode.slug+'-result/1',
    resolution:summary.stopped?(summary.accepted.length?'accepted-prefix':'diagnostic-only'):'calculated',...receipt,values:data.values,diagnostics:data.diagnostics,
    acceptedHistory:summary.accepted,...(mode===combinedSlip?{sharedFriction:summary.accepted.length?combinedFrictionUse(summary.accepted):null}:{}),stoppedAt:stoppedMotion(data.history,mode),warning:data.warning});
}
function stoppedMotion(history,mode){
  const rejected=history.find(s=>!s.accepted);
  if(!rejected)return null;
  return mode===combinedSlip?{rotationRad:rejected.rotation,axialMm:rejected.axial}:rejected.rotation;
}
export function renderRotationAnalysis(root,openNormal,combined=false,onResult){
  const mode=combined?combinedSlip:rotation;
  const doc=root.ownerDocument,view=layout(root,mode);
  const compare=combined?null:mountEmpiricalComparison(root);
  let c=newRotationCase(null,combined),dirty=false,pending=null,result=null,stale=false;
  const say=msg=>{view.status.textContent=msg;};
  const runner=createRunner(data=>{
    const request=pending;pending=null;run.disabled=false;cancel.disabled=true;
    if(data.error){invalidate('Could not calculate: '+data.error);return;}
    if(!request)return;
    const verification=checkRebuiltInstallation(request.case.installation.reference,data);
    result={...request,data,verification};stale=false;
    const summary=slipSummary(data);
    exp.disabled=!verification.matched;
    exp.textContent=summary.stopped?'Export accepted steps and diagnostics':'Export '+mode.label+' result';
    say(!verification.matched?'Installation mismatch. No '+mode.name.toLowerCase()+' result accepted.':
      summary.stopped?'Incomplete '+(combined?'paired motion':'rotation')+' history. Only accepted steps are shown.':'Calculated with a matching rebuilt installation.');
    renderRotationOutput(view.output,result,{combined});
    compare?.(rotationComparable(result),
      'No scored onset for this result. Use a complete monotonic twist-only history starting at zero, with positive friction and a sampled sticking point before first sliding.');
    onResult?.(serviceComparison(result,combined));
  });
  function invalidate(message){
    compare?.(null);
    runner.cancel();pending=null;run.disabled=false;cancel.disabled=true;exp.disabled=true;say(message);
    onResult?.({status:'unavailable',message});
    if(result&&!stale){stale=true;renderRotationOutput(view.output,result,{stale,combined});}
  }
  const controls=fields(view.input,mode,(key,value)=>{
    c={...c,[key]:value};dirty=true;
    invalidate('Inputs changed. Run again to calculate.');
  });
  function replace(next,message,changed){
    c=next;dirty=changed;result=null;stale=false;invalidate(message);
    for(const [key,field] of Object.entries(controls))field.value=c[key]??'';
    formatSnapshot(view.installed,c.installation,mode);renderRotationOutput(view.output,null,{combined});
  }
  const confirm=()=>!dirty||doc.defaultView.confirm('Replace this unsaved '+mode.name+' case?');
  function useInstallation(installation,sourceMu=null){
    if(!confirm())return false;
    replace({...newRotationCase(installation,combined),mu:sourceMu},'Installation inputs copied. Review friction and '+mode.motion+'.',true);
    return true;
  }
  function useTwist(next){
    if(combined||!confirm())return false;
    replace(readRotationCase({...newRotationCase(),...next}),
      'Copied the installation, friction settings and signed twist from Combined Slip. Review, then run Rotational Slip.',true);
    return true;
  }
  action(view.files,'New '+mode.label+' case',()=>{if(confirm())replace(newRotationCase(null,combined),'New blank '+mode.label+' case.',false);});
  const file=filePicker(view.files,'Open saved '+mode.label+' case',raw=>{
    const next=readRotationCase(raw,combined);if(confirm())replace(next,'Opened editable '+mode.label+' case.',false);
  });
  file.closest('label').classList.add('ring-file-label');file.tabIndex=-1;
  action(view.files,'Open '+mode.label+' case',()=>file.click());
  action(view.files,'Save '+mode.label+' case',()=>{saveJson(doc,mode.slug+'.case.json',readRotationCase(c,combined));dirty=false;say('Editable '+mode.label+' case saved.');});
  if(openNormal)action(view.setup,'Open Normal Contact',openNormal);
  filePicker(view.setup,'Open saved Normal Contact result',raw=>useInstallation(installationSnapshot(raw)));
  root.addEventListener('fea-file-error',e=>say(e.detail));
  const run=action(view.actions,'Run '+mode.name,()=>{
    try{
      pending=rotationRequest(c,combined);
      exp.disabled=true;run.disabled=true;cancel.disabled=false;say('Rebuilding installation and calculating '+mode.motion+'…');
      compare?.(null);
      onResult?.({status:'pending',message:'Running '+mode.name+'…'});
      runner.run(pending.kind,pending.input,{analysis:true});
    }catch(e){invalidate('Cannot run: '+e.message);}
  });
  const cancel=action(view.actions,'Cancel '+mode.label+' run',()=>invalidate(mode.name+' run cancelled.'));cancel.disabled=true;
  const exp=action(view.actions,'Export '+mode.label+' result',()=>{if(result&&!stale&&result.verification.matched)exportRotation(doc,result,mode);});exp.disabled=true;
  formatSnapshot(view.installed,null,mode);renderRotationOutput(view.output,null,{combined});
  return {useInstallation,useTwist,close:()=>runner.cancel(),caseSnapshot:()=>readRotationCase(c,combined),
    useHandoff:next=>replace(readRotationCase(next,combined),'Saved Workbench service copy loaded.',false)};
}
