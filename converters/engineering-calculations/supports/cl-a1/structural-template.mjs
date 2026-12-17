import {plateSection} from './empirical-section.mjs';
const finite=v=>typeof v==='number'&&Number.isFinite(v),pos=v=>finite(v)&&v>0;
const copy=v=>structuredClone(v),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function templatePlates(t){
 const {type,x,y,width:w,depth:d,web,flange}=t;
 if(![x,y].every(finite)||![w,d].every(pos))throw Error('Enter cut centre X/Y and overall X/Y dimensions.');
 const p=(role,X,Y,width,depth)=>({templateRole:type+':'+role,x:x+X,y:y+Y,width,depth});
 if(type==='rectangle')return [p('solid',0,0,w,d)];
 if(!pos(web)||web>=d)throw Error('Enter web thickness less than overall Y dimension.');
 if(type==='twin'||type==='box'){
  if(2*web>=d)throw Error('Two webs must fit within overall Y dimension.');
  const rows=[p('web-low',0,-(d-web)/2,w,web),p('web-high',0,(d-web)/2,w,web)];
  if(type==='twin'){if(t.composite!==true)throw Error('Select the explicit fully connected composite-section assumption for separate webs.');return rows;}
  if(!pos(flange)||2*flange>=w)throw Error('Enter end-plate thickness below half overall X dimension.');
  // Full end plates overlap webs deliberately; the union counts intersections once and avoids numerical seams.
  return [...rows,p('end-left',-(w-flange)/2,0,flange,d),p('end-right',(w-flange)/2,0,flange,d)];
 }
 if(type==='i'){
  if(!pos(flange)||2*flange>=w)throw Error('Enter flange thickness below half overall X dimension.');
  return [p('web',0,0,w,web),p('end-left',-(w-flange)/2,0,flange,d),p('end-right',(w-flange)/2,0,flange,d)];
 }
 throw Error('Select actual section topology.');
}
// Grid boundary, cancel shared cell edges, merge only collinear contiguous exposed edges.
export function boundaryWelds(plates,mode,throat){
 if(!pos(throat)||!['all','x'].includes(mode))throw Error('Select actual weld edges and enter effective throat.');
 const {cells}=plateSection(plates),edges=new Map();
 function edge(axis,k,a,b){const key=JSON.stringify([axis,k,a,b]);if(edges.has(key))edges.delete(key);else edges.set(key,{axis,k,a,b});}
 for(const c of cells){edge('x',c.y0,c.x0,c.x1);edge('x',c.y1,c.x0,c.x1);edge('y',c.x0,c.y0,c.y1);edge('y',c.x1,c.y0,c.y1);}
 const list=[...edges.values()].filter(e=>mode==='all'||e.axis==='x').sort((a,b)=>a.axis.localeCompare(b.axis)||a.k-b.k||a.a-b.a),merged=[];
 for(const e of list){const last=merged.at(-1);if(last&&last.axis===e.axis&&last.k===e.k&&last.b===e.a)last.b=e.b;else merged.push({...e});}
 return merged.map(e=>e.axis==='x'?{x1:e.a,y1:e.k,x2:e.b,y2:e.k,throat}:{x1:e.k,y1:e.a,x2:e.k,y2:e.b,throat});
}
export function remapStability(state,old,next){
 for(const s of Array.isArray(state.empiricalStability?.local)?state.empiricalStability.local:[]){if(!s||typeof s!=='object')continue;const role=old?.[s.plate-1]?.templateRole,i=role?next.findIndex(p=>p.templateRole===role):-1;s.plate=i>=0?i+1:null;}
}
export function removePlate(state,i){const a=state.empiricalPlate.plates;a.splice(i,1);for(const s of Array.isArray(state.empiricalStability?.local)?state.empiricalStability.local:[]){if(!s||typeof s!=='object')continue;if(s.plate===i+1)s.plate=null;else if(Number.isInteger(s.plate)&&s.plate>i+1)s.plate--;}}
export function clearPlate(state){remapStability(state,state.empiricalPlate?.plates??[],[]);delete state.empiricalPlate;}
export function previewTemplate(t){const plates=templatePlates(t),properties=plateSection(plates);let welds=null,weldError=null;if(t.weldMode&&t.weldMode!=='manual')try{welds=boundaryWelds(plates,t.weldMode,t.throat)}catch(e){weldError=e.message;}return {plates,properties,welds,weldError};}
export function refreshTemplate(state,{apply=false,applyWeld=false}={}){
 const t=state.shoeTemplate;if(!t||(!t.type&&!t.linked&&!t.weldLinked))return [];const warnings=[];
 if(t.linked&&!same(state.empiricalPlate?.plates,t.expectedPlates)){t.linked=false;warnings.push('Manual plate edits retained; template link detached.');}
 if(t.weldLinked&&(!same(state.welds,t.expectedWelds)||!same(state.weldPlaneZ,t.expectedWeldZ))){t.weldLinked=false;warnings.push('Manual weld edits retained; weld link detached.');}
 if(apply)t.linked=true;if(applyWeld)t.weldLinked=true;
 let q;try{q=previewTemplate(t);}catch(e){if(t.linked){remapStability(state,state.empiricalPlate?.plates??[],[]);state.empiricalPlate??={};state.empiricalPlate.plates=[];t.expectedPlates=[];}if(t.weldLinked){state.welds=[];state.weldPlaneZ=null;t.expectedWelds=[];t.expectedWeldZ=null;}return [...warnings,e.message];}
 if(t.linked){const old=state.empiricalPlate?.plates??[];remapStability(state,old,q.plates);state.empiricalPlate??={};state.empiricalPlate.plates=copy(q.plates);t.expectedPlates=copy(q.plates);}
 if(!t.weldLinked&&t.expectedWelds&&state.welds?.length)warnings.push('Existing welds are independent of the template; verify their geometry against the current section.');
 if(t.weldLinked){if(!t.linked){t.weldLinked=false;warnings.push('Section is not linked; existing weld geometry retained.');}else if(q.welds&&finite(t.weldZ)){state.welds=copy(q.welds);state.weldPlaneZ=t.weldZ;t.expectedWelds=copy(q.welds);t.expectedWeldZ=t.weldZ;}else{state.welds=[];state.weldPlaneZ=null;t.expectedWelds=[];t.expectedWeldZ=null;warnings.push(q.weldError??'Enter actual weld plane Z.');}}
 return warnings;
}
