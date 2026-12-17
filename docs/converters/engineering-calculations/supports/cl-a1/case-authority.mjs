import {MAX_EVIDENCE_BYTES,prepareStandaloneEvidence,prepareRememberedEvidence} from './standalone-evidence.mjs';
import {readR50Default,writeR50Default,forgetR50Default} from './r50-default-pack.mjs';
// Shared case identity, not a shared physical solver. Evidence remains private in the browser.
const families=['workbook','fea'];
export function createCaseAuthority(){
 const records=new Map(),ports=new Map(),states=new Map(),listeners=new Set(),imports=new Map(),versions=new Map();let selected=null;
 const key=(family,id)=>JSON.stringify([family,id]);
 const emit=()=>{for(const fn of listeners)fn(snapshot())};
 const snapshot=()=>({selected,entries:[...records.values()].map(x=>({...x})),state:selected?states.get(selected)??'Selected — not loaded':'Independent design / no benchmark selected',imports:Object.fromEntries(imports)});
 function replace(family,entries,port){
  if(!families.includes(family)||!Array.isArray(entries)||entries.some(x=>typeof x.id!=='string'||!x.id||typeof x.label!=='string')||new Set(entries.map(x=>x.id)).size!==entries.length)throw Error('Invalid benchmark catalogue identity');
  for(const [k,v] of records)if(v.family===family){records.delete(k);states.delete(k)}
  for(const x of entries){const k=key(family,x.id);records.set(k,{...x,family,key:k})}
  versions.set(family,(versions.get(family)??0)+1);ports.set(family,port);if(selected&&!records.has(selected))selected=null;emit();
 }
 function select(family,id,{preview=false}={}){
  const k=key(family,id);if(!records.has(k))return false;
  selected=k;if(preview)ports.get(family)?.preview?.(id);emit();return true;
 }
 function activate(k=selected){
  const x=records.get(k);if(!x)throw Error('Select an available benchmark case');
  selected=k;states.set(k,'Selected — loading exact case');emit();
  try{ports.get(x.family).load(x.id)}catch(e){states.set(k,'Load failed: '+e.message);emit();throw e}
 }
 function token(family,id){return records.has(key(family,id))?versions.get(family):null}
 function mark(family,id,status,version=token(family,id)){const k=key(family,id);if(records.has(k)&&version===token(family,id)){states.set(k,status);emit();return true}return false}
 function clear(family,id,version=token(family,id)){const k=key(family,id);if(version===token(family,id)){states.delete(k);emit()}}
 function clearSelection(){selected=null;emit()}
 function imported(family,status){imports.set(family,status);emit()}
 function related(k=selected){const x=records.get(k);if(!x)return [];const id=x.family==='workbook'?x.id:x.workbookId;return id?[...records.values()].filter(y=>y.key!==k&&(y.family==='workbook'?y.id===id:y.workbookId===id)).map(y=>({...y})):[]}
 return {replace,select,activate,token,mark,clear,clearSelection,imported,related,snapshot,subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)}};
}
const docs=new WeakMap();
export function caseAuthority(doc){if(!docs.has(doc))docs.set(doc,{authority:createCaseAuthority(),importers:new Map()});return docs.get(doc).authority}
export function registerEvidenceImporter(doc,family,accept,load,validate){caseAuthority(doc);docs.get(doc).importers.set(family,{accept,load,validate})}
export function mountCaseAuthority(doc,{currentDesign=()=>null,onR50Loaded=()=>{},onR50Forgotten=()=>{}}={}){
 const a=caseAuthority(doc),nav=doc.querySelector('.workspace-tabs');if(!nav)return;
 const add=(parent,tag,t)=>{const e=doc.createElement(tag);if(t!==undefined)e.textContent=t;parent.append(e);return e};
 const root=doc.createElement('section');root.id='common-case-authority';root.className='catalogue-card';const slot=doc.getElementById('reference-case-authority');if(slot)slot.append(root);else nav.before(root);
 add(root,'h3','Reference library · replay without replacing your design');
 const row=add(root,'div');row.className='bar';
 const lab=add(row,'label','Active benchmark selection');const sel=add(lab,'select');sel.setAttribute('aria-label','Active engineering benchmark');
 const btn=add(row,'button','Replay selected reference');btn.type='button';
 const rel=add(row,'button','Show related cases');rel.type='button';
 const independent=add(row,'button','Clear benchmark selection');independent.type='button';independent.onclick=()=>a.clearSelection();
 const status=add(root,'p');status.setAttribute('role','status');
 const related=add(root,'div');related.className='bar';related.hidden=true;
 const lab2=add(root,'label','Import R50 standalone HTML or engineering evidence JSON');const file=add(lab2,'input');file.type='file';file.multiple=true;file.accept='.json,.html';file.setAttribute('aria-label','Import engineering evidence files');
 const evidence=add(root,'p');const report=add(root,'p');report.setAttribute('role','status');
 const full=add(root,'input');full.type='file';full.id='load-r50-full-file';full.accept='.html,.htm,text/html';full.hidden=true;
 const clearDefault=add(root,'button','Forget saved R50 data on this browser');clearDefault.type='button';clearDefault.hidden=true;
 const importers=docs.get(doc).importers,win=doc.defaultView;let generation=0;
 const tell=text=>{
  report.textContent=text;
  const inline=doc.getElementById('cl-a1-r50-load-status');if(inline)inline.textContent=text;
 };
 const install=(parts,saved)=>{
  const catalogue=parts.find(x=>x.family==='catalogue').data;
  for(const entry of parts)entry.load(entry.data,entry.raw);
  onR50Loaded();
  const snapshot=a.snapshot();
  return 'R50 data loaded: '+catalogue.drawing.length+' drawings, '+catalogue.schedule.length+' pipe OD records, '+catalogue.historical.length+' pressure records, '+snapshot.entries.filter(x=>x.family==='workbook').length+' workbook cases, '+snapshot.entries.filter(x=>x.family==='fea').length+' FEA cases.'+(saved?' Default on this browser.':'');
 };
 full.onchange=async()=>{
  const picked=full.files[0];if(!picked)return;
  const nonce=++generation;full.disabled=true;
  try{
   if(picked.size>MAX_EVIDENCE_BYTES)throw Error('Choose the original R50 standalone HTML, up to 16 MB.');
   const parts=prepareStandaloneEvidence(await picked.text(),importers);
   if(!parts)throw Error('Choose the R50 standalone HTML containing all three data blocks.');
   if(nonce!==generation)return;
   const summary=install(parts,false);tell(summary);
   try{
    await writeR50Default(win.indexedDB,parts.map(({family,raw})=>({family,raw})));
    if(nonce===generation){clearDefault.hidden=false;tell(summary+' Saved as the default on this browser.');}
   }catch(e){tell(summary+' Available this session, but could not save a browser default.');}
  }catch(e){if(nonce===generation)tell(e.message);}
  finally{full.value='';full.disabled=false;}
 };
 clearDefault.onclick=async()=>{
  const nonce=++generation;clearDefault.disabled=true;
  try{await forgetR50Default(win.indexedDB);onR50Forgotten();clearDefault.hidden=true;if(nonce===generation)tell('Saved R50 default removed. Data already loaded in this session is unchanged.');}
  catch(e){if(nonce===generation)tell('Could not remove the saved R50 default.');}
  finally{clearDefault.disabled=false;}
 };
 const designAtStart=currentDesign();let editedBeforeRestore=false;
 doc.getElementById('design-panel')?.addEventListener('input',()=>{editedBeforeRestore=true;},{once:true});
 void readR50Default(win.indexedDB).then(saved=>{
  if(!saved||generation)return;
  clearDefault.hidden=false;
  if(currentDesign()!==designAtStart||editedBeforeRestore)return;
  tell(install(prepareRememberedEvidence(saved,importers),true));
 }).catch(e=>{if(!generation&&e.name!=='SecurityError')tell('Saved R50 default could not be opened. Select the original file again.');});
 add(root,'p','Exact source cases load through existing production adapters. Related cases require explicit source identity; independent submodels are not a coupled assembly. Clearing selection does not delete working inputs.');
 let signature='';
 function refresh(s){
  const sig=JSON.stringify(s.entries);if(sig!==signature){signature=sig;sel.replaceChildren();add(sel,'option','Select a source-bound case').value='';for(const family of families){const rows=s.entries.filter(x=>x.family===family);if(!rows.length)continue;const g=add(sel,'optgroup');g.label=family==='workbook'?'Original XLSX cases':'FEA / numerical evidence';for(const x of rows)add(g,'option',x.label).value=x.key}}
  sel.value=s.selected??'';btn.disabled=!s.selected;const links=a.related();rel.disabled=!links.length;status.textContent=s.state;
  related.replaceChildren();for(const x of links){const v=add(related,'button',x.label);v.type='button';v.onclick=()=>replay(x)}
  evidence.textContent='Evidence in this session: catalogue '+(s.imports.catalogue??'not loaded')+' · XLSX '+s.entries.filter(x=>x.family==='workbook').length+' cases · FEA '+s.entries.filter(x=>x.family==='fea').length+' cases. Private files stay in the browser.';
 }
 sel.onchange=()=>{if(!sel.value){a.clearSelection();return}const x=a.snapshot().entries.find(x=>x.key===sel.value);if(x)a.select(x.family,x.id,{preview:true})};
 function replay(entry){
  if(!entry)return;
  try{
   if(entry.family==='workbook'){
    doc.querySelector('[data-workspace-tab="benchmark"]')?.click();
    a.select('workbook',entry.id,{preview:true});
    report.textContent='Original workbook replayed. The working design was not changed.';
   }else{a.select('fea',entry.id,{preview:true});a.activate();}
  }catch(e){report.textContent=e.message}
 }
 btn.onclick=()=>replay(a.snapshot().entries.find(x=>x.key===sel.value));
 rel.onclick=()=>{related.hidden=!related.hidden};
 file.onchange=async()=>{
  ++generation;const messages=[];
  for(const f of file.files){
   try{
    if(f.size>MAX_EVIDENCE_BYTES)throw Error('Choose a CL-A1 evidence file up to 16 MB.');
    const raw=await f.text();
    let data=null;try{data=JSON.parse(raw)}catch{}
    const bundle=data===null?prepareStandaloneEvidence(raw,importers):null;
    if(bundle){
     for(const entry of bundle)entry.load(entry.data,entry.raw);
     messages.push(f.name+' — catalogue, workbook and FEA evidence imported; no HTML executed');
     continue;
    }
    const entry=[...importers.values()].find(x=>x.accept(data,raw));
    if(!entry)throw Error('Unsupported evidence schema');
    entry.load(data,raw);messages.push(f.name+' — imported');
   }catch(e){messages.push(f.name+' — '+e.message)}
  }
  tell(messages.join(' · '));file.value='';
 };
 a.subscribe(refresh);refresh(a.snapshot());return root;
}
