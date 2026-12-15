import {coaxialGrip} from './empirical-grip.mjs';
import {combinedSection} from './empirical-combined-section.mjs';
import {plateStability} from './empirical-stability.mjs';
import {checkPlateSection} from './empirical-section.mjs';
import {modernStructuralAudit} from './modern-structural-audit.mjs';
// Prescribed-pressure engineering method. Independent of contact/FEA stiffness.
import {legacyReference} from './legacy-section-reference.mjs';
import {normalizeSource,historicalIdentity,applyScheduleGeometry,sourceReceipt,auditBandSource} from './source-authority.mjs';
import {torqueReference} from './source-data.mjs';
const finite=v=>typeof v==='number'&&Number.isFinite(v),pos=v=>finite(v)&&v>0,nonneg=v=>finite(v)&&v>=0;
const sum=v=>v.reduce((a,b)=>a+b,0);
const ratio=(a,b)=>b>0?a/b:a===0?0:'unbounded';
export function pressureBand(b){
 const g=b.geometry??{},e=b.empirical??{},r=g.radius,w=g.width,mu=b.mu;
 if(![r,w].every(pos)||!nonneg(mu)||!nonneg(e.pmin)||!nonneg(e.pmax)||e.pmax<e.pmin)throw Error('Enter actual radius, band width, friction and ordered nonnegative service pressure limits.');
 const area=2*Math.PI*r*w,at=p=>({pressure:p,normal:p*area,hoop:p*r*w,axial:mu*p*area,torsion:mu*p*area*r,bandStress:pos(g.bandThickness)?p*r/g.bandThickness:null});
 const out={radius:r,width:w,mu,area,min:at(e.pmin),max:at(e.pmax),installation:null,warnings:[]};
 if(nonneg(e.pinstall)){
  const h=e.pinstall*r*w;out.installation={pressure:e.pinstall,hoopPerSplit:h,totalTwoSplitForce:2*h,bolts:[]};
  // Actual symmetric split target; never interpret the historical D*b*p group formula as per bolt.
  for(const [j,q] of (Array.isArray(e.groups)?e.groups:[]).entries()){
   if(j>=2)break;
   if(!Number.isInteger(q?.count)||q.count<1||![q.area,q.d,q.K,q.allow].every(pos)||!nonneg(q.prev)){out.warnings.push('Split '+(j+1)+': enter actual equal-sharing count, individual stress area, diameter, nut factor, prevailing torque and stress limit.');continue;}
   const force=h/q.count,stress=force/q.area;out.installation.bolts.push({split:j+1,count:q.count,force,stress,torque:q.K*force*q.d/1000+q.prev,utilization:stress/q.allow,allow:q.allow});if(stress>q.allow)out.warnings.push('Split '+(j+1)+': estimated bolt stress exceeds entered limit.');
  }
  if(out.installation.bolts.length!==2)out.warnings.push('Individual installation estimates incomplete; pressure-based service screening remains available.');
 }else out.warnings.push('Installation pressure absent or invalid; service pressure results retained, bolt targets unknown.');
 // Independent reverse check of actual input. Never substitutes for service pressure.
 const groups=Array.isArray(e.groups)?e.groups.slice(0,2):[];
 if(groups.some(q=>q?.actualBasis==='torque'||q?.actualBasis==='force')){
  const measured=[];for(const [j,q] of groups.entries()){
   if(!q||!Number.isInteger(q.count)||q.count<1||!pos(q.area)){out.warnings.push('Split '+(j+1)+': actual count and stress area required for reverse check.');continue;}
   const f=q.actualBasis==='force'&&nonneg(q.actualForce)?q.actualForce:q.actualBasis==='torque'&&pos(q.d)&&pos(q.K)&&nonneg(q.prev)&&nonneg(q.actualTorque)&&q.actualTorque>=q.prev?1000*(q.actualTorque-q.prev)/(q.K*q.d):null;
   if(f===null){out.warnings.push('Split '+(j+1)+': missing actual force or valid torque above prevailing torque.');continue;}
   const H=f*q.count,stress=f/q.area;measured.push({split:j+1,force:f,stress,groupForce:H,idealPressure:H/(r*w),utilization:pos(q.allow)?stress/q.allow:null});if(pos(q.allow)&&stress>q.allow)out.warnings.push('Split '+(j+1)+': actual bolt stress estimate exceeds entered limit.');
  }
  const difference=measured.length===2?Math.abs(measured[0].groupForce-measured[1].groupForce):null;
  const balanced=difference!==null&&nonneg(e.splitBalanceTolerance)?difference<=e.splitBalanceTolerance:null;
  out.actualInstallation={groups:measured,difference,balanced,idealInstalledPressure:balanced===true?sum(measured.map(v=>v.groupForce))/(2*r*w):null};
  if(balanced!==true)out.warnings.push('No common ideal installed pressure inferred: two valid split forces and explicit balance tolerance required. Prescribed service pressure unchanged.');
 }
 out.warnings.push('Prescribed uniform pressure over full circumference; symmetric ideal membrane split force and equal sharing within each entered group. No preload retention, pressure redistribution, prying or slip history is predicted.');
 return out;
}
export function applyHistoricalPressure(b,db,id){
 const h=db.historical.find(v=>v.id===id),identity=h&&historicalIdentity(db,h);if(!h||!identity.lookup)throw Error('Select an original historical record with verified OD lookup lineage.');
 if(torqueReference(h,db.historicalBasis).status!=='HISTORICAL_REFERENCE'||h.pmin>h.pmax)throw Error('Historical pressure source invalid.');
 const applied=applyScheduleGeometry(b,identity.lookup,db);return {...applied,geometry:{...applied.geometry,width:h.width},mu:h.mu,empirical:{...b.empirical,pmin:h.pmin,pmax:h.pmax,pinstall:h.pinstall,referenceId:id},empiricalReferenceId:id};
}
function historical(db,b){
 const id=b.empirical?.referenceId;if(!id)return null;
 const h=db?.historical.find(v=>v.id===id);if(!h)return {warning:'Historical source unavailable; actual inputs remain independent.'};
 const ref=torqueReference(h,db.historicalBasis??{}),e=b.empirical,g=b.geometry??{};
 const match=ref.status==='HISTORICAL_REFERENCE'&& !auditBandSource(b,db).warnings.some(w=>/OD reference|OD schedule provenance|Actual pipe OD differs/.test(w))&&2*g.radius===h.od&&g.width===h.width&&b.mu===h.mu&&e.pmin===h.pmin&&e.pmax===h.pmax&&e.pinstall===h.pinstall&&historicalIdentity(db,h).lookup?.id===b.odReference?.id;
 const rounding=db.schema==='CL-A1.source.v1'&&ref.status==='HISTORICAL_REFERENCE'&&h.cells?.['46']&&h.cells?.['47']?{torqueCeiling5Nm:Math.ceil(ref.torque/5)*5,stressRoundUp10MPa:Math.ceil((1000*Math.ceil(ref.torque/5)*5/(db.historicalBasis.nutFactor*h.bolt*h.groupArea))/10)*10}:null;
 return {source:sourceReceipt(db,h),matchesInput:!!match,reference:ref,rounding,warning:'Historical group formula D*b*p; worksheet bolt count/torque basis is not an actual split allocation. No automatic bolt selection.'};
}
import {buildEmpiricalEnvelope} from './empirical-envelope.mjs';
import {recoverCuts} from './shoe-cuts.mjs';
export function evaluateEmpiricalLoad(c,deps,bands){
 const warnings=[];
 let grip=null;const ok=bands.length>0&&bands.every(b=>b.result),loads=c.loads??{};
 if(ok){const a=bands.map(b=>b.result),same=a.every(b=>b.radius===a[0].radius);grip={minAxial:sum(a.map(b=>b.min.axial)),maxAxial:sum(a.map(b=>b.max.axial)),minTorsion:sum(a.map(b=>b.min.torsion)),maxTorsion:sum(a.map(b=>b.max.torsion)),combined:null};
  if(same&&finite(loads.Fx)&&finite(loads.Mx)){const demand=Math.hypot(loads.Fx,loads.Mx/a[0].radius);grip.combined={demand,minUtilization:ratio(demand,grip.minAxial),maxUtilization:ratio(demand,grip.maxAxial)};}
  else if(c.empiricalGripBasis==='coaxial-free-allocation'&&finite(loads.Fx)&&finite(loads.Mx))try{const min=coaxialGrip(a,'min',loads.Fx,loads.Mx),max=coaxialGrip(a,'max',loads.Fx,loads.Mx);grip.combined={minUtilization:min.utilization,maxUtilization:max.utilization,allocation:{min,max},warning:'Ideal coaxial required traction allocation at fixed pressure; utilization above 1 is infeasible, not predicted actual load sharing.'};}catch(e){warnings.push(e.message)}
  else warnings.push('Combined axial/torsion utilization requires common radius or explicit coaxial free-allocation assumption and signed Fx/Mx; pure bounds retained.');
 }else warnings.push('Incomplete band pressure inputs: aggregate grip unknown, valid individual results retained.');
 let reactions=null,section=null,weld=null,web=null;
 try{reactions=deps.transfer(loads,c.offset)}catch(e){warnings.push(e.message)}
 if(reactions){for(const [name,fn] of [['section',()=>deps.sectionStress(reactions,c.section??{})],['weld',()=>{if(c.weldPlaneZ!=null&&!finite(c.weldPlaneZ))throw Error('Enter a finite weld plane Z.');const r=deps.weldGroup(c.weldPlaneZ==null?reactions:deps.transfer(reactions,[0,0,-c.weldPlaneZ]),c.welds,c.weldAllow);return {...r,planeZ:c.weldPlaneZ??null,warning:r.warning+(c.weldPlaneZ==null?' Weld plane Z not supplied; result uses legacy reference-plane assumption.':'')};}],['web',()=>c.web&&Object.values(c.web).some(v=>v!=null)?deps.evaluateWeb(reactions,c.web):null]])try{const q=fn();if(name==='section')section=q;else if(name==='weld')weld=q;else web=q}catch(e){warnings.push(name+': '+e.message)}}
 let plate=null;if(c.empiricalPlate){try{if(!reactions)throw Error('Enter actual signed loads and load reference.');plate=checkPlateSection(reactions,c.empiricalPlate,deps.transfer)}catch(e){warnings.push('Plate section: '+e.message)}}
 const stability=plateStability(plate,c.empiricalPlate,c.empiricalStability);
 const cuts=reactions?recoverCuts(c,null,reactions,deps.transfer):null;
 const combined=combinedSection(plate,c.empiricalPlate);
 return {grip,reactions,section,weld,web,plate,combined,stability,cuts,warnings};
}
export function empiricalDesign(c,deps){
 let db=null;const warnings=[];try{if(c.sourceLibrary)db=normalizeSource(c.sourceLibrary)}catch(e){warnings.push(e.message)}
 const bands=(c.bands??[]).map((b,i)=>{let result=null;try{result=pressureBand(b)}catch(e){warnings.push('Band '+(i+1)+': '+e.message)}return {inputIndex:i,result,historical:historical(db,b)}});
 const primary=evaluateEmpiricalLoad(c,deps,bands);
 const {grip,reactions,section,weld,web,plate,combined,stability,cuts}=primary;warnings.push(...primary.warnings);
 let legacy=null;if(c.empiricalLegacy){const e=c.empiricalLegacy,src=db?.legacy.find(v=>v.id===e.referenceId);const g=e.inputs??{};const r=legacyReference({inputs:g,cached:src?.cached??{}});const match=!!src&&Object.keys(src.inputs??{}).every(k=>src.inputs[k]===g[k]);legacy={...r,status:r.status==='HISTORICAL_RECONSTRUCTION'&&!match?'EMPIRICAL_LEGACY_FORMULATION':r.status,source:src?sourceReceipt(db,src):null,sourceInputsMatch:match,checks:match?r.checks??[]:[]};if(r.minimum<0)warnings.push('Legacy formula gives negative remaining capacity: entered compression exceeds its elastic limit. No positive capacity inferred.');if(r.status!=='HISTORICAL_RECONSTRUCTION')warnings.push(r.warning);}
 return {schema:'CL-A1.R02',mode:'empirical',empiricalDesign:{bands,grip,legacy,plate,combined,stability,cuts,envelope:buildEmpiricalEnvelope(c,bands,primary,config=>evaluateEmpiricalLoad(config,deps,bands)),modernAudit:modernStructuralAudit(db)},bands:[],contact:null,coupled:null,reactions,section,weld,web,warnings,sourceAuthority:deps.auditCaseSource(c),authority:'Empirical prescribed-pressure and elastic structural screening only; no FEA, achieved slip capacity, physical calibration or field rating.'};
}
