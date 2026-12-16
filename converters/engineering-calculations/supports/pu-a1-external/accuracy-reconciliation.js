/* Targeted source measurement reconciliation. No fitted modulus or new solver.
 * Original immutable records remain unchanged. Supplemental observations are separate. */
const PUAccuracy=(()=>{
'use strict';
const steelSource={url:'https://dirros.openscience.si/Dokument.php?id=27112&lang=slv',locator:'Xu et al. (2024), §2.2 Eqs 3–10; §2.3 Table 2, Table 3, Eqs 11–13',nu:0.3,gaugeFactor:2.16,nominalE_MPa:200000,gaugeOffsetFromMidHeight_mm:15,sourceNominalFEA:{load_N:16000,hoop_microstrain:144,verticalMagnitude_microstrain:53},sourceCalibratedFEA:{E_MPa:236000,hoop_microstrain:122,verticalMagnitude_microstrain:45,reportedBridge_microstrain:128},scope:'Table 2 bridge readings, not isolated hoop strain. Eq. 10 assumes transverse Poisson strain. Raw individual vertical strain, signed FEA vertical component and independently measured steel E not available. Reported effective modulus derives from calibration data, not an independent input. Source prose gives magnitudes; retain both sign interpretations; inferred negative vertical sign is consistent with reported 128 µε. No fitted replacement.'};
const series=[
 ['A',1,12000,[88,-39,-33]],['A',1,16000,[119,-50,-44]],
 ['A',2,12000,[-32,88,-37]],['A',2,16000,[-44,118,-49]],
 ['A',3,12000,[-34,-35,93.8]],['A',3,16000,[-49,-49,127]],
 ['B',1,12000,[94,-38,-35]],['B',1,16000,[125,-52,-47]],
 ['B',2,12000,[-35,96,-40]],['B',2,16000,[-48,128,-53]],
 ['B',3,12000,[-36,-33,92]],['B',3,16000,[-48,-46,122]]
];
function bridge(hoop,vertical,nu){
 if(![hoop,vertical,nu].every(Number.isFinite)||nu<=-1||nu>=.5)throw Error('Explicit signed strains and Poisson ratio required');
 return (hoop-vertical)/(1+nu);
}
function voltageToBridge(ratio,k,nu){if(!Number.isFinite(ratio)||!Number.isFinite(k)||k<=0)throw Error('Explicit bridge voltage and gauge factor required');return bridge(2*ratio/k,0,nu);}
function steelAudit(w){
 const a=w.indexOf('function carrierAudit('),b=w.indexOf('function sectionChecks(',a);
 if(a<0||b<=a)throw Error('Production carrier observation anchors changed');
 const original=w.slice(a,b),anchor='let wmin=Infinity',start='function carrierAudit(c,contacts){',end='return out;\n}';
 if(!original.includes(anchor)||!original.includes(start)||!original.includes(end))throw Error('Production carrier observation anchors changed');
 const plain=new Function(original+';return carrierAudit')();
 const observed=new Function(original.replace(start,start+'let signedGauge=null;').replace(anchor,`signedGauge=[0,2*Math.PI/3,-2*Math.PI/3].map(angle=>{let M=0,N=n0;for(const v of modes){const co=Math.cos(v.n*angle),si=Math.sin(v.n*angle);M+=v.mc*co+v.ms*si;N+=v.nc*co+v.ns*si;}return {angle_rad:angle,hoop_MPa:N/ar-M/z};});`+anchor).replace(end,'return {...out,signedGauge};\n}')+';return carrierAudit')();
 const nu=steelSource.nu,E=steelSource.nominalE_MPa,states={},checks=[];
 const check=(id,pass)=>checks.push({id,pass:!!pass});
 for(const P of [12000,16000]){
  const c={geometry:{carrier_od:1200,carrierWall:55,carrierWidth:200,carrierHarmonics:128,carrierPi:0,carrierPo:0,carrierPressureEnds:'Open ends'},materials:{carrierE:E}},contacts=[{x:600,y:0,normal:P,tangent:0},{x:-600,y:0,normal:P,tangent:0}];
  const raw=plain(c,contacts),{signedGauge,...rest}=observed(c,contacts);
  check('unchanged-production-'+P,JSON.stringify(raw)===JSON.stringify(rest));
  states[P]=signedGauge.map(s=>{const hoop=s.hoop_MPa/E*1e6,vertical=-nu*hoop;return {...s,hoop_microstrain:hoop,vertical_microstrain_assumed:vertical,bridge_microstrain:bridge(hoop,vertical,nu),axialStressBasis:'Uniaxial hoop stress only; vertical Poisson strain assumed, not measured.'};});
  check('signed-surface-'+P,states[P][0].hoop_microstrain>0&&states[P].slice(1).every(s=>s.hoop_microstrain<0));
  check('symmetry-'+P,Math.abs(states[P][1].hoop_microstrain-states[P][2].hoop_microstrain)<1e-9);
  check('bridge-uniaxial-'+P,states[P].every(s=>Math.abs(s.bridge_microstrain-s.hoop_microstrain)<1e-10));
 }
 const rows=series.map(([ring,loaded,P,readings])=>({id:'STEEL-'+ring+'-MP'+loaded+'-'+P/1000,ring,loadedGauge:'MP'+loaded,load_N:P,source:steelSource.url,locator:steelSource.locator,gauges:readings.map((reference,j)=>{const position=(j+1-loaded+3)%3,p=states[P][position],app=p.bridge_microstrain;return {gauge:'MP'+(j+1),loadedAxis:position===0,angle_deg:[0,120,-120][position],reference_microstrain:reference,...p,app_microstrain:app,error_pct:100*(app-reference)/Math.abs(reference),basis:'Conditional signed bridge projection; axial response assumed.'};})}));
 const nominal=steelSource.sourceNominalFEA,cal=steelSource.sourceCalibratedFEA;
 const signs=x=>({positiveVertical_microstrain:bridge(x.hoop_microstrain,x.verticalMagnitude_microstrain,nu),negativeVertical_microstrain:bridge(x.hoop_microstrain,-x.verticalMagnitude_microstrain,nu)});
 const sourceFEA={nominal200GPa:signs(nominal),calibrated236GPa:signs(cal),reportedCalibratedBridge_microstrain:128,nominalComparisonScope:'Different output: raw nominal FEA hoop 144 µε is not an independent measured bridge output; 236 GPa was inferred from these measurements.'};
 check('load-linearity',states[12000].every((s,j)=>Math.abs(states[16000][j].bridge_microstrain/s.bridge_microstrain-4/3)<1e-10));
 check('thermal-common-mode',Math.abs(bridge(120+30,-40+30,nu)-bridge(120,-40,nu))<1e-10);
 check('voltage-equation',Math.abs(voltageToBridge(steelSource.gaugeFactor/2*(120-(-40))*1e-6,steelSource.gaugeFactor,nu)*1e6-bridge(120,-40,nu))<1e-10);
 check('signed-compression',bridge(-100,30,nu)<0);
 check('calibrated-sign-reconciliation',Math.abs(sourceFEA.calibrated236GPa.negativeVertical_microstrain-128)<1);
 check('unique-source-identities',new Set(rows.map(r=>r.id)).size===12&&rows.flatMap(r=>r.gauges).length===36);
 check('no-fit',E===200000&&nu===.3&&rows.every(r=>r.gauges.every(g=>Number.isFinite(g.error_pct))));
 return {schema:'PU-A1-signed-bridge-audit-1',source:steelSource,sourceFEA,rows,checks,passed:checks.filter(c=>c.pass).length,total:checks.length,scope:'12 original loaded-axis records + 24 simultaneous off-axis source readings. Supplemental companion observations; original record predictions unchanged. No calibrated E or assumed measured axial strain.'};
}
function preloadAudit(c,resolve){
 const variants=['table','prose'].map(interpretation=>{const torque=interpretation==='table'?c.tableTorque_Nm:c.proseTorque_Nm,app=resolve(c,torque).app_kN;return {interpretation,torque_Nm:torque,app_kN:app,measured_kN:c.measured_kN,publishedTheory_kN:c.publishedTheory_kN,theoryDifference_kN:app-c.publishedTheory_kN,roundingConsistent:Math.abs(app-c.publishedTheory_kN)<=.0500000001,error_pct:100*(app-c.measured_kN)/c.measured_kN};});
 return {schema:'PU-A1-preload-source-reconciliation-1',caseId:c.id,source:'https://eprints.whiterose.ac.uk/id/eprint/9172/1/15_Marshall_et_al_bolted_joints_Strain_2006_pre-submit.pdf',locator:'§5.1, Eq. 5, Table 1',variants,sourceConflict:true,measurementBasis:'Ultrasonically integrated interplate clamping load, not direct retained U-bolt leg tension.',scope:'Prose torque is consistent with published theoretical column to its reported rounding. Table labels conflict; both retained. No fitted K and no claim that one interpretation is the actual experimental torque.'};
}
function mountMeasured({panel,el,table}){
 const box=el('details');box.id='ext-measured-preload';box.append(el('summary','Measured retained leg forces — explicit RG input transfer'),el('p','Enter independently measured retained forces after tightening/locking. This is an explicit initial force-target scenario, not reconstruction of the actual installed contact state. It reuses existing RG individual overrides; no inferred common force or nut factor. Do not transfer Sheffield straight-bolt measurements as U-bolt leg forces.'));
 const fields=el('div');fields.className='fields';
 function field(id,label,type){const l=el('label',label);l.className='field';const e=el('input');e.type=type;e.id=id;if(type==='number'){e.step='any';e.min='0';}l.append(e);fields.append(l);return e;}
 const left=field('ext-retained-left','Measured left retained force (N)','number'),right=field('ext-retained-right','Measured right retained force (N)','number'),ul=field('ext-retained-left-u','Left force uncertainty ±N (optional)','number'),ur=field('ext-retained-right-u','Right force uncertainty ±N (optional)','number'),source=field('ext-retained-source','Measurement / calibration reference','text'),stage=field('ext-retained-stage','Measurement condition / time (optional)','text');
 const preview=el('div'),apply=el('button','Apply measured force targets to RG'),status=el('p');apply.type='button';apply.id='ext-apply-measured';status.id='ext-measured-status';status.setAttribute('aria-live','polite');
 const parse=e=>e.value.trim()===''?null:Number(e.value);
 function draft(){const forces=[parse(left),parse(right)],uncertainty=[parse(ul),parse(ur)];return {forces,uncertainty,source:source.value.trim(),condition:stage.value.trim()||null,valid:forces.every(v=>Number.isFinite(v)&&v>=0)&&uncertainty.every(v=>v===null||Number.isFinite(v)&&v>=0)&&!!source.value.trim()};}
 function refresh(){const q=draft();preview.replaceChildren();apply.disabled=!q.valid;
  if(!q.valid){preview.append(el('p','Enter both nonnegative measured forces and their source. Unknown uncertainty remains blank.'));return;}
  preview.append(table(['Leg','Measured force (N)','Measurement uncertainty (N)'],[['Left',q.forces[0],q.uncertainty[0]??'Unknown'],['Right',q.forces[1],q.uncertainty[1]??'Unknown']]),el('p','Total = '+(q.forces[0]+q.forces[1])+' N; L − R = '+(q.forces[0]-q.forces[1])+' N. Applying replaces RG target overrides and uses its simultaneous target scenario; existing RG result is invalidated. Original benchmark records are unaffected.'));
 }
 for(const e of [left,right,ul,ur,source,stage])e.addEventListener('input',()=>{status.textContent='';refresh();});
 apply.onclick=()=>{const q=draft();if(!q.valid)return;try{
  const prior=RGWorkspace.getCase()||RGWorkspace.designSnapshot(),before=RG.preload(prior).targets;
  const receipt={schema:'PU-A1-measured-retained-transfer-1',sourceCase:q.source,revision:prior.revision,force_N:q.forces,sourceInputs:{measurementReference:q.source,condition:q.condition,uncertainty_N:q.uncertainty,previousTargets_N:before},installedState:null,destination:'RG simultaneous target-force scenario; actual installed state not established',measurementBasis:'Owner-entered independent retained leg force; uncertainty is provenance, not a solver load adjustment'};
  RGWorkspace.applyPreloadScenario(q.forces,receipt);
  const after=RGWorkspace.getCase();status.textContent='Applied L/R target forces '+RG.preload(after).targets.join(' / ')+' N. Open Rotational Grip FEA and calculate; compare achieved installation forces separately. Source retained in case and result JSON.';
 }catch(err){status.textContent='Unable to apply: '+err.message;}};
 box.append(fields,preview,apply,status);refresh();panel.append(box);return box;
}
return {steelAudit,steelSource,series,bridge,voltageToBridge,preloadAudit,mountMeasured};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=PUAccuracy;
