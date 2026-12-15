import {pipeRing,radialShape,ringResult} from './pipe-ring.mjs';
import {attachOpposedEars,recoverEars} from './opposed-ears.mjs';
import {installSequence} from './tightening-sequence.mjs';
function finite(v){return typeof v==='number'&&Number.isFinite(v)}

function pos(v){return finite(v)&&v>0}

function dot(a,b){return a.reduce((s,v,i)=>s+v*b[i],0)}

function vec(n){return Array(n).fill(0)}

function mat(n){return Array.from({length:n},()=>vec(n))}

function outer(K,c,k){for(const [i,v] of c)for(const [j,w] of c)K[i][j]+=k*v*w}

function project(c,u){return c.reduce((s,[i,v])=>s+v*u[i],0)}

function add(r,c,f){for(const [i,v] of c)r[i]+=v*f}

function frame(a,b,g){
 const dy=b.y-a.y,dz=b.z-a.z,L=Math.hypot(dy,dz),c=dy/L,s=dz/L,A=g.width*g.bandThickness,I=g.width*g.bandThickness**3/12,EA=g.bandE*A/L,EI=g.bandE*I/L**3;
 const k=[[EA,0,0,-EA,0,0],[0,12*EI,6*L*EI,0,-12*EI,6*L*EI],[0,6*L*EI,4*L*L*EI,0,-6*L*EI,2*L*L*EI],[-EA,0,0,EA,0,0],[0,-12*EI,-6*L*EI,0,12*EI,-6*L*EI],[0,6*L*EI,2*L*L*EI,0,-6*L*EI,4*L*L*EI]];
 const T=[[c,s,0,0,0,0],[-s,c,0,0,0,0],[0,0,1,0,0,0],[0,0,0,c,s,0],[0,0,0,-s,c,0],[0,0,0,0,0,1]],ids=[3*a.id,3*a.id+1,3*a.id+2,3*b.id,3*b.id+1,3*b.id+2];
 return {ids,k,T,A,I,global:T.map((_,i)=>T.map((_,j)=>T.reduce((v,row,m)=>v+row[i]*k[m].reduce((q,h,n)=>q+h*T[n][j],0),0)))};
}

function model(g,splits,i,s){
 const {segmentsPerHalf:n,splitAngleDeg,shoeAngleDeg,shoeHalfWidthDeg,foundationStiffness,forceTolerance,maxIterations}=s;
 if(![g.radius,g.width,g.bandThickness,g.bandE,foundationStiffness,forceTolerance].every(pos)||!Number.isInteger(n)||n<2||!Number.isInteger(maxIterations)||maxIterations<1||![splitAngleDeg,shoeAngleDeg,shoeHalfWidthDeg,i.gap,i.serviceGapChange].every(finite)||i.gap<0||shoeHalfWidthDeg<0||shoeHalfWidthDeg>=180||splits.length!==2||splits.some(a=>!a.length||a.some(b=>!pos(b.k)||!pos(b.area)||!finite(b.loss)||b.loss<0||!finite(b.eccentricity))))throw Error('Enter geometry, radial foundation stiffness, two split groups, bolt eccentricities, shoe restraint and numerical settings.');
 const phi=splitAngleDeg*Math.PI/180,step=Math.PI/n,R=g.radius+i.gap+g.bandThickness/2,nodes=[],elements=[];
 for(let h=0;h<2;h++)for(let j=0;j<=n;j++){const theta=phi+h*Math.PI+j*step,id=nodes.length;nodes.push({id,theta,y:R*Math.cos(theta),z:R*Math.sin(theta),weight:j===0||j===n?.5:1});if(j)elements.push([id-1,id])}
 const pairs=[[2*n+1,0],[n,n+1]],ears=attachOpposedEars(nodes,pairs,splits,g,phi,s,frame);
 const frameN=(nodes.length+(ears?.extra.length??0))*3,wall=pipeRing(g,s,frameN),nd=frameN+(wall?.modes.length??0)+2,pipe=[nd-2,nd-1],K=mat(nd),frames=elements.map(([a,b])=>frame(nodes[a],nodes[b],g));
 for(const e of [...frames,...(ears?.earFrames??[])])for(let a=0;a<6;a++)for(let b=0;b<6;b++)K[e.ids[a]][e.ids[b]]+=e.global[a][b];
 for(const b of wall?.blocks??[])b.ids.forEach((i,j)=>b.ids.forEach((k,l)=>K[i][k]+=b.K[j][l]));
 const shoe=shoeAngleDeg*Math.PI/180,ds=nodes.map(v=>Math.abs(Math.atan2(Math.sin(v.theta-shoe),Math.cos(v.theta-shoe)))),min=Math.min(...ds),lim=shoeHalfWidthDeg*Math.PI/180;
 const supports=nodes.filter((_,j)=>ds[j]<=Math.max(lim,min)+1e-9).map(v=>v.id),fixed=supports.flatMap(j=>[3*j,3*j+1,3*j+2]);
 const contacts=nodes.map(v=>{const c=Math.cos(v.theta),s=Math.sin(v.theta),area=g.radius*g.width*step*v.weight;return {id:v.id,theta:v.theta,area,k:foundationStiffness*area,c:[[3*v.id,-c],[3*v.id+1,-s],[pipe[0],c],[pipe[1],s],...radialShape(wall,v.theta)]}});
 const bolts=ears?.bolts??splits.flatMap((group,j)=>group.map((b,k)=>{
 const [a,z]=pairs[j],theta=phi+j*Math.PI,c=-Math.sin(theta),s=Math.cos(theta),arm=g.bandThickness/2+b.eccentricity;
 return {...b,group:j,index:k,c:[[3*a,-c],[3*a+1,-s],[3*a+2,-arm],[3*z,c],[3*z+1,s],[3*z+2,arm]]};
 }));
 return {K,nd,frameN,wall,nodes,frames,fixed,pipe,contacts,bolts,supports,settings:s,geometry:g,toes:ears?.toes??[],earPairs:ears?.earPairs??[]};
}

