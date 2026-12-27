import {loadNominalSizes,loadDefaultLibrary,saveDefaultLibrary,forgetDefaultLibrary} from './default-catalogue.mjs';
import {formatTableNumber} from './display-number.mjs';
import {renderAssemblyMethod} from './service-method-view.mjs';
import {caseAuthority,mountCaseAuthority,registerEvidenceImporter} from './case-authority.mjs';
import {refreshDesignBenchmark} from './analytical-benchmark-check.mjs';
import {setupEmpiricalFEABenchmarks} from './empirical-fea-benchmark-view.mjs';
import {renderFEASharedInputs} from './fea-shared-inputs.mjs';
import {makeBenchmarkDesign} from './benchmark-design-load.mjs';
import {setupWorkbookBenchmarks} from './xlsx-benchmark-view.mjs';
import {setupVectorFriction} from './vector-friction-view.mjs';
import {setupJointContinuum} from './joint-continuum-view.mjs';
import {setupFrictionContinuum} from './friction-continuum-view.mjs';
import {setupLocalContinuum} from './local-continuum-view.mjs';
import {setupFEAGuide} from './fea-guide.mjs';
import {setupFEAMaster} from './fea-master-view.mjs';
import {setupFeaCoreShadow} from './fea-core-shadow-view.mjs';
import {renderMethodology} from './methodology-view.mjs';
import {renderStructuralCriteria} from './structural-criteria.mjs';
import {setupContactContinuum} from './contact-continuum-view.mjs';
import {setupSplitContinuum} from './split-continuum-view.mjs';
import {setupContinuumFEA} from './continuum-fea-view.mjs';
import {bindEngineeringInput} from './input-readiness.mjs';
import {renderEngineeringIllustrations} from './engineering-illustrations.mjs';
import {syncAssembly} from './design-basis.mjs';
import {applyAllHistory} from './historical-preset.mjs';
import {renderTorqueReconciliation} from './torque-reconciliation-view.mjs';
import {renderDesignBasis} from './design-basis-view.mjs';
import {populateSourceTrials} from './preliminary-inputs.mjs';
import {refreshTemplate} from './structural-template.mjs';
import {renderStructuralTemplate} from './structural-template-view.mjs';
import {renderServiceInputs} from './service-input-view.mjs';
import {followMaterialSeries,restoreSavedCatalogueOverrides} from './linked-inputs.mjs';
import {setupWorkspaceUI,showQuickResults,renderStrengthInputs} from './workspace-ui.mjs';
import {renderSourceReplay} from './empirical-replay-view.mjs';
import {renderEmpiricalCases} from './empirical-envelope-view.mjs';
import {renderEmpiricalBand,renderLegacyEmpirical,renderEmpiricalPlate,renderEmpiricalStability,showEmpiricalDesign} from './empirical-view.mjs';
import {renderEmpiricalComparison} from './empirical-comparison.mjs';
import {renderShoeNetwork,showShoeNetwork} from './shoe-network-view.mjs';
import {calculate} from './mechanics.mjs';
import {parseSource} from './source-data.mjs';
import {renderSourceControls,renderAppliedSource,renderSourceReport} from './source-view.mjs';
import {distributeTwoBands} from './distribution.mjs';
import {mountWorkbenchHandoff} from './workbench-handoff-view.mjs';
const $=id=>document.getElementById(id);
const blankBolt=()=>({mode:'force',k:null,area:null,loss:null,force:null,torque:null,prev:null,d:null,K:null,delta:null});
const blankBand=()=>({sourcePopulationPending:true,geometry:{},installation:{mode:'closure'},mu:null,splits:[[blankBolt()],[blankBolt()]]});
const empty=()=>({schema:'CL-A1.R02',serviceModel:'empirical',inputPopulationMode:'trial',assemblyBasis:'drawing',source:{},bands:[blankBand()],loads:{},offset:[null,null,null],section:{},welds:[],weldAllow:null});
let state=empty(), result=null, library=null, r50DefaultCatalogue=null, nominalSizes=[], nominalSizeState='loading';
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
let illustrationFrame;
function queueIllustrations(){cancelAnimationFrame(illustrationFrame);illustrationFrame=requestAnimationFrame(()=>{renderEngineeringIllustrations(document,state);renderMethodology(document,state,result)});}
function stale(){queueIllustrations();result=null;showQuickResults($('quick-results'),null,fmt);$('output').textContent='Inputs changed; calculate to refresh.';refreshDesignBenchmark(document,state,null)}
function field(host,obj,key,label,options){
 const l=el('label',label),i=el(options?'select':'input');i.setAttribute('aria-label',label);
 if(options){for(const [v,t] of options){const o=el('option',t);o.value=v;i.append(o)}}else{i.type='number';i.step='any'}
 i.value=obj[key]??'';i.addEventListener('input',()=>{obj[key]=i.value===''?null:options?i.value:Number(i.value);stale()});
 l.append(i);host.append(l);return bindEngineeringInput(i,obj,key);
}
function textField(host,obj,key,label){
 const l=el('label',label),i=el('input');i.setAttribute('aria-label',label);i.type='text';i.value=obj[key]??'';i.oninput=()=>{obj[key]=i.value;stale()};l.append(i);host.append(l);bindEngineeringInput(i,obj,key);
}
function fields(host,obj,defs){for(const [k,l] of defs)field(host,obj,k,l)}
function action(host,label,fn){const b=el('button',label);b.type='button';b.onclick=()=>{fn();stale();render()};host.append(b)}
function grid(host){const g=el('div');g.className='grid';host.append(g);return g}
const geometryFields=[['radius','Actual pipe outer radius (mm)'],['width','Band width (mm)'],['bandThickness','Band thickness (mm)'],['bandE','Band Young modulus (MPa)'],['pipeThickness','Pipe wall (mm)'],['pipeE','Pipe Young modulus (MPa)'],['pipeNu','Pipe Poisson ratio'],['lugCompliance','Total two-split lug compliance (mm/N)']];
const installFields=[['gap','Initial radial clearance (mm)'],['serviceGapChange','Service radial gap change (mm, signed)'],['tolerance','Force solution tolerance (N)']];
const boltFields=[['k','Axial stiffness (N/mm)'],['area','Stress area (mm²)'],['loss','Settlement shortening loss (mm)']];
const modeFields={closure:[['delta','Locked shortening (mm)']],force:[['force','Measured installed force (N)']],torque:[['torque','Applied torque (Nm)'],['prev','Prevailing torque (Nm)'],['d','Nominal diameter (mm)'],['K','Nut factor']]};
function renderBolt(host,b,mode,index,remove,local){
 const d=el('details');d.open=true;d.append(el('summary','Bolt '+(index+1)));host.append(d);
 fields(grid(d),b,[...boltFields,...modeFields[mode],...(local?[['eccentricity','Bolt radial eccentricity beyond band OD (mm)']]:[])]);action(d,'Remove bolt',remove);
}
function renderBand(host,b,i){
 if(state.serviceModel==='empirical'){renderEmpiricalBand(host,b,i,library,{renderFEAShared:container=>renderFEASharedInputs(container,b,{el,grid,field,stale},{empirical:true}),source:state.source,assemblyLinked:state.assemblyBasis==='drawing'&&b.assemblyCompanion,download,el,field,fields,grid,action,warning,stale,render,textField,table,replaceBand:v=>{state.bands[i]=v},remove:()=>{state.assemblyBasis='independent';state.bands.splice(i,1)}});return;}
 const d=el('details');d.open=true;d.append(el('summary','Clamp band '+(i+1)));host.append(d);
 fields(grid(d),b.geometry,geometryFields);
 renderFEASharedInputs(d,b,{el,grid,field,stale});
 if(!b.contactModel)b.contactModel='membrane';
 const model=field(grid(d),b,'contactModel','Contact calculation',[['membrane','Membrane reference'],['local','Local curved-frame contact']]);model.addEventListener('change',render);
 if(b.contactModel==='local'){
  b.local??={serviceMode:'force'};const g=grid(d);
  const em=field(g,b.local,'earModel','Ear compatibility',[['','Existing curved-frame reference'],['opposed','Coupled opposed elastic ears and toe']]);em.addEventListener('change',render);
  const sm=field(g,b.local,'serviceMode','Transverse boundary',[['force','Absolute band force (N)'],['displacement','Pipe displacement (mm)']]);sm.addEventListener('change',render);
 const empiricalMode=state.serviceModel==='empirical';$('distribute').hidden=empiricalMode;$('shoe-network').closest('details').hidden=empiricalMode;
  fields(g,b.local,[['segmentsPerHalf','Elements per half-band'],['splitAngleDeg','Split angle (deg from +Y)'],['shoeAngleDeg','Shoe restraint centre (deg)'],['shoeHalfWidthDeg','Shoe restraint half arc (deg)'],['foundationStiffness','Radial foundation (MPa/mm)'],['forceTolerance','Equilibrium tolerance (N)'],['maxIterations','Max iterations'],['stationX','Signed band station x (mm)'],['tangentStiffness','Tangential interface stiffness (MPa/mm; coupled mode)'],['serviceY','Band Y force (N) / disp. (mm)'],['serviceZ','Band Z force (N) / disp. (mm)']]);
  const wall=field(g,b.local,'pipeWallModel','Parent pipe wall',[['','Rigid cross-section reference'],['modal','Elastic circumferential strip (modal)']]);wall.addEventListener('change',render);
  if(b.local.pipeWallModel==='modal'){fields(g,b.local,[['shellWidth','Effective axial strip width (mm)'],['shellModes','Maximum circumferential harmonic']]);d.append(el('p','Foundation stiffness is interface-only in this mode. Effective strip width is explicit; axial shell continuity is not solved.'));}
  if(b.local.earModel==='opposed'){
   b.local.earPairs??=[{},{}];b.local.earPairs.forEach((pair,j)=>{const e=el('details');e.open=true;e.append(el('summary','Split '+(j+1)+' · actual opposing ears'));d.append(e);for(const side of ['upper','lower']){pair[side]??={};e.append(el('h3',side+' ear'));fields(grid(e),pair[side],[['width','Ear width (mm)'],['thickness','Ear thickness (mm)'],['E','Ear Young modulus (MPa)']]);}fields(grid(e),pair,[['toeLever','Toe distance from band centreline root (mm)'],['toeGap','Initial signed toe gap (mm)'],['toeStiffness','Common toe contact stiffness (N/mm; 0 = no contact spring)']]);});
   d.append(el('p','Both bolt axes use the entered radial eccentricity beyond the band OD. Toe distance is from the band centreline root. Ear plates are modeled as elastic beams; actual geometry is required.'));
  }
  d.append(el('p','Contact stiffness represents local pipe/liner compliance. The shoe fixes the selected arc; if no mesh node falls within it the closest node is used. Supply actual restraint and stiffness; no implicit calibration.'));
 }
 if(library)renderSourceControls(d,b,library,{el,grid,field,replaceBand:v=>{state.bands[i]=v},stale,render,warning});
 renderAppliedSource(d,b,{el,table});
 if(library)field(grid(d),b,'empiricalReferenceId','Historical pressure reference (comparison only)',[['','No reference selected'],...library.historical.map(r=>[r.id,`DN ${r.dn} / OD ${r.od} / ${r.locator??r.id}`])]);

 const grip=el('section');grip.dataset.designGrip='';grip.append(el('h3','Interface grip inputs'));d.append(grip);field(grid(grip),b,'mu','Interface friction coefficient');
 const install=el('section');install.dataset.designInstallation='';install.append(el('h3','Installation and split fasteners'));d.append(install);const g=grid(install);
 const mode=field(g,b.installation,'mode','Installation basis',[['closure','Locked shortening'],['force','Measured force'],['torque','Torque estimate']]);
 mode.addEventListener('change',render);
 fields(g,b.installation,installFields);
 if(b.contactModel==='local')textField(g,b.installation,'tighteningOrder','Tightening order (comma-separated bolt numbers, split 1 then 2; blank = simultaneous reference)');
 b.splits.forEach((s,j)=>{
  const h=el('section');h.append(el('h3','Split '+(j+1)+' · parallel fasteners'));install.append(h);
  s.forEach((v,k)=>renderBolt(h,v,b.installation.mode,k,()=>s.splice(k,1),b.contactModel==='local'));
  action(h,'Add fastener',()=>s.push(blankBolt()));
  b.lugs??=[{},{}];const lug=el('details');lug.append(el('summary','Optional actual lug-root properties'));h.append(lug);fields(grid(lug),b.lugs[j],[['rootWidth','Root width (mm)'],['thickness','Ear thickness (mm)'],['lever','Bolt axis to root (mm)'],['allow','Ear stress limit (MPa)'],['boltAllow','Bolt tensile stress limit (MPa)'],['toeLever','Toe distance from root (mm; optional)'],['earE','Ear Young modulus (MPa)'],['toeGap','Initial signed toe gap (mm)'],['toeStiffness','Toe spring stiffness (N/mm)'],['holeDiameter','Hole diameter (mm; optional)'],['netHoles','Holes on net failure plane'],['edgeDistance','Loaded edge distance from hole centre (mm)'],['shearForce','In-plane shear per hole (N)'],['tensionForce','Net-section tensile demand (N)'],['netAllow','Net tensile stress limit (MPa)'],['bearingAllow','Bearing stress limit (MPa)'],['shearAllow','Tear-out shear limit (MPa)']]);
 });
 action(d,'Remove band',()=>state.bands.splice(i,1));
}
function render(){
 const badge=$('benchmark-design-origin');if(badge){badge.hidden=!state.benchmarkOrigin;badge.textContent=state.benchmarkOrigin?`${state.bands?.some(b=>b.benchmarkDerivation)?'Benchmark-derived design — source-specific values released; review retained structural loads and geometry.':'Loaded historical benchmark'} ${state.benchmarkOrigin.kind} · source NPS ${state.benchmarkOrigin.nps}. ${state.benchmarkOrigin.notes.join(' ')}`:'';}
 const methodExpanded=$('service-model').querySelector('[data-service-method]')?.open??false;
 for(const id of ['source','project-material','bands','loads','offset','service-model','coupled-settings','section','web','weld-allow','welds','shoe-cuts','structural-template'])$(id).replaceChildren();
 textField($('source'),state.source,'drawing','Drawing number / revision');textField($('source'),state.source,'variant','Shoe type / configuration');textField($('source'),state.source,'material','Material / interface basis');textField($('source'),state.source,'reference','Source or calculation reference');const family=field($('project-material'),state.source,'pipeMaterial','Actual pipe material family',[['','Unspecified'],['CS','CS'],['LTCS','LTCS'],['SS','SS'],['DSS','DSS'],['CuNi','CuNi'],['other','Other / specified separately']]);family.addEventListener('change',()=>{if(state.serviceModel==='empirical')state.bands.forEach(b=>followMaterialSeries(b,library,state.source.pipeMaterial));render()});field($('source'),state.source,'designTemperatureC','Actual design temperature (°C)');textField($('source'),state.source,'interface','Actual liner / foil / interface basis');field($('source'),state.source,'foilMaterial','Actual interface foil material',[['','Unspecified'],['SS','Stainless steel'],['none','No foil'],['other','Other']]);fields($('source'),state.source,[['foilThicknessMm','Actual foil thickness (mm)'],['foilProjectionLeftMm','Foil projection left (mm)'],['foilProjectionRightMm','Foil projection right (mm)']]);
 $('source').onchange=render;
 if(state.serviceModel==='empirical'){
 const g=grid($('service-model'));const mode=field(g,state,'inputPopulationMode','Input population mode',[['manual','Manual / individual selections'],['trial','Automatic preliminary source trials']]);mode.value=state.inputPopulationMode??'manual';mode.addEventListener('change',()=>{if(mode.value==='trial')populateSourceTrials(state,library,{force:true});stale();render()});
 action(g,'Populate missing inputs from source trials',()=>populateSourceTrials(state,library,{force:true}));
 const note=el('p','Preliminary trials populate missing drawing fit, historical pressure, installation count and workbook loads; verify against actual configuration. Manual inputs and measured installation are retained. Select actual shoe topology and strength criteria separately.');note.style.gridColumn='1/-1';g.append(note);
 if(state.inputPopulationMode==='trial')populateSourceTrials(state,library);
 syncAssembly(state,library,blankBand);
 if(state.inputPopulationMode==='trial')populateSourceTrials(state,library);
 renderDesignBasis($('service-model'),state,library,{el,grid,field,fields,action,table,render,stale});
 }
 state.bands.forEach((b,i)=>renderBand($('bands'),b,i));
 if(state.serviceModel==='empirical')renderServiceInputs($('loads'),$('offset'),state,{el,action,stale,grid,field,render,library});else{
 fields($('loads'),state.loads,[['Fx','Fx axial (N)'],['Fy','Fy lateral (N)'],['Fz','Fz vertical (N)'],['Mx','Mx torsion (N·mm)'],['My','My (N·mm)'],['Mz','Mz (N·mm)']]);
 fields($('offset'),state.offset,[[0,'x (mm)'],[1,'y (mm)'],[2,'z (mm)']]);
 }
 state.serviceModel??='independent'; renderAssemblyMethod($('service-model'),state,{el,field,render,expanded:methodExpanded});
 const empiricalMode=state.serviceModel==='empirical';$('distribute').hidden=empiricalMode;$('shoe-network').closest('details').hidden=empiricalMode;
 if(state.serviceModel==='coupled'){
  state.coupled??={};fields($('coupled-settings'),state.coupled,[['referenceX','Load reference station x (mm)'],['pipeG','Pipe shear modulus (MPa)'],['steps','Service load increments'],['maxNewton','Max inner Newton iterations'],['maxOuter','Max normal-friction iterations'],['forceTolerance','Force equilibrium tolerance (N)'],['relaxation','Normal-cap relaxation (0–1)']]);
  const continuity=field($('coupled-settings'),state.coupled,'wallContinuity','Axial pipe wall model',[['','Independent wall strips / rigid reference'],['continuous','Axially continuous modal wall']]);continuity.addEventListener('change',render);
  if(state.coupled.wallContinuity==='continuous'){const q=$('coupled-settings');fields(q,state.coupled,[['leftExtension','Pipe wall extension left of first station (mm)'],['rightExtension','Pipe wall extension right of last station (mm)'],['shellElements','Axial elements per interval (1–48)']]);for(const [key,label] of [['shellLeftEnd','Left modal wall end'],['shellRightEnd','Right modal wall end']])field(q,state.coupled,key,label,[['','Select end restraint'],['free','Free modal wall'],['clamped','Clamped modal wall']]);q.append(el('p','Both bands require modal wall with equal harmonic order. Independent strip widths are installation-reference inputs only; continuous stiffness replaces strip stiffness. Centred installation is re-equilibrated at locked settings; the sequence across stations is not solved.'))}
  const pathPanel=el('section');pathPanel.style.gridColumn='1 / -1';pathPanel.append(el('h3','Signed service path'));$('coupled-settings').append(pathPanel);
  const path=state.coupled.loadPath;
  if(Array.isArray(path)&&!path.length)warning(pathPanel,'Empty signed path: add at least one leg or clear the path to use the ordinary wrench.');
  if(Array.isArray(path))path.forEach((leg,j)=>{const d=el('details');d.open=true;d.append(el('summary','Load leg '+(j+1)+' · absolute target'));pathPanel.append(d);
   if(isObject(leg))fields(grid(d),leg,[...['Fx','Fy','Fz','Mx','My','Mz'].map(k=>[k,'Leg '+(j+1)+' '+k+(k[0]==='F'?' (N)':' (N·mm)')]),['steps','Leg '+(j+1)+' increments']]);else warning(d,'Invalid saved leg; remove or replace it.');
   action(d,'Remove leg '+(j+1),()=>{path.splice(j,1);if(!path.length)delete state.coupled.loadPath});});
  else if(path!=null&&path!==''){warning(pathPanel,'Saved path is not a leg array; clear it to enter editable load legs.');action(pathPanel,'Clear invalid path',()=>{delete state.coupled.loadPath});}
  if(path==null||path===''||Array.isArray(path))action(pathPanel,'Add signed load leg',()=>{if(!Array.isArray(state.coupled.loadPath))state.coupled.loadPath=[];state.coupled.loadPath.push({})});
  if(Array.isArray(path))action(pathPanel,'Clear signed path',()=>{delete state.coupled.loadPath});
  $('coupled-settings').append(el('p','Use two local bands on the same pipe section, reference x strictly between stations. Individual band service loads are ignored; the global six loads are applied to the shared pipe beam. Friction starts stress-free at radial installation. Axial band movement is restrained. A signed path overrides the single service wrench; blank retains the original ramp. Each leg is an absolute target, not a load increment.'));
 }
 if(state.serviceModel==='empirical'){const templateWarnings=refreshTemplate(state);renderStrengthInputs($('structural-template'),state,{el,grid,field});renderStructuralTemplate($('structural-template'),state,library,{el,grid,field,fields,action,warning,table,stale,render});for(const w of templateWarnings)warning($('structural-template'),w);field(grid($('coupled-settings')),state,'empiricalGripBasis','Different-radius grip assumption',[['','Do not allocate mixed radii'],['coaxial-free-allocation','Explicit coaxial bands, ideal free allocation']]);renderLegacyEmpirical($('coupled-settings'),state,library,{el,field,fields,grid,action});renderEmpiricalPlate($('structural-template'),state,{el,fields,grid,action,warning});renderEmpiricalStability($('structural-template'),state,{el,field,fields,grid,action,warning});renderEmpiricalCases($('coupled-settings'),state,{el,fields,grid,action,warning,textField});}
 fields($('section'),state.section,[['A','Area (mm²)'],['Zx','Zx (mm³)'],['Zy','Zy (mm³)'],['Avx','Shear area x (mm²)'],['Avy','Shear area y (mm²)'],['Zt','Torsional modulus (mm³)'],['allow','Screening stress limit (MPa)']]);
 const cuts=$('shoe-cuts');for(const [j,c] of (Array.isArray(state.shoeCuts)?state.shoeCuts:[]).entries()){if(!c||typeof c!=='object'||Array.isArray(c)){warning(cuts,'Invalid saved cut '+(j+1));action(cuts,'Remove invalid cut',()=>state.shoeCuts.splice(j,1));continue;}const d=el('details');d.open=true;d.append(el('summary','Section cut '+(j+1)));cuts.append(d);const g=grid(d);textField(g,c,'name','Cut name / actual web, gusset or base');field(g,c,'scope','Cut load path',[['','Select actual load path'],['all','Whole assembly'],['band1','Band 1 achieved only'],['band2','Band 2 achieved only']]);fields(g,c,[['width','Cut X width (mm)'],['depth','Cut Y depth (mm)'],['x','Cut centroid X (mm)'],['y','Cut centroid Y (mm)'],['z','Cut centroid Z (mm)'],['allow','Elastic stress limit (MPa)'],['samples','Even sampling grid (2–80)'],['terms','Torsion series terms (5–150)']]);action(d,'Remove cut',()=>state.shoeCuts.splice(j,1));}action(cuts,'Add rectangular shoe cut',()=>{if(!Array.isArray(state.shoeCuts))state.shoeCuts=[];state.shoeCuts.push({})});
 state.web??={};fields($('web'),state.web,[['height','Web height (mm)'],['width','Web width (mm)'],['thickness','Web thickness (mm)'],['E','Young modulus (MPa)'],['unsupportedLength','Unsupported length (mm)'],['effectiveLengthFactor','Effective length factor'],['allow','Stress limit (MPa)']]);
 renderStructuralCriteria($('structural-template'),state,{el,grid,field,textField,action,stale,render});
 if(!empiricalMode)field($('weld-allow'),state,'weldAllow','Weld equivalent stress limit (MPa)');if(state.serviceModel==='empirical')field($('weld-allow'),state,'weldPlaneZ','Actual weld plane Z from shoe check origin (mm)');
 if(!empiricalMode)renderShoeNetwork($('shoe-network'),state,{el,field,textField,fields,grid,action,warning});
 state.welds.forEach((w,i)=>{const d=el('details');d.open=true;d.append(el('summary','Weld segment '+(i+1)));$('welds').append(d);fields(grid(d),w,[['x1','x1'],['y1','y1'],['x2','x2'],['y2','y2'],['throat','Effective throat (mm)']]);action(d,'Remove segment',()=>state.welds.splice(i,1))});
 queueIllustrations();
}
const fmt=v=>typeof v==='number'?formatTableNumber(v):v??'Unknown';
function table(host,entries){
 const t=el('table');for(const [label,value] of entries){const r=el('tr');r.append(el('th',label),el('td',fmt(value)));t.append(r)}host.append(t);
}
function warning(host,s){if(s){const p=el('p',s);p.className='warning';host.append(p)}}
function circlePlot(host,b,geometry){
 if(!Number.isFinite(b.pressure)||!geometry?.radius||!geometry.bandThickness)return;
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 svg.setAttribute('viewBox','0 0 250 220');svg.setAttribute('role','img');svg.setAttribute('aria-label','Calculated circular membrane cross section, actual radius and thickness proportions');
 const circle=(r,color,width)=>{const n=document.createElementNS(ns,'circle');for(const [k,v] of Object.entries({cx:125,cy:100,r,fill:'none',stroke:color,'stroke-width':width}))n.setAttribute(k,v);svg.append(n)};
 const scale=82/(geometry.radius+geometry.bandThickness);
 circle((geometry.radius-geometry.pipeThickness/2)*scale,'#64748b',geometry.pipeThickness*scale);
 circle((geometry.radius+geometry.bandThickness/2)*scale,'#0d9488',geometry.bandThickness*scale);
 const t=document.createElementNS(ns,'text');t.setAttribute('x','125');t.setAttribute('y','104');t.setAttribute('text-anchor','middle');t.setAttribute('fill','currentColor');t.textContent=fmt(b.pressure)+' MPa';svg.append(t);host.append(svg);
}
function localPlot(host,r,g){
 const n=r.service?.nodes;if(!n?.length)return;
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 300 290');svg.setAttribute('role','img');svg.setAttribute('aria-label','Local contact pressure and actual-scale deformation');
 const scale=110/Math.max(g.radius,...n.map(v=>Math.hypot(v.y+v.uy,v.z+v.uz))),pt=(y,z)=>[150+y*scale,145-z*scale];
 const line=(a,b,color,w)=>{const v=document.createElementNS(ns,'line');for(const [k,x] of Object.entries({x1:a[0],y1:a[1],x2:b[0],y2:b[1],stroke:color,'stroke-width':w}))v.setAttribute(k,x);svg.append(v)};
 const c=document.createElementNS(ns,'circle'),[cx,cy]=pt(...r.service.pipeDisplacement);for(const [k,v] of Object.entries({cx,cy,r:g.radius*scale,fill:'none',stroke:'#64748b','stroke-width':2}))c.setAttribute(k,v);svg.append(c);
 const wall=r.service.pipeWall,radial=a=>wall?.coefficients?.reduce((v,q)=>v+(q.component==='radial'?q.displacement*(q.n===0?1:Math[q.phase](q.n*a)):0),0)??0;
 if(wall){let prev;for(let j=0;j<=144;j++){const a=2*Math.PI*j/144,R=g.radius+radial(a),p=pt(R*Math.cos(a)+r.service.pipeDisplacement[0],R*Math.sin(a)+r.service.pipeDisplacement[1]);if(prev)line(prev,p,'#6366f1',2);prev=p;}}
 const mid=n.length/2,peak=r.service.peakPressure;for(let j=0;j<n.length;j++){const v=n[j];if(j&&j!==mid){const a=n[j-1];line(pt(a.y,a.z),pt(v.y,v.z),'#94a3b8',1);line(pt(a.y+a.uy,a.z+a.uz),pt(v.y+v.uy,v.z+v.uz),'#0d9488',3)}
  const t=r.service.contacts[j],a=v.theta,origin=pt((g.radius+radial(a))*Math.cos(a)+r.service.pipeDisplacement[0],(g.radius+radial(a))*Math.sin(a)+r.service.pipeDisplacement[1]);if(t.force>0&&peak>0){const l=22*t.pressure/peak;line(origin,[origin[0]-l*Math.cos(a),origin[1]+l*Math.sin(a)],'#c96635',2)}
 }
 host.append(svg,el('p','Grey: original geometry; teal: deformed band; purple (modal mode): deformed pipe wall, actual scale; orange: relative local pressure.'));
}
function coupledResults(host,c){
 if(!c)return;
 host.append(el('h3','Coupled assembly service result'));table(host,[['Solution state',c.status],...(c.signedPath?[['Completed legs',c.completedLegs+' / '+c.totalLegs],['Last committed leg / step',c.achievedLeg+' / '+c.achievedStep]]:[['Achieved requested load fraction',c.achievedFactor]]),['Converged load states',c.path?.length]]);
 if(c.requestedWrench)table(host,Object.entries(c.requestedWrench).map(([k,v])=>['Requested final '+k,v]));
 if(c.achievedWrench)table(host,Object.entries(c.achievedWrench).map(([k,v])=>['Achieved '+k,v]));
 if(c.path?.length){const d=el('details');d.append(el('summary','Signed service history'));table(d,c.path.map(v=>['Leg '+v.leg+' / step '+v.step+' · '+v.classification,'wrench '+Object.values(v.requestedWrench).map(fmt).join(' / ')+'; sliding '+v.sliding+'; area-weighted mean patch slip '+fmt(v.meanSlidingDistance)+' mm; end-step friction work '+fmt(v.dissipation)+' N·mm']));host.append(d);if(c.firstSlip)host.append(el('p','First resolved slip: leg '+c.firstSlip.leg+', step '+c.firstSlip.step));}

 if(c.failed){warning(host,'Unresolved leg '+c.failed.leg+' increment '+c.failed.step+' · '+c.failed.reason+' · residual '+fmt(c.failed.residual));if(c.failed.requestedWrench)table(host,Object.entries(c.failed.requestedWrench).map(([k,v])=>['Unresolved increment '+k,v]));}
 if(c.residual)table(host,Object.entries(c.residual).map(([k,v])=>[k+' equilibrium residual',v]));
 for(const s of c.stations||[]){host.append(el('h3','Band station '+s.x+' mm'));table(host,[['Normal contact force (N)',s.normal],['Stick patches',s.stick],['Sliding patches',s.slip],['Open/zero-friction patches',s.open],['Axial pipe displacement (mm)',s.displacement[0]],['Pipe twist (rad)',s.displacement[3]]]);
 const t=el('details');t.append(el('summary','Local traction, slip and contact records'));table(t,s.contacts.map(v=>[fmt(v.angle)+'° · '+v.state,'p '+fmt(v.pressure)+' MPa; q '+v.traction.map(fmt).join(' / ')+' MPa; slip '+v.plasticSlip.map(fmt).join(' / ')+' mm']));host.append(t);
 }
 if(c.status==='partial')warning(host,'Band results are the last converged load increment; shoe/weld demand screens below use the full requested wrench. Not a verified capacity.');
 for(const w of c.warnings||[])warning(host,w);
}
function installationEvidence(host,b){
 const hist=b.installed?.history??[];if(hist.length){const d=el('details');d.append(el('summary','Committed installation sequence'));table(d,hist.map(x=>['Step '+x.step+' / bolt '+x.bolt+' · '+x.mode,'target '+fmt(x.requested)+'; locked '+fmt(x.lockedShortening)+' mm; forces '+x.forces.map(v=>fmt(v.force)).join(', ')+' N; normal '+fmt(x.normal)+' N']));host.append(d)}
 for(const [label,pairs] of [['Installed',b.installed?.earPairs],['Retained / service',b.service?.earPairs]])for(const p of pairs??[]){host.append(el('h3',label+' split '+(p.group+1)+' · shared toe'));table(host,[['Toe reaction (N)',p.toeReaction],['Toe gap (mm)',p.toeGap],['Toe compression (mm)',p.toeCompression],...p.ear.flatMap((e,j)=>[['Ear '+(j+1)+' root moment (N·mm)',e.rootMoment],['Ear '+(j+1)+' elastic equivalent (MPa)',e.elasticEquivalent]])]);}
 if(b.installed?.bolts&&Array.isArray(b.installed.bolts))table(host,b.installed.bolts.map(v=>['Installed split '+(v.group+1)+' bolt '+(v.index+1)+' (N)',v.force]));
 if(b.installed?.failedStep)warning(host,'Unresolved installation step '+b.installed.failedStep+': '+b.installed.reason);
}
function renderResult(){
 const templateWarnings=state.serviceModel==='empirical'?refreshTemplate(state):[];queueIllustrations();result=calculate(state);refreshDesignBenchmark(document,state,result);result.warnings.push(...templateWarnings);showQuickResults($('quick-results'),result,fmt,state);const host=$('output');host.replaceChildren();warning(host,result.authority);if(result.mode==='empirical'){renderTorqueReconciliation(host,result,{el,table,warning});const seen=new Set();showEmpiricalDesign(host,result,{el,table,warning:(h,w)=>{if(w&&!seen.has(w)){seen.add(w);warning(h,w)}},fmt,state});return result;}coupledResults(host,result.coupled);for(const w of result.sourceAuthority?.warnings??[])warning(host,w);for(const [j,v] of (result.sourceAuthority?.bands??[]).entries())for(const w of v.warnings)warning(host,'Band '+(j+1)+': '+w);
 result.bands.forEach((b,i)=>{const d=el('section');host.append(d);d.append(el('h3','Band '+(i+1)));table(d,[['Installed hoop force (N)',b.installed?.H],['Retained hoop force (N)',b.service?.H],['Integrated contact normal (N)',b.normal],[state.bands[i].contactModel==='local'?'Mean contact pressure (MPa)':'Uniform pressure (MPa)',b.pressure],['Band membrane stress (MPa)',b.bandMembrane],['Pipe inner hoop stress (MPa)',b.pipeHoopInner],['Contact state',b.service?.contact]]);
 if(state.bands[i].contactModel==='local'){if(b.service?.converged)localPlot(d,b,state.bands[i].geometry);const s=b.service;if(s)table(d,[['Equilibrium residual (N equivalent)',s.residual],['Peak contact pressure (MPa)',s.converged?s.peakPressure:null],['Active contact area (mm²)',s.converged?s.activeArea:null],['Pipe Y displacement (mm)',s.pipeDisplacement[0]],['Pipe Z displacement (mm)',s.pipeDisplacement[1]],['Band reaction Y (N)',s.pipeReaction[0]],['Band reaction Z (N)',s.pipeReaction[1]]]);if(b.installed?.prescribedTargets)table(d,b.installed.prescribedTargets.map((v,j)=>['Prescribed target '+(j+1)+' (N)',v]));if(b.installed?.imbalances)table(d,b.installed.imbalances.map(v=>['Unbalanced half '+v.half+' moment (N·mm)',v.moment]));}else circlePlot(d,b,state.bands[i].geometry);if(b.bolts)table(d,b.bolts.flatMap((s,j)=>s.map((v,k)=>['Split '+(j+1)+' bolt '+(k+1)+' · N / MPa',fmt(v.force)+' / '+fmt(v.stress)])));
 if(state.bands[i].contactModel==='local')installationEvidence(d,b);
 if(b.service?.pipeWall){const w=b.service.pipeWall;table(d,[['Mean pipe contraction (mm)',w.meanDisplacement],['Mode 2 diameter ovality (mm)',w.mode2Ovality],['Peak sampled hoop (MPa)',w.peakSampledHoop],...(w.peakSampledEquivalent!=null?[['Peak sampled wall equivalent (MPa)',w.peakSampledEquivalent]]:[]),['Maximum sampled radial displacement / radius',w.maxSampledRadialRatio]]);warning(d,w.warning);const q=el('details');q.append(el('summary','Pipe wall harmonic coefficients'));table(q,w.coefficients.map(v=>[v.n+' '+v.phase+' '+v.component,v.displacement]));d.append(q);}
 if(b.targets)table(d,b.targets.flatMap((s,j)=>s.map((v,k)=>['Split '+(j+1)+' bolt '+(k+1)+' target N',v])));
 if(b.localStructural){table(d,[['Peak frame normal stress bound (MPa)',b.localStructural.peakFrameNormal]]);for(const l of b.localStructural.lugs){table(d,[['Split '+l.split+' ear root equivalent stress (MPa)',l.equivalent],['Ear utilization',l.utilization],['Bolt tensile utilization',l.boltUtilization]]);warning(d,l.warning);if(l.toe){table(d,[['Toe contact reaction (N)',l.toe.toeReaction],['Root moment with toe reaction (N·mm)',l.toe.rootMoment],['Toe model utilization',l.toe.utilization]]);warning(d,l.toe.warning)}if(l.ligament){table(d,[['Net section utilization',l.ligament.netUtilization],['Bearing utilization',l.ligament.bearingUtilization],['Tear-out utilization',l.ligament.tearUtilization]]);warning(d,l.ligament.warning)}}for(const w of b.localStructural.warnings)warning(d,w)}warning(d,b.warning);for(const w of b.warnings||[])warning(d,w)});
 if(result.contact){host.append(el('h3','Fixed-contact grip'));table(host,[['Pure axial capacity (N)',result.contact.axial],['Pure torque capacity (N·mm)',result.contact.torque],['Combined utilization',result.contact.utilization]]);warning(host,result.contact.warning)}
 if(result.distribution){host.append(el('h3','Global transverse wrench comparison'));table(host,Object.entries(result.distribution.residual).map(([k,v])=>[k+' residual',v]));warning(host,result.distribution.warning)}
 if(result.achieved){host.append(el('h3','Achieved section wrench and stress screens'));table(host,[...Object.entries(result.achieved.reactions),['Section equivalent (MPa)',result.achieved.section?.equivalent],['Weld equivalent (MPa)',result.achieved.weld?.maximum],['Web equivalent (MPa)',result.achieved.web?.equivalent]]);} if(result.reactions){host.append(el('h3',result.coupled?'Final requested demand section wrench':'Transferred section wrench'));table(host,Object.entries(result.reactions))}
 if(result.pathScreens){host.append(el('h3','Path screening envelopes (MPa)'));table(host,Object.entries(result.pathScreens).flatMap(([basis,values])=>Object.entries(values).map(([kind,v])=>[basis+' '+kind,v?fmt(v.value)+' at leg '+v.leg+' / step '+v.step:'Unknown'])));}
 renderEmpiricalComparison(host,result.empiricalComparison,{el,table,warning,fmt});
 showShoeNetwork(host,result.shoeNetwork,{el,table,warning,fmt});
 for(const cut of result.shoeCuts??[]){host.append(el('h3',cut.name+' · '+cut.scope));warning(host,cut.warning);for(const [label,v] of [['Requested',cut.requested],['Achieved',cut.achieved],['Requested path peak',cut.requestedEnvelope],['Achieved path peak',cut.achievedEnvelope]])if(v){table(host,[[label+' same-point stress (MPa)',v.peak.equivalent],['Signed normal / shear X / shear Y (MPa)',[v.peak.normal,v.peak.tx,v.peak.ty].map(fmt).join(' / ')],['Peak location X / Y (mm)',[v.peak.x,v.peak.y].map(fmt).join(' / ')],['Utilization',v.utilization]]);warning(host,v.warning);}}
 if(result.section){host.append(el('h3','Shoe section screening'));table(host,[['Normal bound (MPa)',result.section.normal],['Shear bound (MPa)',result.section.shear],['Equivalent stress (MPa)',result.section.equivalent],['Utilization',result.section.utilization]]);warning(host,result.section.warning)}
 if(result.weld){host.append(el('h3','Weld group screening'));table(host,[['Effective area (mm²)',result.weld.A],['Maximum equivalent stress (MPa)',result.weld.maximum],['Utilization',result.weld.utilization]]);warning(host,result.weld.warning)}
 if(result.web){host.append(el('h3','Rectangular web elastic screening'));table(host,[['Euler load (N)',result.web.euler],['Compression / Euler',result.web.bucklingRatio],['Equivalent stress (MPa)',result.web.equivalent],['Stress utilization',result.web.stressRatio]]);warning(host,result.web.warning)}
 result.warnings.forEach(w=>warning(host,w));return result;
}
function refreshSourceReport(){const host=$('source-report');const status=$('database-status');status.replaceChildren();for(const [label,value] of [['Drawing rows',library?.drawing?.length??0],['OD records',library?.schedule?.length??0],['Historical pressure records',library?.historical?.length??0],['Legacy structural cases',library?.legacy?.length??0],['Modern source rows',library?.historicalStructural?.length??0]]){const d=el('div');d.append(el('small',label),el('strong',value));status.append(d)}$('catalogue-state').textContent=library?`${library.drawing.length} drawing records and ${library.schedule.length} OD records available for prefill.`:'No source library loaded. Enter actual values manually or open Source database.';renderSourceReport(host,library,{el,table,warning});mountCataloguePreferences(host);if(library){renderSourceReplay(host,library,{el,table,warning,fmt,download});const b=el('button','Detach private source library');b.type='button';b.onclick=()=>{library=null;delete state.sourceLibrary;refreshSourceReport();stale();render()};host.append(b)}}
function mountCataloguePreferences(host){
 const row=el('div');row.className='bar';host.append(row);
 const status=el('p');status.setAttribute('role','status');
 const saveDefault=el('button','Use loaded catalogue for new designs on this browser');
 saveDefault.type='button';saveDefault.disabled=!library;row.append(saveDefault);
 saveDefault.onclick=()=>{
  try{saveDefaultLibrary(window.localStorage,library);status.textContent='Default catalogue saved on this browser. New blank designs will load it.';}
  catch(e){status.textContent='Could not save the default catalogue: '+e.message;}
 };
 const forget=el('button','Forget default catalogue on this browser');forget.type='button';row.append(forget);
 forget.onclick=()=>{
  try{forgetDefaultLibrary(window.localStorage);status.textContent='Default removed. The current design and its attached catalogue are unchanged.';}
  catch(e){status.textContent='Could not remove the default catalogue: '+e.message;}
 };
 host.append(status);
}
function download(name,payload){const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));const a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),0)}
function isObject(v){return v&&typeof v==='object'&&!Array.isArray(v)}
function validCase(v){return isObject(v)&&v.schema==='CL-A1.R02'&&(!v.serviceModel||['independent','coupled','empirical'].includes(v.serviceModel))&&(!v.coupled||isObject(v.coupled))&&isObject(v.source)&&isObject(v.loads)&&isObject(v.section)&&(!v.web||isObject(v.web))&&Array.isArray(v.offset)&&v.offset.length===3&&Array.isArray(v.bands)&&v.bands.every(b=>isObject(b)&&isObject(b.geometry)&&isObject(b.installation)&&Object.hasOwn(modeFields,b.installation.mode)&&(!b.contactModel||['membrane','local'].includes(b.contactModel))&&(!b.local||isObject(b.local))&&(!b.lugs||(Array.isArray(b.lugs)&&b.lugs.length===2&&b.lugs.every(isObject)))&&Array.isArray(b.splits)&&b.splits.length===2&&b.splits.every(s=>Array.isArray(s)&&s.every(isObject)))&&(!v.structuralCriterion||isObject(v.structuralCriterion))&&Array.isArray(v.welds)&&v.welds.every(isObject)}
function attachSourceEvidence(raw){attachValidatedCatalogue(parseSource(raw));}
function attachValidatedCatalogue(next){state.bands.forEach(restoreSavedCatalogueOverrides);library=next;state.sourceLibrary=next;refreshSourceReport();stale();render();caseAuthority(document).imported('catalogue','loaded');}
registerEvidenceImporter(document,'catalogue',(data,raw)=>data?.schema==='CL-A1.source.v1'||data?.schema==='CL-A1.source.legacy-r01'||(!data&&raw.includes('const CL_DATA = '))||(!data?.schema&&Array.isArray(data?.drawing)),(_,raw)=>attachSourceEvidence(raw),(_,raw)=>parseSource(raw));
$('source-import').onchange=async e=>{try{attachSourceEvidence(await e.target.files[0].text())}catch(err){warning($('source-report'),err.message)}finally{e.target.value=''}};
$('distribute').onclick=()=>{try{if(state.bands.some(b=>b.contactModel!=='local'||b.local?.serviceMode!=='force'))throw Error('Choose local contact and absolute band force for both bands.');const d=distributeTwoBands(state.loads,state.bands.map(b=>b.local.stationX));d.forEach((v,j)=>Object.assign(state.bands[j].local,v));stale();render()}catch(e){warning($('output'),e.message)}};
$('add-band').onclick=()=>{state.assemblyBasis='independent';state.bands.push(blankBand());stale();render()};
$('add-weld').onclick=()=>{state.welds.push({});stale();render()};
$('calculate').onclick=renderResult;
$('save').onclick=()=>download('CL-A1-R02-case.json',state);
$('export').onclick=()=>download('CL-A1-R02-results.json',{inputs:state,result:result??renderResult()});
function openCase(text,fallback){const v=JSON.parse(text),candidate=v.inputs??v;if(!validCase(candidate))throw Error('Not a valid CL-A1 R02 input case.');const next=candidate.sourceLibrary?parseSource(JSON.stringify(candidate.sourceLibrary)):fallback;candidate.bands.forEach(restoreSavedCatalogueOverrides);state=candidate;library=next;if(next)state.sourceLibrary=next;refreshSourceReport();stale();render()}
$('open').onchange=async e=>{try{openCase(await e.target.files[0].text(),r50DefaultCatalogue)}catch(err){warning($('output'),err.message)}finally{e.target.value=''}};
const example=$('embedded-example-case');
if(example)$('open-example').onclick=()=>{try{openCase(example.textContent,library)}catch(err){warning($('output'),err.message)}};
setupContinuumFEA(document,()=>state);
setupSplitContinuum(document,()=>state);
setupContactContinuum(document,()=>state);
setupFrictionContinuum(document,()=>state);
setupVectorFriction(document,()=>state);
setupLocalContinuum(document,()=>state);
setupJointContinuum(document,()=>state);
setupFEAGuide(document);
const useAllHistory=nps=>{const r=applyAllHistory(state,library,{nps,blankBand});if(r.ok){stale();render();try{renderResult();}catch(error){r.message+=' Calculation could not finish: '+error.message;}}return r;};
setupFEAMaster(document,{getDesign:()=>state,getLibrary:()=>library,useAllHistory});
setupFeaCoreShadow(document);
mountWorkbenchHandoff(document,()=>state);
let previousBenchmarkDesign=null;
setupWorkbookBenchmarks(document,{
 loadDesign(row,receipt,data,options){
  const next=makeBenchmarkDesign(row,receipt,library,data,options);if(!validCase(next))throw Error('Invalid benchmark design case.');
  if(!previousBenchmarkDesign)previousBenchmarkDesign={state:structuredClone(state),library};
  state=next;stale();render();document.querySelector('[data-workspace-tab="design"]').click();
 },
 restoreDesign(){if(!previousBenchmarkDesign)return;state=previousBenchmarkDesign.state;library=previousBenchmarkDesign.library;previousBenchmarkDesign=null;refreshSourceReport();stale();render();document.querySelector('[data-workspace-tab="design"]').click();},
 canRestore:()=>!!previousBenchmarkDesign,getDesign:()=>state,getResult:()=>result
});
setupEmpiricalFEABenchmarks(document);
setupWorkspaceUI(document,{getDesign:()=>state,getLibrary:()=>library,getNominalSizes:()=>nominalSizes,getNominalSizeState:()=>nominalSizeState,chooseNominalSize:(band,value)=>{state.bands[band].nominalSizeHint=value;},useAllHistory});
document.addEventListener('fea-receipt-change',queueIllustrations);
const included=$('embedded-source-library');
if(included){
 const attach=()=>{try{attachSourceEvidence(included.textContent)}catch(e){warning($('source-report'),e.message)}};
 $('restore-catalogue').hidden=false;$('restore-catalogue').onclick=attach;attach();
}else{
 refreshSourceReport();
 try{const remembered=loadDefaultLibrary(window.localStorage,parseSource);if(remembered)attachValidatedCatalogue(remembered);}
 catch(e){warning($('source-report'),'Saved default catalogue not loaded: '+e.message);}
}
mountCaseAuthority(document,{currentDesign:()=>state,onR50Loaded:()=>{r50DefaultCatalogue=library;},onR50Forgotten:()=>{r50DefaultCatalogue=null;}});
showQuickResults($('quick-results'),null,fmt);render();
loadNominalSizes().then(sizes=>{nominalSizes=sizes;nominalSizeState='ready';document.dispatchEvent(new Event('cl-a1-nominal-sizes-ready'));})
 .catch(()=>{nominalSizeState='unavailable';document.dispatchEvent(new Event('cl-a1-nominal-sizes-ready'));});
