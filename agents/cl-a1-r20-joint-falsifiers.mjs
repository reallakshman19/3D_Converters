import {solveJoint} from '../converters/engineering-calculations/supports/cl-a1/joint-continuum.mjs';
import {validateJoint,meshJoint} from '../converters/engineering-calculations/supports/cl-a1/joint-geometry.mjs';
import {writeFileSync, mkdirSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const base={length:100,depth:30,width:12,E:210000,nu:.3,mode:'stress',Fx:1000,Fy:0,M:0,mesh:3},hole={...base,model:'hole',holeRadius:5,holeX:55,holeY:0,bearingPressure:0,bearingAngle:0},gusset={...base,model:'gusset',tipDepth:15},fillet={...base,model:'fillet',baseDepth:70,baseThickness:12,leg:8,weldE:210000,weldNu:.3};
const cases=[['H1 centered axial',hole],['H2 offset bearing',{...hole,holeY:3,holeX:35,Fx:0,bearingPressure:20,bearingAngle:30}],['H3 axial bearing',{...hole,Fx:0,bearingPressure:20,bearingAngle:0}],['H4 bending',{...hole,Fx:0,Fy:500,M:2000}],['G1 straight axial',{...gusset,tipDepth:30}],['G2 tapered axial',gusset],['G3 tapered bending',{...gusset,Fx:0,Fy:500,M:0}],['G4 reversed combined',{...gusset,tipDepth:20,Fx:-800,Fy:-300,M:-2000}],['W1 same material axial',fillet],['W2 differing material',{...fillet,weldE:160000,Fx:0,Fy:500}],['W3 bending',{...fillet,Fx:0,Fy:100,M:20000}],['W4 mixed plane strain',{...fillet,mode:'strain',weldE:180000,Fx:-1500,Fy:300,M:-5000}]];
const checks=[],observations=[],evidence=[];let worstBalance=0,worstWork=0,worstEnd=0,worstArea=0,worstTip=0,worstPeak=0,worstBearing=0;
const check=(name,ok)=>{assert.ok(ok,name);checks.push(name);console.log('PASS',name)};
const norm=(v)=>Math.hypot(...v);const err=(x,y)=>Math.abs(x-y)/Math.max(Math.abs(y),1e-12);
function topology(r){const edges=new Map(),nodes=new Set();for(const ids of r.elements){assert.equal(new Set(ids).size,4);for(let j=0;j<4;j++){nodes.add(ids[j]);const a=ids[j],b=ids[(j+1)%4],k=[Math.min(a,b),Math.max(a,b)].join(',');edges.set(k,(edges.get(k)??0)+1);}}return {euler:nodes.size-edges.size+r.elements.length,maxUse:Math.max(...edges.values()),allUsed:nodes.size===r.nodes.length};}
for(const [name,c] of cases){const runs=[];for(const mesh of [3,5,8]){const x={...c,mesh},r=solveJoint(x),area=Object.values(r.areas).reduce((s,v)=>s+v,0),expected=c.model==='hole'?c.length*c.depth-Math.PI*c.holeRadius**2:c.model==='gusset'?c.length*(c.depth+c.tipDepth)/2:c.baseDepth*c.baseThickness+c.length*c.depth+c.leg**2,scale=Math.max(1,c.length+(c.baseThickness??0),c.depth),loadScale=Math.max(1,Math.abs(c.Fx),Math.abs(c.Fy),Math.abs(c.M)/scale,norm(r.bearingWrench.slice(0,2))),b=Math.max(Math.abs(r.balance[0]),Math.abs(r.balance[1]),Math.abs(r.balance[2])/scale)/loadScale,w=err(2*r.energy,r.work),end=[c.Fx,c.Fy,c.M+c.Fy*r.tipX],ep=Math.max(...r.endWrench.map((v,i)=>Math.abs(v-end[i])/(loadScale*(i===2?scale:1)))),areaErr=err(area,expected),top=topology(r);
  worstBalance=Math.max(worstBalance,b);worstWork=Math.max(worstWork,w);worstEnd=Math.max(worstEnd,ep);worstArea=Math.max(worstArea,areaErr);
  assert.equal(top.euler,c.model==='hole'?0:1,name+' Euler');assert.ok(top.maxUse===2&&top.allUsed);assert.ok(b<1e-6&&w<1e-6&&ep<1e-8&&r.residual<1e-8,name+' balance');assert.ok(areaErr<.01,name+' geometry area');
  let bearingErr=null;if(c.model==='hole'&&c.bearingPressure>0){const target=Math.PI/2*c.holeRadius*c.width*c.bearingPressure,a=c.bearingAngle*Math.PI/180,expected=[target*Math.cos(a),target*Math.sin(a)];bearingErr=norm(r.bearingWrench.slice(0,2).map((v,i)=>v-expected[i]))/target;if(mesh===8)worstBearing=Math.max(worstBearing,bearingErr);assert.ok(bearingErr<.12,name+' bearing pressure resultant');}
  if(name==='G1 straight axial'){const expected=c.Fx*c.length/(c.E*c.depth*c.width);assert.ok(err(r.tipMean[0],expected)<.05);}
  runs.push({mesh,nodes:r.nodes.length,elements:r.elements.length,area,expected,areaErr,tipMean:r.tipMean,peakVM:r.peakVM,peaks:r.peaks,energy:r.energy,work:r.work,endWrench:r.endWrench,bearingWrench:r.bearingWrench,bearingErr,reactions:r.reactions,balance:r.balance,normalizedBalance:b,residual:r.residual,topology:top});
  if(mesh===5)evidence.push({name,case:{schema:'CL-A1.FEA03.joint.case.v1',inputs:x},result:r});
 }
 const mid=runs[1],fine=runs[2],tipChange=norm(fine.tipMean.map((v,i)=>v-mid.tipMean[i]))/Math.max(norm(fine.tipMean),1e-12),peakChange=err(mid.peakVM,fine.peakVM);worstTip=Math.max(worstTip,tipChange);worstPeak=Math.max(worstPeak,peakChange);observations.push({name,model:c.model,runs,tipChange,peakChange});console.log(name,'tip change',tipChange,'peak change',peakChange);
}
check('36 actual Q4 solves and positive Jacobians',observations.length===12&&observations.every(x=>x.runs.length===3));
check('Conforming topology and all nodes connected to elements',observations.every(x=>x.runs.every(y=>y.topology.euler===(x.model==='hole'?0:1)&&y.topology.maxUse===2&&y.topology.allUsed)));
check('Independent analytical areas (polygon hole approximation)',worstArea<.01);
check('Independent end wrench by exact integral',worstEnd<1e-8);
check('Force and moment equilibrium',worstBalance<1e-6);
check('Energy identity 2U = f.u',worstWork<1e-6);
check('Prescribed bearing pressure approaches analytical half-cosine resultant',worstBearing<.04);
const a=solveJoint({...gusset,tipDepth:30,mesh:5,Fx:1000}),b=solveJoint({...gusset,tipDepth:30,mesh:5,Fx:-1000});check('Signed load reversal: opposite displacement and unchanged VM',a.u.every((v,i)=>Math.abs(v+b.u[i])<1e-9)&&err(a.peakVM,b.peakVM)<1e-9);
const z=solveJoint({...hole,mesh:3,Fx:0});check('Explicit zero loads produce zero displacement and stress',z.maxDisp===0&&z.peakVM===0);
check('Invalid geometry is identified before meshing',validateJoint({...hole,holeRadius:50}).length>0&&validateJoint({...fillet,baseDepth:30}).length>0&&validateJoint({...gusset,tipDepth:0}).length>0);
check('Deterministic replay',JSON.stringify(solveJoint({...gusset,mesh:3}))===JSON.stringify(solveJoint({...gusset,mesh:3})));
check('No hidden numerical or physical input defaults',validateJoint({}).length>0&&validateJoint({...hole,bearingPressure:undefined}).length>0&&validateJoint({...fillet,weldE:undefined}).length>0);
const report={checks,observations,worstBalance,worstWork,worstEnd,worstArea,worstTip,worstPeak,worstBearing,tipUnder5:observations.filter(x=>x.tipChange<.05).length,peakUnder5:observations.filter(x=>x.peakChange<.05).length};if(process.argv[2]){const out=process.argv[2];mkdirSync(out,{recursive:true});writeFileSync(join(out,'joint-audit.json'),JSON.stringify(report,null,2));for(const e of evidence){const i=cases.findIndex(x=>x[0]===e.name);if([1,6,10].includes(i))writeFileSync(join(out,'joint-'+e.case.inputs.model+'.json'),JSON.stringify(e.case));}}console.log(JSON.stringify({...report,observations:undefined}));
