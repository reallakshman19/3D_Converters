/* Actual complete PL draw and RG transfer replay; no simulated worker. */
const reference='converters/engineering-calculations/supports/pu-a1-fea-core/r10-reference.html';/* R10 solvers retired (fea-core); this receipt probes R10 internals, so it runs on the frozen R10 reference. */
const fs=require('node:fs'),cp=require('node:child_process');
const app="converters/engineering-calculations/supports/pu-a1-r10.html",base="bee2239c23dc096bc98aebe88498adceda840a59",cl="fd451cd6b88b4f8eda8f34b025f0c9eac3e829be";
const get=(ref,p)=>cp.execFileSync('git',['show',ref+':'+p],{encoding:'utf8',maxBuffer:5000000});
const verify=function verify(current,baseline,fixture,friction,clContact,clVector){
 const clone=x=>JSON.parse(JSON.stringify(x)),extract=(h,id)=>h.match(new RegExp('<script[^>]*id="'+id+'"[^>]*>([\\s\\S]*?)<\\/script>'))[1],workers=h=>({pl:new Function("structuredClone",extract(h,"pl-worker-source")+"\n"+extract(h,"pl-math-source")+"\n"+extract(h,"pl-coupled-source")+"\nreturn PLCoupled;")(clone),rg:new Function("self","structuredClone",extract(h,"rg-worker-source")+"\nreturn RGSolver;")({},clone),seed:new Function(h.match(/const seed=\(\)=>\(\{schemaVersion:'PL-R01'.*?\}\);/)[0]+"return seed;")()});
 const old=workers(baseline),now=workers(current),checks=[],runs=[],test=(id,pass,detail)=>checks.push({id,pass:!!pass,detail});
 const specs=[["turn","simultaneous",2,2,1e5,100],["turn","left-right",2,3,1e5,100],["turn","right-left",3,2,1e5,100],["turn","alternate",2,4,1e5,100],["target","simultaneous",2200,2400,1e5,100],["target","left-right",2300,2100,1e9,1e4]];
 let transfer;
 for(const [i,[mode,seq,L,R,kr,k]] of specs.entries()){
  const q=clone(fixture);q.analysis.segments=8;q.materials.transverseK=kr;q.materials.transverseSeatK=k;q.materials.seatCoupling="Coupled axial compliance";
  const c=Object.assign(now.seed(),{rg:q,model:"coupled",d:q.geometry.rod_d,pitch:q.geometry.pitch,E:q.materials.E,limit:q.materials.Sm,F0:2000,initialRight:2000,mode,sequence:seq,angle:mode==="turn"?L:2,rightAngle:mode==="turn"?R:2,target:mode==="target"?L:2200,targetRight:mode==="target"?R:2200,installFriction:"frictionless"});
  const a=now.pl.run(c),prior=old.pl.run(c),d=a.decomposition,seat=d?.seatAxial,delta=seat&&Math.max(...d.total.flat().map((v,j)=>Math.abs(v-d.axial.flat()[j]-d.bending.flat()[j]-d.remaining.flat()[j]-seat.matrix_mm_N.flat()[j])));
  const dst=clone(q);if(a.installedState&&Array.isArray(a.F)){dst.preload.left_N=a.F[0];dst.preload.right_N=a.F[1];dst.preload.schedule="simultaneous";dst.portProvenance={preloadTransfer:{installedState:a.installedState}};}
  const b=now.rg.run(dst),replay=b.installedReplay,priorEqual=["F","angle","dx","steps","installedState","matrix","inverse","coupledReduction"].every(key=>JSON.stringify(prior[key])===JSON.stringify(a[key]));
  const legacy=clone(c);delete legacy.rg.materials.seatCoupling;const legacyEq=JSON.stringify(old.pl.run(legacy))===JSON.stringify(now.pl.run(legacy));
  const drawError=mode==="turn"?Math.max(Math.abs(a.angle[0]-L),Math.abs(a.angle[1]-R)):Math.max(Math.abs(a.F[0]-L),Math.abs(a.F[1]-R));
  const state=a.installedState?.state;
  runs.push({i,mode,sequence:seq,completed:a.completed,steps:a.steps?.length,force:a.F,angle:a.angle,drawError,active:state?.sectionAudit?.seatFeedback?.active,seatDisplacement:state?.seatFlex,seatEnergy:state?.sectionAudit?.seatFeedback?.energy_Nmm,seatMatrix:seat?.matrix_mm_N,seatObserved:seat?.observed_mm_N,seatDifference:seat?.maxDifference_mm_N,recompositionError:delta,oldMechanicalEqual:priorEqual,legacyEqual:legacyEq,rgStatus:b.status,replay:replay?.ok,replayVerification:replay?.verification,installedForce:b.installed?.leg_N,oneInstallation:b.steps?.filter(s=>s.stage==="Installation").length});
  if(i===0)transfer={dst,a};
 }
 test("CF1-six complete PL controlled paths",runs.every(x=>x.completed&&x.active&&x.steps>4),runs.map(x=>[x.i,x.steps,x.completed]));
 test("CF2-six real installed-state transfers",runs.every(x=>x.rgStatus==="Completed selected path"&&x.replay&&x.oneInstallation===1&&JSON.stringify(x.force)===JSON.stringify(x.installedForce)&&x.replayVerification.node_mm===0&&x.replayVerification.force_N===0),runs.map(x=>[x.i,x.replay,x.replayVerification]));
 test("CF3-draw and inverse target fidelity",runs.every(x=>x.drawError<(x.mode==="target"?.1:1e-9)),runs.map(x=>[x.i,x.drawError]));
 test("CF4-identified seat matrix and reconstruction",runs.every(x=>x.seatDifference!==undefined&&x.seatDifference<1e-7&&x.recompositionError<1e-14&&x.seatEnergy>0),runs.map(x=>[x.i,x.seatDifference,x.recompositionError]));
 let bad=clone(transfer.dst);bad.portProvenance.preloadTransfer.installedState.state.seatFlex[0]+=.1;let br=now.rg.run(bad);let changed=clone(transfer.dst);changed.materials.transverseSeatK*=2;let cr=now.rg.run(changed);
 test("CF5-changed geometry and corrupted seat state fall back with warning",br.status==="Completed selected path"&&br.installedReplay?.ok===false&&cr.status==="Completed selected path"&&cr.installedReplay?.ok===false,{corrupted:br.installedReplay,changed:cr.installedReplay});
 test("GF1-no mechanical response change and exact legacy parity",runs.every(x=>x.oldMechanicalEqual&&x.legacyEqual),runs.map(x=>[x.i,x.oldMechanicalEqual,x.legacyEqual]));
 const fixed=new Function(friction+"\nreturn fixedCapFriction;")(),legacy=new Function("const finite=Number.isFinite,positive=x=>Number.isFinite(x)&&x>0;"+clContact.slice(clContact.indexOf("function frictionReturn("),clContact.indexOf("\nfunction pipeSection("))+"\nreturn frictionReturn;")(),vector=new Function(clVector.match(/export function vectorReturn[^\n]*/)[0].replace("export ","")+"\nreturn vectorReturn;")();
 const fixtures=[],histories=[],maxdiff=(a,b)=>Math.max(0,...a.flat(Infinity).map((v,i)=>Math.abs(v-b.flat(Infinity)[i]))),k=200;
 for(const [i,[e,cap]] of [[[0,0],0],[[.02,.01],30],[[.4,-.3],30],[[.15,0],30],[[-.2,.1],0],[[0,0],30]].entries()){
  const a=fixed(e,k,cap),b=legacy(e,k,cap),c=vector(e,[0,0],k,cap);
  fixtures.push({i,e,cap,forceDelta:Math.max(maxdiff(a.force_N,b.q),maxdiff(a.force_N,c.force)),plasticDelta:Math.max(maxdiff(a.plasticIncrement_mm,b.plastic),maxdiff(a.plasticIncrement_mm,c.slip)),energyDelta:Math.max(Math.abs(a.potential_Nmm-b.energy),Math.abs(a.potential_Nmm-c.energy)),vectorTangentDifference:a.tangent_N_mm===null?null:maxdiff(a.tangent_N_mm,c.tangent),state:a.state});
 }
 for(let i=0;i<10;i++){let oldA=[0,0],oldB=[0,0],oldC=[0,0],err=0;const path=[[0,0,30],[.2,.03,30],[.4,-.1,30],[-.1,.02,20],[0,0,0],[.1,-.2,0],[.3,.1,20],[-.4,-.1,40]].map(([x,y,C])=>[x*(i+1)/5,y*(i+1)/5,C]);for(const [u,v,cap] of path){const e=[u,v],a=fixed(e.map((x,j)=>x-oldA[j]),k,cap),b=legacy(e.map((x,j)=>x-oldB[j]),k,cap),c=vector(e,oldC,k,cap);oldA=oldA.map((x,j)=>x+a.plasticIncrement_mm[j]);oldB=oldB.map((x,j)=>x+b.plastic[j]);oldC=c.slip;err=Math.max(err,maxdiff(a.force_N,b.q),maxdiff(a.force_N,c.force),maxdiff(oldA,oldB),maxdiff(oldA,oldC),Math.abs(a.potential_Nmm-b.energy),Math.abs(a.potential_Nmm-c.energy));}histories.push({i,maxDelta:err});}
 test("GF2-pinned CL-A1 contract histories and explicit tangent discrepancy",fixtures.every(x=>x.forceDelta<1e-8&&x.plasticDelta<1e-8&&x.energyDelta<1e-8)&&histories.every(x=>x.maxDelta<1e-8)&&fixtures[0].vectorTangentDifference===k&&fixtures[3].vectorTangentDifference===null,{fixtures,histories,adoption:false});
 return {schema:"seat-interoperability-1",scope:"Actual worker paths, independent fixed-cap contract comparison, no measured benchmark or CL-A1 adoption claim",runs,checks,passed:checks.filter(x=>x.pass).length,total:checks.length};
};
const r=verify(fs.readFileSync(reference,'utf8'),get(base,app),JSON.parse(fs.readFileSync(__dirname+'/history-fixture.json','utf8')),fs.readFileSync(__dirname+'/friction-contract.js','utf8'),get(cl,"converters/engineering-calculations/supports/cl-a1/coupled-contact.mjs"),get(cl,"converters/engineering-calculations/supports/cl-a1/vector-friction.mjs"));
console.log(JSON.stringify(r,null,2));if(r.passed!==r.total)process.exitCode=1;