function cholesky(K,r,free){
 const n=free.length,L=mat(n),sc=free.map(i=>Math.sqrt(Math.max(K[i][i],0)));if(sc.some(s=>!pos(s)))return null;
 for(let i=0;i<n;i++)for(let j=0;j<=i;j++){let x=K[free[i]][free[j]]/(sc[i]*sc[j]);for(let k=0;k<j;k++)x-=L[i][k]*L[j][k];if(i===j){if(x<1e-13)return null;L[i][j]=Math.sqrt(x)}else L[i][j]=x/L[j][j]}
 const y=vec(n),z=vec(n);for(let i=0;i<n;i++){let x=r[free[i]]/sc[i];for(let k=0;k<i;k++)x-=L[i][k]*y[k];y[i]=x/L[i][i]}
 for(let i=n-1;i>=0;i--){let x=y[i];for(let k=i+1;k<n;k++)x-=L[k][i]*z[k];z[i]=x/L[i][i]}
 const u=vec(r.length);free.forEach((j,i)=>u[j]=z[i]/sc[i]);return u;
}

function response(m,u,springs,f,all=false){
 const r=m.K.map((row,j)=>dot(row,u)-f[j]),H=m.K.map(row=>row.slice());let energy=.5*dot(u,r)-.5*dot(u,f);
 for(const s of springs){const d=s.offset+project(s.c,u),v=Math.max(0,d);energy+=.5*s.k*v*v;add(r,s.c,s.k*v);if(d>0||all)outer(H,s.c,s.k)}
 return {r,H,energy};
}

function solve(m,springs,f,fixed,initial){
 const set=new Set(fixed),free=Array.from({length:m.nd},(_,i)=>i).filter(i=>!set.has(i)),u=initial.slice();
 const norm=r=>Math.max(0,...free.map(i=>Math.abs(r[i])/(i<m.frameN&&i%3===2?m.geometry.radius:1)));
 const {forceTolerance:tol,maxIterations}=m.settings;let iterations=0,reason='iteration limit';
 for(;iterations<maxIterations;iterations++){
 const q=response(m,u,springs,f);if(norm(q.r)<=tol){reason='converged';break}
 let d=cholesky(q.H,q.r.map(v=>-v),free);
 if(!d)d=cholesky(response(m,u,springs,f,true).H,q.r.map(v=>-v),free);
 if(!d){reason='unrestrained mechanism';break}
 const slope=dot(q.r,d);if(!(slope<0)){reason='no descent direction';break}
 let step=1,accepted=false;for(let j=0;j<40;j++,step*=.5){const trial=u.map((v,k)=>v+step*d[k]),en=response(m,trial,springs,f).energy;if(en<=q.energy+1e-4*step*slope+1e-12*Math.max(1,Math.abs(q.energy))){u.splice(0,u.length,...trial);accepted=true;break}}
 if(!accepted){reason='line search stalled';break}
 }
 const q=response(m,u,springs,f),residual=norm(q.r);return {u,residual,iterations,converged:residual<=tol,reason,reactions:q.r};
}

