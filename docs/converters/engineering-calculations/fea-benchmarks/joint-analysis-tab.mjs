import {action,el} from './ring-input-view.mjs';
import {filePicker,saveJson} from './ring-file-controls.mjs';
import {createRunner} from './runner.mjs';
import {jointDesign,jointExample,jointReference,jointRequest,newJointCase,readJointCase} from './joint-case.mjs';
import {bindJointDrawing} from './joint-drawing.mjs';
import {jointFields,jointOutput,jointSources,markJointInputs} from './joint-view.mjs';

function layout(root){
  const files=el(root,'div'),actions=el(root,'div');files.className=actions.className='fea-benchmarks-actions';
  const status=el(root,'p','No required input assumed.');status.setAttribute('role','status');
  const grid=el(root,'div');grid.className='ring-workspace';
  const canvas=el(grid,'section');canvas.className='ring-canvas';el(canvas,'h3','Fixed-root plate geometry');
  const drawing=el(canvas,'div');
  el(canvas,'p','A dashed pin, when shown, is its initial concentric radius. The drawing is not a solved contact plot.');
  const inspector=el(grid,'section');inspector.className='ring-inspector';el(inspector,'h3','Joint Geometry inputs');
  const sources=el(inspector,'div'),fields=el(inspector,'div');fields.className='fea-local-fields';
  const report=el(root,'section');report.className='ring-results';el(report,'h3','Joint Geometry results');
  return {files,actions,status,drawing,fields,sources,output:el(report,'div')};
}
function toReceipt({data,...run}){
  return {schema:'fea-workbench.joint-geometry-result/1',resolution:data.warning?'diagnostic-only':'calculated',
    ...run,values:data.warning?null:data.values,diagnostics:data.diagnostics,warning:data.warning};
}
export function renderJointAnalysis(root){
  const view=layout(root),doc=root.ownerDocument;
  let c=newJointCase(),fields,pending=null,result=null,stale=false,dirty=false,submitted=false,key='';
  const say=text=>{view.status.textContent=text;};
  const drawing=bindJointDrawing(view.drawing,k=>{fields[k]?.field.focus();link(k);});
  const confirm=()=>!dirty||doc.defaultView.confirm('Replace this unsaved Joint Geometry case?');
  function link(k){key=k;drawing.highlight(k);markJointInputs(fields,c,k,submitted);}
  const paint=()=>{markJointInputs(fields,c,key,submitted);drawing.draw(c.input);};
  const mount=()=>{fields=jointFields(view.fields,c,edit,link);paint();};
  function invalidate(message){
    worker.cancel();pending=null;run.disabled=false;stop.disabled=true;exportBtn.disabled=true;say(message);
    if(result&&!stale){stale=true;jointOutput(view.output,result,true);}
  }
  function replace(next,changed,message,refresh=true){
    invalidate(message);c=next;dirty=changed;submitted=false;key='';result=null;stale=false;drawing.highlight('');
    mount();if(refresh)refreshSources();jointOutput(view.output,null,false);
  }
  function edit(k,v,rebuild){
    if(k==='model'){if(confirm())replace(newJointCase(v),true,'Geometry selected; enter its local inputs.');else mount();return;}
    c=readJointCase({...c,input:{...c.input,[k]:v,...(k==='bearingIntegration'?{bearingAngle:null}:{})}});
    dirty=true;invalidate('Inputs changed. Run again to calculate.');
    if(rebuild)mount();else paint();
  }
  const refreshSources=jointSources(view.sources,()=>c.input.model,(d,o)=>{
    try{const a=jointDesign(c,d,o);replace(a.case,true,a.count+' design fields copied. '+a.warnings.join(' '),false);}
    catch(e){say(e.message);}
  },id=>{if(confirm())replace(jointExample(id),true,'Copied editable example inputs.');});
  const worker=createRunner(data=>{
    const req=pending;pending=null;run.disabled=false;stop.disabled=true;
    if(data.error||!req){say('No result: '+(data.error??'no active run.'));return;}
    if(!data.warning&&(!data.shape||['rx','ry','mz','uy','peak'].some(k=>!Number.isFinite(data.values?.[k])))){
      say('No accepted field: solver did not return finite results.');return;
    }
    result={...req,data,reference:jointReference(req.input)};stale=false;
    exportBtn.disabled=false;exportBtn.textContent=data.warning?'Export joint diagnostics':'Export joint results';
    say(data.warning?'Unresolved contact. No accepted field.':'Calculated. Check the local model assumptions.');
    jointOutput(view.output,result,false);
  });
  const run=action(view.actions,'Run joint geometry',()=>{
    submitted=true;paint();
    try{
      pending=jointRequest(c);run.disabled=true;stop.disabled=false;exportBtn.disabled=true;
      if(result&&!stale){stale=true;jointOutput(view.output,result,true);}
      say('Solving joint geometry…');worker.run(pending.kind,pending.input,{analysis:true});
    }catch(e){invalidate('Cannot run: '+e.message);Object.values(fields).find(f=>f.field.value==='')?.field.focus();}
  });
  const stop=action(view.actions,'Cancel joint run',()=>invalidate('Run cancelled.'));stop.disabled=true;
  const exportBtn=action(view.actions,'Export joint results',()=>{if(result&&!pending&&!stale)saveJson(doc,'joint-geometry.result.json',toReceipt(result));});
  exportBtn.disabled=true;
  const open=filePicker(view.files,'Open editable Joint Geometry case',raw=>{
    const next=readJointCase(raw);if(confirm())replace(next,false,'Opened editable case.');
  });
  open.closest('label').classList.add('ring-file-label');open.tabIndex=-1;
  action(view.files,'New joint case',()=>{if(confirm())replace(newJointCase(),false,'New blank case.');});
  action(view.files,'Open joint case',()=>open.click());
  action(view.files,'Save joint case',()=>{saveJson(doc,'joint-geometry.case.json',readJointCase(c));dirty=false;});
  root.addEventListener('fea-file-error',e=>say(e.detail));
  mount();jointOutput(view.output,null,false);
  return ()=>worker.cancel();
}
