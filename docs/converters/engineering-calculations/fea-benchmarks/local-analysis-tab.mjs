import {action,el} from './ring-input-view.mjs';
import {filePicker,saveJson} from './ring-file-controls.mjs';
import {createRunner} from './runner.mjs';
import {bindLocalDrawing} from './local-drawing.mjs';
import {localDesign,localExample,localIssues,localRequest,newLocalCase,readLocalCase} from './local-case.mjs';
import {localSourceControls,makeLocalInputs,showLocalInputs,useLocalCase} from './local-inputs.mjs';
import {localChecks,showLocalOutput} from './local-output.mjs';

function layout(root){
  const bar=el(root,'div');bar.className='ring-command-bar';
  const files=el(bar,'div'),actions=el(bar,'div');files.className=actions.className='fea-benchmarks-actions';
  const status=el(root,'p','No required values were assumed.');status.setAttribute('role','status');
  const grid=el(root,'div');grid.className='ring-workspace';
  const canvas=el(grid,'section');canvas.className='ring-canvas';el(canvas,'h3','Fixed-root strip and signed loads');
  const drawing=el(canvas,'div');
  el(canvas,'p','Schematic fixed root on the left; loads act at the free-end centroid. End section shows out-of-plane width separately.');
  const inspector=el(grid,'section');inspector.className='ring-inspector';el(inspector,'h3','Local Structure inputs');
  const fields=el(inspector,'div');fields.className='fea-local-fields';
  const sources=el(inspector,'div');
  const output=el(root,'section');output.className='ring-results';el(output,'h3','Local Structure results');
  return {files,actions,status,drawing,fields,sources,result:el(output,'div')};
}
function receipt(run){
  const {data,...request}=run;
  return {schema:'fea-workbench.local-strip-result/1',resolution:'calculated',...request,
    values:data.values,diagnostics:data.diagnostics,verification:'Signed equilibrium and optional elementary beam comparison; no physical validation.'};
}
export function renderLocalAnalysis(root){
  const doc=root.ownerDocument,view=layout(root);
  let c=newLocalCase(),pending=null,result=null,dirty=false,submitted=false,stale=false,selected='';
  const say=text=>{view.status.textContent=text;};
  const redraw=()=>{showLocalInputs(ui,c,selected,submitted);drawing.draw(c.input);};
  function link(key){selected=key;drawing.highlight(key);showLocalInputs(ui,c,selected,submitted);}
  function focus(key){const field=key==='region'?ui.region:ui.rows[key]?.i;field?.focus();link(key);}
  const drawing=bindLocalDrawing(view.drawing,focus);
  const confirm=()=>!dirty||doc.defaultView.confirm('Replace this unsaved Local Structure case?');
  function invalidate(message){
    runner.cancel();pending=null;run.disabled=false;cancel.disabled=true;exp.disabled=true;say(message);
    if(result&&!stale){stale=true;showLocalOutput(view.result,result,true);}
  }
  function replace(next,message,changed,refresh=true){
    invalidate(message);c=next;result=null;stale=false;dirty=changed;submitted=false;selected='';
    useLocalCase(ui,c);drawing.highlight('');redraw();if(refresh)sourceControls();
    showLocalOutput(view.result,null,false);
  }
  const ui=makeLocalInputs(view.fields,(k,v)=>{
    dirty=true;
    if(k==='name'){c={...c,name:v};return;}
    c={...c,input:{...c.input,[k]:v}};invalidate('Inputs changed. Run again to calculate.');redraw();
  },link,region=>{
    if(confirm())replace(newLocalCase(region),'Region selected. No dimensions or loads were assumed.',true);
    else ui.region.value=c.input.region;
  });
  ui.region.closest('label').after(view.sources);
  const sourceControls=localSourceControls(view.sources,()=>c.input.region,(design,options)=>{
    try{
      const x=localDesign(c,design,options);
      replace(x.case,x.count+' design fields copied'+(x.trial?' from a historical trial.':'.')+' Local loads remain independent. '+x.warnings.join(' '),true,false);
    }catch(e){say(e.message);}
  },id=>{if(confirm())replace(localExample(id),'Copied editable example inputs. Run to calculate.',true);});
  const runner=createRunner(data=>{
    const req=pending;pending=null;run.disabled=false;cancel.disabled=true;
    if(!req)return;
    if(data.error||data.warning||!data.shape||!Number.isFinite(data.diagnostics?.residual)||
      ['rx','ry','mz','ux','uy','peak'].some(k=>!Number.isFinite(data.values?.[k]))){
      say('No accepted field: '+(data.error??data.warning??'solver did not return finite results.'));return;
    }
    result={...req,data,checks:localChecks(req.input)};stale=false;exp.disabled=false;
    say('Calculated. Review equilibrium and model limits before using the result.');
    showLocalOutput(view.result,result,false);
  });
  const run=action(view.actions,'Run local structure',()=>{
    submitted=true;redraw();
    try{
      pending=localRequest(c);run.disabled=true;cancel.disabled=false;exp.disabled=true;
      if(result&&!stale){stale=true;showLocalOutput(view.result,result,true);}
      say('Solving local strip…');runner.run(pending.kind,pending.input,{analysis:true});
    }catch(e){invalidate('Cannot run: '+e.message);const [first]=Object.keys(localIssues(c));if(first)focus(first);}
  });
  const cancel=action(view.actions,'Cancel local run',()=>invalidate('Local run cancelled.'));cancel.disabled=true;
  const exp=action(view.actions,'Export local results',()=>{if(result&&!stale&&!pending)saveJson(doc,'local-strip.result.json',receipt({...result,case:{...result.case,name:c.name}}));});exp.disabled=true;
  const file=filePicker(view.files,'Open editable Local Structure case',raw=>{
    const next=readLocalCase(raw);if(confirm())replace(next,'Opened editable case.',false);
  });
  file.closest('label').classList.add('ring-file-label');file.tabIndex=-1;
  action(view.files,'New local case',()=>{if(confirm())replace(newLocalCase(),'New blank case.',false);});
  action(view.files,'Open local case',()=>file.click());
  action(view.files,'Save local case',()=>{saveJson(doc,'local-strip.case.json',readLocalCase(c));dirty=false;say('Editable case saved.');});
  root.addEventListener('fea-file-error',e=>say(e.detail));
  useLocalCase(ui,c);redraw();showLocalOutput(view.result,null,false);
  return ()=>runner.cancel();
}