function summary(m,sol,springs,external){
 const {u}=sol,contacts=springs.filter(s=>s.kind==='contact').map(s=>{const closure=s.offset+project(s.c,u),force=s.k*Math.max(0,closure);return {node:s.id,angle:s.theta*180/Math.PI,area:s.area,force,pressure:force/s.area,gap:Math.max(0,-closure),compression:Math.max(0,closure)}});
 const bolts=springs.filter(s=>s.kind==='bolt').map(s=>{const force=s.k*Math.max(0,s.offset+project(s.c,u));return {group:s.group,index:s.index,force,stress:force/s.area,lockedShortening:s.offset,elasticElongation:force/s.k}});
 const frameStress=m.frames.map(e=>{const local=e.T.map(row=>dot(row,e.ids.map(i=>u[i]))),f=e.k.map(row=>dot(row,local)),Z=e.I/(m.geometry.bandThickness/2);return {axial:f[3],shear:f[4],momentStart:f[2],momentEnd:f[5],normalBound:Math.abs(f[3])/e.A+Math.max(Math.abs(f[2]),Math.abs(f[5]))/Z}});
 const normal=contacts.reduce((s,c)=>s+c.force,0),sumY=contacts.reduce((s,c)=>s+c.force*Math.cos(c.angle*Math.PI/180),0),sumZ=contacts.reduce((s,c)=>s+c.force*Math.sin(c.angle*Math.PI/180),0);
 const sy=m.supports.reduce((s,j)=>s+sol.reactions[3*j],0),sz=m.supports.reduce((s,j)=>s+sol.reactions[3*j+1],0),sm=m.supports.reduce((s,j)=>s+sol.reactions[3*j+2]+m.nodes[j].y*sol.reactions[3*j+1]-m.nodes[j].z*sol.reactions[3*j],0);
 return {...sol,contacts,bolts,earPairs:recoverEars(m,u),pipeWall:ringResult(m.wall,u,m.contacts),frameStress,normal,pressure:normal/contacts.reduce((s,c)=>s+c.area,0),peakPressure:Math.max(...contacts.map(c=>c.pressure)),activeArea:contacts.filter(c=>c.force>0).reduce((s,c)=>s+c.area,0),pipeDisplacement:m.pipe.map(i=>u[i]),pipeReaction:[sumY,sumZ],supportReaction:[sy,sz,sm],forceBalance:[sy+sumY,sz+sumZ],externalPipeLoad:external,nodes:m.nodes.map(v=>({...v,uy:u[3*v.id],uz:u[3*v.id+1],rotation:u[3*v.id+2]}))};
}

