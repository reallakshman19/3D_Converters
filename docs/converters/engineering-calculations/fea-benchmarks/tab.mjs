import {builtInCases,CATALOG_VERSION} from './catalog.mjs';
import {compareRows} from './comparison.mjs';
import {diagram} from './model-diagram.mjs';
import {createRunner} from './runner.mjs';
const fields={ri:'Inner radius (mm)',ro:'Outer radius (mm)',B:'Axial width (mm)',E:'Elastic modulus (MPa)',nu:'Poisson ratio',pi:'Internal pressure (MPa)',po:'External pressure (MPa)',P:'Load above baseline (N)',patch_deg:'Platen half-patch (degrees)',pressure:'Internal pressure (MPa)',nr:'Radial elements',nt:'Circumferential elements',mode:'Material mode'};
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
  const picker=add(add(root,'label','Benchmark case '),'select');
  const meta=add(root,'p'), scope=add(root,'p'), status=add(root,'p');
  status.setAttribute('role','status');
  const view=add(root,'div');view.className='fea-benchmarks-columns';
  const model=add(view,'section');add(model,'h3','Model and load directions');
  const geometry=add(model,'div');
  const compare=add(view,'section');add(compare,'h3','Reference vs calculated');
  const table=add(compare,'table');
  const details=add(root,'details');add(details,'summary','Case inputs and settings');
  const inputs=add(details,'div');inputs.className='fea-benchmarks-inputs';
  const actions=add(root,'div');actions.className='fea-benchmarks-actions';
  return {root,picker,meta,scope,status,geometry,table,inputs,actions};
}
function renderInputs(host,fixture,input,onEdit){
  host.replaceChildren();
  for(const [key,value] of Object.entries(input)){
    const label=add(host,'label',fields[key]??key);
    const mode=key==='mode';
    const control=add(label,mode?'select':'input');
    if(mode){for(const m of modes[fixture.input.mode]??['plane-stress','plane-strain'])add(control,'option',m).value=m;}
    else{control.type='number';control.step='any';}
    control.value=value;
    const publication=fixture.solver==='pu-platen' && ['ri','ro','B','P'].includes(key);
    add(label,'small',publication?'Published geometry or load basis':'Declared benchmark input');
    control.oninput=()=>onEdit(key,mode?control.value:control.value===''?null:control.valueAsNumber);
  }
}
function renderTable(table,caseData,values,modified){
  table.replaceChildren();
  const head=add(add(table,'thead'),'tr');
  const labels=['Quantity (mm)','Reference','Calculated','Signed error','±10% target'];
  for(const label of labels)add(head,'th',label).scope='col';
  const body=add(table,'tbody');
  for(const r of compareRows(caseData,values)){
    const tr=add(body,'tr');
    const score=modified?'What-if':r.withinTarget===null?'—':r.withinTarget?'Within (conditional)':'Outside (conditional)';
    const error=r.percent===null?(r.delta===null?'—':fmt(r.delta)+' mm'):fmt(r.percent)+'%';
    [r.title,fmt(r.value),fmt(r.calculated),error,score].forEach((value,i)=>{
      const cell=add(tr,'td');
      cell.dataset.label=labels[i];
      if(i>0){const label=add(cell,'span',labels[i]);label.className='fea-mobile-value-label';label.setAttribute('aria-hidden','true');}
      add(cell,'span',value);
    });
  }
}
function download(doc,fixture,input,result,modified){
  const rows=compareRows(fixture,result.values).map(r=>modified?{...r,withinTarget:null}:r);
  const content={schema:'fea-benchmark-receipt/1',catalog:CATALOG_VERSION,case:fixture,appliedInputs:input,modified,rows,diagnostics:result.diagnostics};
  const url=URL.createObjectURL(new Blob([JSON.stringify(content,null,2)],{type:'application/json'}));
  const a=doc.createElement('a');a.href=url;a.download=fixture.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),0);
}
export function renderFEABenchmarksTab(container){
  const parts=mountLayout(container), cases=builtInCases();
  const {root,picker,meta,scope,status,geometry,table,inputs,actions}=parts;
  const doc=root.ownerDocument;
  let fixture,input,modified,result;
  for(const row of cases)add(picker,'option',row.title).value=row.id;
  const runner=createRunner(resultData=>{
    run.disabled=false;cancel.disabled=true;
    if(resultData.error){status.textContent=resultData.error;return;}
    result=resultData;
    renderTable(table,fixture,result.values,modified);
    status.textContent=modified?'What-if calculated; no benchmark verdict.':fixture.evidence==='Analytical verification'?'Calculated. Compare against the independent Lamé result.':'Calculated. The physical comparison remains conditional.';
    save.disabled=false;
  });
  function clear(note){
    runner.cancel();result=null;status.textContent=note;
    run.disabled=false;run.textContent=modified?'Run what-if':'Run benchmark';cancel.disabled=true;save.disabled=true;
    renderTable(table,fixture,null,modified);
  }
  function select(){
    fixture=cases.find(row=>row.id===picker.value)??cases[0];input={...fixture.input};modified=false;
    meta.replaceChildren(doc.createTextNode(fixture.evidence+' · '+fixture.id+' · Catalog '+CATALOG_VERSION+' · '));
    const source=add(meta,'a',fixture.solver==='cl-pressure'?'CL-A1 workspace':'Published reference');
    source.href=new URL(fixture.source,import.meta.url).href;source.target='_blank';source.rel='noopener';
    scope.textContent=fixture.scope;
    renderInputs(inputs,fixture,input,(key,value)=>{
      input[key]=value;modified=Object.keys(input).some(k=>input[k]!==fixture.input[k]);
      geometry.replaceChildren(diagram(doc,fixture.solver,input));
      clear(modified?'What-if inputs; run again to calculate.':'Original inputs restored; run to calculate.');
    });
    geometry.replaceChildren(diagram(doc,fixture.solver,input));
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
  picker.onchange=select;
  select();
  return ()=>{runner.cancel();root.remove();};
}
