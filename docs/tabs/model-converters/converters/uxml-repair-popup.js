import {proposeRepairs} from '../../../converters/xml-to-uxml/repair-candidates.js';
import {previewRepairs,applyRepairs} from '../../../converters/xml-to-uxml/repair-transaction.js';
import {repairStyle} from './uxml-repair-style.js';

const el=(tag,text,cls)=>{
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  return node;
};
function button(text,action,cls){
  const b=el('button',text,cls);b.type='button';b.addEventListener('click',action);return b;
}
const mm=n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:3});
const point=p=>'('+p.map(mm).join(', ')+')';
function stats(before){
  const row=el('div',null,'repair-summary');
  for(const [label,value] of [['Connected networks',before.networkCount],['Free ends',before.freeEnds],['Orphan components',before.orphanComponents.length],['Route nodes',before.routeNodes]]){
    const stat=el('div',null,'repair-stat');stat.append(el('strong',String(value)),el('span',label,'repair-muted'));row.append(stat);
  }
  return row;
}
function makeTable(candidates,checked,toggle){
  const wrap=el('div',null,'repair-table-wrap'),table=el('table'),head=el('thead'),h=el('tr');
  for(const label of ['Select','Connection / source line','Gap (mm)','Eligibility'])h.append(el('th',label));
  head.append(h);table.append(head);const body=el('tbody');
  for(const c of candidates){
    const row=el('tr'),select=el('td'),check=el('input');
    check.type='checkbox';check.disabled=!c.eligible;check.checked=checked.has(c.id);
    check.setAttribute('aria-label','Select nodes '+c.keepNode+' and '+c.moveNode);
    check.addEventListener('change',()=>toggle(c.id,check.checked));select.append(check);
    const conn=el('td');conn.append(el('strong', 'N:'+c.moveNode+' → N:'+c.keepNode),
      el('div',c.moveLine===c.keepLine?c.keepLine:c.moveLine+' → '+c.keepLine,'repair-muted'),
      el('div','Network '+(c.moveGroup+1)+' → '+(c.keepGroup+1),'repair-muted'));
    row.append(select,conn,el('td',mm(c.distanceMm)),el('td',c.reason,c.eligible?'repair-eligible':'repair-muted'));
    body.append(row);
  }
  if(!candidates.length){const r=el('tr'),td=el('td','No nearby free ends in different networks within this tolerance.');td.colSpan=4;r.append(td);body.append(r);}
  table.append(body);wrap.append(table);return wrap;
}
function showPreview(container,p){
  container.replaceChildren(el('h3','Preview selected repairs'));
  const b=p.before,a=p.after;
  container.append(el('p',b.networkCount+' → '+a.networkCount+' connected networks  ·  '+b.freeEnds+' → '+a.freeEnds+' free ends'));
  const list=el('ul');
  for(const c of p.chosen)list.append(el('li','N:'+c.moveNode+' → N:'+c.keepNode+' · move '+mm(c.distanceMm)+' mm: '+point(c.movePoint)+' → '+point(c.keepPoint)+' · pipe length '+mm(c.oldLengthMm)+' → '+mm(c.newLengthMm)+' mm'));
  container.append(list,el('p','Original source stays unchanged. Repaired UXML is geometry-review only; confirm connections before stress analysis.','repair-muted'));
}
function chooseNonConflicting(candidates){
  const groups=new Set(),ids=new Set();
  for(const c of candidates)if(c.eligible&&!groups.has(c.keepGroup)&&!groups.has(c.moveGroup)){
    ids.add(c.id);groups.add(c.keepGroup);groups.add(c.moveGroup);
  }
  return ids;
}

