// Actual result fields only. No inferred stress on unsolved components or service increments.
import {meshContact} from './contact-continuum.mjs';
const finite=Number.isFinite,seq=v=>Array.isArray(v)||ArrayBuffer.isView(v);
const valid=(a,n)=>seq(a)&&a.length===n&&Array.from(a).every(finite);
function geometry(r){const nodes=r?.nodes,elements=r?.elements;if(!Array.isArray(nodes)||!nodes.length||!nodes.every(p=>Array.isArray(p)&&p.length===2&&p.every(finite))||!Array.isArray(elements)||!elements.length)return null;const ids=elements.map(e=>e.ids??e);if(!ids.every(e=>Array.isArray(e)&&e.length>=3&&e.every(i=>Number.isInteger(i)&&i>=0&&i<nodes.length)))return null;return {nodes,elements:ids}}
function frame(mesh,result,label){if(!mesh||!valid(result?.u,2*mesh.nodes.length))return null;return {...mesh,label,u:result.u,uz:valid(result.uz,mesh.nodes.length)?result.uz:null,stress:valid(result.cellStress,mesh.elements.length)?result.cellStress:null,contact:(result.traction??result.contact??[]).filter?.(p=>finite(p.angle)&&finite(p.area)&&p.area>0&&finite(p.normal??p.force))??[]}}
export function extractResultFrames(fixture,raw){
 if(!raw)return [];
 if(Array.isArray(raw.trials)){const t=raw.trials[raw.bestIndex];return t?.result?extractResultFrames(fixture,t.result).map(f=>({...f,label:'Inverse trial '+(raw.bestIndex+1)+' · '+f.label})):[]}
 if(Array.isArray(raw.halves))return raw.halves.map((h,i)=>frame(geometry(h),h,'Split half '+(i+1))).filter(Boolean);
 if(raw.base||fixture.module==='installation'){
  const base=raw.base??raw;let mesh=geometry(base);if(!mesh){try{mesh=geometry(meshContact({...fixture.input,integration:'nodal'}))}catch{}}
  return [frame(mesh,base,'Installation / reference state'),...(raw.steps??[]).flatMap((s,i)=>s.accepted?[frame(mesh,s,'Accepted service increment '+(i+1))]:[])].filter(Boolean);
 }
 return [frame(geometry(raw),raw,'Solved continuum state')].filter(Boolean);
}
export function elementField(frame,kind){
 if(kind==='stress')return frame.stress;
 if(kind==='displacement')return frame.elements.map(ids=>ids.reduce((s,i)=>s+Math.hypot(frame.u[2*i],frame.u[2*i+1]),0)/ids.length);
 if(kind==='axial'&&frame.uz)return frame.elements.map(ids=>ids.reduce((s,i)=>s+frame.uz[i],0)/ids.length);
 return null;
}
export function pointInside(p,poly){let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside}return inside}
const fmt=x=>finite(x)?Number(x.toPrecision(6)).toString():'—';
export function renderResultFields(doc,host,fixture,raw){
 const add=(p,t,v)=>{const e=doc.createElement(t);if(v!==undefined)e.textContent=v;p.append(e);return e};
 const root=add(host,'section');root.className='catalogue-card';root.dataset.actualResultFields=fixture.id;
 add(root,'h3','Actual FEA results · '+fixture.id);
 const frames=extractResultFrames(fixture,raw);
 if(!frames.length){add(root,'p','This calculation did not retain a valid mesh/displacement field. No contour inferred. Numerical summary and source comparisons remain available.');return root}
 add(root,'p','Geometry and displacements from the current production solve. Stress is displayed only when the selected increment contains its own element stress. Independent submodel, not full assembly.');
 const controls=add(root,'div');controls.className='bar';
 const select=(label)=>{const s=add(add(controls,'label',label),'select');s.setAttribute('aria-label',label);return s};
 const step=select('Actual FEA load step');frames.forEach((f,i)=>add(step,'option',f.label).value=String(i));
 const field=select('Actual FEA result field');
 const scale=add(add(controls,'label','Deformation multiplier'),'input');scale.type='number';scale.min='0';scale.step='any';scale.value='1';scale.setAttribute('aria-label','Actual FEA deformation multiplier');
 const fit=add(controls,'button','Fit actual mesh');fit.type='button';
 const meshLines=add(add(controls,'label','Mesh edges'),'input');meshLines.type='checkbox';meshLines.checked=true;
 const canvas=add(root,'canvas');canvas.width=960;canvas.height=500;canvas.style.cssText='display:block;width:100%;height:auto;background:#12202e;touch-action:none;border-radius:6px';canvas.setAttribute('aria-label','Actual solver mesh and result contours');
 const legend=add(root,'p'),probe=add(root,'p','Click an element to probe actual result values; drag to pan, scroll to zoom.');probe.setAttribute('role','status');
 const contact=add(root,'div');const ctx=canvas.getContext('2d');if(!ctx){add(root,'p','Canvas unavailable; numerical evidence is unchanged.');return root}
 let current=frames[0],zoom=1,pan=[0,0],polys=[],vals=null,drag=null,selected=-1,range=[0,0];
 function options(){const previous=field.value;field.replaceChildren();for(const [k,l] of [['mesh','Mesh / deformation'],...(current.stress?[['stress','Element mean von Mises (MPa)']]:[]),['displacement','Mean nodal displacement (mm)'],...(current.uz?[['axial','Mean axial displacement (mm)']]:[])])add(field,'option',l).value=k;if([...field.options].some(o=>o.value===previous))field.value=previous;else field.value=current.stress?'stress':'displacement'}
 function draw(){
  const mul=scale.value===''?NaN:Number(scale.value);if(!finite(mul)||mul<0){legend.textContent='Enter a nonnegative deformation multiplier.';return}
  const {nodes,elements,u}=current;const points=nodes.map(([x,y],i)=>[x+mul*u[2*i],y+mul*u[2*i+1]]);
  let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;for(const [x,y] of [...nodes,...points]){xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y)}
  const s=zoom*Math.min(900/Math.max(xmax-xmin,1e-12),440/Math.max(ymax-ymin,1e-12)),X=x=>480+pan[0]+s*(x-(xmin+xmax)/2),Y=y=>250+pan[1]-s*(y-(ymin+ymax)/2);
  vals=elementField(current,field.value);let lo=Infinity,hi=-Infinity;if(vals)for(const v of vals){lo=Math.min(lo,v);hi=Math.max(hi,v)}range=[lo,hi];
  ctx.fillStyle='#12202e';ctx.fillRect(0,0,960,500);polys=[];
  elements.forEach((ids,i)=>{const poly=ids.map(j=>[X(points[j][0]),Y(points[j][1])]);polys.push(poly);ctx.beginPath();poly.forEach(([x,y],j)=>j?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=vals?'hsl('+220*(1-(hi===lo?0.5:(vals[i]-lo)/(hi-lo)))+' 75% 54%)':'#506e83';ctx.fill();if(meshLines.checked||selected===i){ctx.strokeStyle=selected===i?'#ffffff':'#182a39';ctx.lineWidth=selected===i?2:0.5;ctx.stroke()}});
  legend.textContent=field.options[field.selectedIndex]?.textContent+' · '+elements.length+' elements · displacement × '+mul+(vals?' · range '+fmt(lo)+' to '+fmt(hi):'');
  if(vals){const grad=ctx.createLinearGradient(20,0,220,0);grad.addColorStop(0,'hsl(220 75% 54%)');grad.addColorStop(1,'hsl(0 75% 54%)');ctx.fillStyle=grad;ctx.fillRect(20,468,200,12);ctx.fillStyle='#fff';ctx.font='13px sans-serif';ctx.fillText(fmt(lo),20,495);ctx.fillText(fmt(hi),175,495)}
 }
 function drawContact(){contact.replaceChildren();if(!current.contact.length)return;add(contact,'h4','Actual contact pressure vs interface angle');const c=add(contact,'canvas');c.width=960;c.height=210;c.style.cssText='width:100%;height:auto;background:#12202e';const g=c.getContext('2d');if(!g)return;const values=current.contact.map(p=>[p.angle*180/Math.PI,(p.normal??p.force)/p.area]);const lo=Math.min(...values.map(p=>p[0])),hi=Math.max(...values.map(p=>p[0])),max=Math.max(0,...values.map(p=>p[1]));g.strokeStyle='#789';g.beginPath();g.moveTo(65,15);g.lineTo(65,175);g.lineTo(930,175);g.stroke();g.fillStyle='#74e1c3';for(const [a,v] of values){const x=65+865*(a-lo)/Math.max(hi-lo,1e-12),y=175-150*v/Math.max(max,1e-12);g.fillRect(x-2,y-2,4,4)}g.fillStyle='#fff';g.font='13px sans-serif';g.fillText(fmt(max)+' MPa',4,17);g.fillText(fmt(lo)+'°',65,195);g.fillText(fmt(hi)+'°',875,195);add(contact,'p',values.length+' actual interface samples; peak pressure '+fmt(max)+' MPa. Separate point observations, no interpolated contact field.')}
 const pos=e=>{const b=canvas.getBoundingClientRect();return [(e.clientX-b.left)*960/b.width,(e.clientY-b.top)*500/b.height]};
 canvas.onpointerdown=e=>{drag={start:pos(e),pan:[...pan]};canvas.setPointerCapture(e.pointerId)};
 canvas.onpointermove=e=>{if(!drag)return;const v=pos(e);pan=[drag.pan[0]+v[0]-drag.start[0],drag.pan[1]+v[1]-drag.start[1]];draw()};
 canvas.onpointerup=e=>{if(!drag)return;const v=pos(e),m=Math.hypot(v[0]-drag.start[0],v[1]-drag.start[1]);drag=null;if(m>5)return;selected=polys.findIndex(p=>pointInside(v,p));if(selected<0){probe.textContent='No element at selected point.';draw();return}const ids=current.elements[selected],x=ids.reduce((s,i)=>s+current.nodes[i][0],0)/ids.length,y=ids.reduce((s,i)=>s+current.nodes[i][1],0)/ids.length;probe.textContent='Element '+selected+' · reference centroid ('+fmt(x)+', '+fmt(y)+') mm · '+(vals?'field '+fmt(vals[selected]):'mesh only')+' · node IDs '+ids.join(', ');draw()};
 canvas.onpointercancel=()=>{drag=null};
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(.1,Math.min(20,zoom*Math.exp(-e.deltaY*.001)));draw()},{passive:false});
 step.onchange=()=>{current=frames[Number(step.value)];selected=-1;probe.textContent='Select an element to probe the current load step.';options();draw();drawContact()};field.onchange=()=>{selected=-1;probe.textContent='Select an element to probe the current field.';draw()};scale.oninput=meshLines.onchange=draw;fit.onclick=()=>{zoom=1;pan=[0,0];draw()};options();draw();drawContact();return root
}
