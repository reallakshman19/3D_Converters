import {action,choice,el} from './ring-input-view.mjs';
import {filePicker} from './ring-file-controls.mjs';
import {readDesign} from './ring-sources.mjs';
import {jointExamples,jointGroups} from './joint-case.mjs';
import {fmt} from './dimension-canvas.mjs';
import {structureFigure} from './structure-figure.mjs';

function numeric(host,[key,label,unit],c,edit,link){
  const row=el(host,'div');row.className='ring-number';row.dataset.jointField=key;
  const field=el(el(row,'label',label+(unit?' ('+unit+')':'')),'input');
  field.type='number';field.step=unit==='count'?'1':'any';field.value=c.input[key]??'';
  field.onfocus=()=>link(key);field.oninput=()=>edit(key,Number.isFinite(field.valueAsNumber)?field.valueAsNumber:null);
  const meta=el(row,'small');
  return {field,meta};
}
export function markJointInputs(fields,c,key,submitted){
  for(const [k,{field,meta}] of Object.entries(fields)){
    const s=c.sources[k],blank=field.value==='';
    field.closest('[data-joint-field]').classList.toggle('is-linked',key===k);
    field.setAttribute('aria-invalid',String(submitted&&blank));
    meta.textContent='Required · '+(s?(s.value===c.input[k]?'':'Override of ')+s.label:blank?'Not entered':'Entered');
  }
}
export function jointFields(host,c,edit,link){
  host.replaceChildren();const fields={};
  const x=c.input;
  choice(host,'Joint geometry',[['','Choose…'],['hole','Perforated ear plate'],['gusset','Tapered gusset']],x.model,v=>edit('model',v,true));
  if(!x.model){el(host,'p','Choose a geometry to enter its inputs.');return fields;}
  if(x.model==='hole'){
    choice(host,'Hole load model',[['','Choose…'],['circular','Prescribed bearing pressure'],['elastic-pin','Solve elastic pin contact · travel control']],x.bearingIntegration,v=>edit('bearingIntegration',v,true));
    el(host,'p',x.bearingIntegration==='elastic-pin'?
      'Prescribe pin-core travel; the solver finds frictionless contact. No prescribed pressure is added.':
      'Prescribed bearing distributes the pressure you enter; it does not solve pin contact.');
  }
  choice(host,'Joint plane model',[['','Choose…'],['stress','Plane stress'],['strain','Plane strain']],x.mode,v=>edit('mode',v));
  for(const [title,list] of jointGroups(c)){
    const section=el(host,'section');el(section,'h4',title);
    const grid=el(section,'div');grid.className='ring-geometry-grid';
    for(const f of list)fields[f[0]]=numeric(grid,f,c,edit,link);
    if(title==='Signed end actions')el(section,'p','Positive: Fx right, Fy up, Mz counterclockwise. Enter zero for an action not applied.');
  }
  return fields;
}
function picklist(host,label,rows,change){
  return choice(host,label,[['','Choose…'],...rows.map((v,i)=>[String(i),v])],'',change);
}
export function jointSources(host,getModel,onDesign,onExample){
  const details=el(host,'details');el(details,'summary','Optional sources & example cases');
  let design=null,band=null,region=null;const picks=el(details,'div');
  const apply=action(details,'Apply selected joint geometry',()=>{
    const j=Number(region.value);
    onDesign(design,{band:Number(band.value),split:getModel()==='hole'?j:null,plate:getModel()==='gusset'?j:null});
  });apply.disabled=true;
  function refresh(){
    picks.replaceChildren();apply.disabled=true;
    if(!design||!getModel())return;
    const enable=()=>{apply.disabled=!(band.value!==''&&region.value!=='');};
    band=picklist(picks,'Joint design band',design.bands.map((_,i)=>'Band '+(i+1)),enable);
    region=getModel()==='hole'?picklist(picks,'Joint ear split',['Split 1','Split 2'],enable):
      picklist(picks,'Joint shoe plate',(design.empiricalPlate?.plates??[]).map((p,i)=>p.templateRole??'Plate '+(i+1)),enable);
  }
  filePicker(details,'Open CL-A1 design for joint geometry',raw=>{design=readDesign(raw);refresh();});
  let id='';
  choice(details,'Joint example case',[['','Choose…'],...jointExamples().map(f=>[f.id,f.title])],'',v=>{id=v;copy.disabled=!v;});
  const copy=action(details,'Copy joint example inputs',()=>onExample(id));copy.disabled=true;
  el(details,'p','Saved geometry can prefill supported fields. Loads, pin inputs and unmapped dimensions remain independent.');
  return refresh;
}
function table(host,run){
  const t=el(host,'table'),head=el(el(t,'thead'),'tr');
  const names=['Quantity','Calculated','Hand equilibrium'];
  names.forEach(n=>{el(head,'th',n).scope='col';});
  const body=el(t,'tbody');
  for(const [key,name,unit] of [['rx','Root X','N'],['ry','Root Y','N'],['mz','Root moment','N·mm'],
    ['bearingX','Hole force X','N'],['bearingY','Hole force Y','N'],['uy','Mean tip movement Y','mm'],['peak','Peak Gauss-point stress','MPa']]){
    if(key.startsWith('bearing')&&run.input.model!=='hole')continue;
    const n=v=>Number.isFinite(v)?fmt(v)+' '+unit:'—';
    const row=el(body,'tr');
    [name,n(run.data.values[key]),n(run.reference?.[key])].forEach((v,i)=>{
      const td=el(row,'td'),label=el(td,'span',names[i]);label.className='fea-mobile-value-label';label.setAttribute('aria-hidden','true');
      el(td,'span',v);
    });
  }
}
function pinStatus(host,p){
  const active=p.active>0?'Active contact points: '+p.active+'.':'No active contact points.';
  el(host,'p',(p.converged?'Resolved frictionless pin contact. ':'Unresolved pin contact. ')+active);
  el(host,'p','Minimum gap: '+fmt(p.gapMin)+' mm. Gap × force residual: '+fmt(p.complementarity)+' N·mm.');
}
export function jointOutput(host,run,stale){
  host.replaceChildren();
  if(!run){el(host,'p','No result yet.');return;}
  if(stale)el(host,'p','Out of date: previous run.').className='ring-stale';
  const pin=run.data.diagnostics.pinContact;
  if(pin)pinStatus(host,pin);
  if(run.data.warning){el(host,'p','No accepted stress or displacement field. Resolve the contact solve before using results.').className='ring-stale';return;}
  table(host,run);
  if(run.input.model==='hole'&&!pin)el(host,'p','Independent circular bearing force: π/2 × peak pressure × hole radius × thickness, resolved by the entered angle. Root moment includes the eccentric hole force.');
  if(pin)el(host,'p','Hole force is the solved pin-to-plate reaction, not imposed pressure. Fields below show the plate.');
  host.append(structureFigure(host.ownerDocument,run.input,run.data));
  el(host,'p','This is planar elasticity, not a clamp assembly, weld, or bolt capacity rating.');
}