/** UI-only interaction; neither scan nor preview changes the supplied exchange. */
export function openUxmlRepairPopup(doc,{sourceName='UXML'}={}){
  return new Promise((resolve,reject)=>{
    const dialog=el('dialog',null,'uxml-repair'),style=el('style',repairStyle);
    const head=el('header'),heading=el('div',null,'repair-flex');
    const title=el('h2','UXML Repair');title.id='uxml-repair-title';dialog.setAttribute('aria-labelledby',title.id);
    heading.append(title,el('p',sourceName,'repair-muted'));head.append(heading);
    const body=el('div',null,'repair-body'),foot=el('footer'),summary=el('div'),table=el('div'),counts=el('p',null,'repair-muted');
    const tools=el('div',null,'repair-tools'),label=el('label','Connection tolerance (mm)'),tol=el('input');
    tol.type='number';tol.min='0';tol.max='500';tol.step='any';tol.value='5';tol.id='uxml-repair-tolerance';label.htmlFor=tol.id;
    const notice=el('div','Check the intended pipe boundaries. Only unique, facing, compatible free pipe ends qualify. Fittings, supports, ambiguous matches and unresolved source gaps are not automatically reconstructed.','repair-note');
    const status=el('p','','repair-error');status.setAttribute('role','status');
    const previewBox=el('div',null,'repair-preview');previewBox.hidden=true;
    const details=el('details'),dt=el('summary','Source diagnostics and orphan components');details.append(dt);
    const errors=doc.diagnostics.filter(d=>d.severity==='error');
    const detailText=el('p',errors.length?errors.length+' original conversion errors remain unresolved. See the XML-to-UXML audit for details.':'No original conversion blockers.','repair-muted');
    const orphanText=el('p','','repair-muted');details.append(detailText,orphanText);
    let chosen=new Set(),plan=null,preview=null,settled=false;
    function finish(value){if(settled)return;settled=true;dialog.close();dialog.remove();resolve({...value,scan:plan?{toleranceMm:plan.toleranceMm,candidates:plan.candidates}:null});}
    function invalidate(){preview=null;previewBox.hidden=true;apply.disabled=true;status.textContent='';}
    function refresh(){
      table.replaceChildren(makeTable(plan?.candidates??[],chosen,(id,on)=>{on?chosen.add(id):chosen.delete(id);invalidate();updateButtons();}));
      updateButtons();
    }
    function updateButtons(){
      const n=plan?.candidates.filter(c=>c.eligible).length??0;
      counts.textContent=n+' eligible · '+((plan?.candidates.length??0)-n)+' ineligible · '+chosen.size+' selected';
      select.disabled=!n;clear.disabled=!chosen.size;previewButton.disabled=!chosen.size;
    }
    function scan(){
      invalidate();chosen=new Set();plan=null;
      try{
        plan=proposeRepairs(doc,tol.value);summary.replaceChildren(stats(plan.before));
        orphanText.textContent=plan.before.orphanComponents.length?'Orphan components: '+plan.before.orphanComponents.join(', '):'No orphan components in the projected route.';
      }catch(e){status.textContent=e.message;}
      refresh();
    }
    function doPreview(){
      invalidate();
      try{preview=previewRepairs(doc,plan.toleranceMm,[...chosen]);showPreview(previewBox,preview);previewBox.hidden=false;apply.disabled=false;previewBox.scrollIntoView({block:'nearest'});}
      catch(e){status.textContent=e.message;}
    }
    const scanButton=button('Connect nearby ends · scan',scan);
    const select=button('Select eligible',()=>{chosen=chooseNonConflicting(plan.candidates);invalidate();refresh();});
    const clear=button('Clear selection',()=>{chosen.clear();invalidate();refresh();});
    const previewButton=button('Preview selected repairs',doPreview);
    const apply=button('Apply repairs → UXML',()=>{
      if(!preview)return;
      try{const result=applyRepairs(doc,plan.toleranceMm,[...chosen]);finish({action:'apply',result});}
      catch(e){invalidate();status.textContent=e.message;}
    },'repair-primary');
    const original=button('Export original UXML',()=>finish({action:'original'}));
    const cancel=button('Cancel',()=>finish({action:'cancel'}));
    const close=button('Close',()=>finish({action:'cancel'}));head.append(close);
    tol.addEventListener('input',()=>{invalidate();plan=null;chosen.clear();refresh();status.textContent='Scan again after changing tolerance.';});
    dialog.addEventListener('cancel',e=>{e.preventDefault();finish({action:'cancel'});});
    dialog.addEventListener('close',()=>finish({action:'cancel'}));
    tools.append(label,tol,scanButton,select,clear);
    body.append(summary,notice,tools,counts,table,details,status,previewBox);
    foot.append(cancel,original,previewButton,apply);
    dialog.append(style,head,body,foot);document.body.append(dialog);
    try{dialog.showModal();scan();}catch(e){dialog.remove();reject(e);}
  });
}
