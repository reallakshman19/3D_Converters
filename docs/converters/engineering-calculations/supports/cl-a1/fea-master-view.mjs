// "All inputs" tab: one place to enter every FEA input. Each check keeps its own solver and result;
// this view only sends each check the case it would get from its own panel, through its benchmark port.
import {MASTER_GROUPS,MASTER_FIELDS,CHECKS,CHECK_MAPS,caseFromMaster,checksUsing,parseMasterValue,formatMasterValue} from './fea-master-fields.mjs';
import {r50Master,R50_GAPS} from './fea-master-r50.mjs';
import {templatePort} from './benchmark-template-links.mjs';
import {feaCheckState} from './fea-check-state.mjs';
import {historicalSizes,historicalCoverage} from './historical-preset.mjs';
import {validateAnnulus} from './continuum-fea.mjs';
import {validateSplit} from './split-continuum.mjs';
import {validateContact} from './contact-continuum.mjs';
import {validateFriction} from './friction-continuum.mjs';
import {validateVector} from './vector-friction.mjs';
import {validateLocal} from './local-continuum.mjs';
import {validateJoint} from './joint-geometry.mjs';
export const VALIDATE={annulus:validateAnnulus,split:validateSplit,normal:validateContact,friction:validateFriction,vector:validateVector,local:validateLocal,joint:validateJoint};
const NOTE='Inputs sent from All inputs; see the source of each value there.';
const label=key=>MASTER_FIELDS.find(f=>f[0]===key)?.[1]??key;
// Validator messages that name an input without the "<key> required" form.
const MESSAGE_KEYS=[[/tip depth/i,'tipDepth'],[/friction coefficient/i,'mu'],[/tangential (penalty )?stiffness/i,'kt'],[/cap (iteration relative )?tolerance/i,'capTolerance'],[/signed absolute rotations/i,'history'],[/rotation rad, axial displacement mm/i,'path']];
// Turn "ri required" into the master field's name, so missing inputs are named where they are entered.
export function checkStatus(check,m){
 const errors=VALIDATE[check](caseFromMaster(check,m)),missing=[],other=[];
 for(const e of errors){const k=/^(\S+) required$/.exec(e)?.[1],mk=(k&&CHECK_MAPS[check][k])||MESSAGE_KEYS.find(([re])=>re.test(e))?.[1];if(mk)missing.push(mk);else other.push(e);}
 return {ready:!errors.length,missing,other};
}
export function foldCheckInputs(doc,host){
 const run=host.querySelector('.bar > button.primary'),bar=run?.parentElement;if(!bar||host.querySelector('.fea-check-inputs'))return null;
 const box=doc.createElement('details');box.className='fea-check-inputs';
 const sum=doc.createElement('summary');sum.textContent='Inputs used by this check (enter them once under All inputs)';
 const note=doc.createElement('p');note.textContent='A change made here applies to this check only, until All inputs sends its values again.';box.append(sum,note);
 const skip=e=>e.tagName==='STYLE'||e.classList.contains('benchmark-template-check')||e.classList.contains('fea-failure-jump');
 let leading=true;const move=[];
 for(const e of [...bar.parentElement.children]){
  if(e===bar)break;if(skip(e))continue;
  if(leading&&['H2','H3','P'].includes(e.tagName))continue;leading=false;move.push(e);
 }
 for(const e of host.children)if(e.classList.contains('fea-live-pull')&&!move.includes(e))move.push(e);
 bar.before(box);box.append(...move);
 host.addEventListener('click',e=>{const t=e.target.closest?.('button');if(t&&(t.dataset.failureInput||t.textContent==='Back to FEA inputs'))box.open=true;},true);
 return box;
}
function fieldInput(doc,f){
 const kind=f[3];let i;
 if(Array.isArray(kind)){i=doc.createElement('select');const o=doc.createElement('option');o.value='';o.textContent='Select';i.append(o);for(const [v,t] of kind){const x=doc.createElement('option');x.value=v;x.textContent=t;i.append(x);}}
 else if(kind==='json'){i=doc.createElement('textarea');i.rows=2;}
 else{i=doc.createElement('input');i.type='number';i.step='any';}
 i.setAttribute('aria-label',f[1]);i.dataset.masterField=f[0];return i;
}
export function setupFEAMaster(doc,{getDesign,getLibrary,useAllHistory}={}){
 const host=doc.getElementById('fea-master-panel');if(!host)return null;
 const m={},src={},inputs={},notes={};let touched=false;
 const add=(p,t,s)=>{const e=doc.createElement(t);if(s!==undefined)e.textContent=s;p.append(e);return e;};
 add(host,'h2','All FEA inputs');
 add(host,'p','Enter each value once. Every check receives exactly the inputs it would get from its own panel, and the seven solvers are unchanged. Each result tab shows one failure check.');
 const r50=add(host,'div');r50.className='bar';
 const sizeLabel=add(r50,'label','R50 pipe size '),size=add(sizeLabel,'select');size.setAttribute('aria-label','R50 pipe size');
 const stripLabel=add(r50,'label','Strip and joint '),strip=add(stripLabel,'select');strip.setAttribute('aria-label','Fill the strip and joint checks as');
 for(const [v,t] of [['web','Shoe web (R50)'],['ear','Ear (drawing -0022)']]){const o=add(strip,'option',t);o.value=v;}
 const fill=add(r50,'button','Fill from R50');fill.type='button';
 const clear=add(r50,'button','Clear all inputs');clear.type='button';
 const status=add(host,'p','Choose a size and fill from R50, or enter values.');status.setAttribute('role','status');
 const gaps=add(host,'p');gaps.className='fea-master-gaps';
 const actions=add(host,'div');actions.className='bar';
 const solveAll=add(actions,'button','Solve all checks');solveAll.type='button';solveAll.className='primary';
 const table=add(host,'table');table.className='fea-master-status';const rows={};
 const head=add(table,'tr');for(const t of ['Failure check','State','Result'])add(head,'th',t);
 for(const [id,tab,name,question] of CHECKS){
  const tr=add(table,'tr'),th=add(tr,'th'),open=add(th,'button',name);open.type='button';open.title=question;
  open.onclick=()=>doc.querySelector(`[data-fea-subtab="${tab}"]`)?.click();rows[id]={state:add(tr,'td'),result:add(tr,'td'),solving:false};
 }
 buildGroups(doc,host,add,inputs,notes,onEdit);
 const style=add(host,'style');style.textContent='#fea-master-panel .fea-master-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:10px}#fea-master-panel label small{display:block;color:var(--muted);font-weight:400}#fea-master-panel .fea-missing{color:#d43e3e;font-weight:600}#fea-master-panel .fea-missing input,#fea-master-panel .fea-missing select,#fea-master-panel .fea-missing textarea{border:1px solid #d43e3e}#fea-master-panel textarea{width:100%;font:12px ui-monospace,monospace}#fea-master-panel .fea-master-status td,#fea-master-panel .fea-master-status th{text-align:left;padding:4px 8px;vertical-align:top}.fea-check-inputs{margin:10px 0;padding:8px 10px;border:1px solid var(--line);border-radius:8px}.fea-check-inputs>summary{cursor:pointer;font-weight:600}';
 function onEdit(key,text){
  touched=true;try{m[key]=parseMasterValue(MASTER_FIELDS.find(f=>f[0]===key),text);src[key]='Entered by you';}catch(e){status.textContent=e.message;return;}
  send(CHECKS.filter(([id])=>Object.values(CHECK_MAPS[id]).includes(key)).map(x=>x[0]));refresh();
 }
 function send(ids=CHECKS.map(x=>x[0])){for(const id of ids)templatePort(doc,id)?.apply(caseFromMaster(id,m),NOTE);}
 function refresh(){
  const needed=new Set();
  for(const [id,tab] of CHECKS){
   const s=checkStatus(id,m),r=rows[id],res=templatePort(doc,id)?.result(),solved=!!res,warned=feaCheckState(res)==='warning';s.missing.forEach(k=>needed.add(k));
   r.state.textContent=s.ready?'Ready':'Needs: '+[...s.missing.map(label),...s.other].join('; ');
   r.result.textContent=r.solving&&!solved?'Solving… (open the tab to follow it)':warned?'Solved with a warning: the solver did not fully converge. Open the tab to read it.':solved?'Solved. Open the tab to read it.':'Not solved';
   const b=doc.querySelector(`[data-fea-subtab="${tab}"]`);if(b)b.dataset.state=warned?'warning':solved?'solved':s.ready?'ready':'missing';
  }
  for(const [k,i] of Object.entries(inputs)){
   if(doc.activeElement!==i){i.value=formatMasterValue(MASTER_FIELDS.find(f=>f[0]===k),m[k]);i.title=typeof m[k]==='number'&&String(m[k])!==i.value?String(m[k]):'';}const miss=needed.has(k);
   i.closest('label').classList.toggle('fea-missing',miss);i.setAttribute('aria-invalid',String(miss));
   notes[k].textContent=[src[k]&&m[k]!=null?src[k]:null,'Used by: '+checksUsing(k).join(', ')].filter(Boolean).join(' · ');
  }
 }
 function populateSizes(){
  const db=getLibrary?.(),loaded=getDesign?.()?.bands?.[0]?.linkedInputs?.nps,prior=size.value;size.replaceChildren();
  add(size,'option','Choose size').value='';
  for(const n of historicalSizes(db)){const o=add(size,'option',historicalCoverage(db,n).label);o.value=String(n);}
  size.value=prior||(loaded!=null?String(loaded):'');
 }
 function fillFromR50(){
  const nps=Number(size.value),loaded=getDesign?.()?.bands?.[0]?.linkedInputs?.nps;let lead='';
  if(size.value&&nps!==loaded){if(!useAllHistory){status.textContent='Load R50 data on the Design tab first.';return;}const r=useAllHistory(nps);if(!r.ok){status.textContent=r.message;return;}lead='The working design now holds R50 data for NPS '+nps+'. ';}
  const r=r50Master(getDesign?.(),{strip:strip.value});if(!r.ok){status.textContent=r.message;return;}
  for(const k of Object.keys(m))delete m[k];for(const k of Object.keys(src))delete src[k];Object.assign(m,r.values);Object.assign(src,r.sources);touched=true;
  status.textContent=lead+r.message;gaps.textContent='Not in R50, so check or enter: '+r.gaps.map(g=>g[1]).join('; ')+'.';send();refresh();
 }
 function solve(){
  send();refresh();const ids=CHECKS.map(x=>x[0]).filter(id=>checkStatus(id,m).ready);
  if(!ids.length){status.textContent='No check has all its inputs yet.';return;}
  for(const id of ids){rows[id].solving=true;templatePort(doc,id)?.solve();}
  status.textContent='Solving '+ids.length+' of '+CHECKS.length+' checks. Checks with missing inputs are skipped.';
  const timer=setInterval(()=>{refresh();if(ids.every(id=>templatePort(doc,id)?.result())){clearInterval(timer);ids.forEach(id=>rows[id].solving=false);status.textContent='Solved '+ids.length+' of '+CHECKS.length+' checks.';refresh();}},500);
  setTimeout(()=>{clearInterval(timer);ids.forEach(id=>rows[id].solving=false);refresh();},600000);
 }
 size.addEventListener('focus',populateSizes);fill.onclick=fillFromR50;solveAll.onclick=solve;
 clear.onclick=()=>{touched=true;for(const k of Object.keys(m))delete m[k];for(const k of Object.keys(src))delete src[k];gaps.textContent='';status.textContent='All inputs cleared and sent to the checks.';send();refresh();};
 for(const [,tab] of CHECKS){const p=doc.getElementById(tab+'-panel');if(p)foldCheckInputs(doc,p);}
 new MutationObserver(()=>{if(host.hidden)return;populateSizes();if(!touched&&getDesign?.()?.bands?.[0]?.linkedInputs?.nps!=null)fillFromR50();else refresh();}).observe(host,{attributes:true,attributeFilter:['hidden']});
 populateSizes();refresh();
 return {values:()=>structuredClone(m),fill:fillFromR50,solve,refresh,gaps:R50_GAPS};
}
function buildGroups(doc,host,add,inputs,notes,onEdit){
 for(const [g,title] of MASTER_GROUPS){
  const box=add(host,'details');box.open=!['local','joint'].includes(g);add(box,'summary',title);
  const grid=add(box,'div');grid.className='fea-master-grid';
  for(const f of MASTER_FIELDS.filter(x=>x[2]===g)){
   const l=add(grid,'label',f[1]),i=fieldInput(doc,f);l.append(i);notes[f[0]]=add(l,'small');inputs[f[0]]=i;
   i.addEventListener('change',()=>onEdit(f[0],i.value));
  }
 }
}
