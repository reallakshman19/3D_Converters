import {inputDescriptor,readinessIndex} from './input-readiness.mjs';

const el=(doc,tag,label)=>{const n=doc.createElement(tag);if(label!==undefined)n.textContent=label;return n;};
const openAncestors=node=>{for(let x=node;x;x=x.parentElement)if(x.tagName==='DETAILS')x.open=true;};
function reveal(node){
 if(!node)return;
 openAncestors(node);node.scrollIntoView({block:'start'});
 if(node.matches('input,select,button'))node.focus({preventScroll:true});
}
export function missingDesignFields(doc,state,band){
 const root=doc.getElementById('design-panel');if(!root||!state)return [];
 const index=readinessIndex(state),missing=new Map();
 for(const input of root.querySelectorAll('input,select,textarea')){
  const d=inputDescriptor(input,index);
  if(!d||d.kind!=='calculation'||input.disabled||String(input.value??'').trim()!=='')continue;
  if(d.scope.startsWith('band:')&&d.scope!=='band:'+band)continue;
  const label=input.getAttribute('aria-label')||input.labels?.[0]?.firstChild?.textContent?.trim()||d.key;
  missing.set(d.scope+':'+d.key,{input,label});
 }
 return [...missing.values()];
}
export function mountDesignPath(doc,select,{getDesign,getLibrary}={}){
 const panel=doc.getElementById('design-panel'),bar=doc.querySelector('.sticky-tools');
 if(!panel||!bar||!getDesign)return;
 const add=(p,t,v)=>{const n=el(doc,t,v);p.append(n);return n;};
 const button=(p,label,action)=>{const n=add(p,'button',label);n.type='button';n.onclick=action;return n;};
 const root=el(doc,'section');root.className='catalogue-card cl-a1-design-path';panel.prepend(root);
 add(root,'h2','Set up your clamp design');
 const first=add(root,'div');first.className='bar cl-a1-design-start';
 const nav=add(root,'nav');nav.className='bar cl-a1-design-steps';nav.setAttribute('aria-label','Design steps');
 const status=el(doc,'p');status.className='cl-a1-design-status';status.setAttribute('role','status');bar.prepend(status);
 const help=add(root,'p');help.className='cl-a1-design-help';
 const band=add(add(first,'label','Band to inspect '),'select');band.setAttribute('aria-label','Band to inspect in design path');
 const bandNode=()=>doc.getElementById('bands')?.children[Number(band.value||0)];
 const byLabel=(parent,label)=>parent?.querySelector('[aria-label="'+label+'"]');
 const geometry=()=>byLabel(bandNode(),'Actual pipe outer radius (mm)')??byLabel(bandNode(),'Actual pipe outer radius R (mm)')??bandNode()??doc.getElementById('geometry');
 const manual=()=>{help.textContent='Enter measured or specified dimensions. This action does not clear any existing inputs.';reveal(geometry());};
 button(first,'Enter manually',manual);
 button(first,'Use catalogue',()=>{
  if(!getLibrary?.()){select('database');reveal(doc.getElementById('source-import'));return;}
  const field=byLabel(bandNode(),'Catalogue nominal pipe size')??byLabel(bandNode(),'Drawing source record');
  help.textContent=field?'Choose the band’s size and actual OD record; review linked values before calculating.':'Open the band to review source and geometry inputs.';
  reveal(field??geometry());
 });
 button(first,'Open saved case',()=>doc.getElementById('open')?.click());
 const next=button(first,'Go to next blank input',()=>{
  const missing=missingDesignFields(doc,getDesign(),Number(band.value||0));reveal(missing[0]?.input);
 });
 button(nav,'1 · Geometry',()=>reveal(geometry()));
 button(nav,'2 · Installation',()=>reveal(bandNode()?.querySelector('[data-design-installation]')??
  byLabel(bandNode(),'Installation basis')??bandNode()));
 button(nav,'3 · Service loads',()=>reveal(doc.getElementById('service')));
 button(nav,'4 · Shoe & welds',()=>reveal(doc.getElementById('structure')));
 button(nav,'5 · Calculate',()=>{const run=doc.getElementById('calculate');run?.click();reveal(run);});
 let scheduled=false;
 function refresh(){
  const s=getDesign(),n=s?.bands?.length??0,old=band.value;
  if(band.options.length!==n){
   band.replaceChildren();for(let i=0;i<n;i++)add(band,'option','Band '+(i+1)).value=i;
   band.value=Number(old)<n?old||'0':'0';
  }
  band.disabled=!n;
  const missing=missingDesignFields(doc,s,Number(band.value||0));
  next.disabled=!missing.length;
  const context=n?'Band '+(Number(band.value||0)+1)+' of '+n:'No band yet';
  const source=getLibrary?.()?'Catalogue loaded':'No catalogue loaded';
  const front=missing.slice(0,3).map(f=>f.label).join(', ');
  status.textContent=context+' · '+source+' · '+(missing.length?missing.length+' marked calculation inputs blank: '+front+(missing.length>3?'…':''):'No marked calculation inputs blank in this view.');
 }
 const queue=()=>{if(!scheduled){scheduled=true;doc.defaultView.requestAnimationFrame(()=>{scheduled=false;refresh();});}};
 band.onchange=queue;
 panel.addEventListener('input',queue);panel.addEventListener('change',queue);
 const observer=new doc.defaultView.MutationObserver(queue);
 for(const id of ['bands','loads','service-model','section','project-material','catalogue-state']){
  const target=doc.getElementById(id);if(target)observer.observe(target,{childList:true,subtree:true,characterData:true});
 }
 refresh();
}
