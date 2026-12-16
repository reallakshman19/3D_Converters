import {newRingCase,parseRingCase,ringIssues,ringRequest,copyRingBenchmark} from './ring-case.mjs';
import {builtInCases,CATALOG_VERSION} from './catalog.mjs';
import {createRunner} from './runner.mjs';
import {applyOd,applyRingPull} from './ring-sources.mjs';
import {action,choice,el,inputView,refreshInputView} from './ring-input-view.mjs';
import {filePicker,saveJson,sourceControls} from './ring-file-controls.mjs';
import {ringOutput} from './ring-output-view.mjs';
let lastDraft=null, unsavedDraft=false;
function shell(root){
  const title=el(root,'div');title.className='fea-benchmarks-actions';
  const status=el(root,'p','Ready for setup. No numerical inputs were assumed.');status.setAttribute('role','status');
  const setup=el(root,'section');el(setup,'h3','Pipe Ring setup');
  const form=el(setup,'div'), controls=el(setup,'div');controls.className='fea-benchmarks-actions';
  const grid=el(root,'div');grid.className='fea-benchmarks-columns';
  const g=el(grid,'section');el(g,'h3','Model');const model=el(g,'div');
  const r=el(grid,'section');el(r,'h3','Analysis results');const result=el(r,'div');
  return {title,status,setup,form,controls,model,result};
}
export function renderRingAnalysis(root){
  const doc=root.ownerDocument;
  const view=shell(root);
  let c=lastDraft?parseRingCase(lastDraft):newRingCase(),fields,result=null,pending=null,dirty=!!lastDraft;
  const notice=message=>{view.status.textContent=message;};
  const rerender=()=>ringOutput(view.result,view.model,c,result,!!result&&dirty);
  const update=()=>{
    fields=inputView(view.form,c,edit,name=>{c.name=name;remember();});
    refreshInputView(fields,c);
  };
  function remember(){lastDraft=parseRingCase(c);unsavedDraft=true;}
  function edit(k,v,rebuild=false){
    if(typeof v==='number'&&!Number.isFinite(v))v=null;
    c.input[k]=v;remember();invalidate('Inputs changed. Run analysis to calculate.');
    if(rebuild)update();else refreshInputView(fields,c);
  }
  const runner=createRunner(data=>{
    const request=pending;pending=null;run.disabled=false;cancel.disabled=true;
    if(data.error){notice(data.error);return;}
    if(!request)return;
    result={...request,data};dirty=false;exportResult.disabled=false;
    notice(request.kind==='pu-platen'?'Calculated · conditional 2D elastic result.':'Calculated · elastic annulus. Not a strength or buckling rating.');
    rerender();
  });
  function invalidate(message){
    runner.cancel();pending=null;dirty=true;run.disabled=false;cancel.disabled=true;exportResult.disabled=true;
    notice(message);rerender();
  }
  function replace(next,message){
    c=next;result=null;invalidate(message);
    lastDraft=message==='New Pipe Ring case.'?null:parseRingCase(c);unsavedDraft=message.startsWith('Copied');update();
  }
  const acceptReplace=()=>!unsavedDraft||doc.defaultView.confirm('Replace the current analysis draft? Save it first if needed.');
  action(view.title,'New Analysis',()=>{if(acceptReplace())replace(newRingCase(),'New Pipe Ring case.');});
  filePicker(view.title,'Open Case',raw=>{const next=parseRingCase(raw);if(acceptReplace())replace(next,'Opened editable case. Run to calculate.');});
  action(view.title,'Save Case',()=>{saveJson(doc,'pipe-ring.case.json',parseRingCase(c));unsavedDraft=false;notice('Editable case saved.');});
  const template=el(view.title,'div');
  const rows=builtInCases().filter(x=>x.module==='annulus');
  let fixture=null;
  choice(template,'Copy a ring benchmark',[['','Optional: choose a case'],...rows.map(row=>[row.id,row.title])],'',id=>{
    fixture=rows.find(r=>r.id===id)??null;load.disabled=!fixture;
  });
  const load=action(template,'Copy to editable case',()=>{if(fixture&&acceptReplace())replace(copyRingBenchmark(fixture),'Copied as editable inputs. Benchmark verdicts do not transfer.');});load.disabled=true;
  sourceControls(view.setup,
    record=>{c=applyOd(c,record);remember();invalidate('Catalog OD applied. Actual wall and material unchanged.');update();},
    pull=>{c=applyRingPull(c,pull);remember();invalidate('Explicit design inputs applied. Unavailable values from the previous design were cleared; verify remaining inputs.');update();},
    notice);
  root.addEventListener('fea-file-error',e=>notice(e.detail));
  const run=action(view.controls,'Run Analysis',()=>{
    try{
      const req=ringRequest(c);pending={...req,case:parseRingCase(c)};
      exportResult.disabled=true;run.disabled=true;cancel.disabled=false;notice('Running analysis…');
      runner.run(req.kind,req.input,{analysis:true});
    }catch(e){
      pending=null;run.disabled=false;cancel.disabled=true;
      notice('Cannot run: '+e.message);
      refreshInputView(fields,c);
      const first=Object.keys(ringIssues(c))[0];fields.markers[first]?.i.focus();
    }
  });
  const cancel=action(view.controls,'Cancel run',()=>invalidate('Run cancelled.'));cancel.disabled=true;
  const exportResult=action(view.controls,'Export Results',()=>{
    if(result&&!dirty)saveJson(doc,'pipe-ring.result.json',{schema:'fea-workbench.pipe-ring-result/1',solver:result.kind,catalogVersion:CATALOG_VERSION,
      case:result.case,appliedInputs:result.input,values:result.data.values,diagnostics:result.data.diagnostics,radialProfile:result.data.radialProfile??null});
  });exportResult.disabled=true;
  update();rerender();
  return ()=>runner.cancel();
}
