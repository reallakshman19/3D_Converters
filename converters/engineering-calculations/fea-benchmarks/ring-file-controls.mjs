import {choice,el,action} from './ring-input-view.mjs';
import {bundledOd,importedOd,readDesign,pullRingDesign} from './ring-sources.mjs';
export function filePicker(host,label,handler){
  const i=el(el(host,'label',label+' '),'input');i.type='file';i.accept='application/json,.json';i.setAttribute('aria-label',label);
  i.onchange=async()=>{const [file]=i.files;try{
    if(!file)return;
    if(file.size>10485760)throw Error('Choose a JSON file no larger than 10 MB.');
    await handler(JSON.parse(await file.text()));
  }catch(e){host.dispatchEvent(new CustomEvent('fea-file-error',{bubbles:true,detail:e.message}));}
  finally{i.value='';}};
  return i;
}
export function saveJson(doc,name,data){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const a=doc.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function sourceControls(root,onOd,onPull,notice){
  const host=el(root,'details');el(host,'summary','Optional sources: catalog OD or CL-A1 design');
  const catalog=el(host,'section');el(catalog,'h4','Outside diameter catalog');
  el(catalog,'p','Select an applicable record and explicitly apply OD. Catalog wall and material are not copied.');
  let rows=bundledOd(),options=el(catalog,'div'),which=null;
  const apply=action(catalog,'Apply catalog OD',()=>{if(which!==null)onOd(rows[which]);});apply.disabled=true;
  const choices=()=>{
    options.replaceChildren();which=null;apply.disabled=true;
    choice(options,'OD catalog record',[['','Choose a record'],...rows.map((x,i)=>[i,x.record+' · '+x.value+' mm · '+x.revision])],'',v=>{which=v===''?null:Number(v);apply.disabled=which===null;});
  };
  choices();
  filePicker(catalog,'Open CL-A1 OD source library',raw=>{rows=[...bundledOd(),...importedOd(raw)];choices();notice('OD records loaded. Nothing applied.');});
  const designHost=el(host,'section');el(designHost,'h4','Pull an explicit CL-A1 design band');
  let design=null,selected=null;
  const bands=el(designHost,'div'),summary=el(designHost,'p');
  const applyBand=action(designHost,'Apply selected design inputs',()=>{if(selected!==null)onPull(pullRingDesign(design,selected));});applyBand.disabled=true;
  filePicker(designHost,'Open saved CL-A1 design',raw=>{
    design=readDesign(raw);selected=null;applyBand.disabled=true;bands.replaceChildren();summary.textContent='Select a band to preview. Design loads and restraint assumptions are not inferred.';
    choice(bands,'CL-A1 design band',[['','Choose a band'],...design.bands.map((x,i)=>[i,'Band '+(i+1)])],'',v=>{
      selected=v===''?null:Number(v);applyBand.disabled=selected===null;
      summary.textContent=selected===null?'Select a band.':Object.entries(pullRingDesign(design,selected).fields).map(([k,value])=>k+' '+value).join(' · ')||'No matching inputs in this band.';
    });
  });
}
