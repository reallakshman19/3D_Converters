import {empiricalDesign} from './empirical-design.mjs';
import {compareEmpirical} from './empirical-comparison.mjs';
import {recoverShoeNetwork} from './shoe-network.mjs';
import {recoverCuts} from './shoe-cuts.mjs';
import {auditCaseSource} from './source-authority.mjs';
import {solveLocalBand,buildRadialModel,solveScaledSPD} from './local-contact.mjs';
import {solveCoupled} from './coupled-contact.mjs';
import {localStructure,evaluateWeb} from './structural-local.mjs';
import {checkDistribution} from './distribution.mjs';
function positive(x){return typeof x==="number"&&Number.isFinite(x)&&x>0}

function finite(x){return typeof x==="number"&&Number.isFinite(x)}

function sum(a){return a.reduce((s,v)=>s+v,0)}

function radialCompliance(g){
  const {radius:R,width:b,bandThickness:t,bandE:E,pipeThickness:w,pipeE:Ep,pipeNu:nu,lugCompliance}=g;
  if(![R,b,t,E,w,Ep].every(positive)||w>=R||!finite(nu)||nu<=-1||nu>=.5||!finite(lugCompliance)||lugCompliance<0)throw Error("Provide valid radius, band/pipe properties and explicit total lug compliance.");
  const a=R-w;
  const ring=2*Math.PI*R/(E*b*t);
  const pipe=2*Math.PI/(Ep*b)*((R*R+a*a)/(R*R-a*a)-nu);
  return {ring,pipe,lug:lugCompliance,total:ring+pipe+lugCompliance};
}

function boltTarget(b){
  if(!positive(b.k)||!positive(b.area))throw Error("Every bolt requires stiffness (N/mm) and stress area (mm²).");
  if(b.mode==="force"&&finite(b.force)&&b.force>=0)return b.force;
  if(b.mode==="torque"&&positive(b.d)&&positive(b.K)&&finite(b.torque)&&finite(b.prev)&&b.prev>=0&&b.torque>=b.prev)return 1000*(b.torque-b.prev)/(b.K*b.d);
  throw Error("Provide measured force or torque, prevailing torque, diameter and nut factor.");
}

function splitClosure(bolts,H){
  if(H===0)return Math.max(...bolts.map(b=>b.delta));
  let active=bolts.slice(),q;
  while(active.length){
    q=(sum(active.map(b=>b.k*b.delta))-H)/sum(active.map(b=>b.k));
    const next=active.filter(b=>b.delta>q);
    if(next.length===active.length)return q;
    active=next;
  }
  throw Error("Invalid bolt active set.");
}

function equilibrium(splits,offset,C,tol){
  if(!positive(tol)||!positive(C)||!finite(offset)||splits.length!==2||splits.some(s=>!s.length||s.some(b=>!positive(b.k)||!finite(b.delta))))throw Error("Provide two populated split groups and explicit positive force tolerance.");
  const residual=H=>sum(splits.map(s=>splitClosure(s,H)))-offset-C*H;
  let lo=0,hi=1;
  if(residual(0)<=0)return {H:0,forces:splits.map(s=>s.map(()=>0)),closureResidual:residual(0),contact:"open"};
  for(let i=0;i<100&&residual(hi)>0;i++)hi*=2;
  if(residual(hi)>0)throw Error("Could not bracket ring equilibrium.");
  for(let i=0;i<200&&hi-lo>tol;i++){const m=(hi+lo)/2;if(residual(m)>0)lo=m;else hi=m}
  const H=(lo+hi)/2;
  const forces=splits.map(s=>{const q=splitClosure(s,H);return s.map(b=>b.k*Math.max(0,b.delta-q))});
  return {H,forces,closureResidual:residual(H),contact:"closed",splitResiduals:forces.map(s=>sum(s)-H)};
}

