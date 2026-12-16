/* PU-A1 external evidence workspace. Reuses production RG.preload; no solver clone. */
(()=>{
'use strict';
const data=JSON.parse(document.getElementById('pu-ext-data').textContent);
const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
const fmt=(v,n=3)=>Number.isFinite(v)?(Math.abs(v)<0.5*10**(-n)?0:v).toFixed(n):'Not assessed';
const nav=document.querySelector('main > nav'),tab=el('button','External Benchmarks');
tab.id='ext-main-tab';tab.type='button';tab.setAttribute('role','tab');tab.setAttribute('aria-controls','ext-workspace');tab.setAttribute('aria-selected','false');tab.tabIndex=-1;nav.insertBefore(tab,document.getElementById('a8calcjump'));
const panel=el('section');panel.id='ext-workspace';panel.hidden=true;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',tab.id);document.querySelector('main').append(panel);
const notice=el('p','Published experiments are not interchangeable with PU-A1. Only source-matched component comparisons have a numerical app result; incompatible or inaccessible reports remain unassessed. No capacity or full-system validation claim.');notice.className='notice';
panel.append(el('h2','External benchmarks — published evidence'),notice);
const actions=el('div');actions.className='actions';const run=el('button','Run published comparisons'),save=el('button','Export benchmark JSON'),csv=el('button','Export comparison CSV');[run,save,csv].forEach(b=>b.type='button');save.disabled=csv.disabled=true;actions.append(run,save,csv);panel.append(actions);
const summary=el('p','Run the measured preload, analytical slip and published FEA pressure comparisons using production routines.');summary.id='ext-summary';summary.setAttribute('aria-live','polite');panel.append(summary);
const scroll=el('div');scroll.style.cssText='overflow-x:auto;max-width:100%';panel.append(scroll);
const scope=el('div');scope.id='ext-register';panel.append(el('h3','Source and applicability register'),scope);
function table(headers,rows){const t=el('table'),h=t.createTHead().insertRow();headers.forEach(x=>h.append(el('th',x)));const body=t.createTBody();rows.forEach(r=>{const tr=body.insertRow();r.forEach(x=>{const td=el('td');if(x instanceof Node)td.append(x);else td.textContent=String(x);tr.append(td);});});return t;}
for(const src of data.sources){const card=el('details');card.dataset.source=src.id;card.append(el('summary',src.id+' — '+src.name),el('p',src.kind+' · '+src.locator));const a=el('a','Open original source');a.href=src.url;a.target='_blank';a.rel='noopener noreferrer';card.append(a,el('p',src.scope));if(src.observations.length){const box=el('div');box.style.cssText='overflow-x:auto;max-width:100%';box.append(table(['Reported quantity','Value','Unit','Basis'],src.observations));card.append(box);}scope.append(card);}
const snapshot=JSON.parse(document.getElementById('pu-ext-records').textContent);
const inspector=PURecordInspector.mount({panel,data,snapshot,el,table,calculate,slip,pressure,runMechanisms,runCast,download});
// Keep the compact inspector ahead of the long comparison tables.
panel.insertBefore(document.getElementById('ext-record-inspector'),scroll);
const measured=PUAccuracy.mountMeasured({panel,el,table});panel.insertBefore(measured,scroll);
function caseLink(c){const a=el('a',c.id);a.href=c.url||data.sources.find(s=>s.id===c.source).url;a.target='_blank';a.rel='noopener noreferrer';a.title=c.locator||data.sources.find(s=>s.id===c.source).locator;return a;}
let result=null;
function calculate(c,torque){if(![c.d_mm,c.K,torque,c.measured_kN].every(Number.isFinite)||c.d_mm<=0||c.K<=0||torque<0||c.measured_kN<=0)throw new Error('Invalid explicit source input');
 // Only nominal diameter, nut factor and torque enter this production calculation. No thread geometry or material is inferred.
 const q={geometry:{rod_d:c.d_mm},materials:{},preload:{method:'torque',torque_Nm:torque,K:c.K,left_N:null,right_N:null}};
 const P=RG.preload(q).P/1000;if(!Number.isFinite(P))throw new Error('Production preload is not finite');return {torque_Nm:torque,app_kN:P,measured_kN:c.measured_kN,error_pct:100*(P-c.measured_kN)/c.measured_kN};}
// Source unit conversions: exact inch and pound-force definitions.
const IN=25.4, LBF=4.4482216152605, LBFT=LBF*12*IN, PSI=LBF/(IN*IN);
function slip(c){
 const P=RG.preload({geometry:{rod_d:c.rod_in*IN},materials:{},preload:{method:'torque',torque_Nm:c.torque_lbft*LBFT/1000,K:c.K,left_N:null,right_N:null}}).P;
 const C=2*c.bolts*P;
 // Source effective lever, NOT assumed carrier radius/diameter. Pure moment, no pickup payload/deadweight.
 const base=frictionReference({mu:c.mu},c.width_in*IN,C,0,c.demand_lbft*LBFT,0,0);
 const factored=base.Mr*c.Du*c.phi/LBFT,unfactored=base.Mr/LBFT;
 return {...c,appForce_lbf:P/LBF,unfactored_lbft:unfactored,sourceFactored_lbft:factored,usage:c.demand_lbft/factored,error_pct:100*(factored-c.publishedMoment_lbft)/c.publishedMoment_lbft,status:'Analytical component identity only; not nonlinear pickup capacity'};
}
async function pressure(cases){
 // Execute the actual embedded production worker kernel in an isolated worker.
 // The only added handler invokes the existing carrierAudit with no contact loads.
 const original=document.getElementById('rg-worker-source').textContent;
 const handler=`\nself.onmessage=e=>{try{const rows=e.data.map(x=>RGSolver.carrierAudit(x,[]));postMessage({rows});}catch(err){postMessage({error:String(err)});}};`;
 const url=URL.createObjectURL(new Blob([original,handler],{type:'text/javascript'}));let worker;
 try{worker=new Worker(url);const inputs=cases.map(c=>({geometry:{carrier_od:2*c.outer_in*IN,carrierWall:(c.outer_in-c.inner_in)*IN,carrierPi:c.internal_psi*PSI,carrierPo:c.external_psi*PSI,carrierPressureEnds:c.ends},materials:{carrierE:c.E_psi*PSI}}));
 const audits=await new Promise((resolve,reject)=>{worker.onmessage=e=>e.data.error?reject(new Error(e.data.error)):resolve(e.data.rows);worker.onerror=e=>reject(new Error(e.message));worker.postMessage(inputs);});
 return cases.map((c,i)=>{const a=audits[i],v=a.pressure.surfaces[0].hoop_MPa/PSI;return {...c,app_psi:v,app_MPa:v*PSI,theory_error_pct:100*(v-c.theory_psi)/Math.abs(c.theory_psi),fea_error_pct:100*(v-c.fea_psi)/Math.abs(c.fea_psi),radial_inner_psi:a.pressure.surfaces[0].radial_MPa/PSI,radial_outer_psi:a.pressure.surfaces[1].radial_MPa/PSI,axial_psi:a.pressure.axial_MPa/PSI,warnings:a.warnings,localAssessed:a.local!==null,status:'Published FEA verification — inner hoop stress only'};});
 }finally{worker?.terminate();URL.revokeObjectURL(url);}
}
async function runMechanisms(){
 const source=document.getElementById('rg-worker-source').textContent;
 const {benchmark,evidenceRegister}=PUMechanismVerification;
 const accuracySource='const steelSource='+JSON.stringify(PUAccuracy.steelSource)+';const series='+JSON.stringify(PUAccuracy.series)+';const bridge='+PUAccuracy.bridge.toString()+';'+ 'const voltageToBridge='+PUAccuracy.voltageToBridge.toString()+';const steelAudit='+PUAccuracy.steelAudit.toString()+';';
 // Dedicated benchmark worker, no mutation or blocking of the design workspace.
 const url=URL.createObjectURL(new Blob([accuracySource+'const benchmark='+benchmark.toString()+'; self.onmessage=e=>{try{postMessage({result:{...benchmark(e.data),gaugeAudit:steelAudit(e.data)}})}catch(err){postMessage({error:String(err)})}}'],{type:'text/javascript'}));
 let worker;
 try{worker=new Worker(url);const result=await new Promise((resolve,reject)=>{worker.onmessage=e=>e.data.error?reject(Error(e.data.error)):resolve(e.data.result);worker.onerror=e=>reject(Error(e.message));worker.postMessage(source);});return {...result,...evidenceRegister};}
 finally{worker?.terminate();URL.revokeObjectURL(url);}
}
function link(label,url){const a=el('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}
function mechanismTable(m){
 const d=el('section');d.id='ext-mechanisms';
 d.append(el('h3','Failure mechanisms — repository methods and evidence'),el('p','Component checks are not full-assembly capacity. Conditional composite and steel ring results retain actual discrepancy; observations without comparable inputs have no invented prediction.'),table(['Mechanism','Production method','Evidence scope'],m.methods.map(r=>[r.mechanism,link(r.method,r.url),r.scope])));
 d.append(el('h3','Independent and conditional physical comparisons'),table(['Case','Quantity','Unit','Reference','App','Error %','Basis','Record'],m.rows.map(r=>[r.source?link(r.id,r.source):r.id,r.quantity,r.unit,fmt(r.reference,5),fmt(r.app,5),fmt(r.error_pct,6),r.basis,inspector.action(r.id)])));
 d.append(el('h3','Physical observations — not matched predictions'),table(['Case','Mechanism','Observation','Applicability','Record'],m.physical.map(r=>[link(r.id,r.source),r.mechanism,r.observed,r.status+' — '+r.reason+' ('+r.locator+')',inspector.action(r.id,'Load evidence')])));
 d.append(el('p',m.passed+'/'+m.total+' verification checks passed. Conditional physical comparison discrepancies are not accuracy passes.'));
 return d;
}


async function runCast(id,trial){
 const source=document.getElementById('rg-worker-source').textContent,cast=snapshot.castResearch;
 const script='const investigate='+PUCastDomain.investigateWorker.toString()+';const solveAnnulus='+solveAnnulus.toString()+';self.onmessage=e=>{try{const result=investigate(e.data.source,e.data.inputs);let continuumTrial=null;if(e.data.trial){const t=e.data.trial,z=solveAnnulus(t.inputs),mult=e.data.force/t.inputs.P;continuumTrial={outer_mm:z.outer.spread_mm*mult,inner_mm:z.inner.spread_mm*mult,model:z};}postMessage({result,continuumTrial});}catch(err){postMessage({error:String(err)})}}';
 const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));let worker;
 try{worker=new Worker(url);const force=id?cast.rows.find(r=>r.id===id).inputs.incrementalForce_N:null;
 const a=await new Promise((resolve,reject)=>{worker.onmessage=e=>e.data.error?reject(Error(e.data.error)):resolve(e.data);worker.onerror=e=>reject(Error(e.message));worker.postMessage({source,inputs:cast.inputs,trial:trial||null,force});});
 return id?{row:a.result.rows.find(x=>x.id===id),continuumTrial:a.continuumTrial}:{...a.result,evidence:cast.evidence};
 }finally{worker?.terminate();URL.revokeObjectURL(url);}
}
function castTable(m){
 const d=el('section');d.id='ext-cast-research';d.append(el('h3','Thick-ring physical research — conditional comparisons'),el('p','Separate inner and outer diameter measurements; all six cases exceed the thin-ring model domain. The continuum alternative is a research trial, not a production replacement.'),table(['Case','Outer measured mm','Current app mm','Outer error %','Inner measured mm','Record'],m.rows.map(r=>[link(r.id,r.source),fmt(r.reference,5),fmt(r.app,5),fmt(r.error_pct,2),fmt(r.internalReference_mm,5),inspector.action(r.id)])),el('h3','Additional physical source investigations'),table(['Case','Observation','Limitations','Record'],m.additionalSources.map(r=>[link(r.id,r.url),r.observed,r.limitation,inspector.action(r.id,'Load evidence')])));return d;
}

async function execute(){const rows=data.cases.map(c=>({...c,table:calculate(c,c.tableTorque_Nm),prose:calculate(c,c.proseTorque_Nm),status:'Conditional — source torque conflict'}));const slipRows=data.slipCases.map(slip),pressureRows=await pressure(data.pressureCases);const mechanism=await runMechanisms(),castResearch=await runCast();return {schema:data.schema,baseline:data.baseline,engine:'RG.preload; frictionReference; embedded RGSolver.carrierAudit (production)',sources:data.sources,rows,slipRows,pressureRows,mechanism,castResearch,preloadSourceAudit:data.cases.map(c=>PUAccuracy.preloadAudit(c,calculate)),traceability:inspector.metadata,fullAssemblyValidated:false,conclusion:'Measured preload, conditional source-lever friction arithmetic and pressure-only FEA verification are separate. No full-system experimental accuracy claim.'};}
run.onclick=async()=>{run.disabled=true;save.disabled=csv.disabled=true;try{result=await execute();scroll.replaceChildren(el('h3','Measured preload — ambiguous source torque'),table(['Case','Table torque Nm','App kN','Measured kN','Error %','Prose torque Nm','App kN','Error %','Status','Table record','Prose record'],result.rows.map(r=>[r.id,r.table.torque_Nm,fmt(r.table.app_kN),fmt(r.measured_kN),fmt(r.table.error_pct,2),r.prose.torque_Nm,fmt(r.prose.app_kN),fmt(r.prose.error_pct,2),r.status,inspector.action(r.id+'-table'),inspector.action(r.id+'-prose')])),el('h3','Published analytical rotational slip — source lever only'),table(['Case','App preload lbf','Raw moment lb-ft','Source-factored lb-ft','Published lb-ft','Usage','Error %','Record'],result.slipRows.map(r=>[caseLink(r),fmt(r.appForce_lbf,2),fmt(r.unfactored_lbft,2),fmt(r.sourceFactored_lbft,2),fmt(r.publishedMoment_lbft,2),fmt(r.usage,3),fmt(r.error_pct,3),inspector.action(r.id)])),el('p','Source leg width is the effective lever for this algebraic comparison, not a verified carrier radius. Design factor is applied only in the benchmark adapter.'),el('h3','Published FEA — carrier internal/external pressure'),table(['Case','App hoop psi','Theory psi','FEA psi','App vs FEA %','Scope','Record'],result.pressureRows.map(r=>[caseLink(r),fmt(r.app_psi,3),r.theory_psi,r.fea_psi,fmt(r.fea_error_pct,3),r.status,inspector.action(r.id)])),el('p','Pressure stress only. External-pressure buckling, ring ovalization and saddle stress are not assessed.'));scroll.append(mechanismTable(result.mechanism),castTable(result.castResearch));summary.textContent=`${result.rows.length} measured component rows, ${result.rows.length*2} torque interpretations; ${result.slipRows.length} analytical filing comparisons (2 distinct configurations); ${result.pressureRows.length} FEA stress comparisons (3 distinct configurations). ${result.mechanism.rows.length} additional mechanism comparisons; ${result.castResearch.rows.length} conditional thick-ring comparisons; 0 full-assembly validations.`;save.disabled=csv.disabled=false;}catch(e){result=null;scroll.replaceChildren();summary.textContent='Calculation unavailable: '+e.message;}finally{run.disabled=false;}};
function download(name,text,type){const u=URL.createObjectURL(new Blob([text],{type}));const a=el('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
save.onclick=()=>{if(result)download('PU-A1-external-benchmarks.json',JSON.stringify(result,null,2),'application/json');};
csv.onclick=()=>{if(!result)return;const records=[['case','source','interpretation','quantity','unit','app','reference','error_pct','status']];for(const r of result.rows)for(const k of ['table','prose'])records.push([r.id,r.source,k,'preload','kN',r[k].app_kN,r.measured_kN,r[k].error_pct,r.status]);for(const r of result.slipRows)records.push([r.id,r.source,'source factored','moment','lbf-ft',r.sourceFactored_lbft,r.publishedMoment_lbft,r.error_pct,r.status]);for(const r of result.pressureRows)records.push([r.id,r.source,'published FEA','inner hoop stress','psi',r.app_psi,r.fea_psi,r.fea_error_pct,r.status]);for(const r of result.mechanism.rows)records.push([r.id,r.source||'Independent calculation',r.method,r.quantity,r.unit,r.app,r.reference,r.error_pct,r.basis]);for(const r of result.mechanism.physical)records.push([r.id,r.source,r.method,r.observed,'','','','',r.status+' — '+r.reason]);for(const r of result.castResearch.rows)records.push([r.id,r.source,r.method,r.quantity,r.unit,r.app,r.reference,r.error_pct,r.scope]);for(const r of result.castResearch.additionalSources)records.push([r.id,r.url,r.method,r.observed,'','','','',r.limitation]);records[0].push('record_id','source_url','source_locator','production_method_url','recorded_app','tested_commit');for(const row of records.slice(1)){const id=row[0].startsWith('SH-')?row[0]+'-'+row[2]:row[0],r=inspector.find(id);if(!r)throw Error('Missing traceable record '+id);row.push(id,r.source.url,r.source.locator,r.method.url||'',r.recordedApp??'',inspector.evidenceFor(id).productionCommit);}download('PU-A1-external-benchmarks.csv',records.map(r=>r.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\n'),'text/csv');};
const tabs=()=>[...nav.querySelectorAll('[role=tab]')];
function activate(){for(const b of tabs()){b.setAttribute('aria-selected',String(b===tab));b.tabIndex=b===tab?0:-1;const p=document.getElementById(b.getAttribute('aria-controls'));if(p)p.hidden=b!==tab;}panel.hidden=false;}
tab.onclick=activate;
nav.addEventListener('click',e=>{const b=e.target.closest('button');if(b&&b!==tab){panel.hidden=true;tab.setAttribute('aria-selected','false');tab.tabIndex=-1;} });
// Use the existing tab clicks to preserve each workspace's refresh and focus behavior.
nav.addEventListener('keydown',e=>{const list=tabs(),i=list.indexOf(e.target);if(i<0||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();e.stopImmediatePropagation();const j=e.key==='Home'?0:e.key==='End'?list.length-1:(i+(e.key==='ArrowRight'?1:-1)+list.length)%list.length;list[j].click();list.forEach((b,k)=>b.tabIndex=k===j?0:-1);list[j].focus();},true);
window.PUExternalBenchmarks={getResult:()=>structuredClone(result),getSources:()=>structuredClone(data.sources),getRecords:inspector.getRecords,getLoadedRecord:inspector.getRecord};
})();
