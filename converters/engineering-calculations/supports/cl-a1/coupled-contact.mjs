import {continuousWall,wallAxialShape,continuousResult} from './continuous-wall.mjs';
import {tangentShape,ringResult} from './pipe-ring.mjs';
import {recoverEars} from './opposed-ears.mjs';
import {loadProgram,asWrench,increments,historyReceipt} from './signed-history.mjs';
function finite(x){return typeof x==='number'&&Number.isFinite(x)}

function positive(x){return finite(x)&&x>0}

function zero(n){return Array(n).fill(0)}

function matrix(n){return Array.from({length:n},()=>zero(n))}

function dot(a,b){return a.reduce((s,v,i)=>s+v*b[i],0)}

function project(c,u){return c.reduce((s,[i,v])=>s+v*u[i],0)}

function scatter(r,c,v){for(const [i,a] of c)r[i]+=a*v}

function outer(K,a,b,k){for(const [i,v] of a)for(const [j,w] of b)K[i][j]+=k*v*w}

function frictionReturn(trial,k,cap){
 if(!positive(k)||!finite(cap)||cap<0||trial.length!==2||!trial.every(finite))throw Error('Invalid tangential spring state.');
 const d=Math.hypot(...trial),limit=cap/k;
 if(cap===0)return {q:[0,0],tangent:[[0,0],[0,0]],energy:0,plastic:trial.slice(),state:'open-or-zero-friction'};
 if(d<=limit)return {q:trial.map(v=>k*v),tangent:[[k,0],[0,k]],energy:k*d*d/2,plastic:[0,0],state:'stick'};
 const n=trial.map(v=>v/d),q=n.map(v=>v*cap);
 return {q,tangent:n.map((a,i)=>n.map((b,j)=>cap/d*((i===j?1:0)-a*b))),energy:cap*d-cap*cap/(2*k),plastic:trial.map((v,i)=>v-q[i]/k),state:'slip'};
}

function pipeSection(g,G){
 if(![g.radius,g.pipeThickness,g.pipeE,G].every(positive)||g.pipeThickness>=g.radius)throw Error('Enter actual pipe radius, wall, E and G.');
 const r=g.radius,a=r-g.pipeThickness,A=Math.PI*(r*r-a*a),I=Math.PI*(r**4-a**4)/4;
 return {A,I,J:2*I,E:g.pipeE,G};
}

function addPipeElement(K,a,b,L,s){
 if(!positive(L))throw Error('Pipe element length must be positive.');
 for(const [d,k] of [[0,s.E*s.A/L],[3,s.G*s.J/L]])outer(K,[[a+d,-1],[b+d,1]],[[a+d,-1],[b+d,1]],k);
 const EI=s.E*s.I/L**3,M=[[12,6*L,-12,6*L],[6*L,4*L*L,-6*L,2*L*L],[-12,-6*L,12,-6*L],[6*L,2*L*L,-6*L,4*L*L]];
 for(const [d,r,sign] of [[1,5,1],[2,4,-1]]){const ids=[a+d,a+r,b+d,b+r],sg=[1,sign,1,sign];for(let i=0;i<4;i++)for(let j=0;j<4;j++)K[ids[i]][ids[j]]+=EI*M[i][j]*sg[i]*sg[j]}
}

