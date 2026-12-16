import {newRingCase,parseRingCase,ringIssues,ringRequest,copyRingBenchmark} from './ring-case.mjs';
import {builtInCases,CATALOG_VERSION} from './catalog.mjs';
import {createRunner} from './runner.mjs';
import {applyOd,applyRingPull} from './ring-sources.mjs';
import {action,choice,el,inputView,refreshInputView} from './ring-input-view.mjs';
import {filePicker,saveJson,sourceControls} from './ring-file-controls.mjs';
import {bindRingDrawing} from './ring-setup-drawing.mjs';
import {ringOutput} from './ring-output-view.mjs';
let lastDraft=null, unsavedDraft=false;
function shell(root){
  const bar=el(root,'div');bar.className='ring-command-bar';
  const title=el(bar,'div'),controls=el(bar,'div');
  title.className=controls.className='fea-benchmarks-actions';
  const status=el(root,'p','Ready for setup. No numerical inputs were assumed.');status.setAttribute('role','status');
  const grid=el(root,'div');grid.className='ring-workspace';
  const g=el(grid,'section');g.className='ring-canvas';el(g,'h3','Pipe Ring setup');
  const tabs=el(g,'div');tabs.className='ring-view-tabs';
  const setupView=el(g,'div'),drawing=el(setupView,'div'),model=el(g,'div');model.hidden=true;
  const hint=el(setupView,'p');hint.className='ring-view-hint';
  const setup=el(grid,'section');setup.className='ring-inspector';el(setup,'h3','Inputs');
  const form=el(setup,'div');
  const r=el(root,'section');r.className='ring-results';el(r,'h3','Analysis results');const result=el(r,'div');
  return {title,status,setup,form,controls,model,result,drawing,tabs,setupView,hint};
}
export function renderRingAnalysis(root){
  const doc=root.ownerDocument;
  const view=shell(root);
  let c=lastDraft?parseRingCase(lastDraft):newRingCase(),fields,result=null,pending=null,dirty=!!lastDraft;
  let side=false,selected='';
  const drawing=bindRingDrawing(view.drawing,key=>{
    const field=fields.markers[key==='id'?'od':key];
    if(!field)return;
    field.i.focus();
    if(key==='id')highlight('id');
  });
  function highlight(key){
    selected=key;
    drawing.highlight(key);
    for(const [id,{row}] of Object.entries(fields.markers)){
      row.classList.toggle('is-linked',key===id||(key==='id'&&['od','wall'].includes(id)));
    }
  }
  function show(which){
    side=which==='side';
    view.setupView.hidden=which==='fields';view.model.hidden=which!=='fields';
    for(const [key,button] of Object.entries(views))button.setAttribute('aria-pressed',String(key===which));
    if(which!=='fields')draw();
  }
  function draw(){
    if(side&&c.input.loadType!=='platen'){show('section');return;}
    views.side.hidden=c.input.loadType!=='platen';
    view.hint.textContent=side?'Loaded width and OD share a drawing scale. Select Width to edit.':'Select a dimension to edit it. The ring fits the view; wall thickness is proportional to OD.';
    drawing.draw(c.input,side);
  }
  const views={
    section:action(view.tabs,'Cross-section',()=>show('section')),
    side:action(view.tabs,'Side view',()=>show('side')),
    fields:action(view.tabs,'Solved fields',()=>show('fields')),
  };
  views.fields.disabled=true;
  const notice=message=>{view.status.textContent=message;};
  const rerender=()=>ringOutput(view.result,view.model,result,!!result&&dirty);
  const update=()=>{
    fields=inputView(view.form,c,edit,name=>{c.name=name;remember();});
    refreshInputView(fields,c);
    for(const [k,{i}] of Object.entries(fields.markers))i.addEventListener('focus',()=>highlight(k));
    highlight(selected);draw();
  };
  function remember(){lastDraft=parseRingCase(c);unsavedDraft=true;}
  function edit(k,v,rebuild=false){
    if(typeof v==='number'&&!Number.isFinite(v))v=null;
    c.input[k]=v;remember();invalidate('Inputs changed. Run analysis to calculate.');
    if(rebuild){update();(k==='loadType'?fields.load:fields.mesh).focus();}
    else{refreshInputView(fields,c);draw();}
  }
  const runner=createRunner(data=>{
    const request=pending;pending=null;run.disabled=false;cancel.disabled=true;
    if(data.error){notice(data.error);return;}
    if(!request)return;
    result={...request,data};dirty=false;exportResult.disabled=false;
    notice(request.kind==='pu-platen'?'Calculated · conditional 2D elastic result.':'Calculated · elastic annulus. Not a strength or buckling rating.');
    rerender();views.fields.disabled=!data.shape;
  });
  function invalidate(message){
    runner.cancel();pending=null;dirty=true;run.disabled=false;cancel.disabled=true;exportResult.disabled=true;
    notice(message);
    if(!result||!view.result.querySelector('.ring-stale'))rerender();
    views.fields.disabled=!result?.data.shape;
    if(!view.model.hidden)show(side?'side':'section');
  }
  function replace(next,message){
    c=next;result=null;selected='';invalidate(message);
    lastDraft=message==='New Pipe Ring case.'?null:parseRingCase(c);unsavedDraft=message.startsWith('Copied');update();
  }
  const acceptReplace=()=>!unsavedDraft||doc.defaultView.confirm('Replace the current analysis draft? Save it first if needed.');
  action(view.title,'New Analysis',()=>{if(acceptReplace())replace(newRingCase(),'New Pipe Ring case.');});
  const file=filePicker(view.title,'Open Case',raw=>{const next=parseRingCase(raw);if(acceptReplace())replace(next,'Opened editable case. Run to calculate.');});
  file.closest('label').classList.add('ring-file-label');
  file.tabIndex=-1;
  const open=action(view.title,'Open Case',()=>file.click());file.closest('label').after(open);
  action(view.title,'Save Case',()=>{saveJson(doc,'pipe-ring.case.json',parseRingCase(c));unsavedDraft=false;notice('Editable case saved.');});
  const source=el(view.setup,'div');
  const options=el(source,'details');el(options,'summary','Copy benchmark inputs (optional)');
  const template=el(options,'div');
  const rows=builtInCases().filter(x=>x.module==='annulus');
  let fixture=null;
  choice(template,'Copy a ring benchmark',[['','Optional: choose a case'],...rows.map(row=>[row.id,row.title])],'',id=>{
    fixture=rows.find(r=>r.id===id)??null;load.disabled=!fixture;
  });
  const load=action(template,'Copy to editable case',()=>{if(fixture&&acceptReplace())replace(copyRingBenchmark(fixture),'Copied as editable inputs. Benchmark verdicts do not transfer.');});load.disabled=true;
  sourceControls(source,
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
      const first=Object.keys(ringIssues(c))[0];
      const target=fields.markers[first]?.i??({loadType:fields.load,mode:fields.plane,mesh:fields.mesh})[first];
      const group=target?.closest('details');if(group)group.open=true;
      target?.focus();
    }
  });
  const cancel=action(view.controls,'Cancel run',()=>invalidate('Run cancelled.'));cancel.disabled=true;
  const exportResult=action(view.controls,'Export Results',()=>{
    if(result&&!dirty)saveJson(doc,'pipe-ring.result.json',{schema:'fea-workbench.pipe-ring-result/1',solver:result.kind,catalogVersion:CATALOG_VERSION,
      case:result.case,appliedInputs:result.input,values:result.data.values,diagnostics:result.data.diagnostics,radialProfile:result.data.radialProfile??null});
  });exportResult.disabled=true;
  update();show('section');rerender();
  return ()=>runner.cancel();
}
