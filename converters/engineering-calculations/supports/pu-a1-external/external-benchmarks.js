/* PU-A1 external evidence workspace. Reuses production RG.preload; no solver clone. */
(()=>{
'use strict';
const data=JSON.parse(document.getElementById('pu-ext-data').textContent);
const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
const fmt=(v,n=3)=>Number.isFinite(v)?v.toFixed(n):'Not assessed';
const nav=document.querySelector('main > nav'),tab=el('button','External Benchmarks');
tab.id='ext-main-tab';tab.type='button';tab.setAttribute('role','tab');tab.setAttribute('aria-controls','ext-workspace');tab.setAttribute('aria-selected','false');tab.tabIndex=-1;nav.insertBefore(tab,document.getElementById('a8calcjump'));
const panel=el('section');panel.id='ext-workspace';panel.hidden=true;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',tab.id);document.querySelector('main').append(panel);
const notice=el('p','Published experiments are not interchangeable with PU-A1. Only source-matched component comparisons have a numerical app result; incompatible or inaccessible reports remain unassessed. No capacity or full-system validation claim.');notice.className='notice';
panel.append(el('h2','External benchmarks — published evidence'),notice);
const actions=el('div');actions.className='actions';const run=el('button','Run published comparisons'),save=el('button','Export benchmark JSON'),csv=el('button','Export comparison CSV');[run,save,csv].forEach(b=>b.type='button');save.disabled=csv.disabled=true;actions.append(run,save,csv);panel.append(actions);
const summary=el('p','Run to calculate with the existing PU-A1 torque/preload routine.');summary.id='ext-summary';summary.setAttribute('aria-live','polite');panel.append(summary);
const scroll=el('div');scroll.style.cssText='overflow-x:auto;max-width:100%';panel.append(scroll);
const scope=el('div');scope.id='ext-register';panel.append(el('h3','Source and applicability register'),scope);
function table(headers,rows){const t=el('table'),h=t.createTHead().insertRow();headers.forEach(x=>h.append(el('th',x)));const body=t.createTBody();rows.forEach(r=>{const tr=body.insertRow();r.forEach(x=>tr.append(el('td',String(x))));});return t;}
for(const src of data.sources){const card=el('details');card.dataset.source=src.id;card.append(el('summary',src.id+' — '+src.name),el('p',src.kind+' · '+src.locator));const a=el('a','Open original source');a.href=src.url;a.target='_blank';a.rel='noopener noreferrer';card.append(a,el('p',src.scope));if(src.observations.length){const box=el('div');box.style.cssText='overflow-x:auto;max-width:100%';box.append(table(['Reported quantity','Value','Unit','Basis'],src.observations));card.append(box);}scope.append(card);}
let result=null;
function calculate(c,torque){if(![c.d_mm,c.K,torque,c.measured_kN].every(Number.isFinite)||c.d_mm<=0||c.K<=0||torque<0||c.measured_kN<=0)throw new Error('Invalid explicit source input');
 // Only nominal diameter, nut factor and torque enter this production calculation. No thread geometry or material is inferred.
 const q={geometry:{rod_d:c.d_mm},materials:{},preload:{method:'torque',torque_Nm:torque,K:c.K,left_N:null,right_N:null}};
 const P=RG.preload(q).P/1000;if(!Number.isFinite(P))throw new Error('Production preload is not finite');return {torque_Nm:torque,app_kN:P,measured_kN:c.measured_kN,error_pct:100*(P-c.measured_kN)/c.measured_kN};}
function execute(){const rows=data.cases.map(c=>({...c,table:calculate(c,c.tableTorque_Nm),prose:calculate(c,c.proseTorque_Nm),status:'Conditional — source torque conflict'}));return {schema:data.schema,baseline:data.baseline,engine:'RG.preload (production)',sources:data.sources,rows,fullAssemblyValidated:false,conclusion:'3 measured joint-force rows; two conflicting torque interpretations; no definitive full-system accuracy claim'};}
run.onclick=()=>{try{result=execute();scroll.replaceChildren(table(['Case','Table torque Nm','App kN','Measured kN','Error %','Prose torque Nm','App kN','Error %','Status'],result.rows.map(r=>[r.id,r.table.torque_Nm,fmt(r.table.app_kN),fmt(r.measured_kN),fmt(r.table.error_pct,2),r.prose.torque_Nm,fmt(r.prose.app_kN),fmt(r.prose.error_pct,2),r.status])));summary.textContent='3 measured component rows, 6 calculated interpretations. 0 full-assembly validations. The conflicting torque labels are not silently corrected.';save.disabled=csv.disabled=false;}catch(e){result=null;scroll.replaceChildren();summary.textContent='Calculation unavailable: '+e.message;save.disabled=csv.disabled=true;}};
function download(name,text,type){const u=URL.createObjectURL(new Blob([text],{type}));const a=el('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
save.onclick=()=>{if(result)download('PU-A1-external-benchmarks.json',JSON.stringify(result,null,2),'application/json');};
csv.onclick=()=>{if(!result)return;const records=[['case','source','interpretation','torque_Nm','diameter_mm','K','app_kN','measured_kN','error_pct','status']];for(const r of result.rows)for(const k of ['table','prose'])records.push([r.id,r.source,k,r[k].torque_Nm,r.d_mm,r.K,r[k].app_kN,r.measured_kN,r[k].error_pct,r.status]);download('PU-A1-external-benchmarks.csv',records.map(r=>r.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\n'),'text/csv');};
const tabs=()=>[...nav.querySelectorAll('[role=tab]')];
function activate(){for(const b of tabs()){b.setAttribute('aria-selected',String(b===tab));b.tabIndex=b===tab?0:-1;const p=document.getElementById(b.getAttribute('aria-controls'));if(p)p.hidden=b!==tab;}panel.hidden=false;}
tab.onclick=activate;
nav.addEventListener('click',e=>{const b=e.target.closest('button');if(b&&b!==tab){panel.hidden=true;tab.setAttribute('aria-selected','false');tab.tabIndex=-1;} });
// Use the existing tab clicks to preserve each workspace's refresh and focus behavior.
nav.addEventListener('keydown',e=>{const list=tabs(),i=list.indexOf(e.target);if(i<0||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();e.stopImmediatePropagation();const j=e.key==='Home'?0:e.key==='End'?list.length-1:(i+(e.key==='ArrowRight'?1:-1)+list.length)%list.length;list[j].click();list.forEach((b,k)=>b.tabIndex=k===j?0:-1);list[j].focus();},true);
window.PUExternalBenchmarks={getResult:()=>structuredClone(result),getSources:()=>structuredClone(data.sources)};
})();