function buildAssembly(bands,settings,radialModel,radialSolve,target){
 if(bands.length!==2||bands.some(b=>b.contactModel!=='local'||!finite(b.local?.stationX)||!finite(b.mu)||b.mu<0||!positive(b.local?.tangentStiffness)))throw Error('Coupled service requires two local bands with explicit stations, friction and tangential stiffness.');
 const ordered=bands.map((b,i)=>({b,i})).sort((a,b)=>a.b.local.stationX-b.b.local.stationX);
 const x=ordered.map(v=>v.b.local.stationX),ref=settings.referenceX;
 if(!finite(ref)||!(x[0]<ref&&ref<x[1]))throw Error('Load reference must lie strictly between the two distinct band stations.');
 const g=ordered[0].b.geometry;
 if(ordered.some(v=>['radius','pipeThickness','pipeE'].some(k=>v.b.geometry[k]!==g[k])))throw Error('Coupled beam currently requires a common pipe section at both stations.');
 const sec=pipeSection(g,settings.pipeG),parts=ordered.map(({b,i},j)=>{
 const config={...b.local,serviceMode:'displacement',serviceY:0,serviceZ:0},r=radialSolve(b.geometry,b.splits,{...b.installation,serviceGapChange:0},config,target);
 if(!r.installed?.converged)throw Error('Radial installation for band '+(i+1)+' unresolved; use compatible locked shortening or balanced targets. Tangential installation is not modeled.');
 const m=radialModel(b.geometry,b.splits,b.installation,config);
 return {b,i,j,m,r,localN:m.nd-2};
 });
 const a=parts[0].localN;parts[0].offset=0;parts[1].offset=a;
 const wall=continuousWall(parts,x,settings,a+parts[1].localN),beam=wall?.next??a+parts[1].localN,nd=beam+18,K=matrix(nd),u=zero(nd),fixed=[],patches=[],bolts=[],toes=[];
 for(const part of parts){
 const {b,m,r,j}=part,offset=j===0?0:a,node=beam+12*j,map=k=>k<m.nd-2?offset+k:node+1+k-(m.nd-2);
 for(let i=0;i<part.localN;i++){u[offset+i]=r.installed.u[i];for(let k=0;k<part.localN;k++)K[offset+i][offset+k]+=m.K[i][k]}
 // Replace, never superimpose, the independent ring stiffness with the continuous shell.
 if(wall)for(const block of m.wall.blocks)block.ids.forEach((i,k)=>block.ids.forEach((l,h)=>K[offset+i][offset+l]-=block.K[k][h]));
 fixed.push(...m.fixed.map(map));
 for(const c of m.contacts){
 const v=m.nodes[c.id],cos=Math.cos(v.theta),sin=Math.sin(v.theta),R=b.geometry.radius,arm=Math.hypot(v.y,v.z)-R;
 const radial=c.c.map(([i,k])=>[map(i),k]),axial=[[node,1],[node+4,R*sin],[node+5,-R*cos],...wallAxialShape(wall,j,v.theta)],tangent=[[node+1,-sin],[node+2,cos],[node+3,R],[offset+3*v.id,sin],[offset+3*v.id+1,-cos],[offset+3*v.id+2,arm],...tangentShape(m.wall,v.theta).map(([i,k])=>[map(i),k])];
 patches.push({part:j,id:c.id,theta:v.theta,area:c.area,radial,axial,tangent,k:c.k,kt:b.local.tangentStiffness*c.area,mu:b.mu,gap:b.installation.gap,change:b.installation.serviceGapChange,base:[project(axial,u),project(tangent,u)]});
 }
 for(const [k,q] of m.bolts.entries()){const locked=r.installed.bolts[k].lockedShortening;bolts.push({...q,part:j,c:q.c.map(([i,v])=>[map(i),v]),locked,loss:q.loss});}
 for(const t of m.toes)toes.push({...t,part:j,c:t.c.map(([i,v])=>[map(i),v])});
 part.offset=offset;part.node=node;
 }
 if(wall)for(const b of wall.blocks)b.ids.forEach((i,k)=>b.ids.forEach((j,l)=>K[i][j]+=b.model.K[k][l]));
 addPipeElement(K,beam,beam+6,ref-x[0],sec);addPipeElement(K,beam+6,beam+12,x[1]-ref,sec);
 return {K,u,fixed,patches,bolts,toes,parts,beam,nd,sec,x,referenceX:ref,radius:g.radius,wall};
}

