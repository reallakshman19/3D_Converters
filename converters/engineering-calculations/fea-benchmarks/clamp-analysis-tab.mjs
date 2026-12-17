import {mountEmpiricalComparison} from './empirical-comparison-view.mjs';
import {pressureComparable} from './empirical-comparison.mjs';
import {action,el} from './ring-input-view.mjs';
import {filePicker,saveJson} from './ring-file-controls.mjs';
import {createRunner} from './runner.mjs';
import {installationCases} from './cl-installation-cases.mjs';
import {clampNames,clampCatalog,clampDesign,clampFixture,clampIssues,clampRequest,newClampCase,readClampCase} from './clamp-case.mjs';
import {bindClampDrawing} from './clamp-setup-drawing.mjs';
import {addClampSources,refreshClampInputs,renderClampInputs} from './clamp-analysis-inputs.mjs';
import {installationSnapshot} from './rotation-case.mjs';
import {normalComparison} from './operating-comparison.mjs';
import {renderClampOutput} from './clamp-analysis-output.mjs';

function layout(root,module){
  const title=clampNames[module];
  const bar=el(root,'div');bar.className='ring-command-bar';
  const files=el(bar,'div'),controls=el(bar,'div');files.className=controls.className='fea-benchmarks-actions';
  const status=el(root,'p','No required values were assumed.');status.setAttribute('role','status');
  const grid=el(root,'div');grid.className='ring-workspace';
  const g=el(grid,'section');g.className='ring-canvas';el(g,'h3',title+' setup');
  const figure=el(g,'div');el(g,'p',module==='normal'?
    'Free geometry. Bolt closures are imposed inputs, not drawn displacements. Negative radial gap means initial interference.' :
    'Prescribed cut loads only. An optional pipe trial solves separate pressure fields, not installed contact.');
  const pane=el(grid,'section');pane.className='ring-inspector';el(pane,'h3','Inputs');
  const form=el(pane,'div'),sources=el(pane,'div');
  const output=el(root,'section');output.className='ring-results';el(output,'h3',title+' results');
  const values=el(output,'div');
  return {files,controls,status,figure,form,sources,values};
}
function clampReceipt(result){
  const {data,...request}=result;
  return {schema:'fea-workbench.clamp-result/1',
    resolution:data.warning?'diagnostic-only':'calculated',...request,values:data.values,diagnostics:data.diagnostics,
    contactProfile:data.profile??null,independentPipe:data.independentPipe??null};
}
export function renderClampAnalysis(root,module,onSlip,onResult){
  const doc=root.ownerDocument,view=layout(root,module);
  const compare=module==='normal'?mountEmpiricalComparison(root,{workbook:true}):null;
  let transfer=null;
  let c=newClampCase(module),ui,selected='',pending=null,result=null,dirty=false,stale=false,submitted=false;
  const say=s=>{view.status.textContent=s;};
  const redraw=()=>{refreshClampInputs(ui,c,selected,submitted);drawing.draw(c);};
  function link(k){selected=k;drawing.highlight(k);refreshClampInputs(ui,c,selected,submitted);}
  function focus(k){
    const i=ui.entries[k==='radial'?'ri':k]?.i;if(!i)return;
    const group=i.closest('details');if(group)group.open=true;
    i.focus();link(k);
  }
  const drawing=bindClampDrawing(view.figure,focus);
  const mount=()=>{ui=renderClampInputs(view.form,c,set,link);redraw();};
  function set(k,v,rebuild){
    c={...c,input:{...c.input,[k]:v}};dirty=true;
    invalidate('Inputs changed. Run again to calculate.');
    if(rebuild){mount();ui.entries[k].i.focus();}else redraw();
  }
  const runner=createRunner(data=>{
    const request=pending;pending=null;run.disabled=false;cancel.disabled=true;
    if(data.error){invalidate('Could not calculate: '+data.error);return;}
    if(!request)return;
    result={...request,data};stale=false;
    exportBtn.disabled=false;exportBtn.textContent=data.warning?'Export diagnostics':'Export results';
    say(data.warning?'Unresolved · diagnostic result only.':'Calculated · numerical result, not a physical validation.');
    renderClampOutput(view.values,result,stale);
    updateTransfer();
    compare?.(pressureComparable(result));
    onResult?.(normalComparison(clampReceipt(result)));
  });
  function invalidate(message){
    compare?.(null);
    runner.cancel();pending=null;run.disabled=false;cancel.disabled=true;exportBtn.disabled=true;say(message);
    onResult?.({status:'unavailable',message});
    if(!result||!stale){stale=!!result;renderClampOutput(view.values,result,stale);}
    updateTransfer();
  }
  function updateTransfer(){
    if(!transfer)return;
    if(!result||stale||pending){transfer.buttons.forEach(b=>{b.disabled=true;});transfer.hint.textContent='Run a current nodal Normal Contact case to transfer its installation.';return;}
    try{installationSnapshot(clampReceipt(result));transfer.buttons.forEach(b=>{b.disabled=false;});transfer.hint.textContent='Continue with pipe twist alone, or axial movement and twist together.';}
    catch(e){transfer.buttons.forEach(b=>{b.disabled=true;});transfer.hint.textContent=e.message;}
  }
  function replace(next,message,changed=false){
    c=next;result=null;submitted=false;selected='';dirty=changed;
    invalidate(message);mount();
  }
  const acceptReplace=()=>!dirty||doc.defaultView.confirm('Replace this unsaved clamp case?');
  const openFile=filePicker(view.files,'Open '+clampNames[module]+' case',raw=>{
    const next=readClampCase(raw,module);if(acceptReplace())replace(next,'Opened editable case.');
  });
  openFile.closest('label').classList.add('ring-file-label');openFile.tabIndex=-1;
  action(view.files,'New clamp case',()=>{if(acceptReplace())replace(newClampCase(module),'New blank case.');});
  action(view.files,'Open clamp case',()=>openFile.click());
  action(view.files,'Save clamp case',()=>{saveJson(doc,module+'.case.json',readClampCase(c,module));dirty=false;say('Editable case saved.');});
  const run=action(view.controls,'Run clamp analysis',()=>{
    submitted=true;refreshClampInputs(ui,c,selected,submitted);
    try{
      const req=clampRequest(c);pending={...req,case:readClampCase(c,module)};
      run.disabled=true;cancel.disabled=false;exportBtn.disabled=true;say('Running analysis…');
      compare?.(null);
      onResult?.({status:'pending',message:'Running Normal Contact…'});
      updateTransfer();runner.run(req.kind,req.input,{analysis:true});
    }catch(e){invalidate('Cannot run: '+e.message);const [key]=Object.keys(clampIssues(c));if(key)focus(key);}
  });
  const cancel=action(view.controls,'Cancel clamp run',()=>invalidate('Run cancelled.'));cancel.disabled=true;
  const exportBtn=action(view.controls,'Export results',()=>{if(result&&!stale)saveJson(doc,module+'.result.json',clampReceipt(result));});exportBtn.disabled=true;
  if(module==='normal'&&onSlip){
    const follow=el(view.form.parentElement,'section');follow.className='rotation-followup';
    const hint=el(follow,'p');
    const buttons=el(follow,'div');buttons.className='fea-benchmarks-actions';
    transfer={hint,buttons:[['rotation','Rotational Slip'],['combined','Combined Slip']].map(([key,label])=>
      action(buttons,'Use in '+label,()=>{
        if(result&&!stale&&!pending)onSlip(key,installationSnapshot(clampReceipt(result)));
      }))};
    updateTransfer();
  }
  addClampSources(view.sources,module,{
    fixtures:installationCases().filter(f=>f.module===module),
    applyCatalog:record=>{
      if(module==='split'&&c.input.pipeMode!=='explicit-pipe'){say('Select Independent pipe pressure trial to apply pipe OD.');return;}
      c=clampCatalog(c,record);dirty=true;invalidate('Catalog OD ÷ 2 applied. Enter the actual bore and material.');mount();
    },
    applyDesign:(design,band)=>{
      const applied=clampDesign(c,design,band);c=applied.case;dirty=true;
      invalidate('Design inputs applied. '+applied.warnings.join(' '));mount();
    },
    copy:f=>{if(f&&acceptReplace())replace(clampFixture(module,f),'Copied as editable inputs. No verdict was transferred.',true);},
  });
  root.addEventListener('fea-file-error',e=>say(e.detail));
  mount();renderClampOutput(view.values,null,false);
  return {close:()=>runner.cancel(),caseSnapshot:()=>readClampCase(c,module),
    useHandoff:next=>replace(readClampCase(next,module),'Selected-band Workbench copy loaded.',false)};
}
