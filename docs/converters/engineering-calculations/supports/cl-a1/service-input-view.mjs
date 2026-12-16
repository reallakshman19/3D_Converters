import {bindEngineeringInput} from './input-readiness.mjs';
import {refreshLoadTrial,markLoadManual} from './design-trials.mjs';
const keys=['Fx','Fy','Fz','Mx','My','Mz'],names=['Fx axial','Fy lateral','Fz vertical','Mx torsion','My','Mz'];
const finite=v=>typeof v==='number'&&Number.isFinite(v);
export function fillUnusedLoads(loads){for(const k of keys)if(loads[k]==null)loads[k]=0;return loads;}
const factor=(units,key)=>units==='kN'?(key?.startsWith('M')?1e6:1000):1;
export function displayLoad(value,units,key){return finite(value)?value/factor(units,key):null;}
export function canonicalLoad(value,units,key){if(value===''||value==null)return null;const n=Number(value)*factor(units,key);return finite(n)?n:null;}
export function renderServiceInputs(host,offsetHost,state,ui){
 const {el,action,stale,field,render,library}=ui,units=state.loadInputUnits==='kN'?'kN':'N';
 if(state.serviceLoadTrial?.mode)refreshLoadTrial(state,library,state.serviceLoadTrial.mode);
 const controls=el('div');controls.className='bar';controls.style.gridColumn='1/-1';host.append(controls);
 const unit=el('select');unit.setAttribute('aria-label','Service load input units');for(const [v,t] of [['N','N / N·mm'],['kN','kN / kN·m']]){const o=el('option',t);o.value=v;unit.append(o)}unit.value=units;const label=el('label','Load units');label.append(unit);controls.append(label);unit.onchange=()=>{state.loadInputUnits=unit.value;render()};
 const trial=el('select');trial.setAttribute('aria-label','Service load input basis');for(const [v,t] of [['manual','Manual actual loads'],['workbook','Workbook actual-load trial — follow NPS'],['drawing200','Drawing vertical-only trial — 200°C'],['drawing400','Drawing vertical-only trial — 400°C'],['zero','Zero-load / origin trial']]){const o=el('option',t);o.value=v;trial.append(o)}trial.value=state.serviceLoadTrial?.mode??'manual';const tl=el('label','Service load input basis');tl.append(trial);controls.append(tl);trial.onchange=()=>{refreshLoadTrial(state,library,trial.value);stale();render()};
 if(state.serviceLoadTrial)action(controls,'Reset loads and offset to selected trial',()=>refreshLoadTrial(state,library,state.serviceLoadTrial.mode,true));
 action(controls,'Set blank load components to zero',()=>{for(const k of keys)if(state.loads[k]==null)markLoadManual(state,k);fillUnusedLoads(state.loads)});
 if(state.serviceLoadTrial){const p=el('p',state.serviceLoadTrial.note+(Object.keys(state.serviceLoadTrial.manual).length?' Manual overrides retained.':''));p.className='warning';p.style.gridColumn='1/-1';host.append(p);}
 const hint=el('p','Enter only active load components, then set blanks to zero if the remaining components are absent. Zero is not an assumed design load.');hint.style.gridColumn='1/-1';host.append(hint);
 for(const [i,k] of keys.entries()){const name=names[i]+' ('+(i<3?units:units==='kN'?'kN·m':'N·mm')+')',l=el('label',name),input=el('input');input.type='number';input.step='any';input.setAttribute('aria-label',name);input.value=displayLoad(state.loads[k],units,k)??'';bindEngineeringInput(input,state.loads,k);input.oninput=()=>{state.loads[k]=canonicalLoad(input.value,units,k);markLoadManual(state,k);stale()};l.append(input);if(state.serviceLoadTrial){const o=el('small',state.serviceLoadTrial.manual[k]?'Manual override':'Linked trial');o.className='input-origin';l.append(o);input.addEventListener('input',()=>o.textContent='Manual override')}host.append(l);}
 const bar=el('div');bar.className='bar';bar.style.gridColumn='1/-1';offsetHost.append(bar);action(bar,'Use load reference origin (0, 0, 0)',()=>{for(let i=0;i<3;i++)markLoadManual(state,'offset.'+i);state.offset=[0,0,0]});
 for(const [i,k] of ['x','y','z'].entries()){const input=field(offsetHost,state.offset,i,k+' (mm)');input.addEventListener('input',()=>markLoadManual(state,'offset.'+i));}
}
