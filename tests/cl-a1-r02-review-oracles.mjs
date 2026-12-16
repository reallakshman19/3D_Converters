import {calculate,sectionStress,solveBand,boltTarget} from '../converters/engineering-calculations/supports/cl-a1/mechanics.mjs';
import {buildRadialModel,solveLocalBand,solveScaledSPD} from '../converters/engineering-calculations/supports/cl-a1/local-contact.mjs';
import {solveCoupled} from '../converters/engineering-calculations/supports/cl-a1/coupled-contact.mjs';
import {evaluateWeb} from '../converters/engineering-calculations/supports/cl-a1/structural-local.mjs';

// Generic analytical fixtures, not owner-source dimensions or field ratings.
const g={radius:100,width:50,bandThickness:8,bandE:200000,pipeThickness:10,pipeE:200000,pipeNu:.3,lugCompliance:0};
const bolt={k:100000,area:100,loss:0,eccentricity:0,delta:.15,force:10000};
const install={mode:'closure',gap:0,serviceGapChange:0,tolerance:1e-5};
const local={segmentsPerHalf:6,splitAngleDeg:0,shoeAngleDeg:270,shoeHalfWidthDeg:0,foundationStiffness:100,tangentStiffness:30,forceTolerance:1e-5,maxIterations:120,serviceMode:'displacement',serviceY:0,serviceZ:0};
const zero={Fx:0,Fy:0,Fz:0,Mx:0,My:0,Mz:0};
const section={A:1000,Zx:10000,Zy:20000,Avx:1000,Avy:1000,Zt:10000,allow:200};
const near=(a,b,t=1e-5)=>Math.abs(a-b)<=t;
function check(id,ok,detail){if(!ok)throw Error('ORACLE_REJECT '+id+' '+JSON.stringify(detail));return {id,...detail};}

function eccentricTransfer(){
 const r=calculate({bands:[],loads:{...zero,Fx:2000},offset:[0,0,145],section,welds:[]});
 return check('NC01',near(r.reactions.My,290000)&&near(r.section.normal,14.5),{moment:r.reactions.My,stress:r.section.normal});
}
function concurrentBending(){
 const r=sectionStress({...zero,Fz:-2000,Mx:100000,My:1150000},{...section,Zy:10000,allow:122.5});
 return check('NC02',near(r.normal,127)&&r.utilization>1,{stress:r.normal,utilization:r.utilization});
}
function individualTorque(){
 const q={...bolt,d:10,K:.2,torque:22,prev:2};
 const r=solveBand(g,[[q,q],[q,q]],{...install,mode:'torque'});
 const forces=r.bolts.flat().map(b=>b.force);
 return check('NC03',near(r.installed.H,20000)&&forces.every(f=>near(f,10000,.001)),{H:r.installed.H,forces});
}
function boltLever(){
 const h=buildRadialModel(g,[[{...bolt,eccentricity:6}],[{...bolt,eccentricity:6}]],install,local);
 // Split 1 closes along +Z; outward radial offset = 4+6 mm.
 // Independent small-rotation kinematics: -10*0.001 + 10*(-0.002).
 const c=h.bolts[0].c,u=Array(h.nd).fill(0);u[c[2][0]]=.001;u[c[5][0]]=-.002;
 const displacement=c.reduce((sum,[j,k])=>sum+k*u[j],0);
 return check('NC04',near(displacement,-.03,1e-12),{displacement});
}
function webBending(){
 const r=evaluateWeb({...zero,Fz:-1000,Mx:50000,My:25000},{height:200,width:50,thickness:10,E:200000,unsupportedLength:200,effectiveLengthFactor:1,allow:200});
 // A=500; Zx=833.333; Zy=4166.667; compression+bending=2+60+6.
 return check('NC05',near(r.normal,68),{stress:r.normal});
}
function retainedHistory(){
 const bands=[-250,250].map(stationX=>({geometry:g,splits:[[bolt],[bolt]],installation:install,contactModel:'local',local:{...local,stationX},mu:.3}));
 const settings={referenceX:0,pipeG:77000,steps:4,maxNewton:80,maxOuter:60,forceTolerance:1e-4,relaxation:.65};
 const dep={radialModel:buildRadialModel,radialSolve:solveLocalBand,target:boltTarget,spd:solveScaledSPD};
 const loads={...zero,Fx:14000,Mx:1400000},hist=bands.map(()=>Array.from({length:2*(local.segmentsPerHalf+1)},()=>[0,0]));
 const base=solveLocalBand(g,[[bolt],[bolt]],install,local,boltTarget).installed.nodes;
 let maxError=0,slipCount=0;
 for(let j=0;j<=settings.steps;j++){
  const load=Object.fromEntries(Object.entries(loads).map(([k,v])=>[k,v*j/settings.steps]));
  const r=solveCoupled(bands,load,{...settings,steps:Math.max(1,j)},dep);
  if(r.status!=='conditional')throw Error('UNRESOLVED_FIXTURE NC06 step '+j);
  // Prefix replay preserves the same absolute load increments. Reconstruct
  // the accumulated plastic displacement independently from observed motion.
  for(const st of r.stations)for(let q=0;q<st.contacts.length;q++){
   const c=st.contacts[q],n=st.nodes[q],n0=base[q],sn=Math.sin(n.theta),cs=Math.cos(n.theta),R=g.radius,arm=Math.hypot(n.y,n.z)-R;
   const [dx,dy,dz,rx,ry,rz]=st.displacement;
   const rel=[dx+ry*R*sn-rz*R*cs,-dy*sn+dz*cs+rx*R+(n.uy-n0.uy)*sn-(n.uz-n0.uz)*cs+arm*(n.rotation-n0.rotation)];
   const h=hist[st.inputIndex][q],k=local.tangentStiffness*c.area,trial=rel.map((v,a)=>v-h[a]),mag=Math.hypot(...trial);
   const scale=mag>0?Math.min(1,c.cap/(k*mag)):1,traction=trial.map(v=>k*v*scale);
   hist[st.inputIndex][q]=rel.map((v,a)=>v-traction[a]/k);
   maxError=Math.max(maxError,...traction.map((v,a)=>Math.abs(v-c.frictionForce[a])));
   if(scale<1)slipCount++;
  }
 }
 return check('NC06',maxError<.002&&slipCount>0,{maxError,slipCount});
}
const checks={NC01:eccentricTransfer,NC02:concurrentBending,NC03:individualTorque,NC04:boltLever,NC05:webBending,NC06:retainedHistory};
export function runReviewOracles(ids=Object.keys(checks)){return ids.map(id=>checks[id]());}
