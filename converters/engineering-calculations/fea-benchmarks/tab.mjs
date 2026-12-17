import {builtInCases,CATALOG_VERSION} from './catalog.mjs';
import {compareRows} from './comparison.mjs';
import {structureFigure} from './structure-figure.mjs';
import {slipFigure} from './slip-figure.mjs';
import {installationFigure} from './installation-figure.mjs';
import {diagram} from './model-diagram.mjs';
import {createRunner} from './runner.mjs';
const modules={annulus:'Pipe ovalization & thick rings',split:'Split clamp',normal:'Preload & normal contact',rotation:'Rotational slip',combined:'Combined axial & rotational slip',local:'Local structure',joint:'Joint geometry'};
const choices={profile:['uniform'],pipeMode:['free-fit'],integration:['nodal','segment']};
const fields={Fx:'Prescribed end force X (N)',Fy:'Prescribed end force Y (N)',M:'Prescribed end moment Z (N·mm)',length:'Strip / free length (mm)',depth:'Root depth (mm)',nx:'Longitudinal elements',ny:'Depth elements',mesh:'Joint mesh resolution',region:'Strip type',model:'Joint type',tipDepth:'Tip depth (mm)',holeRadius:'Hole radius (mm)',holeX:'Hole center X (mm)',holeY:'Hole center Y (mm)',bearingPressure:'Bearing pressure (MPa)',bearingAngle:'Bearing direction (degrees)',bearingIntegration:'Bearing integration',baseDepth:'Base depth (mm)',baseThickness:'Base thickness (mm)',leg:'Equal fillet leg (mm)',weldE:'Weld elastic modulus (MPa)',weldNu:'Weld Poisson ratio',mu:'Friction coefficient',kt:'Tangential penalty (N/mm³)',capTolerance:'Relative cap tolerance',history:'Signed rotation history (rad, JSON array)',path:'Signed [rotation rad, axial mm] history (JSON pairs)',width:'Axial width (mm)',fLeft:'Left prescribed cut force (N)',fRight:'Right prescribed cut force (N)',profile:'Cut-face traction profile',pipeMode:'Pipe representation',integration:'Contact quadrature',pipeRi:'Pipe inner radius (mm)',pipeRo:'Pipe outer radius (mm)',pipeE:'Pipe elastic modulus (MPa)',pipeNu:'Pipe Poisson ratio',pipePi:'Pipe internal pressure (MPa)',splitGap:'Free split clearance (mm)',kn:'Contact penalty (N/mm³)',kLeft:'Left spring stiffness (N/mm)',kRight:'Right spring stiffness (N/mm)',closeLeft:'Left closure (mm)',closeRight:'Right closure (mm)',pipeNr:'Pipe radial elements',ri:'Inner radius (mm)',ro:'Outer radius (mm)',B:'Axial width (mm)',E:'Elastic modulus (MPa)',nu:'Poisson ratio',pi:'Internal pressure (MPa)',po:'External pressure (MPa)',P:'Load above baseline (N)',patch_deg:'Platen half-patch (degrees)',pressure:'Internal pressure (MPa)',nr:'Radial elements',nt:'Circumferential elements',mode:'Material mode'};
const modes={stress:['stress','strain'],'plane-stress':['plane-stress','plane-strain']};
const fmt=v=>v===null?'—':Number(v.toPrecision(7)).toString();
function add(parent,tag,text){
  const node=parent.ownerDocument.createElement(tag);
  if(text!==undefined)node.textContent=text;
  parent.append(node);
  return node;
}
function button(host,label,action){
  const node=add(host,'button',label);
  node.type='button';node.onclick=action;
  return node;
}
function mountLayout(container){
  const root=add(container,'section');root.className='fea-benchmarks';
  const css=add(root,'link');css.rel='stylesheet';css.href=new URL('./tab.css',import.meta.url).href;
  add(root,'h2','FEA Benchmarks');
  add(root,'p','Built-in engineering cases. Select a case to fill its inputs; run it without changing an existing design.');
  const module=add(add(root,'label','Analysis module '),'select');
  module.className='analysis-module';
  const picker=add(add(root,'label','Benchmark case '),'select');
  const meta=add(root,'p'), scope=add(root,'p'), status=add(root,'p');
  status.setAttribute('role','status');
  const view=add(root,'div');view.className='fea-benchmarks-columns';
  const model=add(view,'section');add(model,'h3','Model and solver representation');
  const geometry=add(model,'div');
  const compare=add(view,'section');add(compare,'h3','Reference vs calculated');
  const table=add(compare,'table');
  const details=add(root,'details');add(details,'summary','Case inputs and settings');
  const inputs=add(details,'div');inputs.className='fea-benchmarks-inputs';
  const actions=add(root,'div');actions.className='fea-benchmarks-actions';
  return {root,module,picker,meta,scope,status,geometry,table,inputs,actions};
}
function controlValue(control,options,array){
  if(options)return control.value;
  if(array){try{const v=JSON.parse(control.value);return Array.isArray(v)?v:null;}catch{return null;}}
  return control.value===''?null:control.valueAsNumber;
}
function renderInputs(host,fixture,input,onEdit){
  host.replaceChildren();
  for(const [key,value] of Object.entries(input)){
    const label=add(host,'label',fields[key]??key);
    const options=key==='mode'?(modes[fixture.input.mode]??[]):['region','model','bearingIntegration'].includes(key)?[fixture.input[key]]:choices[key];
    const array=Array.isArray(value);
    const control=add(label,options?'select':array?'textarea':'input');
    if(options){for(const m of options)add(control,'option',m).value=m;}
    else if(!array){control.type='number';control.step='any';}
    control.value=array?JSON.stringify(value):value;
    const publication=fixture.solver==='pu-platen' && ['ri','ro','B','P'].includes(key);
    add(label,'small',publication?'Published geometry or load basis':'Declared benchmark input');
    control.oninput=()=>onEdit(key,controlValue(control,options,array));
  }
}
function renderTable(table,caseData,values,modified){
  table.replaceChildren();
  const head=add(add(table,'thead'),'tr');
  const labels=['Quantity','Reference','Calculated','Signed error',caseData.evidence==='Conditional physical comparison'?'±10% target':'Verification'];
  for(const label of labels)add(head,'th',label).scope='col';
  const body=add(table,'tbody');
  for(const r of compareRows(caseData,values)){
    const tr=add(body,'tr');
    const score=modified?'What-if':r.withinTarget===null?'—':r.withinTarget?'Within (conditional)':'Outside (conditional)';
    const error=r.percent===null?(r.delta===null?'—':fmt(r.delta)+' '+r.unit):fmt(r.percent)+'%';
    [r.title+' ('+r.unit+')',fmt(r.value),fmt(r.calculated),error,score].forEach((value,i)=>{
      const cell=add(tr,'td');
      cell.dataset.label=labels[i];
      if(i>0){const label=add(cell,'span',labels[i]);label.className='fea-mobile-value-label';label.setAttribute('aria-hidden','true');}
      add(cell,'span',value);
    });
  }
}
function download(doc,fixture,input,result,modified){
  const rows=compareRows(fixture,result.values).map(r=>modified?{...r,withinTarget:null}:r);
  const content={...(result.history?{serviceHistory:result.history}:{}),schema:'fea-benchmark-receipt/1',catalog:CATALOG_VERSION,case:fixture,appliedInputs:input,modified,rows,diagnostics:result.diagnostics,...(result.profile?{contactProfile:result.profile}:{})};
  const url=URL.createObjectURL(new Blob([JSON.stringify(content,null,2)],{type:'application/json'}));
  const a=doc.createElement('a');a.href=url;a.download=fixture.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),0);
}
export function renderFEABenchmarksTab(container){
  const parts=mountLayout(container), cases=builtInCases();
  const {root,module,picker,meta,scope,status,geometry,table,inputs,actions}=parts;
  const doc=root.ownerDocument;
  let fixture,input,modified,result;
  for(const [id,name] of Object.entries(modules))add(module,'option',name).value=id;
  const draw=()=>{
    const isSlip=['rotation','combined'].includes(fixture.module);
    const isStructure=['local','joint'].includes(fixture.module);
    const view=fixture.module==='annulus'?diagram(doc,fixture.solver,input):isSlip?slipFigure(doc,result,fixture.module==='combined'):isStructure?structureFigure(doc,input,result):installationFigure(doc,input,result);
    geometry.replaceChildren(view);
  };
  const runner=createRunner(resultData=>{
    run.disabled=false;cancel.disabled=true;
    if(resultData.error){status.textContent=resultData.error;return;}
    result=resultData;
    renderTable(table,fixture,result.values,modified);draw();
    status.textContent=result.warning?'Unresolved: '+result.warning:modified?'What-if calculated; no benchmark verdict.':fixture.evidence==='Analytical verification'?'Calculated. Compare against the independent Lamé result.':fixture.module==='annulus'?'Calculated. The physical comparison remains conditional.':'Calculated. Controlled numerical verification only.';
    save.disabled=false;
  });
  function clear(note){
    runner.cancel();result=null;status.textContent=note;
    run.disabled=false;run.textContent=modified?'Run what-if':'Run benchmark';cancel.disabled=true;save.disabled=true;
    renderTable(table,fixture,null,modified);draw();
  }
  function select(){
    fixture=cases.find(row=>row.id===picker.value)??cases[0];input={...fixture.input};modified=false;
    meta.replaceChildren(doc.createTextNode(fixture.evidence+' · '+fixture.id+' · Catalog '+CATALOG_VERSION+' · '));
    const source=add(meta,'a',fixture.solver.startsWith('cl-')?'CL-A1 workspace':'Published reference');
    source.href=new URL(fixture.source,import.meta.url).href;source.target='_blank';source.rel='noopener';
    scope.textContent=fixture.scope+(fixture.installationCase?' Installation: '+fixture.installationCase+'.':'');
    renderInputs(inputs,fixture,input,(key,value)=>{
      input[key]=value;modified=Object.keys(input).some(k=>JSON.stringify(input[k])!==JSON.stringify(fixture.input[k]));
      clear(modified?'What-if inputs; run again to calculate.':'Original inputs restored; run to calculate.');
    });
    clear('Case selected. Run benchmark to calculate.');
  }
  const run=button(actions,'Run benchmark',()=>{
    clear('Running selected case…');
    try{runner.run(fixture.solver,input);run.disabled=true;cancel.disabled=false;}
    catch(error){status.textContent=error.message;}
  });
  const cancel=button(actions,'Cancel run',()=>clear('Run cancelled.'));
  button(actions,'Reset to benchmark',select);
  const save=button(actions,'Export JSON receipt',()=>download(doc,fixture,input,result,modified));
  function selectModule(){
    picker.replaceChildren();
    for(const row of cases.filter(c=>c.module===module.value))add(picker,'option',row.title).value=row.id;
    select();
  }
  module.onchange=selectModule;picker.onchange=select;
  selectModule();
  return ()=>{runner.cancel();root.remove();};
}