function springResponse(m,u,f,lambda,caps,history,full=false){
 const r=m.K.map((row,i)=>dot(row,u)-f[i]),H=m.K.map(row=>row.slice());let energy=.5*dot(u,r)-.5*dot(u,f);
 const unilateral=(c,k,d)=>{const v=Math.max(0,d);scatter(r,c,k*v);energy+=k*v*v/2;if(d>0||full)outer(H,c,c,k);return k*v};
 const normal=m.patches.map(p=>unilateral(p.radial,p.k,project(p.radial,u)-p.gap-lambda*p.change));
 const toeForces=m.toes.map(t=>unilateral(t.c,t.k,t.offset+project(t.c,u)));
 const boltForces=m.bolts.map(b=>unilateral(b.c,b.k,b.locked-lambda*b.loss+project(b.c,u)));
 const friction=m.patches.map((p,i)=>{
 const cs=[p.axial,p.tangent],slip=cs.map((c,j)=>project(c,u)-p.base[j]-history[i][j]),a=frictionReturn(slip,p.kt,caps[i]);energy+=a.energy;
 for(let j=0;j<2;j++){scatter(r,cs[j],a.q[j]);for(let k=0;k<2;k++)outer(H,cs[j],cs[k],full?(j===k?p.kt:0):a.tangent[j][k]);}
 return {...a,history:a.plastic.map((v,j)=>v+history[i][j])};
 });
 return {r,H,energy,normal,boltForces,toeForces,friction};
}

function solveFrozen(m,initial,f,lambda,caps,history,s,spd){
 const set=new Set(m.fixed),free=Array.from({length:m.nd},(_,i)=>i).filter(i=>!set.has(i)),u=initial.slice();
 const norm=r=>Math.max(0,...free.map(i=>Math.abs(r[i])/(i<m.beam?m.parts.some(p=>i>=p.offset&&i<p.offset+p.m.frameN&&(i-p.offset)%3===2)?m.radius:1:(i-m.beam)%6>=3?m.radius:1)));
 let reason='Newton iteration limit',iter=0;
 for(;iter<s.maxNewton;iter++){
 const q=springResponse(m,u,f,lambda,caps,history);if(norm(q.r)<=s.forceTolerance){reason='converged';break}
 let d=spd(q.H,q.r.map(v=>-v),free);if(!d)d=spd(springResponse(m,u,f,lambda,caps,history,true).H,q.r.map(v=>-v),free);
 if(!d){reason='unrestrained mechanism';break}const slope=dot(q.r,d);if(!(slope<0)){reason='no descent direction';break}
 let alpha=1,found=false;for(let j=0;j<40;j++,alpha*=.5){const v=u.map((x,i)=>x+alpha*d[i]);const e=springResponse(m,v,f,lambda,caps,history).energy;if(finite(e)&&e<=q.energy+1e-4*alpha*slope+1e-12*Math.max(1,Math.abs(q.energy))){u.splice(0,u.length,...v);found=true;break}}
 if(!found){reason='line search stalled';break}
 }
 const q=springResponse(m,u,f,lambda,caps,history),residual=norm(q.r);
 return {u,q,residual,converged:residual<=s.forceTolerance,reason,iterations:iter};
}

function solveStep(m,u,f,lambda,history,s,spd){
 let caps=m.patches.map(p=>p.mu*p.k*Math.max(0,project(p.radial,u)-p.gap-lambda*p.change)),sol,err;
 for(let j=0;j<s.maxOuter;j++){
 sol=solveFrozen(m,u,f,lambda,caps,history,s,spd);if(!sol.converged)return {...sol,capResidual:null,outer:j+1};
 const actual=sol.q.normal.map((v,i)=>v*m.patches[i].mu);err=Math.max(0,...actual.map((v,i)=>Math.abs(v-caps[i])));
 if(err<=s.forceTolerance)return {...sol,capResidual:err,outer:j+1};
 caps=caps.map((v,i)=>v+s.relaxation*(actual[i]-v));u=sol.u;
 }
 return {...sol,converged:false,reason:'Coulomb normal-cap iteration limit',capResidual:err,outer:s.maxOuter};
}

function wrench(m,sol){
 const totals=zero(6),bands=m.parts.map(()=>({normal:0,force:zero(6),contacts:[],stick:0,slip:0,open:0}));
 m.patches.forEach((p,i)=>{
 const N=sol.q.normal[i],t=sol.q.friction[i],c=Math.cos(p.theta),s=Math.sin(p.theta),R=m.radius,x=m.x[p.part]-m.referenceX;
 const [Fx,T]=t.q,Fy=N*c-T*s,Fz=N*s+T*c,Mx=R*T,My=R*s*Fx-x*Fz,Mz=x*Fy-R*c*Fx;
 const v=[Fx,Fy,Fz,Mx,My,Mz],b=bands[p.part];for(let j=0;j<6;j++){totals[j]+=v[j];b.force[j]+=v[j]}
 b.normal+=N;b[t.state==='stick'?'stick':t.state==='slip'?'slip':'open']++;b.contacts.push({angle:p.theta*180/Math.PI,area:p.area,normal:N,force:N,pressure:N/p.area,gap:Math.max(0,p.gap+p.change-project(p.radial,sol.u)),traction:t.q.map(x=>x/p.area),frictionForce:t.q,cap:p.mu*N,state:t.state,plasticSlip:t.history});
 });
 return {totals,bands};
}

