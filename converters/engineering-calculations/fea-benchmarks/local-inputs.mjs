import {action,choice,el} from './ring-input-view.mjs';
import {filePicker} from './ring-file-controls.mjs';
import {readDesign} from './ring-sources.mjs';
import {localExamples,localGroups,localIssues} from './local-case.mjs';

function numeric(host,[key,name,unit],edit,link){
  const row=el(host,'div');row.className='ring-number';
  const i=el(el(row,'label',name+' ('+unit+')'),'input');
  i.type='number';i.step=unit==='count'?'1':'any';
  i.onfocus=()=>link(key);
  i.oninput=()=>edit(key,i.value===''||!Number.isFinite(i.valueAsNumber)?null:i.valueAsNumber);
  return {row,i,meta:el(row,'small')};
}
export function makeLocalInputs(host,edit,link,selectRegion){
  const rows={};
  const region=choice(host,'Local region',[['','Choose ear or web'],['ear','Clamp ear'],['web','Shoe web']],'',selectRegion);
  for(const [title,fields] of localGroups){
    const panel=el(host,'section');el(panel,'h4',title);
    const grid=el(panel,'div');grid.className='ring-geometry-grid';
    if(title==='Material & plane model'){
      const row=el(grid,'div');row.className='ring-number';
      const i=choice(row,'Plane model',[['','Choose…'],['stress','Plane stress'],['strain','Plane strain']],'',v=>edit('mode',v));
      rows.mode={row,i,meta:el(row,'small')};
    }
    for(const f of fields)rows[f[0]]=numeric(grid,f,edit,link);
    if(title==='Signed tip loads')el(panel,'p','Enter zero for an action not applied. Positive: Fx right, Fy up, Mz counterclockwise.');
  }
  const name=el(el(host,'label','Case name (optional)'),'input');
  name.maxLength=100;name.oninput=()=>edit('name',name.value);
  return {region,rows,name};
}
export function showLocalInputs(ui,c,selected,submitted){
  const issues=localIssues(c);
  ui.region.setAttribute('aria-invalid',String(submitted&&!!issues.region));
  for(const [key,{i,row,meta}] of Object.entries(ui.rows)){
    const bad=!!issues[key]&&(submitted||i.value!=='');
    const s=c.sources[key];
    row.classList.toggle('is-linked',key===selected);
    i.setAttribute('aria-invalid',String(bad));
    const origin=s?(c.input[key]===s.value?s.kind+': ':'Override of '+s.kind+': ')+s.label:i.value?'Entered':'Not entered';
    meta.textContent='Required · '+origin+(bad?' · '+issues[key]:'');
  }
}
export function useLocalCase(ui,c){
  ui.region.value=c.input.region;
  for(const [k,{i}] of Object.entries(ui.rows))i.value=c.input[k]??'';
  ui.name.value=c.name??'';
}
function choices(arr,format){
  return [['','Choose…'],...arr.map((v,i)=>[String(i),format(v,i)])];
}
export function localSourceControls(host,getRegion,applyDesign,applyExample){
  const details=el(host,'details');el(details,'summary','Optional sources & example cases');
  el(details,'p','A saved CL-A1 design can supply matching dimensions. Pipe OD or whole-assembly forces do not define a local strip.');
  const pickers=el(details,'div');let design=null;
  const apply=action(details,'Apply selected design geometry',()=>applyDesign(design,{
    band:Number(band.value),split:split?.value?Number(split.value):null,plate:plate?.value?Number(plate.value):null,
  }));apply.disabled=true;
  let band,split,plate;
  function refresh(){
    pickers.replaceChildren();apply.disabled=true;
    if(!design)return;
    const region=getRegion();
    if(!region){el(pickers,'p','Choose Clamp ear or Shoe web above before selecting the source.');return;}
    const validate=()=>{apply.disabled=!(band.value!==''&&(region==='ear'?split?.value:plate?.value));};
    band=choice(pickers,'Local design band',choices(design.bands,(_,i)=>'Band '+(i+1)),'',validate);
    split=region==='ear'?choice(pickers,'Local ear split',[['','Choose…'],['0','Split 1'],['1','Split 2']],'',validate):null;
    plate=region==='web'?choice(pickers,'Local shoe plate',choices(design.empiricalPlate?.plates??[],
      (p,i)=>(p.templateRole??'Plate '+(i+1))+' · '+(p.width??'—')+' × '+(p.depth??'—')+' mm'),'',
      validate):null;
  }
  filePicker(details,'Open CL-A1 design for local structure',raw=>{design=readDesign(raw);refresh();});
  const fixtures=localExamples();let example='';
  choice(details,'Local example case',[['','Choose…'],...fixtures.map(f=>[f.id,f.title])],'',v=>{example=v;copy.disabled=!v;});
  const copy=action(details,'Copy local example inputs',()=>applyExample(example));copy.disabled=true;
  el(details,'p','Examples copy editable inputs only. No result, capacity or verdict is copied.');
  return refresh;
}
