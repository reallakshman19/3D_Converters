/* Traceable, read-only benchmark records; no writes to the design workspaces. */
const PURecordInspector=(()=>{
'use strict';
const copy=x=>JSON.parse(JSON.stringify(x)),exact=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sourceBase="https://github.com/reallakshman19/3D_Converters/blob/fe86cd0e9e64758dd0b927da21e2b62d3fba2840/converters/engineering-calculations/supports/pu-a1-r10.html",referenceCode="https://github.com/reallakshman19/3D_Converters/blob/2103a20f25368225429b5fb3732771d2dfefd792/converters/engineering-calculations/supports/pu-a1-external/mechanism-verification.js";
const method=(name,lines)=>({name,url:sourceBase+lines});
const textNum=v=>String(v??'Not assessed');
const signed=(app,ref)=>ref===0?null:100*(app-ref)/Math.abs(ref);
const keys={
 d_mm:'Nominal bolt diameter (mm)',K:'Nut factor (dimensionless)',torque_Nm:'Tightening torque (N·m)',rod_in:'Rod diameter (in)',width_in:'Effective source lever (in)',bolts:'U-bolt count',torque_lbft:'Tightening torque (lbf·ft)',mu:'Friction coefficient',Du:'Source design factor',phi:'Source resistance factor',demand_lbft:'Applied moment (lbf·ft)',
 outer_in:'Outer radius (in)',inner_in:'Inner radius (in)',internal_psi:'Internal pressure (psi)',external_psi:'External pressure (psi)',E_psi:'Elastic modulus (psi)',ends:'Pressure-end condition',
 R:'Outer radius (mm)',t:'Wall thickness (mm)',B:'Ring width (mm)',E:'Elastic modulus (MPa)',P:'Applied force (N)',harmonics:'Fourier harmonics',theta:'Prescribed rotation (rad)',Kf:'Flange rotational stiffness (N·mm/rad)',Kr:'Rod rotational stiffness (N·mm/rad)',k:'Contact stiffness (N/mm³)',ri:'Inner bearing radius (mm)',ro:'Outer bearing radius (mm)',
 d:'Section diameter (mm)',N:'Axial force (N)',V:'Shear force (N)',M:'End moment (N·mm)',r:'Crown centreline radius (mm)',studyStress_MPa:'Study stress (MPa)',L:'Cantilever length (mm)',b:'Section width (mm)',h:'Section depth (mm)',F:'Tip load (N)',delta:'Prescribed tip displacement (mm)',specimen:'Specimen',D_in:'Reported diameter (in)',wall_in:'Wall thickness (in)',supplier_E_ksi:'Supplier modulus (ksi)',force_lbf:'Applied force (lbf)',ring:'Ring specimen',mp:'Measurement location',P_N:'Diametral load (N)',outerRadius_mm:'Outer radius (mm)',innerRadius_mm:'Inner radius (mm)',width_mm:'Ring width (mm)',E_MPa:'Nominal elastic modulus (MPa)'};
const castKeys={specimen:'Ring specimen',inside_in:'Inside diameter (in)',outside_in:'Outside diameter (in)',width_in:'Axial specimen width (in)',baselineLoad_lbf:'Measurement baseline load (lbf)',appliedLoad_lbf:'Applied test load (lbf)',incrementalForce_N:'Incremental radial force per load point (N)',E_MPa:'Independent coupon modulus (MPa)',harmonics:'Fourier harmonics'};
const displayKey=(r,k)=>(r.kind==='cast'?castKeys[k]:null)||keys[k]||k;
const pick=(obj,names)=>Object.fromEntries(names.map(k=>[k,obj[k]]));
function build(data,s){
 const records=[],source=(id,c={})=>{const x=data.sources.find(x=>x.id===id);if(!x)throw Error('Source not found: '+id);return {id,name:x.name,url:c.url||x.url,locator:c.locator||x.locator};};
 const add=(r)=>{if(records.some(x=>x.id===r.id))throw Error('Duplicate benchmark ID '+r.id);if(r.kind!=='observation'&&!Number.isFinite(s.values[r.id]))throw Error('Missing verified value '+r.id);records.push({...r,recordedApp:r.kind==='observation'?null:s.values[r.id]});};
 // Build from the immutable, exact-head input snapshot, not the live result table.
 for(const c of s.sourceInputs.cases)for(const variant of ['table','prose']){
  const torque=variant==='table'?c.tableTorque_Nm:c.proseTorque_Nm;
  add({id:c.id+'-'+variant,kind:'preload',caseId:c.id,variant,source:source(c.source),method:method('RG.preload','#L1346-L1348'),basis:'Conditional measured preload — source torque conflict',quantity:'Axial bolt preload',unit:'kN',inputs:{d_mm:c.d_mm,K:c.K,torque_Nm:torque},reference:c.measured_kN,fixture:copy(c),explanation:'Straight M12 bolt; source table and prose disagree. This is the '+variant+' interpretation only. No measured U-bolt preload or pickup capacity.',formula:'P = T/(K × d); with T in N·m and d in mm, P in kN = '+torque+' / ('+c.K+' × '+c.d_mm+').',referenceNote:'Measured joint preload from Table 1; published theoretical value '+c.publishedTheory_kN+' kN. Alternate torque interpretation remains a separate record.'});
 }
 for(const c of s.sourceInputs.slipCases)add({id:c.id,kind:'slip',source:source(c.source,c),method:method('RG.preload + frictionReference','#L1145-L1148'),basis:'Published analytical identity — source lever only',quantity:'Source-factored resisting moment',unit:'lbf·ft',inputs:pick(c,['rod_in','width_in','bolts','torque_lbft','K','mu','Du','phi','demand_lbft']),reference:c.publishedMoment_lbft,fixture:copy(c),explanation:'Two legs per U-bolt; source leg width is the effective moment arm, not a verified carrier radius. Design factors apply only to this benchmark, not the nonlinear pickup solver.',formula:'P_leg = 12T/(K d) = '+textNum(12*c.torque_lbft/(c.K*c.rod_in))+' lbf; C = 2 n P_leg; M_raw = μ × C × width / 12; M_source = M_raw × Du × φ.',referenceNote:'Published filing resistance, not measured slip torque. Published leg preload '+c.publishedForce_lbf+' lbf; usage '+c.publishedUsage+'.'});
 for(const c of s.sourceInputs.pressureCases)add({id:c.id,kind:'pressure',source:source(c.source,c),method:method('RGSolver.carrierAudit','#L1442-L1455'),basis:'Published FEA verification — pressure only',quantity:'Inner hoop stress',unit:'psi',inputs:pick(c,['outer_in','inner_in','internal_psi','external_psi','E_psi','ends']),reference:c.fea_psi,fixture:copy(c),explanation:'Thick cylinder under internal/external pressure with no contact loads. No local shell, ovalization, collapse or buckling assessment.',formula:'σθ(a) = [pi(a²+b²) − 2po b²]/(b²−a²); a = '+c.inner_in+' in, b = '+c.outer_in+' in. Compression is negative.',referenceNote:'Published FEA table; independent Lamé theory '+c.theory_psi+' psi'+(c.alternateFEA_psi!==undefined?'; alternate narrative FEA '+c.alternateFEA_psi+' psi':'')+'.'});
 for(const r of s.mechanismRows){
  const family=r.id.split('-')[0],i=r.inputs;
  let d;
  if(family==='RING')d={method:method('carrierAudit','#L1456-L1479'),explanation:'Two diametrically opposed radial point forces, zero internal/external pressure, open ends and no tangential contact load. Elastic thin-ring displacement screen; not a 3D saddle or collapse test.',formula:'Rm = R − t/2; I = B t³/12; diameter spread = (π/4 − 1/2) P Rm³/(EI). Rm = '+textNum(i.R-i.t/2)+' mm; I = '+textNum(i.B*i.t**3/12)+' mm⁴.',referenceNote:'Independent Castigliano closed form; Fourier discretization '+i.harmonics+' harmonics.'};
  if(family==='SEAT')d={method:method('transverseSeat','#L1385-L1401'),explanation:'Annular unilateral elastic pressure with finite flange/rod rotational stiffness. Pressure cannot be tensile; lift-off reduces contact area.',formula:'A = π(ro²−ri²); p(x) = max(0, p₀ + k β x); ∫p dA = P; θ = β + M(1/Kf + 1/Kr). A = '+textNum(Math.PI*(i.ro**2-i.ri**2))+' mm².',referenceNote:'Independent 4096-strip area/moment quadrature with nested bisection. Not a measured nut-seat pressure profile.'};
  if(family==='SECTION')d={method:method('sectionChecks','#L1504-L1509'),explanation:(r.id==='SECTION-1'?'Curved crown fibre envelope. ':r.id==='SECTION-2'?'Straight gross shank. ':'Reduced thread-root diameter. ')+'Prescribed actions, not an assembly load; nominal elastic stress, not plastic fracture or fatigue.',formula:'A = πd²/4; I = πd⁴/64; τ = 4V/(3A); σeq = √[(|N|/A + |M|c)² + 3τ²]. '+(r.id==='SECTION-1'?'c from curved neutral-axis integral.':'c = (d/2)/I.')+' A = '+textNum(Math.PI*i.d**2/4)+' mm².',referenceNote:'Independent nominal-section calculation; curved neutral axis integrated with 16,384 strips. Mesh uses root diameter 12 mm and crown arc only for SECTION-1.'};
  if(family==='M1')d={method:method('RG.beam','#L1325-L1330'),explanation:'Rectangular elastic cantilever with prescribed tip displacement and rotation. Verifies corotational beam reaction, not local drilled-flange deformation.',formula:'I = b h³/12; δ = FL³/(3EI); θ = FL²/(2EI); expected tip reaction = F; root moment = FL. I = '+textNum(i.b*i.h**3/12)+' mm⁴.',referenceNote:'Independent Euler–Bernoulli small-displacement solution, including zero free-end moment.'};
  if(family==='CORNELL')d={method:method('carrierAudit','#L1456-L1479'),explanation:'Nonuniform composite ring; diameter convention and effective width uncertain. Supplier E=451 ksi is not fitted to these measurements. Alternate geometry retained in the detail.',formula:'K_loaded = P/(−2 w_min); convert N/mm to lbf/in. Mean-diameter interpretation: OD = D + t. Width = 2 in; P = 1 lbf.',referenceNote:'Measured specimen stiffness, Cornell Tables 6–7. Not a steel carrier or passing physical validation.'};
  if(family==='STEEL')d={method:method('carrierAudit','#L1456-L1479'),explanation:'Zero internal/external pressure, open ends, two opposed radial point loads and zero tangential load. Signed inner hoop at the loaded axis; two physical rings, three rotated gauge locations and two load levels. Nominal E=200 GPa, no fitted modulus, no 3D bridge/axial-strain reconstruction.',formula:'εθ = (N/A − M/Z)/E × 10⁶ µε. OD = 2R; t = R − ri. Two opposed loads P = '+i.P_N+' N; t = '+(i.outerRadius_mm-i.innerRadius_mm)+' mm.',referenceNote:'Measured gauge value, Table 2; source nominal ANSYS 144 µε at 16 kN. Model discrepancy remains visible.'};
  if(!d)throw Error('Unknown mechanism record '+r.id);
  add({id:r.id,kind:'mechanism',source:{name:r.source?'Published reference':'Independent derivation / executable reference',url:r.source||referenceCode,locator:r.locator||'Executable benchmark: '+r.id+'; independent calculation'},basis:r.basis,quantity:r.quantity,unit:r.unit,inputs:copy(r.inputs),reference:r.reference,recordedDetails:r.detail??null,...d});
 }
 for(const r of s.observations)add({id:r.id,kind:'observation',source:{name:'Published observation / source lead',url:r.source,locator:r.locator},method:{name:r.method,url:r.method.includes('sectionChecks')?sourceBase+'#L1504-L1509':r.method.includes('frictionReference')?sourceBase+'#L1145-L1148':r.method.includes('transverseSeat')?sourceBase+'#L1385-L1401':r.method.includes('carrierAudit')?sourceBase+'#L1442-L1479':null},basis:r.status,quantity:r.observed,unit:null,inputs:null,reference:null,explanation:r.reason,formula:null,referenceNote:'Observation only: no complete comparable input set or calculated result.'});
 if(records.length!==Object.keys(s.values).length+s.observations.length)throw Error('Snapshot count mismatch');
 if(s.castResearch){
  const cast=s.castResearch;
  for(const c of cast.rows){const trial=cast.trials.find(t=>t.id===c.id);if(!trial)throw Error('Missing independent trial '+c.id);
   if(records.some(x=>x.id===c.id))throw Error('Duplicate cast record');
   records.push({id:c.id,kind:'cast',source:{name:'US government cast-steel experiment',url:c.source,locator:c.locator},method:{name:'carrierAudit',url:c.methodUrl},basis:'Conditional physical domain study — thick ring',quantity:c.quantity,unit:'mm',inputs:copy(c.inputs),reference:c.reference,recordedApp:c.app,explanation:c.scope+' Actual t/rm = '+c.thinness_t_over_rm.toFixed(3)+'; production thin-ring warning threshold is 0.1.',formula:'P = (test force − 1,000 lbf baseline) × 4.4482216152605; Rm = (Do + Di)/4; I = B t³/12; midline spread = (π/4 − 1/2) P Rm³/(EI).',referenceNote:'Outer and inner diameter readings are distinct. Coupon secant E is independent of ring measurements. No contact width or Poisson ratio measured. Source table text recovered; original page screenshot not available.',recordedDetails:copy(c),trial:copy(trial),evidence:copy(cast.evidence)});
  }
  for(const c of cast.observations){if(records.some(x=>x.id===c.id))throw Error('Duplicate observation');
   records.push({id:c.id,kind:'observation',source:{name:'Published observation / source lead',url:c.url,locator:c.locator},method:{name:c.method,url:c.method.includes('transverseSeat')?sourceBase+'#L1385-L1401':c.method.includes('frictionReference')?sourceBase+'#L1145-L1148':sourceBase+'#L1504-L1509'},basis:'Observation / source lead only',quantity:c.observed,unit:null,inputs:null,reference:null,recordedApp:null,explanation:c.limitation,formula:null,referenceNote:'No complete comparable physical fixture or calculated prediction.',evidence:copy(cast.evidence)});
  }
 }
 return records;
}
function mount({panel,data,snapshot,el,table,calculate,slip,pressure,runMechanisms,runCast,download}){
 const records=build(data,snapshot),byId=new Map(records.map(r=>[r.id,r])),metadata=pick(snapshot,['schema','productionCommit','solverCommit','run','artifact','artifactSha256','evidenceUrl','ciUrl','referenceCodeUrl','sourceDataUrl']);
 let loaded=null,receipt=null,revision=0;
 const box=el('section');box.id='ext-record-inspector';box.className='notice';box.style.cssText='margin:12px 0;max-width:100%;overflow-wrap:anywhere';
 
 const desktopStyle=el('style');desktopStyle.textContent=`
#ext-record-inspector .pu-record-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:22px;align-items:start;margin-top:14px}
#ext-record-inspector .pu-record-grid>div{min-width:0}
#ext-record-inspector .pu-record-figure{margin:0;padding:12px;border:1px solid #9aafc1;border-radius:9px;background:#f8fafc;color:#203247;box-sizing:border-box}
#ext-record-inspector .pu-record-figure svg{display:block;width:100%;height:auto}
#ext-record-inspector .pu-record-figure figcaption{font-size:13px;line-height:1.5;margin:9px 0;color:#33495e}
#ext-record-inspector .pu-diagram-key{font-size:11px;line-height:1.5;color:#506479;border-top:1px solid #dbe5ee;padding-top:7px}
#ext-record-inspector .pu-record-grid h4{margin-top:4px}
#ext-record-inspector .pu-record-grid table{table-layout:fixed}
#ext-record-inspector .pu-record-grid td,#ext-record-inspector .pu-record-grid th{overflow-wrap:anywhere;vertical-align:top}
#ext-record-inspector .pu-record-result-strip{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:8px 0 14px}
#ext-record-inspector .pu-record-result-strip>div{border:1px solid #9aafc1;border-radius:7px;padding:8px;min-width:0}
#ext-record-inspector .pu-record-result-strip strong{display:block;font-size:19px;overflow-wrap:anywhere}
#ext-record-inspector .pu-record-result-strip small{display:block;line-height:1.35}
@media(max-width:820px){#ext-record-inspector .pu-record-grid{grid-template-columns:minmax(0,1fr)}}
`;box.append(desktopStyle);
 const header=el('h3','Traceable benchmark records — load and check');
 const help=el('p','Select an immutable evidence record, load its exact fixture, then check it with the current calculation routine. A reproduced calculation does not mean agreement with a physical test. Observation-only records have no calculation to replay. Your design case is never changed.');
 const label=el('label','Benchmark record');label.htmlFor='ext-record-select';
 const select=el('select');select.id='ext-record-select';select.style.cssText='width:100%;max-width:100%';
 const empty=el('option','Select a benchmark record');empty.value='';select.append(empty);
 for(const group of [['preload','Measured preload'],['slip','Analytical slip'],['pressure','Published FEA'],['mechanism','Mechanism comparisons'],['cast','Thick-ring physical research'],['observation','Observation only']]){const g=el('optgroup');g.label=group[1];for(const r of records.filter(r=>r.kind===group[0])){const o=el('option',r.id+' — '+r.quantity);o.value=r.id;g.append(o);}select.append(g);}
 const controls=el('div');controls.className='actions';controls.style.flexWrap='wrap';
 const load=el('button','Load record'),check=el('button','Check loaded record'),save=el('button','Export loaded record JSON');
 for(const b of [load,check,save])b.type='button';load.id='ext-load-record';check.id='ext-check-record';save.id='ext-export-record';load.disabled=check.disabled=save.disabled=true;
 controls.append(load,check,save);
 const status=el('p','No record loaded.');status.id='ext-record-status';status.setAttribute('aria-live','polite');
 const details=el('div');details.id='ext-record-detail';box.append(header,help,label,select,controls,status,details);panel.append(box);
 const a=(name,url)=>{const x=el('a',name);x.href=url;x.target='_blank';x.rel='noopener noreferrer';return x;};
 const wrap=t=>{const w=el('div');w.style.cssText='overflow-x:auto;max-width:100%';w.append(t);return w;};
 const line=(title,body)=>{const p=el('p'),b=el('strong',title+': ');p.append(b,document.createTextNode(body));return p;};
 function render(){
  details.replaceChildren();if(!loaded)return;const r=loaded,recordEvidence=r.evidence||metadata;
  details.append(el('h4',r.id+' — '+r.quantity),line('Evidence class',r.basis),line('What this checks',r.explanation));
  const prov=el('p');prov.append(a('Original source / derivation',r.source.url),document.createTextNode(' · '+r.source.name+' · '+r.source.locator));details.append(prov);
  const ml=el('p');ml.append(document.createTextNode('Production method: '),r.method.url?a(r.method.name,r.method.url):document.createTextNode(r.method.name+' — applicability only'));details.append(ml);
  const ev=el('p');ev.append(a('Exact tested commit','https://github.com/reallakshman19/3D_Converters/commit/'+recordEvidence.productionCommit),document.createTextNode(' · '+recordEvidence.productionCommit.slice(0,12)+' · '),a('CI run',recordEvidence.ciUrl),document.createTextNode(' · '),a('Archived evidence ZIP',recordEvidence.evidenceUrl),document.createTextNode(' · '),a('Reference implementation',recordEvidence.referenceCodeUrl));details.append(ev);
  const audit=el('details');audit.append(el('summary','Evidence identity / artifact digest'),line('Full tested commit',recordEvidence.productionCommit),line('Solver commit',recordEvidence.solverCommit),line('CI run / artifact',recordEvidence.run+' / '+recordEvidence.artifact),line('Archive SHA-256',recordEvidence.artifactSha256),a('Original source input file',recordEvidence.sourceDataUrl));details.append(audit);
  const grid=el('div');grid.className='pu-record-grid';const visual=el('div'),body=el('div');visual.append(PURecordDiagram.mount(r,receipt));grid.append(visual,body);details.append(grid);
  if(r.kind!=='observation'){const strip=el('div');strip.className='pu-record-result-strip';const compact=v=>Number.isFinite(v)?Number(v.toPrecision(6)).toString():'Not run';for(const [k,v] of [['Reference',compact(r.reference)+' '+r.unit],['Recorded app',compact(r.recordedApp)+' '+r.unit],['Signed discrepancy',r.reference===0?'Undefined':compact(signed(r.recordedApp,r.reference))+' %']]){const item=el('div');item.append(el('small',k),el('strong',v));strip.append(item);}visual.append(strip);}
  if(r.inputs){body.append(el('h4','Exact loaded inputs'),wrap(table(['Parameter','Value'],Object.entries(r.inputs).map(([k,v])=>[displayKey(r,k),textNum(v)]))),line('Calculation method',r.formula),line('Reference basis',r.referenceNote));const raw=el('details');raw.append(el('summary','Exact machine-readable loaded fixture'),el('pre',JSON.stringify(r.fixture||r.inputs,null,2)));raw.lastChild.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';body.append(raw);}
  if(r.kind==='observation'){body.append(line('Reported observation',r.quantity),line('Why no comparison',r.referenceNote));return;}
  const observed=receipt?.app,err=receipt?.externalError_pct;
  body.append(el('h4','Reference, recorded result and live check'),wrap(table(['Quantity','Value'],[['Reference / published '+r.quantity,textNum(r.reference)+' '+r.unit],['Recorded app result (tested checkpoint)',textNum(r.recordedApp)+' '+r.unit],['Recorded signed error vs reference',r.reference===0?'Undefined for zero reference':textNum(signed(r.recordedApp,r.reference))+' %'],['Live rerun',receipt?textNum(observed)+' '+r.unit:'Not run'],['Signed error vs reference',receipt?(err===null?'Undefined for zero reference':textNum(err)+' %'):'Not run'],['Difference vs recorded app',receipt?textNum(receipt.deltaFromRecorded)+' '+r.unit:'Not run']])));
  if(receipt){body.append(line('Replay interpretation',receipt.reproduced?'Exact recorded numerical result reproduced; source applicability and external discrepancy are unchanged.':'Recorded value or fixture differs from this rerun. Inspect before treating as reproduced.'),line('Physical interpretation',r.basis.startsWith('Conditional')?'Conditional comparison only; a reproduced calculation is not an experimental acceptance.':'Component-level calculation check only; no complete PU-A1 capacity validation.'));const d=el('details');d.append(el('summary','Live calculation output / intermediate values'),el('pre',JSON.stringify(receipt.calculation,null,2)));d.lastChild.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';body.append(d);}
  if(r.trial){const t=r.trial,d=el('div'),short=v=>Number.isFinite(v)?Number(v.toPrecision(7)).toString():'Not assessed';d.className='notice pu-continuum-trial';d.append(el('h4','Independent continuum research — not production capacity'),line('Trial inputs','Plane stress; ν = '+t.inputs.nu+'; contact half-angle '+t.inputs.patch_deg+'°; '+t.inputs.nr+' × '+t.inputs.nt+' Q4 mesh. These are explicit unmeasured sensitivity trials, not fitted defaults.'),wrap(table(['Surface / model','Measured (mm)','Trial (mm)','Signed discrepancy'],[['Outer',short(t.outerMeasured_mm),short(t.trialPlaneStressOuter_mm),short(t.outerError_pct)+' %'],['Inner',short(t.innerMeasured_mm),short(t.trialPlaneStressInner_mm),short(t.innerError_pct)+' %']])),line('24 sensitivity configurations across two rings','This ring outer range '+t.trialOuterRange_mm.map(short).join(' – ')+' mm; inner range '+t.trialInnerRange_mm.map(short).join(' – ')+' mm.'),line('Research scope',t.model.scope),a('Independent continuum source',t.model.methodUrl),document.createTextNode(' · '),a('Research receipt',t.model.receiptUrl));if(receipt?.calculation?.continuumTrial)d.append(line('Live trial outer / inner',short(receipt.calculation.continuumTrial.outer_mm)+' / '+short(receipt.calculation.continuumTrial.inner_mm)+' mm'));visual.append(d);}
  if(r.recordedDetails){const d=el('details');d.append(el('summary','Original benchmark intermediate values and assumptions'),el('pre',JSON.stringify(r.recordedDetails,null,2)));d.lastChild.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';body.append(d);}
 }
 function loadId(id){const r=byId.get(id);if(!r)return;revision++;loaded=copy(r);receipt=null;select.value=id;load.disabled=false;save.disabled=false;check.disabled=r.kind==='observation';status.textContent=r.kind==='observation'?'Loaded observation '+id+' — no comparable calculation.':'Loaded '+id+' — exact source fixture, ready to check.';render();}
 select.onchange=()=>{revision++;loaded=null;receipt=null;details.replaceChildren();load.disabled=!select.value;check.disabled=save.disabled=true;status.textContent=select.value?'Selection changed; load this record to check.':'No record loaded.';};
 load.onclick=()=>loadId(select.value);
 async function replay(){
  if(!loaded||loaded.kind==='observation')return;const token=++revision,r=copy(loaded);receipt=null;check.disabled=true;save.disabled=true;status.textContent='Checking '+r.id+' with current production routine…';render();
  try{let actual,app,inputsMatch=true;
   if(r.kind==='preload'){actual=calculate(r.fixture,r.inputs.torque_Nm);app=actual.app_kN;}
   else if(r.kind==='slip'){actual=slip(r.fixture);app=actual.sourceFactored_lbft;}
   else if(r.kind==='pressure'){[actual]=await pressure([r.fixture]);app=actual.app_psi;}
   else if(r.kind==='cast'){const run=await runCast(r.id,r.trial);actual=run.row;app=actual.app;inputsMatch=exact(actual.inputs,r.inputs)&&actual.reference===r.reference;actual={...actual,continuumTrial:run.continuumTrial};}
   else {const suite=await runMechanisms();actual=suite.rows.find(x=>x.id===r.id);if(!actual)throw Error('Record missing in current mechanism run');app=actual.app;inputsMatch=exact(actual.inputs,r.inputs)&&actual.reference===r.reference;actual={...actual,suiteChecks:{passed:suite.passed,total:suite.total}};}
   if(!Number.isFinite(app))throw Error('Non-finite live calculation');
   if(token!==revision)return;receipt={schema:'PU-A1-record-check-1',recordId:r.id,app,reference:r.reference,externalError_pct:signed(app,r.reference),recordedApp:r.recordedApp,deltaFromRecorded:app-r.recordedApp,inputsMatch,reproduced:inputsMatch&&app===r.recordedApp,calculation:actual,checkedAt:new Date().toISOString()};
   status.textContent=receipt.reproduced?'Checked '+r.id+' — recorded numerical result reproduced.':'Checked '+r.id+' — discrepancy from recorded calculation. Review inputs and output.';render();
  }catch(err){if(token===revision){receipt=null;status.textContent='Check failed for '+r.id+': '+err.message;render();}}
  finally{if(token===revision){check.disabled=false;save.disabled=false;}}
 }
 check.onclick=replay;
 const exportValue=()=>loaded?{schema:'PU-A1-traceable-record-1',evidence:copy(loaded.evidence||metadata),record:copy(loaded),check:receipt?copy(receipt):null}:null;
 save.onclick=()=>{const v=exportValue();if(v)download('PU-A1-'+loaded.id+'-record.json',JSON.stringify(v,null,2),'application/json');};
 function action(id,label='Load / check'){const b=el('button',label);b.type='button';b.dataset.recordId=id;b.onclick=()=>{loadId(id);box.scrollIntoView({block:'start'});check.disabled?save.focus():check.focus();};return b;}
 return {action,getRecords:()=>copy(records),getRecord:exportValue,metadata:copy(metadata),find:id=>byId.get(id),evidenceFor:id=>copy(byId.get(id)?.evidence||metadata)};
}
return {build,mount};
})();
