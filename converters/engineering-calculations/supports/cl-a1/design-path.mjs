import {inputDescriptor,readinessIndex} from './input-readiness.mjs';
import {historicalSizes,historicalCoverage} from './historical-preset.mjs';

export const DESIGN_INPUT_TABS=[
 ['geometry','Pipe & clamp','Set the pipe, clamp band and fit from the catalogue or measured dimensions.'],
 ['installation','Installation','Set how the selected band is tightened and review bolt inputs for both splits.'],
 ['service','Loads & grip','Enter service loads and the applicable friction or pressure inputs.'],
 ['structure','Shoe & welds','Define the shoe load path, weld geometry and project stress limits.']
];
const activation=new WeakMap();
const el=(doc,tag,label)=>{const n=doc.createElement(tag);if(label!==undefined)n.textContent=label;return n;};
export function designInputTab(node){
 if(node.closest('[data-design-grip]'))return 'service';
 if(node.closest('[data-design-installation]'))return 'installation';
 if(node.closest('#bands'))return 'geometry';
 return node.closest('[data-design-page]')?.dataset.designPage??'geometry';
}
export function revealDesignInput(doc,node){
 if(!node||!node.closest('#design-panel'))return false;
 return activation.get(doc)?.(node)??false;
}
function reveal(node){
 if(!node)return;
 for(let x=node;x;x=x.parentElement)if(x.tagName==='DETAILS')x.open=true;
 node.scrollIntoView({block:'center'});
 if(node.matches('input,select,textarea,button'))node.focus({preventScroll:true});
}
export function missingDesignFields(doc,state,band){
 const root=doc.getElementById('design-panel');if(!root||!state)return [];
 const index=readinessIndex(state),missing=new Map();
 for(const input of root.querySelectorAll('input,select,textarea')){
  const d=inputDescriptor(input,index);
  if(!d||d.kind!=='calculation'||input.disabled||input.closest('[hidden]:not(#design-panel)')||String(input.value??'').trim()!=='')continue;
  if(d.scope.startsWith('band:')&&d.scope!=='band:'+band)continue;
  const label=input.getAttribute('aria-label')||input.labels?.[0]?.firstChild?.textContent?.trim()||d.key;
  const key=d.scope+':'+d.key;
  if(!missing.has(key))missing.set(key,{input,label,tab:designInputTab(input)});
 }
 return [...missing.values()];
}
export function mountDesignPath(doc,select,{getDesign,getLibrary,getNominalSizes,getNominalSizeState,chooseNominalSize,useAllHistory}={}){
 const panel=doc.getElementById('design-panel'),bar=doc.querySelector('.sticky-tools'),bands=doc.getElementById('bands');
 if(!panel||!bar||!bands||!getDesign)return;
 const add=(p,t,v)=>{const n=el(doc,t,v);p.append(n);return n;};
 const button=(p,label,action)=>{const n=add(p,'button',label);n.type='button';n.onclick=action;return n;};
 const root=el(doc,'section');root.className='catalogue-card cl-a1-design-path';panel.prepend(root);
 add(root,'h2','Clamp design inputs');
 const nav=add(root,'div');nav.className='cl-a1-input-tabs';nav.setAttribute('role','tablist');nav.setAttribute('aria-label','Design input groups');
 const help=add(root,'p');help.className='cl-a1-design-help';
 const common=add(root,'div');common.className='bar';
 const picker=add(common,'label','Band to edit ');
 const band=add(picker,'select');band.setAttribute('aria-label','Band to inspect in design path');
 const first=add(root,'div');first.className='cl-a1-design-start';
 const starter=add(first,'label','Nominal pipe size (NPS) ');
 const nominal=add(starter,'select');nominal.setAttribute('aria-label','Nominal pipe size (NPS)');
 nominal.onchange=()=>chooseNominalSize?.(Number(band.value||0),nominal.value===''?null:Number(nominal.value));
 const startHelp=add(first,'p');startHelp.className='cl-a1-design-help';
 const startActions=add(first,'div');startActions.className='bar';
 const actions=add(root,'div');actions.className='bar cl-a1-design-actions';
 const step=add(actions,'small');

 const status=el(doc,'p');status.className='cl-a1-design-status';status.setAttribute('role','status');bar.prepend(status);
 const bandNode=()=>bands.children[Number(band.value||0)];
 const byLabel=(parent,label)=>parent?.querySelector('[aria-label="'+label+'"]');
 const geometry=()=>byLabel(bandNode(),'Actual pipe outer radius (mm)')??byLabel(bandNode(),'Actual pipe outer radius R (mm)')??bandNode()??doc.getElementById('geometry');
 const empty=el(doc,'p','Add a clamp band in Pipe & clamp before entering installation inputs.');
 const installation=el(doc,'section');installation.id='installation-inputs';
 add(installation,'h2','Band tightening & bolts');installation.append(empty);
 doc.getElementById('geometry').after(installation);
 const geometryAnchor=doc.getElementById('add-band'), service=doc.getElementById('service');
 const gripHeading=el(doc,'h3','Selected band: grip and pressure');service.append(gripHeading);
 const tabs=new Map(),pages=new Map();let current='geometry';
 for(const [key,label] of DESIGN_INPUT_TABS){
  const page=key==='installation'?installation:doc.getElementById(key);
  const tab=button(nav,label,()=>show(key));tab.id='cl-a1-input-tab-'+key;
  tab.setAttribute('role','tab');tab.setAttribute('aria-controls',page.id);
  page.dataset.designPage=key;page.setAttribute('role','tabpanel');page.setAttribute('aria-labelledby',tab.id);
  tabs.set(key,tab);pages.set(key,page);
  tab.onkeydown=e=>{
   const order=[...tabs.keys()],i=order.indexOf(key),last=order.length-1;
   const j=e.key==='ArrowRight'?(i+1)%order.length:e.key==='ArrowLeft'?(i+last)%order.length:e.key==='Home'?0:e.key==='End'?last:null;
   if(j!==null){e.preventDefault();show(order[j]);tabs.get(order[j]).focus();}
  };
 }
 function show(key){
  if(!tabs.has(key))return;
  current=key;
  for(const [k,tab] of tabs){tab.tabIndex=k===key?0:-1;tab.setAttribute('aria-selected',String(k===key));pages.get(k).dataset.inputActive=k===key?'yes':'no';}
  if(key==='geometry'&&bands.parentElement!==pages.get(key))geometryAnchor.before(bands);
  if(key!=='geometry'&&key!=='structure'&&bands.parentElement!==pages.get(key))pages.get(key).append(bands);
  bands.dataset.inputPage=key;first.dataset.showStart=key==='geometry'?'yes':'no';picker.hidden=key==='structure';
  help.textContent=DESIGN_INPUT_TABS.find(x=>x[0]===key)[2];
  refresh();
 }
 activation.set(doc,node=>{
  select('design');
  const parent=node.closest('#bands > *');
  if(parent){const n=[...bands.children].indexOf(parent);if(n>=0)band.value=String(n);}
  show(designInputTab(node));reveal(node);return true;
 });
 let historyStatus=null;
 const historyPick=useAllHistory?add(first,'label','Historical NPS '):null,historySize=historyPick?add(historyPick,'select'):null;
 if(historySize){historySize.setAttribute('aria-label','Nominal pipe size for historical data');startActions.before(historyPick);}
 const useHistory=useAllHistory&&button(startActions,'Use all historical data',()=>{
  const size=historySize?.value?Number(historySize.value):nominal.value!==''?Number(nominal.value):getDesign()?.bands?.[0]?.linkedInputs?.nps??null;
  const r=useAllHistory(size);historyStatus.textContent=r.message;historyStatus.dataset.state=r.ok?'loaded':'blocked';
  if(r.ok){select('results');const quick=doc.getElementById('quick-results');if(quick){const n=el(doc,'p',r.message);n.className='cl-a1-history-summary';quick.prepend(n);}}
  else (historySize??nominal).focus();
 });
 if(useHistory){useHistory.className='cl-a1-history-load primary';useHistory.title='Fills drawing, fit, workbook loads, shoe and weld geometry and stress limits for the chosen NPS. Pressures, friction, nut factor and bolt stress limit are typed by you, or filled from your own R50 file once loaded. Values you entered are kept.';}
 button(startActions,'Enter actual pipe dimensions',()=>{show('geometry');reveal(geometry());});
 const useCatalogue=button(startActions,'Select size from catalogue',()=>{
  show('geometry');
  const field=byLabel(bandNode(),'Catalogue nominal pipe size')??byLabel(bandNode(),'Drawing source record');
  reveal(field??geometry());
 });
 const loadR50=button(startActions,'Load R50 data',()=>doc.getElementById('load-r50-full-file')?.click());
 const icon=doc.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('width','17');icon.setAttribute('height','17');icon.setAttribute('aria-hidden','true');
 const path=doc.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d','M4 14v5h16v-5M12 3v11m-4-4 4 4 4-4');path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','1.7');icon.append(path);loadR50.prepend(icon);
 loadR50.className='cl-a1-r50-load';
 add(first,'p','The clamp drawing table, published pipe sizes, structural workbook cases and most FEA evidence are built into this page. Clamp pressures, friction, nut factor and bolt stress limit are not: type them, or use Load R50 data to open your own R50 file, which also brings back its torque records. The file stays in this browser; nothing is uploaded.').className='cl-a1-design-help';
 if(useHistory){historyStatus=add(first,'p');historyStatus.id='cl-a1-history-status';historyStatus.setAttribute('role','status');historyStatus.className='cl-a1-design-help';}
 const r50Status=add(first,'p');r50Status.id='cl-a1-r50-load-status';r50Status.setAttribute('role','status');r50Status.className='cl-a1-design-help';
 if(doc.getElementById('embedded-example-case'))button(startActions,'Open worked example',()=>doc.getElementById('open-example')?.click());
 button(startActions,'Manage catalogue',()=>{select('database');reveal(doc.getElementById('source-import'));});
 button(common,'Open saved case',()=>doc.getElementById('open')?.click());
 const next=button(actions,'Find a blank calculation input',()=>{
  const missing=missingDesignFields(doc,getDesign(),Number(band.value||0));
  const node=missing.find(f=>f.tab===current)?.input??DESIGN_INPUT_TABS.map(([k])=>missing.find(f=>f.tab===k)).find(Boolean)?.input;
  revealDesignInput(doc,node);
 });
 const advance=button(actions,'Next',()=>{const position=DESIGN_INPUT_TABS.findIndex(([key])=>key===current);const target=DESIGN_INPUT_TABS[position+1];if(target){show(target[0]);tabs.get(target[0]).focus();}});
 advance.className='primary';
 const run=doc.getElementById('calculate');
 if(run){actions.append(run);run.textContent='Calculate & view results';run.addEventListener('click',()=>select('results'));}

 let scheduled=false;
 function refresh(){
  const s=getDesign(),n=s?.bands?.length??0,old=band.value;
  if(band.options.length!==n){
   band.replaceChildren();for(let i=0;i<n;i++)add(band,'option','Band '+(i+1)).value=i;
   band.value=Number(old)<n?old||'0':'0';
  }
  band.disabled=!n;empty.hidden=!!n;gripHeading.hidden=!n;
  for(const [i,node] of [...bands.children].entries())node.classList.toggle('cl-a1-other-band',i!==Number(band.value||0));
  const missing=missingDesignFields(doc,s,Number(band.value||0));
  next.disabled=!missing.length;
  for(const [key,label] of DESIGN_INPUT_TABS){
   const count=missing.filter(f=>f.tab===key).length,t=tabs.get(key),value=label+(count?' ('+count+')':'');
   if(t.textContent!==value)t.textContent=value;
   t.setAttribute('aria-label',label+(count?', '+count+' marked inputs blank':''));
  }
  const catalogue=getLibrary?.(), sizes=getNominalSizes?.()??[], sizeState=getNominalSizeState?.();
  starter.hidden=!!catalogue;useCatalogue.hidden=!catalogue;
  if(historySize){
   const list=historicalSizes(catalogue),sig=list.join(',');
   if(historySize.dataset.sizes!==sig){historySize.dataset.sizes=sig;historySize.replaceChildren();add(historySize,'option','Select NPS').value='';for(const v of list)add(historySize,'option',historicalCoverage(catalogue,v).label).value=v;}
   historyPick.hidden=!catalogue;useHistory.hidden=!catalogue;
   const linked=s?.bands?.[0]?.linkedInputs?.nps;if(!historySize.value&&linked!=null&&list.includes(linked))historySize.value=String(linked);
  }nominal.disabled=!n||sizes.length===0;
  const signature=sizes.join(',');
  if(nominal.dataset.sizes!==signature){
   nominal.dataset.sizes=signature;
   nominal.replaceChildren();add(nominal,'option','Select NPS').value='';
   for(const size of sizes)add(nominal,'option','NPS '+size).value=size;
  }
  nominal.value=s?.bands?.[Number(band.value||0)]?.nominalSizeHint??'';
  const guide=catalogue?'Pick a historical NPS and press Use all historical data to fill the drawing, loads, shoe and stress limits in one step, then type the blank pressure, friction and bolt inputs. Or set NPS and the actual OD series yourself in Geometry.':sizeState==='unavailable'?'Nominal sizes could not load. Enter actual dimensions or load a private catalogue.':sizes.length?'NPS is available by default. It does not set the actual OD or wall thickness. Enter measured dimensions, or link a catalogue.':'Loading nominal pipe sizes…';
  if(startHelp.textContent!==guide)startHelp.textContent=guide;
  const position=DESIGN_INPUT_TABS.findIndex(([key])=>key===current),target=DESIGN_INPUT_TABS[position+1];
  step.textContent='Step '+(position+1)+' of '+DESIGN_INPUT_TABS.length;
  advance.hidden=!target;if(target)advance.textContent='Next: '+target[1];
  if(run)run.classList.toggle('primary',!target);
  const source=catalogue?'Source catalogue loaded':sizes.length?'Built-in nominal sizes':'No source catalogue loaded';
  const context=n?'Band '+(Number(band.value||0)+1)+' of '+n:'No band yet';
  const local=missing.filter(f=>f.tab===current).length;
  const message=context+' · '+source+' · '+(local?local+' marked calculation inputs blank in this tab.':'No marked calculation inputs blank in this tab.');
  if(status.textContent!==message)status.textContent=message;
 }
 const css=el(doc,'style',`
 .cl-a1-input-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px}
 .cl-a1-input-tabs button{min-width:0;min-height:40px;padding:5px 7px;white-space:normal;overflow-wrap:anywhere;border-color:var(--line)}
 .cl-a1-input-tabs button[aria-selected="true"]{border-color:var(--accent);border-bottom:3px solid var(--accent);font-weight:750}
 .cl-a1-design-actions{align-items:center;padding-top:9px;border-top:1px solid var(--line)}
 .cl-a1-design-start{display:grid;gap:4px;margin-top:10px}
 .cl-a1-design-start>label{display:block;width:min(270px,100%)}
 .cl-a1-r50-load{display:inline-flex;gap:6px;align-items:center;justify-content:center;border-color:var(--accent);font-weight:650}
 #cl-a1-r50-load-status:empty{display:none}
 .cl-a1-design-path .bar{margin-top:6px}.cl-a1-design-path .cl-a1-design-help{margin:9px 0 4px}
 #design-panel [data-design-page][data-input-active="no"],#design-panel .cl-a1-other-band,
 #design-panel [data-show-start="no"],#bands[data-input-page="geometry"] [data-design-installation],
 #bands[data-input-page="geometry"] [data-design-grip],#bands[data-input-page="installation"] > * > :not(summary):not([data-design-installation]):not(.engineering-figure),
 #bands[data-input-page="service"] > * > :not(summary):not([data-design-grip]){display:none!important}
 @media(max-width:530px){.cl-a1-input-tabs{grid-template-columns:repeat(2,minmax(0,1fr));}}
 `);doc.head.append(css);
 const queue=()=>{if(!scheduled){scheduled=true;doc.defaultView.requestAnimationFrame(()=>{scheduled=false;refresh();});}};
 band.onchange=()=>{if(bandNode())bandNode().open=true;refresh();};
 doc.addEventListener('cl-a1-nominal-sizes-ready',queue);
 panel.addEventListener('input',queue);panel.addEventListener('change',queue);
 const observer=new doc.defaultView.MutationObserver(queue);
 for(const id of ['bands','loads','service-model','section','project-material','catalogue-state','structural-template','welds','coupled-settings']){
  const target=doc.getElementById(id);if(target)observer.observe(target,{childList:true,subtree:true,characterData:true});
 }
 show('geometry');
}
