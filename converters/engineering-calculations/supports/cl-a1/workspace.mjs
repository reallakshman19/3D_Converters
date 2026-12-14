import {calculate} from './mechanics.mjs';
const $=id=>document.getElementById(id);
const blankBolt=()=>({mode:'force',k:null,area:null,loss:null,force:null,torque:null,prev:null,d:null,K:null,delta:null});
const blankBand=()=>({geometry:{},installation:{mode:'closure'},mu:null,splits:[[blankBolt()],[blankBolt()]]});
const empty=()=>({schema:'CL-A1.R02',source:{},bands:[blankBand()],loads:{},offset:[null,null,null],section:{},welds:[],weldAllow:null});
let state=empty(), result=null;
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
function stale(){result=null;$('output').textContent='Inputs changed; calculate to refresh.'}
function field(host,obj,key,label,options){
 const l=el('label',label),i=el(options?'select':'input');
 if(options){for(const [v,t] of options){const o=el('option',t);o.value=v;i.append(o)}}else{i.type='number';i.step='any'}
 i.value=obj[key]??'';i.addEventListener('input',()=>{obj[key]=i.value===''?null:options?i.value:Number(i.value);stale()});
 l.append(i);host.append(l);return i;
}
function textField(host,obj,key,label){
 const l=el('label',label),i=el('input');i.type='text';i.value=obj[key]??'';i.oninput=()=>{obj[key]=i.value;stale()};l.append(i);host.append(l);
}
function fields(host,obj,defs){for(const [k,l] of defs)field(host,obj,k,l)}
function action(host,label,fn){const b=el('button',label);b.type='button';b.onclick=()=>{fn();stale();render()};host.append(b)}
function grid(host){const g=el('div');g.className='grid';host.append(g);return g}
const geometryFields=[['radius','Actual pipe outer radius (mm)'],['width','Band width (mm)'],['bandThickness','Band thickness (mm)'],['bandE','Band Young modulus (MPa)'],['pipeThickness','Pipe wall (mm)'],['pipeE','Pipe Young modulus (MPa)'],['pipeNu','Pipe Poisson ratio'],['lugCompliance','Total two-split lug compliance (mm/N)']];
const installFields=[['gap','Initial radial clearance (mm)'],['serviceGapChange','Service radial gap change (mm, signed)'],['tolerance','Force solution tolerance (N)']];
const boltFields=[['k','Axial stiffness (N/mm)'],['area','Stress area (mm²)'],['loss','Settlement shortening loss (mm)']];
const modeFields={closure:[['delta','Locked shortening (mm)']],force:[['force','Measured installed force (N)']],torque:[['torque','Applied torque (Nm)'],['prev','Prevailing torque (Nm)'],['d','Nominal diameter (mm)'],['K','Nut factor']]};
function renderBolt(host,b,mode,index,remove){
 const d=el('details');d.open=true;d.append(el('summary','Bolt '+(index+1)));host.append(d);
 fields(grid(d),b,[...boltFields,...modeFields[mode]]);action(d,'Remove bolt',remove);
}
function renderBand(host,b,i){
 const d=el('details');d.open=true;d.append(el('summary','Clamp band '+(i+1)));host.append(d);
 fields(grid(d),b.geometry,geometryFields);
 const g=grid(d);field(g,b,'mu','Interface friction coefficient');
 const mode=field(g,b.installation,'mode','Installation basis',[['closure','Locked shortening'],['force','Measured force'],['torque','Torque estimate']]);
 mode.addEventListener('change',render);
 fields(g,b.installation,installFields);
 b.splits.forEach((s,j)=>{
  const h=el('section');h.append(el('h3','Split '+(j+1)+' · parallel fasteners'));d.append(h);
  s.forEach((v,k)=>renderBolt(h,v,b.installation.mode,k,()=>s.splice(k,1)));
  action(h,'Add fastener',()=>s.push(blankBolt()));
 });
 action(d,'Remove band',()=>state.bands.splice(i,1));
}
function render(){
 for(const id of ['source','bands','loads','offset','section','weld-allow','welds'])$(id).replaceChildren();
 textField($('source'),state.source,'drawing','Drawing number / revision');textField($('source'),state.source,'variant','Shoe type / configuration');textField($('source'),state.source,'material','Material / interface basis');textField($('source'),state.source,'reference','Source or calculation reference');
 state.bands.forEach((b,i)=>renderBand($('bands'),b,i));
 fields($('loads'),state.loads,[['Fx','Fx axial (N)'],['Fy','Fy lateral (N)'],['Fz','Fz vertical (N)'],['Mx','Mx torsion (N·mm)'],['My','My (N·mm)'],['Mz','Mz (N·mm)']]);
 fields($('offset'),state.offset,[[0,'x (mm)'],[1,'y (mm)'],[2,'z (mm)']]);
 fields($('section'),state.section,[['A','Area (mm²)'],['Zx','Zx (mm³)'],['Zy','Zy (mm³)'],['Avx','Shear area x (mm²)'],['Avy','Shear area y (mm²)'],['Zt','Torsional modulus (mm³)'],['allow','Screening stress limit (MPa)']]);
 field($('weld-allow'),state,'weldAllow','Weld equivalent stress limit (MPa)');
 state.welds.forEach((w,i)=>{const d=el('details');d.open=true;d.append(el('summary','Weld segment '+(i+1)));$('welds').append(d);fields(grid(d),w,[['x1','x1'],['y1','y1'],['x2','x2'],['y2','y2'],['throat','Effective throat (mm)']]);action(d,'Remove segment',()=>state.welds.splice(i,1))});
}
const fmt=v=>typeof v==='number'?Number(v.toPrecision(7)).toLocaleString('en-US'):v??'Unknown';
function table(host,entries){
 const t=el('table');for(const [label,value] of entries){const r=el('tr');r.append(el('th',label),el('td',fmt(value)));t.append(r)}host.append(t);
}
function warning(host,s){if(s){const p=el('p',s);p.className='warning';host.append(p)}}
function circlePlot(host,b,geometry){
 if(!Number.isFinite(b.pressure)||!geometry?.radius||!geometry.bandThickness)return;
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 svg.setAttribute('viewBox','0 0 250 220');svg.setAttribute('role','img');svg.setAttribute('aria-label','Calculated circular membrane cross section, actual radius and thickness proportions');
 const circle=(r,color,width)=>{const n=document.createElementNS(ns,'circle');for(const [k,v] of Object.entries({cx:125,cy:100,r,fill:'none',stroke:color,'stroke-width':width}))n.setAttribute(k,v);svg.append(n)};
 const scale=82/(geometry.radius+geometry.bandThickness);
 circle((geometry.radius-geometry.pipeThickness/2)*scale,'#64748b',geometry.pipeThickness*scale);
 circle((geometry.radius+geometry.bandThickness/2)*scale,'#0d9488',geometry.bandThickness*scale);
 const t=document.createElementNS(ns,'text');t.setAttribute('x','125');t.setAttribute('y','104');t.setAttribute('text-anchor','middle');t.setAttribute('fill','currentColor');t.textContent=fmt(b.pressure)+' MPa';svg.append(t);host.append(svg);
}
function renderResult(){
 result=calculate(state);const host=$('output');host.replaceChildren();warning(host,result.authority);
 result.bands.forEach((b,i)=>{const d=el('section');host.append(d);d.append(el('h3','Band '+(i+1)));table(d,[['Installed hoop force (N)',b.installed?.H],['Retained hoop force (N)',b.service?.H],['Integrated contact normal (N)',b.normal],['Uniform pressure (MPa)',b.pressure],['Band membrane stress (MPa)',b.bandMembrane],['Pipe inner hoop stress (MPa)',b.pipeHoopInner],['Contact state',b.service?.contact]]);
 circlePlot(d,b,state.bands[i].geometry);if(b.bolts)table(d,b.bolts.flatMap((s,j)=>s.map((v,k)=>['Split '+(j+1)+' bolt '+(k+1)+' · N / MPa',fmt(v.force)+' / '+fmt(v.stress)])));
 if(b.targets)table(d,b.targets.flatMap((s,j)=>s.map((v,k)=>['Split '+(j+1)+' bolt '+(k+1)+' target N',v])));
 warning(d,b.warning);for(const w of b.warnings||[])warning(d,w)});
 if(result.contact){host.append(el('h3','Fixed-contact grip'));table(host,[['Pure axial capacity (N)',result.contact.axial],['Pure torque capacity (N·mm)',result.contact.torque],['Combined utilization',result.contact.utilization]]);warning(host,result.contact.warning)}
 if(result.reactions){host.append(el('h3','Transferred section wrench'));table(host,Object.entries(result.reactions))}
 if(result.section){host.append(el('h3','Shoe section screening'));table(host,[['Normal bound (MPa)',result.section.normal],['Shear bound (MPa)',result.section.shear],['Equivalent stress (MPa)',result.section.equivalent],['Utilization',result.section.utilization]]);warning(host,result.section.warning)}
 if(result.weld){host.append(el('h3','Weld group screening'));table(host,[['Effective area (mm²)',result.weld.A],['Maximum equivalent stress (MPa)',result.weld.maximum],['Utilization',result.weld.utilization]]);warning(host,result.weld.warning)}
 result.warnings.forEach(w=>warning(host,w));return result;
}
function download(name,payload){const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));const a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),0)}
function isObject(v){return v&&typeof v==='object'&&!Array.isArray(v)}
function validCase(v){return isObject(v)&&v.schema==='CL-A1.R02'&&isObject(v.source)&&isObject(v.loads)&&isObject(v.section)&&Array.isArray(v.offset)&&v.offset.length===3&&Array.isArray(v.bands)&&v.bands.every(b=>isObject(b)&&isObject(b.geometry)&&isObject(b.installation)&&Object.hasOwn(modeFields,b.installation.mode)&&Array.isArray(b.splits)&&b.splits.length===2&&b.splits.every(s=>Array.isArray(s)&&s.every(isObject)))&&Array.isArray(v.welds)&&v.welds.every(isObject)}
$('add-band').onclick=()=>{state.bands.push(blankBand());stale();render()};
$('add-weld').onclick=()=>{state.welds.push({});stale();render()};
$('calculate').onclick=renderResult;
$('save').onclick=()=>download('CL-A1-R02-case.json',state);
$('export').onclick=()=>download('CL-A1-R02-results.json',{inputs:state,result:result??renderResult()});
$('open').onchange=async e=>{try{const v=JSON.parse(await e.target.files[0].text()),candidate=v.inputs??v;if(!validCase(candidate))throw Error('Not a valid CL-A1 R02 input case.');state=candidate;stale();render()}catch(err){warning($('output'),err.message)}finally{e.target.value=''}};
render();
