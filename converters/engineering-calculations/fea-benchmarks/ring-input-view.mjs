import {meshFor,ringFieldSource,ringIssues} from './ring-case.mjs';
const labels={od:'Outside diameter',wall:'Actual wall thickness',E:'Young’s modulus',nu:'Poisson ratio',pi:'Internal pressure',po:'External pressure',width:'Loaded axial width',load:'Diametral force',patch:'Half-footprint angle',nt:'Angular elements',nr:'Radial elements'};
const units={od:'mm',wall:'mm',E:'MPa',nu:'ratio',pi:'MPa',po:'MPa',width:'mm',load:'N',patch:'degrees',nt:'count',nr:'count'};
export function el(parent,tag,value){
  const n=parent.ownerDocument.createElement(tag);if(value!==undefined)n.textContent=value;parent.append(n);return n;
}
export function action(host,label,fn){
  const button=el(host,'button',label);button.type='button';button.onclick=fn;return button;
}
export function choice(host,name,options,value,edit){
  const label=el(host,'label',name+' ');const i=el(label,'select');i.setAttribute('aria-label',name);
  for(const [v,t] of options)el(i,'option',t).value=v;
  i.value=value;i.onchange=()=>edit(i.value);return i;
}
function numeric(host,key,c,edit,markers){
  const row=el(host,'div');row.className='ring-number';
  const label=el(row,'label',labels[key]+' ('+units[key]+')');const i=el(label,'input');
  i.setAttribute('aria-label',labels[key]+' ('+units[key]+')');i.type='number';i.step='any';
  i.value=c.input[key]??'';
  const meta=el(row,'small');markers[key]={i,meta};
  i.oninput=()=>edit(key,i.value===''?null:i.valueAsNumber);
  if(['pi','po','load'].includes(key))action(row,'Not applied: '+labels[key],()=>{i.value='0';edit(key,0);});
}
export function inputView(host,c,edit,onName){
  host.replaceChildren();
  const name=el(el(host,'label','Case name (optional) '),'input');name.setAttribute('aria-label','Case name (optional)');
  name.maxLength=100;name.value=c.name;name.oninput=()=>onName(name.value);
  choice(host,'Load model',[['','Choose a model'],['pressure','Uniform internal / external pressure'],['platen','Diametral load · conditional 2D research model']],c.input.loadType,v=>edit('loadType',v,true));
  choice(host,'Plane model',[['','Choose a plane model'],['stress','Plane stress'],['strain','Plane strain']],c.input.mode,v=>edit('mode',v,true));
  const grid=el(host,'div');grid.className='fea-benchmarks-inputs';const markers={};
  for(const k of ['od','wall','E','nu','pi',...(c.input.loadType==='pressure'?['po']:c.input.loadType==='platen'?['width','load','patch']:[])])numeric(grid,k,c,edit,markers);
  const meshHint=el(host,'p');
  const mesh=choice(host,'Mesh basis',[['','Choose mesh basis'],['standard','Use displayed preset'],['manual','Enter mesh counts']],c.input.mesh,v=>edit('mesh',v,true));
  if(c.input.mesh==='manual'){const m=el(host,'div');m.className='fea-benchmarks-inputs';for(const k of ['nt','nr'])numeric(m,k,c,edit,markers);}
  const id=el(host,'p');
  return {markers,mesh,meshHint,id};
}
export function refreshInputView(ui,c){
  const missing=ringIssues(c);
  for(const [k,{i,meta}] of Object.entries(ui.markers)){
    i.setAttribute('aria-invalid',missing[k]?'true':'false');
    meta.textContent='Required · '+ringFieldSource(c,k)+(missing[k]?' · '+missing[k]:'');
  }
  ui.mesh.setAttribute('aria-invalid',missing.mesh?'true':'false');
  const [nt,nr]=meshFor(c);
  const preset=c.input.loadType==='pressure'?'96 around the full ring × 12 through wall':c.input.loadType==='platen'?'96 in a quarter ring × 24 through wall':'Select a load model to see its mesh preset.';
  ui.meshHint.textContent=c.input.mesh&&nt!==null&&nr!==null?'Applied mesh: '+nt+' angular × '+nr+' radial.': 'Mesh preset if selected: '+preset;
  const {od,wall}=c.input;
  ui.id.textContent=od>0&&wall>0&&2*wall<od?'Derived inside diameter: '+Number((od-2*wall).toPrecision(8))+' mm.':'Derived inside diameter: not available until OD and actual wall are set.';
}
