const keys=['Fx','Fy','Fz','Mx','My','Mz'],names=['Fx axial','Fy lateral','Fz vertical','Mx torsion','My','Mz'];
const finite=v=>typeof v==='number'&&Number.isFinite(v);
export function fillUnusedLoads(loads){for(const k of keys)if(loads[k]==null)loads[k]=0;return loads;}
const factor=(units,key)=>units==='kN'?(key?.startsWith('M')?1e6:1000):1;
export function displayLoad(value,units,key){return finite(value)?value/factor(units,key):null;}
export function canonicalLoad(value,units,key){if(value===''||value==null)return null;const n=Number(value)*factor(units,key);return finite(n)?n:null;}
export function renderServiceInputs(host,offsetHost,state,ui){
 const {el,action,stale,field,render}=ui,units=state.loadInputUnits==='kN'?'kN':'N';
 const controls=el('div');controls.className='bar';controls.style.gridColumn='1/-1';host.append(controls);
 const unit=el('select');unit.setAttribute('aria-label','Service load input units');for(const [v,t] of [['N','N / N·mm'],['kN','kN / kN·m']]){const o=el('option',t);o.value=v;unit.append(o)}unit.value=units;const label=el('label','Load units');label.append(unit);controls.append(label);unit.onchange=()=>{state.loadInputUnits=unit.value;render()};
 action(controls,'Set blank load components to zero',()=>fillUnusedLoads(state.loads));
 const hint=el('p','Enter only active load components, then set blanks to zero if the remaining components are absent. Zero is not an assumed design load.');hint.style.gridColumn='1/-1';host.append(hint);
 for(const [i,k] of keys.entries()){const name=names[i]+' ('+(i<3?units:units==='kN'?'kN·m':'N·mm')+')',l=el('label',name),input=el('input');input.type='number';input.step='any';input.setAttribute('aria-label',name);input.value=displayLoad(state.loads[k],units,k)??'';input.oninput=()=>{state.loads[k]=canonicalLoad(input.value,units,k);stale()};l.append(input);host.append(l);}
 const bar=el('div');bar.className='bar';bar.style.gridColumn='1/-1';offsetHost.append(bar);action(bar,'Use load reference origin (0, 0, 0)',()=>{state.offset=[0,0,0]});
 for(const [i,k] of ['x','y','z'].entries())field(offsetHost,state.offset,i,k+' (mm)');
}
