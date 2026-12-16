import {mountWorkbookTargets} from './workbook-target-view.mjs';
import {action,el} from './ring-input-view.mjs';
import {filePicker,saveJson} from './ring-file-controls.mjs';
import {fmt} from './dimension-canvas.mjs';
import {assessReference,evidenceLabel,readReference,referenceTemplate} from './empirical-comparison.mjs';

function manualReference(panel,current,apply){
  const form=el(panel,'details');el(form,'summary','Enter a reference from a source');
  el(form,'p','Check the quantity and conditions below against the cited source. If any differ, import the actual source basis instead of treating it as a match.');
  const grid=el(form,'div');grid.className='ring-geometry-grid';
  const field=(title,type)=>{
    const i=el(el(grid,'label',title),'input');i.type=type;
    if(type==='number')i.step='any';else i.maxLength=500;
    return i;
  };
  const select=(title,options)=>{
    const s=el(el(grid,'label',title),'select');s.setAttribute('aria-label',title);el(s,'option','Select…').value='';
    options.forEach(([key,title])=>{el(s,'option',title).value=key;});return s;
  };
  const source=field('Reference source or document','text'),locator=field('Page, cell or test ID','text');
  const value=field('Reference value (in displayed units)','number');
  const uncertainty=field('Absolute uncertainty (optional)','number');
  const tol=field('Absolute tolerance near zero (optional)','number');
  const type=select('Evidence type',['empirical','analytical','publishedFEA','measured','conditional','replay'].map(k=>[k,evidenceLabel(k)]));
  const role=select('What the reference gives',[['response','Predicted or observed response'],['target','Design target'],['imposed','Prescribed input']]);
  const conditions=el(form,'details');el(conditions,'summary','Show exact conditions and response definition');
  const basis=el(conditions,'pre');basis.style.whiteSpace='pre-wrap';basis.style.overflowWrap='anywhere';
  const label=el(form,'label','I checked the source: this definition, units and conditions match. ');
  const confirmed=el(label,'input');confirmed.type='checkbox';
  const number=i=>i.value===''?null:i.valueAsNumber;
  const save=action(form,'Use entered reference',()=>{
    const a=current();if(!a)return;
    apply({...referenceTemplate(a),source:source.value,locator:locator.value,
      evidenceClass:type.value,role:role.value,value:number(value),
      uncertaintyAbs:number(uncertainty),absoluteTolerance:number(tol),confirmedBasis:confirmed.checked});
  });
  return a=>{
    save.disabled=!a;confirmed.checked=false;
    basis.textContent=a?a.quantity.definition+' · '+a.quantity.unit+'\n'+JSON.stringify(a.basis,null,2):
      'Run this analysis before entering a comparable reference.';
  };
}

export function mountEmpiricalComparison(host,{workbook=false}={}){
  const panel=el(host,'section');panel.className='ring-canvas';panel.dataset.empiricalComparison='';
  el(panel,'h4','Compare with an empirical or measured reference');
  el(panel,'p','Optional. Compare only the same response under the same conditions. An empirical calculation is not a physical test.');
  const bar=el(panel,'div');bar.className='fea-benchmarks-actions';
  let actual=null,reference=null,unavailable=null;
  const notice=el(panel,'p');notice.setAttribute('aria-live','polite');
  const body=el(panel,'div');
  const picker=filePicker(bar,'Open reference record',raw=>{reference=readReference(raw);notice.textContent='Reference loaded.';draw();});
  picker.closest('label').classList.add('ring-file-label');picker.tabIndex=-1;
  action(bar,'Import reference JSON',()=>picker.click());
  const sample=action(bar,'Download reference template',()=>{
    if(actual)saveJson(host.ownerDocument,'reference-template.json',referenceTemplate(actual));
  });
  action(bar,'Clear reference',()=>{reference=null;notice.textContent='Reference cleared.';draw();});
  const exp=action(bar,'Export comparison',()=>{
    if(actual&&reference)saveJson(host.ownerDocument,'reference-comparison.json',{
      schema:'fea-workbench.reference-comparison/1',actual,reference,comparison:assessReference(actual,reference)});
  });
  const refreshManual=manualReference(panel,()=>actual,raw=>{
    try{reference=readReference(raw);notice.textContent='Reference entered.';draw();}
    catch(error){notice.textContent=error.message;}
  });
  function draw(){
    sample.disabled=!actual;exp.disabled=!actual||!reference;
    body.replaceChildren();
    if(actual){
      el(body,'p',actual.quantity.label+': '+fmt(actual.value)+' '+actual.quantity.unit+'.');
      el(body,'p',actual.quantity.definition);
      if(actual.kind==='pressure')el(body,'p','Normal force '+fmt(actual.details.normalN)+' N ÷ nominal area '+fmt(actual.details.areaMm2)+' mm².');
      else el(body,'p','Last sampled sticking point '+fmt(actual.details.nonSlidingRad)+' rad; first sampled sliding point '+fmt(actual.details.slidingRad)+' rad.');
    }
    if(reference)el(body,'p',evidenceLabel(reference.evidenceClass)+' · '+reference.source+' · '+reference.locator+' · '+fmt(reference.value)+' '+reference.unit);
    const result=assessReference(actual,reference);
    if(result.status!=='compared'){el(body,'p',!actual&&unavailable?unavailable:result.reason);return;}
    const title=['Quantity','Reference','Calculated','Signed error','Comparison band'];
    const values=[actual.quantity.label,fmt(reference.value)+' '+reference.unit,fmt(actual.value)+' '+reference.unit,
      fmt(result.delta)+' '+reference.unit+(result.percent===null?'':' ('+fmt(result.percent)+'%)'),
      result.within===null?'No absolute tolerance declared':(result.within?'Within ':'Outside ')+result.band];
    const table=el(body,'table'),head=el(el(table,'thead'),'tr'),row=el(el(table,'tbody'),'tr');
    title.forEach((label,i)=>{el(head,'th',label).scope='col';
      const cell=el(row,'td'),small=el(cell,'span',label);small.className='fea-mobile-value-label';small.setAttribute('aria-hidden','true');el(cell,'span',values[i]);});
    if(reference.uncertaintyAbs!==null)el(body,'p','Reported uncertainty: ±'+fmt(reference.uncertaintyAbs)+' '+reference.unit+' (separate from the comparison band).');
    el(body,'p','Agreement on this quantity does not establish installed-clamp capacity or overall accuracy.');
  }
  const redrawWorkbook=workbook?mountWorkbookTargets(panel,()=>actual):null;
  refreshManual(null);draw();return (next,reason=null)=>{
    actual=next;unavailable=reason;refreshManual(next);draw();redrawWorkbook?.();
  };
}