function solveBand(g,splits,installation){
  const C=radialCompliance(g);
  const {mode,gap,serviceGapChange,tolerance}=installation;
  if(!finite(gap)||gap<0||!finite(serviceGapChange)||!positive(tolerance)||splits.length!==2||splits.some(s=>!s.length||s.some(b=>!positive(b.k)||!positive(b.area)||!finite(b.loss)||b.loss<0)))throw Error("Specify initial radial gap, service gap change, force tolerance and each bolt's stiffness, area and settlement loss.");
  let installed, service, warnings=[];
  if(mode==="closure"){
    if(splits.some(s=>s.some(b=>!finite(b.delta)||b.delta<0)))throw Error("Specify nonnegative locked shortening of each bolt.");
    installed=equilibrium(splits,2*Math.PI*gap,C.total,tolerance);
    service=equilibrium(splits.map(s=>s.map(b=>({...b,delta:b.delta-b.loss}))),2*Math.PI*(gap+serviceGapChange),C.total,tolerance);
  } else if(mode==="force"||mode==="torque"){
    const targets=splits.map(s=>s.map(b=>boltTarget({...b,mode})));
    const Hs=targets.map(sum);
    if(Math.abs(Hs[0]-Hs[1])>tolerance){
      return {status:"conditional",targets,splitForces:Hs,warnings:["Unequal split resultants violate uniform membrane equilibrium; individual bolt estimates retained, coupled contact requires a bending/asymmetric model."]};
    }
    const H=(Hs[0]+Hs[1])/2;
    installed={H,forces:targets,contact:H>0?"closed":"open"};
    const locked=splits.map((s,j)=>s.map((b,i)=>({...b,delta:targets[j][i]/b.k-b.loss})));
    service=equilibrium(locked,2*Math.PI*serviceGapChange-C.total*H,C.total,tolerance);
    warnings.push("Force/torque targets treated as simultaneous installed equilibrium, not a solved tightening sequence.");
  }else throw Error("Choose force, torque or locked shortening mode.");
  const p=service.H/(g.radius*g.width), N=2*Math.PI*service.H, a=g.radius-g.pipeThickness;
  const bolts=service.forces.map((s,j)=>s.map((F,i)=>({force:F,stress:F/splits[j][i].area})));
  warnings.push("Axisymmetric membrane/plane-stress pipe screening; no lug bending, local contact, axial interaction or service transverse redistribution. Separate bands assumed independent.");
  return {status:"conditional",installed,service,compliance:C,pressure:p,normal:N,bandMembrane:service.H/(g.width*g.bandThickness),pipeHoopInner:-2*p*g.radius*g.radius/(g.radius*g.radius-a*a),bolts,warnings};
}

function grip(bands,loads){
  if(bands.some(b=>!finite(b.normal))||!finite(loads.Fx)||!finite(loads.Mx)||bands.some(b=>!finite(b.mu)||b.mu<0||!positive(b.radius)))return {warning:"Contact state or friction missing."};
  const axial=sum(bands.map(b=>b.mu*b.normal)),torque=sum(bands.map(b=>b.mu*b.normal*b.radius));
  // At different radii an ellipse is not the exact distributed friction envelope.
  if(bands.some(b=>Math.abs(b.radius-bands[0].radius)>1e-8))return {axial,torque,warning:"Different radii: separate pure capacities only; combined envelope requires traction allocation."};
  const demand=Math.hypot(loads.Fx,loads.Mx/bands[0].radius);
  return {axial,torque,demand,utilization:axial?demand/axial:demand===0?0:"unbounded",warning:"Axial/torsional grip uses the supplied or computed pressure state; pressure redistribution due to tangential slip is not solved."};
}

function transfer(loads,offset){
  if(!["Fx","Fy","Fz","Mx","My","Mz"].every(k=>finite(loads[k]))||!Array.isArray(offset)||offset.length!==3||!offset.every(finite))throw Error("Enter six signed loads and position vector from check origin to load point.");
  const [x,y,z]=offset,{Fx,Fy,Fz,Mx,My,Mz}=loads;
  return {Fx,Fy,Fz,Mx:Mx+y*Fz-z*Fy,My:My+z*Fx-x*Fz,Mz:Mz+x*Fy-y*Fx};
}