function wallAt(m,p,u){return m.wall?continuousResult(m.wall,u,p.j,p.m.contacts):ringResult(p.m.wall,u.slice(p.offset,p.offset+p.localN),p.m.contacts)}
function stationResult(m,p,j,sol,w){
 const offset=p.offset,g=p.b.geometry,nodes=p.m.nodes.map(v=>({...v,uy:sol.u[offset+3*v.id],uz:sol.u[offset+3*v.id+1],rotation:sol.u[offset+3*v.id+2]}));
 const frameStress=p.m.frames.map(e=>{const local=e.T.map(row=>dot(row,e.ids.map(i=>sol.u[offset+i]))),f=e.k.map(row=>dot(row,local)),Z=e.I/(g.bandThickness/2);return {axial:f[3],shear:f[4],momentStart:f[2],momentEnd:f[5],normalBound:Math.abs(f[3])/e.A+Math.max(Math.abs(f[2]),Math.abs(f[5]))/Z}});
 const contact=w.bands[j];
 return {inputIndex:p.i,x:m.x[j],displacement:sol.u.slice(p.node,p.node+6),...contact,nodes,frameStress,peakPressure:Math.max(...contact.contacts.map(c=>c.pressure)),activeArea:contact.contacts.filter(c=>c.normal>0).reduce((a,c)=>a+c.area,0),pressure:contact.normal/contact.contacts.reduce((a,c)=>a+c.area,0),earPairs:recoverEars(p.m,sol.u.slice(offset,offset+p.localN)),pipeWall:wallAt(m,p,sol.u),installed:p.continuousInstalled??{normal:p.r.installed.normal,pressure:p.r.installed.pressure,bolts:p.r.installed.bolts,earPairs:p.r.installed.earPairs,pipeWall:p.r.installed.pipeWall,history:p.r.installed.history},bolts:m.bolts.map((b,i)=>({...b,force:sol.q.boltForces[i]})).filter(b=>b.part===j).map(b=>({group:b.group,index:b.index,force:b.force,stress:b.force/b.area,lockedShortening:b.locked-b.loss,elasticElongation:b.force/b.k}))};
}
function solveCoupled(bands,loads,s,deps){
 if(![s.forceTolerance,s.relaxation].every(positive)||s.relaxation>1||![s.maxNewton,s.maxOuter].every(v=>Number.isInteger(v)&&v>0))throw Error('Enter explicit iteration, tolerance and relaxation settings.');
 const program=loadProgram(loads,s),m=buildAssembly(bands,s,deps.radialModel,deps.radialSolve,deps.target),path=[];
 let u=m.u,history=m.patches.map(()=>[0,0]),last=null,failed=null,firstSlip=null;
 if(m.wall){
  // The original independent-strip installation is only a locked-setting seed.
  // Equilibrate all wall and band DOFs together before defining the friction reference.
  const centered={...m,fixed:[...m.fixed,...Array.from({length:18},(_,i)=>m.beam+i)]};
  const installed=solveFrozen(centered,u,zero(m.nd),0,zero(m.patches.length),history,s,deps.spd);
  if(!installed.converged)return {status:'unknown',signedPath:program.explicit,requestedWrench:asWrench(program.requested),path,warnings:[m.wall.warning,'Continuous locked installation unresolved: '+installed.reason+'; no service state inferred.'],installationFailure:{reason:installed.reason,residual:installed.residual}};
  u=installed.u;for(const p of m.patches)p.base=[project(p.axial,u),project(p.tangent,u)];
  const w=wrench(m,installed);
  for(const p of m.parts){const st=stationResult(m,p,p.j,installed,w);const bolts=st.bolts.map((b,i)=>({...b,lockedShortening:m.bolts.filter(v=>v.part===p.j)[i].locked}));
   p.continuousInstalled={normal:st.normal,pressure:st.pressure,bolts,earPairs:st.earPairs,pipeWall:st.pipeWall,referenceInstallation:p.r.installed.history,continuous:true,residual:installed.residual};}
 }

 const accumulated=zero(m.patches.length),work=zero(m.patches.length);
 // Apply prescribed settlement once, then keep it fixed through signed service legs.
 // A rejected trial cannot update displacement, plastic slip or dissipation.
 for(const inc of increments(program.legs)){
 const {leg,step,factor,load}=inc,f=zero(m.nd);
 load.forEach((v,j)=>f[m.beam+6+j]=v);
 const sol=solveStep(m,u,f,1,history,s,deps.spd);
 if(!sol.converged){failed={leg,step,factor,requestedWrench:asWrench(load),reason:sol.reason,residual:sol.residual,capResidual:sol.capResidual};break}
 const receipt=historyReceipt(m,sol,history,accumulated,work,s.forceTolerance);
 u=sol.u;history=sol.q.friction.map(a=>a.history);const w=wrench(m,sol);last={leg,step,factor,load,sol,w,history};
 if(firstSlip===null&&receipt.sliding>0)firstSlip={leg,step,factor,wrench:asWrench(load)};
 path.push({leg,step,factor,requestedWrench:asWrench(load),transferredWrench:asWrench(w.totals),referenceDisplacement:u.slice(m.beam+6,m.beam+12),residual:sol.residual,capResidual:sol.capResidual,normal:w.bands.map(b=>b.normal),stationWrenches:w.bands.map((b,j)=>({x:m.x[j],wrench:asWrench(b.force)})),pipeWall:m.parts.map(p=>({x:m.x[p.j],result:wallAt(m,p,sol.u)})),slip:w.bands.reduce((v,b)=>v+b.slip,0),...receipt});
 }
 const warning='Small-displacement pipe beam and 2D clamp frames; axial band restraint assumed rigid, Coulomb slip history begins at radial installed state; sequential tightening friction, full 3D shell/indentation, local liner calibration and large sliding not solved.';
 const requestedWrench=asWrench(program.requested),signedPath=program.explicit,requestedLegs=program.legs.map(l=>({wrench:asWrench(l.target),steps:l.steps}));
 if(!last)return {status:'unknown',signedPath,requestedWrench,requestedLegs,failed,path,warnings:[warning,'No service increment converged.']};
 const {leg,step,factor,load,sol,w}=last,residual=asWrench(w.totals.map((v,i)=>v-load[i]));
 const stations=m.parts.map((p,j)=>stationResult(m,p,j,sol,w));
 return {status:failed?'partial':'conditional',...(m.wall?{wallContinuity:{stations:m.x,axialNodes:m.wall.grid.nodes,endRestraints:m.wall.grid.ends,warning:m.wall.warning}}:{}),signedPath,requestedWrench,requestedLegs,achievedWrench:asWrench(load),achievedFactor:signedPath?null:factor,achievedLeg:leg,achievedStep:step,completedLegs:leg===0?0:factor===1?leg:leg-1,totalLegs:program.legs.length,firstSlip,failed,path,referenceDisplacement:sol.u.slice(m.beam+6,m.beam+12),stations,transferredWrench:asWrench(w.totals),residual,warnings:[warning,...(m.wall?[m.wall.warning,'Continuous installation re-equilibrates locked connector settings with centered beam, then starts service friction stress-free. Force/torque sequence targets are determined using independent strips; cross-station tightening sequence is not simulated.']:m.parts.filter(p=>p.m.wall).map(p=>p.r.installed.pipeWall.warning)),'Reported all-active sliding is a discrete contact state, not proof of gross sliding capacity. End-step friction work is an increment approximation.',...(failed?['Requested load not fully equilibrated. Last converged increment is not a verified ultimate capacity.']:[])]};
}
export { frictionReturn, pipeSection, addPipeElement, buildAssembly, solveCoupled };
