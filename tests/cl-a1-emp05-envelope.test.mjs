import assert from 'node:assert/strict';
import {calculate} from '../converters/engineering-calculations/supports/cl-a1/mechanics.mjs';
const near=(a,b,id)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=2e-8*Math.max(1,Math.abs(b)),`${id}: ${a} != ${b}`);
const keys=['Fx','Fy','Fz','Mx','My','Mz'];const load=(...v)=>Object.fromEntries(keys.map((k,i)=>[k,v[i]]));
const base={schema:'CL-A1.R02',serviceModel:'empirical',source:{},bands:[{geometry:{radius:100,width:40,bandThickness:10},mu:.3,empirical:{pmin:.8,pmax:3,bandStressAllow:40}},{geometry:{radius:100,width:60,bandThickness:12},mu:.2,empirical:{pmin:.8,pmax:3,bandStressAllow:40}}],loads:load(0,0,0,0,0,0),offset:[10,-15,60],section:{},welds:[{x1:-40,y1:-20,x2:40,y2:-20,throat:4},{x1:-40,y1:20,x2:40,y2:20,throat:4}],weldAllow:140,weldPlaneZ:20,empiricalPlate:{plates:[{x:0,y:0,width:100,depth:20}],z:10,allow:200},empiricalStability:{local:[{plate:1,widthAxis:'x',clearWidth:90,E:210000,nu:.3,k:4}],column:{E:210000,effectiveLength:900}},empiricalCases:[]};
const shapes=[load(20000,0,0,0,0,0),load(0,0,0,2400000,0,0),load(8000,-1000,-14000,-400000,70000,-120000),load(-2000,6000,10000,30000,-180000,350000),load(0,0,-150000,0,0,0),load(1500,2500,-10000,80000,750000,200000)];
for(let i=0;i<6;i++)for(const [j,f] of [-1,-.4,.2,.6,1,1.4].entries())base.empiricalCases.push({name:`S${i+1}-${j+1}`,loads:load(...Object.values(shapes[i]).map(x=>x*f)),...(j%2?{offset:[-20,12,90]}:{})});
const r=calculate(base),env=r.empiricalDesign.envelope;assert.equal(env.cases.length,37,'E_COUNT');let checks=0;const governs={min:new Set(),max:new Set()};const receipt=[];
for(const row of env.cases){const requested=row.index===0?{loads:base.loads,offset:base.offset}:base.empiricalCases[row.index-1];const actualOffset=requested.offset??base.offset;assert.deepEqual(row.offset,actualOffset,'E_OFFSET');assert.deepEqual(row.loads,requested.loads,'E_LOAD_CUSTODY');checks+=2;const [Fx,Fy,Fz,Mx,My,Mz]=keys.map(k=>requested.loads[k]),[x,y,z]=actualOffset;
 const mx=Mx+y*Fz-z*Fy,my=My+z*Fx-x*Fz,mz=Mz+x*Fy-y*Fx;
 const A=2000,Ix=100*20**3/12,Iy=20*100**3/12,pmx=mx+10*Fy,pmy=my-10*Fx,ext=Math.abs(pmx)*10/Ix+Math.abs(pmy)*50/Iy,mean=Fz/A;
 const wA=640,xx=wA*80**2/12,yy=wA*20**2,J=xx+yy,wmx=mx+20*Fy,wmy=my-20*Fx;
 const weldPeak=Math.max(...[-40,40].flatMap(X=>[-20,20].map(Y=>Math.sqrt((Fz/wA-wmy*X/xx+wmx*Y/yy)**2+3*((Fx/wA-mz*Y/J)**2+(Fy/wA+mz*X/J)**2)))))/140;
 const plate=(Math.abs(mean)+ext)/200,local=Math.max(0,ext-mean)/(4*Math.PI**2*210000/(12*(1-.3**2))*(20/90)**2),column=Math.max(0,-Fz)/(Math.PI**2*210000*Ix/900**2);
 near(row.details.reactions.Mx,mx,'E_OFFSET');near(row.details.reactions.My,my,'E_OFFSET');near(row.details.reactions.Mz,mz,'E_OFFSET');checks+=3;
 const rr={name:row.name,loads:row.loads,offset:row.offset};
 for(const [basis,p] of [['min',.8],['max',3]]){
  const expected={grip:Math.hypot(Fx,Mx/100)/(2*Math.PI*100*p*(40*.3+60*.2)),'band:0':p*100/10/40,'band:1':p*100/12/40,plate,weld:weldPeak,'local:0':local,column};
  if(Fx||Fy||mz)expected.plateLower=Math.max(plate,Math.sqrt(mean**2+pmx**2/(A*Ix)+pmy**2/(A*Iy)+3*((Fx**2+Fy**2)/A**2+mz**2/(A*(Ix+Iy))))/200);
  const screen=row[basis];for(const [id,v] of Object.entries(expected)){near(screen.screens.find(a=>a.id===id).utilization,v,id==='grip'?'E_GRIP':id==='weld'?'E_WELD':id==='plate'?'E_PLATE':id==='band:0'?'E_PRESSURE':'E_STABILITY');checks++;}
  const max=Math.max(...Object.values(expected));near(screen.governing.utilization,max,'E_GOVERN');checks++;
  const expectIds=Object.keys(expected).filter(k=>Math.abs(expected[k]-max)<1e-12);assert.ok(screen.governing.ids.every(k=>expectIds.includes(k)),'E_GOVERN_ID');checks++;
  const exceeds=Object.keys(expected).filter(k=>expected[k]>1).sort();assert.deepEqual(screen.exceeded.slice().sort(),exceeds,'E_EXCEED');checks++;
  governs[basis].add(screen.governing.ids[0]);rr[basis]={reference:expected,computed:Object.fromEntries(screen.screens.map(x=>[x.id,x.utilization])),governing:screen.governing};
 }
 receipt.push(rr);
}
for(const basis of ['min','max']){near(env.summary[basis].governing.utilization,Math.max(...receipt.map(x=>Math.max(...Object.values(x[basis].reference)))),'E_SUMMARY');checks++;assert.ok(governs[basis].size>=2,'E_TRANSITIONS');}
assert.equal(JSON.stringify(calculate(JSON.parse(JSON.stringify(base)))),JSON.stringify(r),'E_ROUNDTRIP');
const reversed=calculate({...base,empiricalCases:base.empiricalCases.slice().reverse()}).empiricalDesign.envelope;for(const basis of ['min','max'])near(reversed.summary[basis].governing.utilization,env.summary[basis].governing.utilization,'E_ORDER');
const no=calculate({...base,empiricalCases:undefined});assert.deepEqual(no.empiricalDesign.grip,r.empiricalDesign.grip,'E_INVARIANT');assert.deepEqual(no.weld,r.weld,'E_INVARIANT');
const unknown=calculate({...base,empiricalCases:[{name:'no loads'}, {name:'partial',loads:{Fx:20,Mx:500}}, {name:'bad reference',loads:load(100,0,0,0,0,0),offset:[0,null,0]}]}).empiricalDesign.envelope;
assert.equal(unknown.cases[1].status,'UNKNOWN','E_NO_SUBSTITUTION');assert.equal(unknown.cases[2].status,'PARTIAL_INPUT','E_PARTIAL');assert.ok(unknown.cases[2].min.screens.find(s=>s.id==='grip').utilization>0,'E_PARTIAL_GRIP');assert.equal(unknown.cases[2].min.screens.find(s=>s.id==='weld').status,'UNKNOWN','E_PARTIAL_WELD');assert.equal(unknown.cases[3].details.reactions,null,'E_NO_SUBSTITUTION');
assert.deepEqual(unknown.summary.min.unknownCases,[1,2,3],'E_UNKNOWN_SUMMARY');
const zero=calculate({...base,bands:base.bands.map(b=>({...b,mu:0})),empiricalCases:[{loads:load(1,0,0,0,0,0)}]}).empiricalDesign.envelope;assert.equal(zero.cases[1].min.governing.utilization,'unbounded','E_ZERO');assert.equal(JSON.parse(JSON.stringify(zero)).summary.min.governing.utilization,'unbounded','E_ZERO');
const line=calculate({...base,welds:[{x1:-40,y1:0,x2:40,y2:0,throat:4}],offset:[0,0,20],empiricalCases:[{loads:load(100,0,0,0,5000,0)},{loads:load(100,0,0,5000,0,0)}]}).empiricalDesign.envelope;
assert.equal(line.cases[1].min.screens.find(x=>x.id==='weld').status,'EVALUATED','E_LINE');assert.equal(line.cases[2].min.screens.find(x=>x.id==='weld').status,'UNKNOWN','E_LINE');assert.ok(line.cases[2].min.screens.find(x=>x.id==='grip').utilization>0,'E_LINE');
const missing=calculate({...base,weldPlaneZ:null,empiricalCases:[]}).empiricalDesign.envelope;assert.equal(missing.cases[0].min.screens.find(s=>s.id==='weld').status,'PARTIAL','E_PLANE');
const mixed=calculate({...base,bands:[base.bands[0],{...base.bands[1],geometry:{...base.bands[1].geometry,radius:110}}],empiricalCases:[]}).empiricalDesign.envelope;assert.equal(mixed.cases[0].min.screens.find(s=>s.id==='grip').status,'UNKNOWN','E_RADIUS');
const cut=calculate({...base,shoeCuts:[{scope:'all',name:'web',x:0,y:0,z:10,width:100,depth:20,allow:200,samples:20,terms:40},{scope:'band1',x:0,y:0,z:10,width:100,depth:20,allow:200,samples:20,terms:40}],empiricalCases:[{loads:load(0,0,10000,0,0,0),offset:[0,0,10]}]}).empiricalDesign.envelope;
near(cut.cases[1].min.screens.find(s=>s.id==='cut:0').utilization,.025,'E_CUT');assert.equal(cut.cases[1].min.screens.find(s=>s.id==='cut:1').status,'UNKNOWN','E_CUT_SCOPE');
console.log(JSON.stringify({cases:36,base:1,checks,governingModes:{min:[...governs.min],max:[...governs.max]},receipt}));