function sectionStress(l,s){
  if(!["A","Zx","Zy","Avx","Avy","Zt","allow"].every(k=>positive(s[k])))throw Error("Enter actual section properties and screening stress limit.");
  const normal=Math.abs(l.Fz)/s.A+Math.abs(l.Mx)/s.Zx+Math.abs(l.My)/s.Zy;
  const shear=Math.hypot(l.Fx/s.Avx,l.Fy/s.Avy)+Math.abs(l.Mz)/s.Zt;
  const equivalent=Math.hypot(normal,Math.sqrt(3)*shear);
  return {normal,shear,equivalent,utilization:equivalent/s.allow,warning:"Conservative symmetric-section elastic screen; no buckling or local connection failure."};
}

function weldGroup(l,segments,allow){
  if(!positive(allow)||!Array.isArray(segments)||!segments.length)throw Error("Enter actual weld segments and allowable.");
  const rows=segments.map(s=>{
    if(![s.x1,s.y1,s.x2,s.y2].every(finite)||!positive(s.throat))throw Error("Invalid weld coordinates/throat.");
    const dx=s.x2-s.x1,dy=s.y2-s.y1,L=Math.hypot(dx,dy);
    if(!positive(L))throw Error("Zero-length weld.");
    return {...s,dx,dy,A:L*s.throat,x:(s.x1+s.x2)/2,y:(s.y1+s.y2)/2};
  });
  const A=sum(rows.map(s=>s.A)),cx=sum(rows.map(s=>s.A*s.x))/A,cy=sum(rows.map(s=>s.A*s.y))/A;
  const xx=sum(rows.map(s=>s.A*((s.x-cx)**2+s.dx*s.dx/12))),yy=sum(rows.map(s=>s.A*((s.y-cy)**2+s.dy*s.dy/12))),xy=sum(rows.map(s=>s.A*((s.x-cx)*(s.y-cy)+s.dx*s.dy/12)));
  const det=xx*yy-xy*xy,J=xx+yy;
  if(det<=1e-12*J*J)throw Error("Line weld geometry has singular biaxial section; use appropriate local model.");
  const q=transfer(l,[-cx,-cy,0]),a=(-q.My*yy-q.Mx*xy)/det,b=(q.Mx*xx+q.My*xy)/det;
  const points=rows.flatMap(s=>[[s.x1,s.y1],[s.x2,s.y2]]).map(([X,Y])=>{
    const x=X-cx,y=Y-cy,normal=q.Fz/A+a*x+b*y,tx=q.Fx/A-q.Mz*y/J,ty=q.Fy/A+q.Mz*x/J;
    return {X,Y,normal,tx,ty,equivalent:Math.hypot(normal,Math.sqrt(3)*Math.hypot(tx,ty))};
  });
  const maximum=Math.max(...points.map(p=>p.equivalent));
  return {A,cx,cy,xx,yy,xy,J,points,maximum,utilization:maximum/allow,warning:"Elastic line-weld equivalent stress screen; not a code-specific weld interaction or fatigue check."};
}