// Frictionless radial springs cannot resist rigid rotation of an entirely free half.
// Remove only that zero-energy gauge for force installation; a nonzero generalized
// moment must be reported unresolved, not balanced by a fictitious restraint.
function forceInstallationGauges(m,f){
 const half=m.nodes.length/2,gauges=[],imbalances=[];
 for(let h=0;h<2;h++){
 const nodes=m.nodes.slice(h*half,(h+1)*half);
 if(nodes.some(v=>m.supports.includes(v.id)))continue;
 const moment=nodes.reduce((s,v)=>s-v.z*f[3*v.id]+v.y*f[3*v.id+1]+f[3*v.id+2],0);
 if(Math.abs(moment)>m.settings.forceTolerance*m.geometry.radius)imbalances.push({half:h+1,moment});
 else gauges.push(3*nodes[0].id+2);
 }
 return {gauges,imbalances};
}
function solveLocalBand(g,splits,installation,settings,targetFn){
 const m=model(g,splits,installation,settings),zero=vec(m.nd),fixed=[...m.fixed,...m.pipe],contact=gap=>m.contacts.map(s=>({...s,kind:'contact',offset:-gap})),bolts=offsets=>m.bolts.map((b,j)=>({...b,kind:'bolt',offset:offsets[j]}));
 let initial,locked,installed,history;const base=[...contact(installation.gap),...m.toes],mode=installation.mode;
 if(installation.tighteningOrder!=null&&String(installation.tighteningOrder).trim()){
 const seq=installSequence(m,base,installation,solve,summary,targetFn);
 if(seq.failed)return {status:'unknown',installed:{converged:false,reason:seq.reason,failedStep:seq.step,history:seq.history,lastLockedShortening:seq.locked},warnings:['Installation sequence unresolved; last committed steps retained, no service pressure inferred.']};
 initial=seq.solution;locked=seq.locked;history=seq.history;installed=summary(m,initial,[...base,...bolts(locked)],[0,0]);installed.history=history;
 }else if(mode==='closure'){
 if(m.bolts.some(b=>!finite(b.delta)||b.delta<0))throw Error('Each bolt requires nonnegative locked shortening.');
 locked=m.bolts.map(b=>b.delta);const spr=[...base,...bolts(locked)];initial=solve(m,spr,zero,fixed,zero);installed=summary(m,initial,spr,[0,0]);
 }else if(mode==='force'||mode==='torque'){
 if(m.earPairs.length)throw Error('Enter an explicit tightening order for opposed-ear force or torque installation.');
 const targets=m.bolts.map(b=>targetFn({...b,mode})),f=zero.slice();m.bolts.forEach((b,j)=>add(f,b.c,-targets[j]));
 const gauge=forceInstallationGauges(m,f);
 if(gauge.imbalances.length)return {status:'unknown',installed:{converged:false,reason:'Unbalanced rigid-half installation moment',prescribedTargets:targets,imbalances:gauge.imbalances},warnings:['Frictionless radial contact cannot balance prescribed unequal split moments on a free half. Supply actual restraint or use locked shortening; no pressure inferred.']};
 initial=solve(m,base,f,[...fixed,...gauge.gauges],zero);
 const gaugeResidual=Math.max(0,...gauge.gauges.map(j=>Math.abs(initial.reactions[j])/g.radius));
 if(gaugeResidual>settings.forceTolerance){initial.converged=false;initial.reason='Nonzero gauge reaction';}
 locked=m.bolts.map((b,j)=>targets[j]/b.k-project(b.c,initial.u));
 // At a free rigid rotation, force control can be indeterminate. Preserve target forces but do not publish pressure.
 installed=summary(m,initial,[...base,...bolts(locked)],[0,0]);installed.prescribedTargets=targets;
 }else throw Error('Unknown installation mode.');
 if(!initial.converged)return {status:'unknown',installed,warnings:['Installation equilibrium unresolved: '+initial.reason+'. Try locked shortening or supply an explicit restraint appropriate to the actual assembly.']};
 const {serviceMode,serviceY,serviceZ}=settings;if(!['force','displacement'].includes(serviceMode)||![serviceY,serviceZ].every(finite))throw Error('Enter explicit transverse force or displacement for this band.');
 const spr=[...contact(installation.gap+installation.serviceGapChange),...m.toes,...bolts(locked.map((v,j)=>v-m.bolts[j].loss))],f=zero.slice(),u=initial.u.slice();
 if(serviceMode==='force'){f[m.pipe[0]]=serviceY;f[m.pipe[1]]=serviceZ}else{u[m.pipe[0]]=serviceY;u[m.pipe[1]]=serviceZ}
 const sol=solve(m,spr,f,serviceMode==='force'?m.fixed:fixed,u),service=summary(m,sol,spr,serviceMode==='force'?[serviceY,serviceZ]:null);
 const warnings=['2D small-displacement curved-frame screening with frictionless radial foundation. Local contact stiffness and shoe restraints are explicit; no full axial shell coupling, local bolt-hole bearing, friction redistribution or geometric nonlinearity.',history?'Sequential radial installation; each accepted connector setting remains locked. Tangential installation friction is not modeled.':'Without an explicit sequence, installation is simultaneous.'];
 if(m.wall)warnings.push(service.pipeWall.warning);else warnings.push('Rigid pipe cross-section; modal wall feedback not selected.');
 if(m.earPairs.length)warnings.push('Opposed elastic ears and common unilateral toe springs share the band and bolt equilibrium. Ear sections and restraint are explicit; no local plate/hole or shell-solid stress authority.');
 if(!sol.converged)warnings.push('Service equilibrium unresolved: '+sol.reason+'; trial values only, grip unknown.');
 return {status:sol.converged?'conditional':'unknown',installed,service,normal:sol.converged?service.normal:null,pressure:sol.converged?service.pressure:null,bolts:sol.converged?m.bolts.reduce((a,b,j)=>{a[b.group].push(service.bolts[j]);return a},[[],[]]):null,bandMembrane:null,pipeHoopInner:null,warnings};
}
export { solveLocalBand, model as buildRadialModel, cholesky as solveScaledSPD };
