import {action,el} from './ring-input-view.mjs';
import {fmt} from './dimension-canvas.mjs';
import {filePicker,saveJson} from './ring-file-controls.mjs';
import {workbookTargetContext,workbookTargets} from './workbook-targets.mjs';

export function mountWorkbookTargets(panel,current){
  const host=el(panel,'details');el(host,'summary','CL-A1 workbook targets');
  el(host,'p','Import the original CL-A1 workbook evidence JSON. Choose an exact sheet/row. Targets remain source context, not a comparison score.');
  const bar=el(host,'div');bar.className='fea-benchmarks-actions';
  const select=el(el(host,'label','Workbook reference row'),'select');select.setAttribute('aria-label','Workbook reference row');
  const info=el(host,'p');info.setAttribute('aria-live','polite');
  const result=el(host,'div');
  let rows=[];
  const get=()=>rows.find(row=>row.id===select.value);
  const picker=filePicker(bar,'Open CL-A1 workbook evidence',raw=>{
    const next=workbookTargets(raw);rows=next.rows;options();
    host.querySelector('[data-workbook-rejected]')?.remove();
    info.textContent=rows.length+' pressure target rows · '+next.excluded+' structural rows not applicable · '+next.rejected.length+' rejected.';
    if(next.rejected.length){
      const list=el(info.parentElement,'details');list.dataset.workbookRejected='';
      el(list,'summary','Why pressure rows were rejected');
      for(const row of next.rejected)el(list,'p',row.id+': '+row.reason);
    }
  });
  picker.closest('label').classList.add('ring-file-label');picker.tabIndex=-1;
  action(bar,'Import workbook evidence JSON',()=>picker.click());
  const exportBtn=action(bar,'Export workbook target context',()=>{
    const selected=get(),a=current();if(selected)saveJson(panel.ownerDocument,'cl-a1-workbook-target.json',
      {schema:'fea-workbench.cl-a1-target/1',selected,context:workbookTargetContext(selected,a),currentFEA:a});
  });
  function options(){
    select.replaceChildren();el(select,'option','Choose an original workbook row').value='';
    for(const row of rows)el(select,'option',row.source.sheet+' · '+row.id+' · OD '+row.od.value+' mm').value=row.id;
    select.disabled=!rows.length;draw();
  }
  function draw(){
    result.replaceChildren();const row=get();exportBtn.disabled=!row;if(!row)return;
    const a=current(),c=workbookTargetContext(row,a);
    el(result,'p',row.source.fileName+' · Rev '+row.source.revision+' · '+row.source.sheet);
    el(result,'p','Original OD '+fmt(row.od.value)+' mm · Band width '+fmt(row.width.value)+' mm.');
    for(const t of row.targets)el(result,'p',t.label+': '+fmt(t.value)+' MPa · cell '+t.cell+' · design target');
    if(a)el(result,'p','Current FEA nominal mean seating pressure: '+fmt(a.value)+' MPa.');
    el(result,'p',c.note);
    const hash=el(result,'p','Declared source SHA-256: '+row.source.sha256);hash.style.overflowWrap='anywhere';
  }
  select.onchange=draw;options();return draw;
}