function coupledBand(b,station,coupled){
 if(!station)return {status:'unknown',warnings:coupled.warnings||['Coupled result unavailable.']};
 const s={...station,converged:true,residual:Math.max(0,...Object.entries(coupled.residual).map(([k,v])=>Math.abs(v)/(k.startsWith("M")?b.geometry.radius:1))),pipeDisplacement:station.displacement.slice(1,3),pipeReaction:station.force.slice(1,3)};
 const r={status:coupled.status,installed:station.installed,service:s,normal:station.normal,pressure:station.pressure,bolts:[0,1].map(j=>station.bolts.filter(v=>v.group===j)),warnings:coupled.warnings};
 return {...r,radius:b.geometry.radius,mu:b.mu,localStructural:localStructure(b,r)};
}
function calculate(c){
  if(c.serviceModel==='empirical')return empiricalDesign(c,{transfer,sectionStress,weldGroup,evaluateWeb,auditCaseSource});
  const warnings=[],bands=[];let coupled=null;
  if(c.serviceModel==='coupled'){
    try{coupled=solveCoupled(c.bands||[],c.loads||{},c.coupled||{},{radialModel:buildRadialModel,radialSolve:solveLocalBand,target:boltTarget,spd:solveScaledSPD})}
    catch(e){coupled={status:'unknown',warnings:[e.message]};warnings.push(e.message)}
    for(const [i,b] of (c.bands||[]).entries())bands.push(coupledBand(b,coupled.stations?.find(s=>s.inputIndex===i),coupled));
  }else for(const [i,b] of (c.bands||[]).entries()){
    try{
      const r=b.contactModel==='local'?solveLocalBand(b.geometry,b.splits,b.installation,b.local||{},boltTarget):solveBand(b.geometry,b.splits,b.installation);
      bands.push({...r,radius:b.geometry.radius,mu:b.mu,localStructural:localStructure(b,r)});
    }
    catch(e){bands.push({status:"unknown",warning:e.message});warnings.push("Band "+(i+1)+": "+e.message)}
  }
  if(!bands.length)warnings.push("Add an actual band.");
  const contact=!coupled&&bands.length?grip(bands,c.loads||{}):null;
  let reactions=null,section=null,weld=null,web=null;
  try{if(coupled?.requestedWrench)reactions=transfer(coupled.requestedWrench,c.offset);else if(!coupled||c.coupled?.loadPath==null||c.coupled?.loadPath==='')reactions=transfer(c.loads,c.offset)}catch(e){warnings.push(e.message)}
  if(reactions){
    try{section=sectionStress(reactions,c.section||{})}catch(e){warnings.push(e.message)}
    try{weld=weldGroup(reactions,c.welds,c.weldAllow)}catch(e){warnings.push(e.message)}
    if(c.web&&Object.keys(c.web).length)try{web=evaluateWeb(reactions,c.web)}catch(e){warnings.push(e.message)}
  }
  let achieved=null;
  if(coupled?.achievedWrench){
    try{const r=transfer(coupled.transferredWrench,c.offset);achieved={reactions:r,section:null,weld:null,web:null};
      try{achieved.section=sectionStress(r,c.section||{})}catch(e){warnings.push(e.message)}
      try{achieved.weld=weldGroup(r,c.welds,c.weldAllow)}catch(e){warnings.push(e.message)}
      if(c.web&&Object.keys(c.web).length)try{achieved.web=evaluateWeb(r,c.web)}catch(e){warnings.push(e.message)}
    }catch(e){warnings.push(e.message)}
  }
  // Demand envelope at absolute leg endpoints, achieved envelope at committed states only.
  // These are the existing elastic screening equations, not new local stress recovery.
  function envelope(records){
    const out={section:null,weld:null,web:null};
    for(const v of records){try{const r=transfer(v.wrench,c.offset),candidates={};
      if(section)candidates.section=sectionStress(r,c.section).equivalent;
      if(weld)candidates.weld=weldGroup(r,c.welds,c.weldAllow).maximum;
      if(web)candidates.web=evaluateWeb(r,c.web).equivalent;
      for(const [k,value] of Object.entries(candidates))if(Number.isFinite(value)&&(!out[k]||value>out[k].value))out[k]={value,leg:v.leg,step:v.step,wrench:r};
    }catch(e){warnings.push('Path stress screen: '+e.message);break}}
    return out;
  }
  const pathScreens=coupled?.signedPath?{requested:envelope((coupled.requestedLegs??[]).map((v,i)=>({leg:i+1,step:v.steps,wrench:v.wrench}))),achieved:envelope((coupled.path??[]).map(v=>({leg:v.leg,step:v.step,wrench:v.transferredWrench})))}:null;
  return {schema:"CL-A1.R02",bands,contact,coupled,reactions,section,weld,web,achieved,pathScreens,shoeCuts:recoverCuts(c,coupled,reactions,transfer),shoeNetwork:recoverShoeNetwork(c,coupled,transfer,weldGroup),empiricalComparison:compareEmpirical(c,bands,coupled),sourceAuthority:auditCaseSource(c),distribution:coupled?null:checkDistribution(c.bands||[],bands,c.loads||{}),warnings,authority:"Conditional membrane, 2D curved-frame or coupled beam/contact mechanics; full 3D contact FEA and field capacity are not established."};
}

export { radialCompliance, boltTarget, equilibrium, solveBand, grip, transfer, sectionStress, weldGroup, calculate };
