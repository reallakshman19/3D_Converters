import {tractionDifference} from './contact-path-analysis.mjs';
// Figures use the immutable selected receipt, never an inferred stress field.
export function benchmarkFigureData(f,r){
 const d=r.diagnostics??{},v=f.validation??{},c=f.input;
 if(d.forceControl)return {kind:'force-control',...d.forceControl,radius:c.pipeRo};
 if(d.inverse)return {kind:'inverse',...d.inverse,radius:c.pipeRo};
 if(Array.isArray(d.endpoints)&&Array.isArray(v.originalPath??c.path)){
  const path=v.originalPath??c.path;
  if(!Number.isFinite(c.pipeRo)||!path.every(p=>p.length===2&&p.every(Number.isFinite)))return null;
  const limits=(d.adaptive?.decisions??[]).filter(p=>p.outcome.includes('unresolved')&&p.detail?.worst).map(p=>({leg:p.leg,point:p.detail.worst.point,error:p.error,dominant:p.detail.dominant,start:p.start,end:p.end,worst:p.detail.worst,trace:p.stateTrace??null,decomposition:tractionDifference(p.detail.worst.fullForce,p.detail.worst.fineForce)}));
  return {kind:'history',path:path.map(([a,x])=>[a*c.pipeRo,x]),endpoints:d.endpoints,limits};
 }
 if(d.recovery?.samples?.length)return {kind:'section',geometry:c,x:d.recovery.x,samples:d.recovery.samples.map((p,i)=>({y:p.y,sx:p.sx,txy:p.txy,recoveredSx:p.recoveredSx,recoveredTxy:p.recoveredTxy,p2sx:d.referenceP2?.samples[i]?.sx,p2txy:d.referenceP2?.samples[i]?.txy})).sort((a,b)=>a.y-b.y),correction:d.recovery.correction,peakReference:d.referencePeakP2??null,...(d.fixedP2?{fixedP2:d.fixedP2}:{}),...(d.patchP2?{patchP2:d.patchP2}:{})};
 return null;
}
export function renderBenchmarkFigures(doc,parent,f,r){
 const data=benchmarkFigureData(f,r);if(!data)return;
 const e=(tag,text,p=parent)=>{const x=doc.createElement(tag);if(text!==undefined)x.textContent=text;p.append(x);return x};
 const num=x=>Number.isFinite(x)?Number(x.toPrecision(5)).toString():'—';
 const section=e('section');section.dataset.benchmarkFigures=data.kind;e('h4','Engineering figures — immutable stored receipt',section);
 const ns='http://www.w3.org/2000/svg',colors=['#d97706','#167d86','#77859a','#8b5cf6'];
 const node=(svg,tag,attrs,text)=>{const n=doc.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,String(v)));if(text!==undefined)n.textContent=text;svg.append(n);return n};
 function canvas(host,label){const s=node(host,'svg',{viewBox:'0 0 560 260',role:'img','aria-label':label});s.style.cssText='width:100%;max-width:680px;height:auto;margin:8px 0';return s;}
 function plot(host,title,xlab,ylab,series,{equal=false,circles=[],numbered=false}={}){
  e('h4',title,host);const s=canvas(host,title),pts=series.flatMap(q=>q.points).filter(p=>p.every(Number.isFinite));if(!pts.length)return;
  let x0=Math.min(0,...pts.map(p=>p[0])),x1=Math.max(0,...pts.map(p=>p[0])),y0=Math.min(0,...pts.map(p=>p[1])),y1=Math.max(0,...pts.map(p=>p[1]));
  for(const r of circles){x0=Math.min(x0,-r);x1=Math.max(x1,r);y0=Math.min(y0,-r);y1=Math.max(y1,r);}
  const dx=x1-x0||1,dy=y1-y0||1;let w=455,h=174,sx=w/(1.18*dx),sy=h/(1.18*dy);if(equal)sx=sy=Math.min(sx,sy);
  const X=x=>298+(x-(x0+x1)/2)*sx,Y=y=>108-(y-(y0+y1)/2)*sy;
  node(s,'rect',{x:65,y:12,width:466,height:192,fill:'none',stroke:'currentColor','stroke-opacity':.18});
  node(s,'line',{x1:65,y1:Y(0),x2:531,y2:Y(0),stroke:'currentColor','stroke-opacity':.35});node(s,'line',{x1:X(0),y1:12,x2:X(0),y2:204,stroke:'currentColor','stroke-opacity':.35});
  for(const rad of circles)node(s,'ellipse',{cx:X(0),cy:Y(0),rx:rad*sx,ry:rad*sy,fill:'none',stroke:'currentColor','stroke-dasharray':'4 4','stroke-opacity':.4});
  const txt=(x,y,t,anchor='start',fill='currentColor')=>node(s,'text',{x,y,'font-size':11,fill,'text-anchor':anchor},t);
  txt(298,251,xlab,'middle');txt(10,18,ylab);txt(X(x0),218,num(x0),'middle');txt(X(x1),218,num(x1),'middle');txt(61,Y(y0)+3,num(y0),'end');txt(61,Y(y1)+3,num(y1),'end');
  series.forEach((q,j)=>{const col=colors[j%colors.length],points=q.points.filter(p=>p.every(Number.isFinite));node(s,'polyline',{points:points.map(p=>`${X(p[0])},${Y(p[1])}`).join(' '),fill:'none',stroke:col,'stroke-width':2.2,...(q.dash?{'stroke-dasharray':'5 3'}:{})});if(q.mark||numbered)points.forEach((p,k)=>{node(s,'circle',{cx:X(p[0]),cy:Y(p[1]),r:3.5,fill:col});if(numbered)txt(X(p[0])+5,Y(p[1])-5,String(k+1),'start',col);});});
  const legend=e('p',undefined,host);series.forEach((q,j)=>{const span=e('span',`${j?'  ·  ':''}${q.name}`,legend);span.style.color=colors[j%colors.length];span.style.fontWeight='600';});
 }
 if(data.kind==='force-control'){e('p',`${data.converged?'All requested load increments attained':'Last accepted increment retained; remaining target unresolved'} · ${data.failureReason??'No failed increment'} · fixed-cap stiffness is not full coupled stability.`,section);plot(section,'Prescribed force path and accepted reactions','Axial (N)','Torque / radius (N)',[{name:'Requested load',points:data.targets.map(t=>[t[0],t[1]/data.radius]),mark:true},{name:'Accepted reactions',points:data.steps.map(s=>[s.axialForce,s.torque/data.radius]),mark:true}],{equal:true,numbered:true});plot(section,'Accepted generalized movement and load magnitude','Movement norm (mm)','Force-equivalent resultant (N)',[{name:'Accepted states',points:data.steps.map(s=>[Math.hypot(...s.motion),Math.hypot(s.axialForce,s.torque/data.radius)]),mark:true}]);return;}
 if(data.kind==='inverse'){const q=data.target,pts=data.trials.filter(t=>t.converged);e('p',`${data.matched?'Numerically matched':'Not matched'} · all trials start from the same installed configuration. No capacity verdict.`,section);plot(section,'Actual trial reaction vectors and target','Axial reaction (N)','Torque / radius (N)',[{name:'Target',points:[[0,0],[q[0],q[1]/data.radius]],mark:true},{name:'Actual reaction trials',points:pts.map(t=>t.reaction),mark:true}],{equal:true,numbered:true});plot(section,'Trial residual norm','Actual trial number','Error (N)',[{name:'Actual force-equivalent error',points:data.trials.map((t,i)=>[i+1,t.errorN]).filter(p=>p[1]!==null),mark:true},{name:'Entered match tolerance',points:[[1,data.limitN],[data.trials.length,data.limitN]],dash:true}]);return;}
 if(data.kind==='history'){
  const p=data.path;e('p',`Actual entered path: ${p.length} signed targets. Circumferential displacement is pipe radius × rotation; not local interface slip.`,section);
  plot(section,'Signed displacement path','Circumferential displacement (mm)','Axial (mm)',[{name:'Original targets in order',points:p,mark:true}],{equal:true,numbered:true});
  const q=data.endpoints;plot(section,'Axial force at original targets','Target number','Force (N)',[{name:'Stored axial force',points:q.map((v,i)=>[i+1,v.axialForce]),mark:true}]);
  plot(section,'Torque at original targets','Target number','Torque (N·mm)',[{name:'Stored torque',points:q.map((v,i)=>[i+1,v.torque]),mark:true}]);
  if(!data.limits.length)e('p','No unresolved comparison with recorded traction vectors. Numerical endpoint reproduction is not a physical capacity verdict.',section);
  for(const l of data.limits){const box=e('details',undefined,section);e('summary',`Leg ${l.leg+1} / contact point ${l.point} — error ratio ${num(l.error)} (${l.dominant})`,box);const {worst:w,decomposition:d,trace:t}=l;
   e('p',`Full → fine: |Δq| = ${num(d.deltaN)} N; direction angle = ${num(d.angleDeg)}°; directional share of squared difference = ${num(d.directionFraction===null?null:100*d.directionFraction)}%. Force caps ${num(w.fullCap)} / ${num(w.fineCap)} N; regimes ${w.fullRegime} → ${w.fineRegime}.`,box);
   const s=[{name:'Full step',points:[[0,0],w.fullForce],mark:true},{name:'Two halves',points:[[0,0],w.fineForce],mark:true}];if(t)s.push({name:'Accepted start → midpoint → fine',points:[t.start.force,t.mid.force,t.fine.force],mark:true,dash:true});const scale=Math.max(d.magnitudeA,d.magnitudeB,1),cap=Math.max(w.fullCap,w.fineCap);plot(box,'Local traction vectors','Circumferential traction (N)','Axial (N)',s,{equal:true,circles:cap<=scale*1.5?[cap]:[]});e('p',cap>scale*1.5?'Traction vectors enlarged relative to the friction limit; numerical caps are listed above.':'Dashed ellipse represents the larger recorded friction cap (equal x/y scales).',box);
   if(t){plot(box,'Local relative motion: competing paths','Circumferential increment (mm)','Axial (mm)',[{name:'Full',points:[[0,0],t.fullMotion],mark:true},{name:'Two halves',points:[[0,0],t.firstHalfMotion,t.firstHalfMotion.map((v,i)=>v+t.secondHalfMotion[i])],mark:true}],{equal:true});e('p',`Half-step direction turn ${num(t.halfMotionTurn)}°; full / half raw work ${num(t.fullRawWork)} / ${num(t.halfRawWork)} N·mm. These are numerical raw works, not irreversible dissipation.`,box);}
  }
 }else{
  const {geometry:c,x,samples:p}=data;e('p',`Actual section x = ${num(x)} mm; ${p.length} sampled locations. Raw Q4 and equilibrium-projected tractions are shown separately. The projection is not an independent local-stress solution.`,section);
  plot(section,'Section normal stress','Transverse section coordinate y (mm)','σxx (MPa)',[{name:'Raw Q4',points:p.map(v=>[v.y,v.sx]),mark:true},{name:'Equilibrium projection',points:p.map(v=>[v.y,v.recoveredSx]),mark:true},...(p.every(v=>Number.isFinite(v.p2sx))?[{name:'Independent P2',points:p.map(v=>[v.y,v.p2sx]),mark:true,dash:true}]:[])]);
  plot(section,'Section shear stress','Transverse section coordinate y (mm)','τxy (MPa)',[{name:'Raw Q4',points:p.map(v=>[v.y,v.txy]),mark:true},{name:'Equilibrium projection',points:p.map(v=>[v.y,v.recoveredTxy]),mark:true},...(p.every(v=>Number.isFinite(v.p2txy))?[{name:'Independent P2',points:p.map(v=>[v.y,v.p2txy]),mark:true,dash:true}]:[])]);e('p','Cross-section sample locations are the actual integration points. Connections between points are visual guides, not continuous recovered fields.',section);if(data.patchP2){e('h4','Local stress recovery — independent fixed coordinates',section);for(const q of data.patchP2){e('p',`(${num(q.xy[0])}, ${num(q.xy[1])}) mm · ${q.region} · raw tensor error ${num(q.rawErrorPct)}%, recovered ${num(q.recoveredErrorPct)}%; ${q.sampleCount} samples.`,section);plot(section,'Raw and recovered stress tensor','Component 1=σxx, 2=σyy, 3=τxy','MPa',[{name:'Raw Q4',points:q.stressMPa.map((v,i)=>[i+1,v]),mark:true},{name:'Recovered Q4',points:q.recoveredStressMPa.map((v,i)=>[i+1,v]),mark:true},{name:'Independent P2',points:q.p2StressMPa.map((v,i)=>[i+1,v]),mark:true}]);}}if(data.fixedP2){e('h4','Fixed physical stress observation points',section);for(const q of data.fixedP2){e('p',`Actual position (${num(q.xy[0])}, ${num(q.xy[1])}) mm; Q4 element ${q.element}; VM ${num(q.vm)} MPa vs independent P2 ${num(q.p2VM)} MPa. Tensor axis 1=σxx, 2=σyy, 3=τxy.`,section);plot(section,'Stress tensor at fixed interior location','Tensor component','Stress (MPa)',[{name:'Q4',points:q.stressMPa.map((v,i)=>[i+1,v]),mark:true},{name:'Independent P2',points:q.p2StressMPa.map((v,i)=>[i+1,v]),mark:true}]);}}
 }
}
