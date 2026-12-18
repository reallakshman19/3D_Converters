// Opt-in fea-core shadow check on the "FEA · all inputs" tab.
// Off by default. While off, nothing here loads fea-core or runs anything, and no check changes.
// While on, each time one of the seven checks finishes its own solve, the same case is solved by
// fea-core's CL-A1 adapter (in a worker) and every output value is compared. CL-A1's own result
// stays the result of record; nothing in it is replaced.
import {CHECKS} from './fea-master-fields.mjs';
import {templatePort} from './benchmark-template-links.mjs';
import {FEA_CORE_SOLVER,SHADOW_SCHEMA,SHADOW_AUTHORITY,shadowRecord,verdictText} from './fea-core-shadow.mjs';

const POLL_MS=1000;
const WORKER_URL=new URL('./fea-core-shadow-worker.mjs',import.meta.url);

/** Solves one case on fea-core: module worker first, main thread if no worker starts. */
export function solveOnFeaCore(solver,input){
 return new Promise(resolve=>{
  const mainThread=async()=>{
   try{const {FeaCoreClA1}=await import('./fea-core-shadow-engine.mjs');
    try{resolve({result:FeaCoreClA1.runClA1(solver,input),bundle:FeaCoreClA1.BUNDLE,execution:'Main-thread fallback'});}
    catch(e){resolve({error:e.message,bundle:FeaCoreClA1.BUNDLE,execution:'Main-thread fallback'});}}
   catch(e){resolve({error:'fea-core bundle could not load: '+e.message,execution:'Not run'});}
  };
  let worker;
  try{worker=new Worker(WORKER_URL,{type:'module'});}catch{mainThread();return;}
  worker.onmessage=e=>{worker.terminate();resolve({...e.data,execution:'Dedicated worker'});};
  worker.onerror=e=>{e.preventDefault?.();worker.terminate();mainThread();};
  worker.postMessage({solver,input});
 });
}

function buildPanel(doc,host){
 const box=doc.createElement('section');box.className='catalogue-card fea-core-shadow';box.dataset.feaCoreShadow='';
 const add=(p,t,s)=>{const e=doc.createElement(t);if(s!==undefined)e.textContent=s;p.append(e);return e;};
 add(box,'h3','fea-core shadow check (optional)');
 add(box,'p','When ticked, every check you solve is solved again on the shared fea-core engine (Advanced_Analysis, pinned version) and each output value is compared. CL-A1\'s own result stays the result of record; this is a code-to-code comparison, not physical validation.');
 const label=add(box,'label'),toggle=add(label,'input');toggle.type='checkbox';toggle.dataset.feaCoreShadowToggle='';
 label.append(' Also solve on fea-core and compare');
 const status=add(box,'p','Off. Nothing is sent to fea-core.');status.setAttribute('role','status');
 const table=add(box,'table');table.className='fea-master-status';table.hidden=true;
 const head=add(table,'tr');for(const t of ['Failure check','fea-core solver','Comparison'])add(head,'th',t);
 const rows={};
 for(const [id,,name] of CHECKS){const tr=add(table,'tr');add(tr,'th',name);add(tr,'td',FEA_CORE_SOLVER[id]);rows[id]=add(tr,'td','Not solved yet');}
 const bar=add(box,'div');bar.className='bar';bar.hidden=true;
 const download=add(bar,'button','Download comparison receipt');download.type='button';
 host.append(box);
 return {box,toggle,status,table,rows,bar,download};
}

function detail(doc,record){
 const d=doc.createElement('details'),s=doc.createElement('summary');s.textContent=verdictText(record);d.append(s);
 if(record.listed?.length){const pre=doc.createElement('pre');pre.textContent=record.listed.map(m=>`${m.path}: CL-A1 ${m.clA1}, fea-core ${m.feaCore} (limit ${m.limit})`).join('\n');d.append(pre);}
 const p=doc.createElement('p');p.textContent=`Values compared: ${record.values??0}. fea-core ${record.engine?.version??'?'} at ${record.engine?.commit?.slice(0,7)??'?'} · ${record.execution}.`;d.append(p);
 return d;
}

/** Wires the shadow check into the All inputs tab. Returns a small handle for tests and tools. */
export function setupFeaCoreShadow(doc,{host=doc.getElementById('fea-master-panel'),solve=solveOnFeaCore,port=templatePort}={}){
 if(!host)return null;
 const ui=buildPanel(doc,host),seen=new Map(),records=new Map();let timer=null,generation=0,queue=Promise.resolve();
 const render=()=>{
  const done=[...records.values()].filter(r=>r!=='running'),stopped=done.filter(r=>r.verdict==='NOT_CONVERGED').length,fails=done.filter(r=>!['IDENTICAL','PASS','NEAR_ZERO','PATH_DIFFERS','BOTH_REFUSED','NOT_CONVERGED'].includes(r.verdict)).length;
  for(const [id] of CHECKS){const r=records.get(id),cell=ui.rows[id];cell.replaceChildren();if(r==='running')cell.textContent='Solving on fea-core…';else if(r)cell.append(detail(doc,r));else cell.textContent=seen.get(id)?'Waiting':'Not solved yet';}
  if(ui.toggle.checked)ui.status.textContent=done.length?`Compared ${done.length} check(s); ${fails} differ${stopped?`, ${stopped} did not converge in one or both codes`:''}. Solve checks here or on their tabs to compare more.`:'On. Solve any check and its result is compared on fea-core.';
 };
 const compare=(id,clA1,input)=>{
  const g=generation;records.set(id,'running');render();
  queue=queue.then(()=>g!==generation?null:solve(FEA_CORE_SOLVER[id],structuredClone(input)).then(out=>{
   if(g!==generation||seen.get(id)!==clA1)return;
   records.set(id,{...shadowRecord(id,input,clA1,out.error?{error:out.error}:out.result,out.bundle),execution:out.execution});render();
  }));
 };
 const poll=()=>{
  for(const [id] of CHECKS){
   const p=port(doc,id),r=p?.result?.()??null;if(r===seen.get(id))continue;
   seen.set(id,r);if(!r){records.delete(id);continue;}
   compare(id,r,p.getCase());
  }
  render();
 };
 const stop=()=>{clearInterval(timer);timer=null;generation++;seen.clear();records.clear();};
 ui.toggle.addEventListener('change',()=>{
  stop();ui.table.hidden=ui.bar.hidden=!ui.toggle.checked;
  if(ui.toggle.checked){timer=setInterval(poll,POLL_MS);poll();}else ui.status.textContent='Off. Nothing is sent to fea-core.';
  render();
 });
 ui.download.onclick=()=>{
  const receipt={schema:SHADOW_SCHEMA,authority:SHADOW_AUTHORITY,checks:Object.fromEntries([...records].filter(([,r])=>r!=='running'))};
  const url=URL.createObjectURL(new Blob([JSON.stringify(receipt,null,2)],{type:'application/json'})),a=doc.createElement('a');
  a.href=url;a.download='cl-a1-fea-core-shadow.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 return {enabled:()=>Boolean(ui.toggle.checked),records:()=>new Map(records),poll,stop};
}
