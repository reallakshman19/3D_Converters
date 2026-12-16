/* Common FEA: existing planar penalty contact and compression-only annular seat.
 * N, mm, rad; explicit inputs. Legacy numerical semantics retained, not a 3D contact formulation. */
/* COMMON-FEA:coulomb:BEGIN */
function coulomb(g,ds,prev,kn,kt,mu){const p=Math.max(0,-kn*g),trial=prev-kt*ds,t=Math.max(-mu*p,Math.min(mu*p,trial)),plastic=kt>0?ds+(t-prev)/kt:ds;return {p,t,trial,plastic,slip:p>0&&Math.abs(trial)>mu*p+1e-8,open:p===0,D:p>0?Math.max(0,-t*plastic):0,U:.5*p*p/kn+(kt>0?.5*t*t/kt:0)};}
/* COMMON-FEA:coulomb:END */
/* COMMON-FEA:transverseSeat:BEGIN */
function transverseSeat(P,theta,Kf,Kr,k,ri,ro){
 const finite=Number.isFinite,pi=Math.PI;
 if(![P,theta,Kf,Kr,k,ri,ro].every(finite)||P<0||Kf<=0||Kr<0||k<=0||ri<0||ro<=ri)return null;
 const A=pi*(ro*ro-ri*ri),I=pi*(ro**4-ri**4)/4,sign=Math.sign(theta),ang=Math.abs(theta);
 // Positive half-plane x>=a: exact zeroth, first and second disk moments.
 const disk=(r,a)=>{if(r===0||a>=r)return [0,0,0];if(a<=-r)return [pi*r*r,0,pi*r**4/4];const y=Math.sqrt(Math.max(0,r*r-a*a)),q=Math.acos(a/r);return [r*r*q-a*y,2*y**3/3,(r**4*q+a*y*(r*r-2*a*a))/4];};
 const ann=a=>{const o=disk(ro,a),i=disk(ri,a);return o.map((x,j)=>x-i[j]);};
 function contact(beta){const slope=k*beta,mean=P/A;if(P===0)return {force_N:0,moment_Nmm:0,minPressure_MPa:0,maxPressure_MPa:0,contactArea_mm2:0,fullContact:false};
  if(mean>=slope*ro)return {force_N:P,moment_Nmm:slope*I,minPressure_MPa:mean-slope*ro,maxPressure_MPa:mean+slope*ro,contactArea_mm2:A,fullContact:true};
  let lo=-ro,hi=ro;for(let j=0;j<56;j++){const a=(lo+hi)/2,[A0,A1]=ann(a);if(slope*(A1-a*A0)>P)lo=a;else hi=a;}
  const a=(lo+hi)/2,[A0,A1,A2]=ann(a);return {force_N:slope*(A1-a*A0),moment_Nmm:slope*(A2-a*A1),minPressure_MPa:0,maxPressure_MPa:slope*(ro-a),contactArea_mm2:A0,fullContact:false};
 }
 let beta=0,M=0,q=contact(0),flange=theta,rod=theta;
 if(P>0&&Kr>0){let lo=0,hi=ang;for(let j=0;j<56;j++){const b=(lo+hi)/2,v=contact(b);if(b+v.moment_Nmm*(1/Kf+1/Kr)>ang)hi=b;else lo=b;}beta=(lo+hi)/2;q=contact(beta);M=sign*q.moment_Nmm;flange=theta-M/Kf;rod=M/Kr;}
 if(P===0){rod=Kr>0?0:theta;beta=Kr>0?ang:0;}
 return {...q,moment_Nmm:M,flangeSlope_rad:flange,rodSlope_rad:rod,relativeTilt_rad:sign*beta,angleResidual_rad:flange-rod-sign*beta,forceResidual_N:q.force_N-P,contactFraction:q.contactArea_mm2/A,flangeK_Nmm_rad:Kf,enteredK_Nmm_rad:Kr,seatK_N_mm3:k};
}
/* COMMON-FEA:transverseSeat:END */
/* COMMON-FEA:progressiveSeatProfile:BEGIN */
function progressiveSeatProfile(P,s,j){
 // Elastic reduced strip and unilateral annulus. Reference axial draw to first touch.
 const {ri_mm:ri,ro_mm:ro,seatK_N_mm3:k,rodRotationalK_Nmm_rad:Kr,EI_Nmm2:EI,lever_mm:L}=s;
 const theta0=s.initialTilt_rad[j],Kf=EI/L,Caa=L**3/(3*EI),Cat=L**2/(2*EI),A=Math.PI*(ro*ro-ri*ri),I=Math.PI*(ro**4-ri**4)/4,theta=theta0+P*Cat,sign=Math.sign(theta),ang=Math.abs(theta),offset=Kr>0?Math.abs(theta0)*ro:0;
 if(P<=0)return {force_N:0,moment_Nmm:0,relativeTilt_rad:Kr>0?theta0:0,flangeSlope_rad:theta0,rodSlope_rad:Kr>0?0:theta0,contactFraction:0,contactArea_mm2:0,fullContact:false,minPressure_MPa:0,maxPressure_MPa:0,displacement_mm:0,energy_Nmm:0,tangent_mm_N:null,forceResidual_N:0,angleResidual_rad:0,flangeK_Nmm_rad:Kf,enteredK_Nmm_rad:Kr,seatK_N_mm3:k};
 let beta=0,M=0,delta=P/(k*A),a0=A,a1=0,a2=I;const S=Kr>0?1/Kf+1/Kr:0;
 if(Kr>0){
  beta=theta/(1+k*I*S);
  if(delta<Math.abs(beta)*ro){
   const disk=(r,a)=>{if(r===0||a>=r)return [0,0,0];if(a<=-r)return [Math.PI*r*r,0,Math.PI*r**4/4];const y=Math.sqrt(Math.max(0,r*r-a*a)),q=Math.acos(a/r);return [r*r*q-a*y,2*y**3/3,(r**4*q+a*y*(r*r-2*a*a))/4];};
   const moments=a=>{const o=disk(ro,a),i=disk(ri,a);return o.map((v,j)=>v-i[j]);};
   // Eliminate pressure slope by force equilibrium, then solve the signed rotation condition.
   let lo=-ro,hi=ro;for(let n=0;n<52;n++){const a=(lo+hi)/2,[B0,B1,B2]=moments(a),F=B1-a*B0,G=B2-a*B1;if(!(F>0)||P*(1/k+S*G)/F>ang)hi=a;else lo=a;}
   const a=(lo+hi)/2,[B0,B1,B2]=moments(a);a0=B0;a1=sign*B1;a2=B2;beta=sign*P/(k*(B1-a*B0));delta=-Math.abs(beta)*a;
  }
  M=k*(delta*a1+beta*a2);
 }
 const flange=theta-M/Kf,rod=Kr>0?M/Kr:flange,displacement=P*Caa-M*Cat+delta+offset;
 const energy=.5*(P*P*Caa-2*P*M*Cat+M*M/Kf+(Kr>0?M*M/Kr:0)+P*delta+M*beta);
 const betaRate=Kr>0?(Cat-S*a1/a0)/(1+S*k*(a2-a1*a1/a0)):0,deltaRate=(1/k-a1*betaRate)/a0,MRate=Kr>0?k*(a1*deltaRate+a2*betaRate):0,tangent=Caa-MRate*Cat+deltaRate;
 return {force_N:P,moment_Nmm:M,relativeTilt_rad:beta,flangeSlope_rad:flange,rodSlope_rad:rod,contactFraction:a0/A,contactArea_mm2:a0,fullContact:a0===A,minPressure_MPa:Math.max(0,k*(delta-Math.abs(beta)*ro)),maxPressure_MPa:k*(delta+Math.abs(beta)*ro),displacement_mm:displacement,energy_Nmm:energy,tangent_mm_N:tangent,forceResidual_N:k*(delta*a0+beta*a1)-P,angleResidual_rad:flange-rod-beta,flangeK_Nmm_rad:Kf,enteredK_Nmm_rad:Kr,seatK_N_mm3:k};
}
/* COMMON-FEA:progressiveSeatProfile:END */
/* COMMON-FEA:progressiveSeatDisplacement:BEGIN */
function progressiveSeatDisplacement(d,s,j){
 // Displacement-controlled equilibrium; tension continuation is numerical only.
 if(d<=0){const q=progressiveSeatProfile(0,s,j);return {...q,force_N:d/s.compliance_mm_N,displacement_mm:d};}
 const minC=s.lever_mm**3/(12*s.EI_Nmm2);let lo=0,hi=d/minC,p=Math.min(hi,d/s.compliance_mm_N),q=progressiveSeatProfile(p,s,j);
 while(q.displacement_mm<d&&p===hi){hi*=2;p=hi;q=progressiveSeatProfile(p,s,j);}
 for(let n=0;n<40;n++){const e=q.displacement_mm-d;if(Math.abs(e)<=1e-12*Math.max(1,d))return q;if(e>0)hi=p;else lo=p;const next=p-e/q.tangent_mm_N;p=Number.isFinite(next)&&next>lo&&next<hi?next:(lo+hi)/2;q=progressiveSeatProfile(p,s,j);}return q;
}
/* COMMON-FEA:progressiveSeatDisplacement:END */
/* COMMON-FEA:seatAxialCompliance:BEGIN */
function seatAxialCompliance(c){
 const g=c.geometry,mat=c.materials,s=g.sectionData;
 const progressive=mat.seatCoupling==='Progressive inclined seat';if(mat.seatCoupling!=='Coupled axial compliance'&&!progressive)return null;
 const fail=reason=>({active:false,reason});
 const tilt=[mat.seatTiltLeft_deg,mat.seatTiltRight_deg];if(progressive&&!tilt.every(v=>Number.isFinite(v)&&Math.abs(v)<=5))return fail('Enter both signed initial bearing inclinations within the reduced small-angle domain (±5 degrees); zero must be explicit.');
 if(g.memberModel!=='Flexible beam'||!s)return fail('Flexible M1 and section data are required for local seat compliance.');
 const [, , , , ,b,tw,, ,tf,,r1]=s,dh=g.rod_d+g.hole_extra,washer=g.washers_per_leg>0,foot=washer?g.washer_od_mm:g.nut_face_mm,bore=washer?Math.max(dh,g.washer_id_mm):dh,nutEnvelope=2*Math.max(g.nut_af_mm,g.nuts_per_leg===2?g.locknut_af_mm:0)/Math.sqrt(3),lever=Math.max(g.root_allow,r1)+g.edge+Math.max(foot,nutEnvelope)/2,xc=tw+lever,width=Math.min(foot,b),ri=bore/2,ro=foot/2,Kr=mat.transverseK,k=mat.transverseSeatK;
 if(![dh,foot,bore,tf,tw,lever,width,mat.memberE,k].every(x=>Number.isFinite(x)&&x>0)||!Number.isFinite(Kr)||Kr<0||ro<=ri||xc-ro<tw||xc+ro>b||xc-dh/2<tw||xc+dh/2>b)return fail('Explicit positive strip/seat properties and full supported annulus are required.');
 const EI=mat.memberE*width*tf**3/12,Kf=EI/lever,Caa=lever**3/(3*EI),Cat=lever**2/(2*EI);
 // Work-conjugate force-controlled condensation. Linear compression-only contact is homogeneous in P.
 const unit=transverseSeat(1,Cat,Kf,Kr,k,ri,ro);
 if(!unit)return fail('Unit-force annular contact solution unavailable.');
 const M=unit.moment_Nmm,delta=unit.maxPressure_MPa/k-Math.abs(unit.relativeTilt_rad)*ro,C=Caa-M*Cat+delta;
 if(!Number.isFinite(C)||C<=0)return fail('Nonpositive or invalid condensed axial compliance.');
 const energy=.5*(Caa-2*M*Cat+M*M/Kf+(Kr>0?M*M/Kr:0)+delta+M*unit.relativeTilt_rad);
 return {active:true,...(progressive?{progressive:true,initialTilt_rad:tilt.map(v=>v*Math.PI/180)}:{}),compliance_mm_N:C,unitEnergy_Nmm:energy,unitMoment_Nmm:M,unitApproach_mm:delta,unitStripDeflection_mm:Caa-M*Cat,unitContactFraction:unit.contactFraction,EI_Nmm2:EI,lever_mm:lever,ri_mm:ri,ro_mm:ro,rodRotationalK_Nmm_rad:Kr,seatK_N_mm3:k,scope:progressive?'Progressive elastic annular seating with explicit signed initial inclination, first-touch axial reference, and load-dependent axial displacement; small-angle reduced strip only; no 3D bearing or capacity credit.':'Reduced transverse strip and compression-only annulus statically condensed to work-conjugate axial rod-end compliance; no resolved 3D bearing or capacity credit.'};
}
/* COMMON-FEA:seatAxialCompliance:END */
/* COMMON-FEA:auditAcceptedPath:BEGIN */
function auditAcceptedPath(steps,targets,installed,forceTolerance_N,serviceStages){
 // Observe accepted states only. Do not change equilibrium or claim a measured installation.
 const finite=Number.isFinite,pair=v=>Array.isArray(v)&&v.length===2&&v.every(finite);
 const achieved=pair(installed?.leg_N)?installed.leg_N.slice():null;
 const installation=pair(targets)?{target_N:targets.slice(),achieved_N:achieved,error_N:achieved?achieved.map((v,i)=>v-targets[i]):null,stage:installed?.stage??null}:null;
 const limits={forceBalance_N:null,momentBalance_Nmm:null,residual_N:null,frictionExcess_N:null,openContactTraction_N:null,openSeatForce_N:null,closedSeatTension_N:null};
 const max=(key,v)=>{if(finite(v))limits[key]=Math.max(limits[key]??0,Math.abs(v));};
 const legs=[{min_N:null,max_N:null},{min_N:null,max_N:null}],stages={},first={slip:null,zeroFrictionActivation:null,finiteFrictionSlip:null,serviceFrictionSlip:null,openSeat:null,partialAnnulus:null,openAnnulus:null};
 let contactSamples=0,unassessedContactSamples=0,seatProfiles=0,unassessedSeatProfiles=0;
 for(const [index,s] of steps.entries()){
  const event={index,stage:s.stage,angle_deg:s.theta_deg??null,payload_kN:s.payload_kN??null};
  stages[s.stage]=(stages[s.stage]??0)+1;
  max('forceBalance_N',s.forceError_N);max('momentBalance_Nmm',s.momentError_Nmm);max('residual_N',s.residual_N);
  for(const [i,v] of (s.leg_N??[]).entries())if(i<2&&finite(v)){
   legs[i].min_N=legs[i].min_N===null?v:Math.min(legs[i].min_N,v);
   legs[i].max_N=legs[i].max_N===null?v:Math.max(legs[i].max_N,v);
   if(s.seatOpen?.[i]){max('openSeatForce_N',v);if(!first.openSeat)first.openSeat={...event,leg:i};}
   else if(s.seatOpen?.[i]===false&&finite(s.rawLeg_N?.[i]))max('closedSeatTension_N',Math.max(0,-s.rawLeg_N[i]));
  }
  for(const p of s.contacts??[]){
   if(![p.normal,p.tangent,p.mu].every(finite)||p.mu<0||p.normal<0){unassessedContactSamples++;continue;}
   contactSamples++;max('frictionExcess_N',Math.max(0,Math.abs(p.tangent)-p.mu*p.normal));
   if(p.open||p.normal===0)max('openContactTraction_N',p.tangent);
   if(p.slip&&p.normal>0&&!p.open){
    const observed={...event,contact:p.i??null,mu:p.mu,normal_N:p.normal,tangent_N:p.tangent};
    if(!first.slip)first.slip=observed; // raw return-map activation, retained for export compatibility
    if(p.mu===0&&!first.zeroFrictionActivation)first.zeroFrictionActivation=observed;
    if(p.mu>0){
     if(!first.finiteFrictionSlip)first.finiteFrictionSlip=observed;
     if(Array.isArray(serviceStages)&&serviceStages.includes(s.stage)&&!first.serviceFrictionSlip)first.serviceFrictionSlip=observed;
    }
   }
  }
  for(const h of s.sectionAudit?.hardware??[]){
   const a=h.compatibility;
   if(!finite(a?.contactFraction)){unassessedSeatProfiles++;continue;}
   seatProfiles++;
   if(a.contactFraction===0&&!first.openAnnulus)first.openAnnulus={...event,leg:h.leg,contactFraction:0};
   if(a.contactFraction>0&&a.contactFraction<1&&!first.partialAnnulus)first.partialAnnulus={...event,leg:h.leg,contactFraction:a.contactFraction};
  }
 }
 const tol=finite(forceTolerance_N)&&forceTolerance_N>0?forceTolerance_N:null,warnings=[];
 if(tol!==null)for(const k of ['frictionExcess_N','openContactTraction_N','openSeatForce_N','closedSeatTension_N'])if(limits[k]!==null&&limits[k]>tol)warnings.push(k+' exceeds entered force tolerance');
 if(unassessedContactSamples)warnings.push('Some contact samples lack valid explicit traction or friction data.');
 return {schema:'accepted-contact-path-2',acceptedSteps:steps.length,installation,legRange_N:legs,stageCounts:stages,first,limits,contactSamples,unassessedContactSamples,seatProfiles,unassessedSeatProfiles,forceTolerance_N:tol,warnings,scope:'Accepted-state diagnostics only. Raw slip flags include zero-friction return-map activation; finite-friction service slip is reported separately, not a capacity verdict. '+(steps.some(s=>s.sectionAudit?.seatFeedback?.active)?'Selected condensed axial seating compliance participates in equilibrium; no 3D seating or capacity credit.':'Annular seat remains one-way recovery; no planar equilibrium feedback or capacity credit.')+' Missing observations are not passes.'};
}
/* COMMON-FEA:auditAcceptedPath:END */
if(typeof module!=='undefined'&&module.exports)module.exports={coulomb,transverseSeat,seatAxialCompliance,progressiveSeatProfile,progressiveSeatDisplacement,auditAcceptedPath};
