/* Local coupled contact derivatives and transverse compliance; explicit units. */
/* COMMON-FEA:coupledFrictionDirection:BEGIN */
function coupledFrictionDirection(e,g,kn,kt,mu,de,dg){
 // Positive gap = separation; positive generalized resistance. Directional derivative at nonsmooth boundaries.
 const f=Number.isFinite;
 if(!Array.isArray(e)||![1,2].includes(e.length)||!Array.isArray(de)||de.length!==e.length||![...e,...de,g,kn,kt,mu,dg].every(f)||kn<=0||kt<=0||mu<0)return null;
 const p=Math.max(0,-kn*g),dp=g<0?-kn*dg:g>0?0:Math.max(0,-kn*dg),cap=mu*p,dc=mu*dp,d=Math.hypot(...e),r=kt*d;
 const z=fixedCapFriction(e,kt,cap);if(!z)return null;
 const zero=e.map(()=>0);let dq;
 if(cap===0&&dc===0)dq=zero;
 else if(d===0){const trial=de.map(v=>kt*v),n=Math.hypot(...trial);dq=n===0?zero:trial.map(v=>v*Math.min(1,(cap>0?Infinity:dc)/n));}
 else {const u=e.map(v=>v/d),radial=de.reduce((s,v,i)=>s+v*u[i],0),dr=kt*radial,elastic=cap>r||(cap===r&&dr<=dc);
  dq=elastic?de.map(v=>kt*v):u.map((v,i)=>v*dc+cap/d*(de[i]-v*radial));}
 return {normal_N:p,normalRate_N:dp,cap_N:cap,capRate_N:dc,force_N:z.force_N,forceRate_N:dq,state:z.state,scope:'Directional derivative in local gap and elastic trial displacement; geometry derivatives and assembled DOFs remain application-owned.'};
}
/* COMMON-FEA:coupledFrictionDirection:END */
/* COMMON-FEA:condensedSeatTangent:BEGIN */
function condensedSeatTangent(q,P,Kf,Kr,k,ri,ro){
 // Local transverse problem only. theta = beta + M(1/Kf+1/Kr), axial approach delta.
 if(!q||![P,Kf,Kr,k,ri,ro,q.relativeTilt_rad,q.maxPressure_MPa].every(Number.isFinite)||P<=0||Kf<=0||Kr<=0||k<=0||ri<0||ro<=ri)return null;
 const beta=q.relativeTilt_rad,b=Math.abs(beta),delta=q.maxPressure_MPa/k-b*ro;
 const disk=(r,a)=>{if(r===0||a>=r)return [0,0,0];if(a<=-r)return [Math.PI*r*r,0,Math.PI*r**4/4];const y=Math.sqrt(Math.max(0,r*r-a*a)),t=Math.acos(a/r);return [r*r*t-a*y,2*y**3/3,(r**4*t+a*y*(r*r-2*a*a))/4];};
 const a=b===0?-ro:-delta/b,o=disk(ro,a),i=disk(ri,a),A=o[0]-i[0],B=(o[1]-i[1])*Math.sign(beta),I=o[2]-i[2];
 if(!(A>0))return null;
 const h11=k*A,h12=k*B,h22=k*I,C=1/Kf+1/Kr,D=1+C*h22,H11=h11-C*h12*h12/D,H12=h12/D,H22=h22/D,S=h22-h12*h12/h11;
 if(!(H11>0)||!(S>=0))return null;
 return {approach_mm:delta,activeArea_mm2:A,localTangent:[[h11,h12],[h12,h22]],condensedTangent:[[H11,H12],[H12,H22]],atFixedForce_Nmm_rad:S/(1+C*S),momentPerForce_mm:H12/H11,approachPerForce_mm_N:1/H11,approachPerAngle_mm_rad:-H12/H11,scope:'Fixed-force transverse strip/annulus compliance; no planar residual feedback or inferred material stiffness.'};
}
/* COMMON-FEA:condensedSeatTangent:END */
/* COMMON-FEA:auditCoupling:BEGIN */
function auditCoupling(steps,m,c,prev){
 const rows=[],seats=[],limits={traction_N:0,normal_N:0,extension_mm:0},seen=new Map(),counts={observed:0,unknown:0,open:0,slip:0};
 const g=c.geometry,mat=c.materials,foot=g.washers_per_leg>0?g.washer_od_mm:g.nut_face_mm,bore=g.washers_per_leg>0?Math.max(g.rod_d+g.hole_extra,g.washer_id_mm):g.rod_d+g.hole_extra;
 for(const [index,s] of steps.entries()){
  const next=new Map();let maxGapRate=0,sliding=0,observed=0;
  for(const p of s.contacts??[]){
   if(Number.isFinite(p.tangent))next.set(p.i,p.tangent);
   const w=p.i==='lower'?1:m.weights[p.i],kn=p.i==='lower'?c.contact.lowerKn:c.contact.kn*w,kt=p.i==='lower'?c.contact.lowerKt:c.contact.kt*w,prior=index===0?null:seen.get(p.i);
   if(![prior,kn,kt,p.gap,p.ds,p.mu,p.normal,p.tangent].every(Number.isFinite)||kt<=0){counts.unknown++;continue;}
   const r=coupledFrictionDirection([p.ds-prior/kt],p.gap,kn,kt,p.mu,[0],-1);if(!r){counts.unknown++;continue;}
   counts.observed++;observed++;if(r.normal_N===0)counts.open++;if(r.state==='slip'){counts.slip++;sliding++;}
   limits.traction_N=Math.max(limits.traction_N,Math.abs(r.force_N[0]+p.tangent));limits.normal_N=Math.max(limits.normal_N,Math.abs(r.normal_N-p.normal));maxGapRate=Math.max(maxGapRate,Math.abs(r.forceRate_N[0]));
  }
  rows.push({index,stage:s.stage,observed,sliding,maxClosingTractionRate_N_mm:maxGapRate});seen.clear();for(const [key,v] of next)seen.set(key,v);
  for(const h of s.sectionAudit?.hardware??[]){const q=h.compatibility,t=condensedSeatTangent(q,h.axial_N,q?.flangeK_Nmm_rad,mat.transverseK,mat.transverseSeatK,bore/2,foot/2);if(t)seats.push({index,stage:s.stage,leg:h.leg,...t});}
 }
 const deformation=[];
 if(steps.length&&prev?.nodes&&prev?.elements)for(const e of prev.elements){const a=m.els[e.i],p=prev.nodes[e.i],q=prev.nodes[e.j];if(!a||!p||!q)continue;const L=Math.hypot(q[0]-p[0],q[1]-p[1]),extension=L-a.L,constitutive=e.N*a.L/(a.E*a.A);limits.extension_mm=Math.max(limits.extension_mm,Math.abs(extension-constitutive));deformation.push({element:[e.i,e.j],restLength_mm:a.L,deformedChord_mm:L,chordExtension_mm:extension,axialStrain:extension/a.L,constitutiveExtension_mm:constitutive});}
 return {schema:'coupled-mechanics-audit-1',rows,seats,counts,limits,deformation,scope:'Accepted local contact directional response, transverse annular compliance and rod chord strain. No new global tangent, 3D seating feedback, or physical test equivalence. First accepted traction history is conservatively unassessed.'};
}
/* COMMON-FEA:auditCoupling:END */
