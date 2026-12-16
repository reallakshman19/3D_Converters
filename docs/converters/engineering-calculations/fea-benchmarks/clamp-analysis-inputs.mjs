import {action,choice,el} from './ring-input-view.mjs';
import {filePicker} from './ring-file-controls.mjs';
import {bundledOd,importedOd,readDesign} from './ring-sources.mjs';
import {clampGroups,clampIssues,radialGap} from './clamp-case.mjs';
import {fmt} from './dimension-canvas.mjs';

function numeric(host,f,c,set,link){
  const row=el(host,'div');row.className='ring-number';
  const label=el(row,'label',f.label+' ('+f.unit+')');
  const i=el(label,'input');i.type='number';i.step=f.rule==='integer'?'1':'any';
  i.value=c.input[f.key]??'';
  i.onfocus=()=>link(f.key);
  i.oninput=()=>set(f.key,i.value===''||!Number.isFinite(i.valueAsNumber)?null:i.valueAsNumber);
  const meta=el(row,'small');
  if(f.rule==='nonnegative'||['closeLeft','closeRight','fLeft','fRight'].includes(f.key)){
    action(row,'Set zero',()=>{i.value='0';set(f.key,0);});
  }
  return {i,row,meta};
}
export function renderClampInputs(host,c,set,link){
  const open=new Map([...host.querySelectorAll('details')].map(d=>[d.dataset.group,d.open]));
  host.replaceChildren();
  const entries={};let gap;
  for(const [title,fields] of clampGroups(c)){
    const group=el(host,title==='Geometry'?'section':'details');
    if(title==='Geometry')el(group,'h4',title);
    else {group.dataset.group=title;group.open=open.get(title)??title==='Installation';el(group,'summary',title);}
    const grid=el(group,'div');grid.className='ring-geometry-grid';
    for(const f of fields){
      if(f.options){
        const row=el(grid,'div');row.className='ring-number';
        const i=choice(row,f.label,[['','Choose…'],...f.options],c.input[f.key]??'',v=>set(f.key,v,true));
        entries[f.key]={i,row,meta:el(row,'small')};
      }else entries[f.key]=numeric(grid,f,c,set,link);
    }
    if(title==='Geometry'){gap=el(group,'p');gap.className='ring-derived';}
  }
  return {entries,gap};
}
export function refreshClampInputs(ui,c,selected,submitted=false){
  const bad=clampIssues(c);
  for(const [k,{i,row,meta}] of Object.entries(ui.entries)){
    const source=c.sources[k],linked=k===selected||(selected==='radial'&&['ri','pipeRo'].includes(k));
    row.classList.toggle('is-linked',linked);
    i.setAttribute('aria-invalid',String(!!bad[k]&&(submitted||i.value!=='')));
    meta.textContent='Required · '+(source?(c.input[k]===source.value?source.kind+': ':'Override of ')+source.label:i.value!==''?'Entered':'Not entered')+
      (bad[k]&&(submitted||i.value!=='')?' · '+bad[k]:'');
  }
  const gap=radialGap(c);
  ui.gap.hidden=c.module==='split'&&c.input.pipeMode!=='explicit-pipe';
  ui.gap.textContent=gap==null?'Radial gap: not derived until both radii are entered.':
    'Radial gap (derived): '+fmt(gap)+' mm'+(gap<0?' · initial interference':'')+'. Free split clearance is separate.';
}
export function addClampSources(host,module,{applyCatalog,applyDesign,copy,fixtures}){
  const details=el(host,'details');el(details,'summary','Optional sources & example cases');
  catalogControls(details,applyCatalog);
  const band=el(details,'div');let design=null,bandId='';
  const apply=action(details,'Apply selected clamp band',()=>applyDesign(design,Number(bandId)));apply.disabled=true;
  filePicker(details,'Open CL-A1 design for '+module,raw=>{
    design=readDesign(raw);bandId='';apply.disabled=true;band.replaceChildren();
    choice(band,'Design band',[['','Choose…'],...design.bands.map((_,i)=>[String(i),'Band '+(i+1)])],'',v=>{bandId=v;apply.disabled=v==='';});
  });
  let fixture='';
  choice(details,'Example case inputs',[['','Choose…'],...fixtures.map(f=>[f.id,f.title])],'',v=>{fixture=v;copyBtn.disabled=!v;});
  const copyBtn=action(details,'Copy as editable inputs',()=>copy(fixtures.find(f=>f.id===fixture)));copyBtn.disabled=true;
  el(details,'p','Copied examples contain inputs only, not benchmark verdicts.');
}
function catalogControls(host,applyCatalog){
  let rows=bundledOd(),id='';
  const select=el(host,'div');
  const apply=action(host,'Apply catalog pipe OD',()=>applyCatalog(rows[Number(id)]));apply.disabled=true;
  function mount(){
    select.replaceChildren();id='';apply.disabled=true;
    choice(select,'Pipe OD catalog',[['','Choose…'],...rows.map((r,i)=>[String(i),r.record+' · '+r.value+' mm'])],'',v=>{id=v;apply.disabled=v==='';});
  }
  mount();
  filePicker(host,'Open pipe OD source library',raw=>{rows=[...bundledOd(),...importedOd(raw)];mount();});
}
