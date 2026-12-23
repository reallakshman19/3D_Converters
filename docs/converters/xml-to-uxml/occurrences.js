// PSI116 rows are a component-port stream, never a flat list of numbered nodes.
import { distance, num, same } from './source.js';
import { carrierPair, hasCarriers } from './carriers.js';

const INLINE = {FLAN:'FLANGE',VALV:'VALVE',GASK:'GASKET',REDU:'REDUCER',INST:'INSTRUMENT',RIGID:'RIGID',COUP:'COUPLING',PCOM:'RIGID'};
const BOUNDARY = new Set(['BRAN','ATTA','PIPE','']);
function fittingType(row) {
  if(row.type==='ELBO')return 'ELBOW';
  if(row.type==='TEE'||row.type==='OLET')return row.type;
  return INLINE[row.type] || null;
}
const rolesFor = t => t==='ELBOW'?[1,0,2]:t==='TEE'||t==='OLET'?[1,3,0,2]:[1,2];
const label = r => r.key+' '+(r.type||'PIPE');
function collectFitting(rows,i,diag) {
  const start=rows[i];
  // Some PSI writers put RIGID on the first role of a tee/olet. Only
  // promote when the following three explicit roles share its source ref.
  const next=rows[i+1];
  const mixed=start.type==='RIGID'&&start.endpoint===1&&start.ref&&next?.ref===start.ref&&['TEE','OLET'].includes(next.type);
  const type=mixed?next.type:fittingType(start), roles=rolesFor(type);
  if(!type)diag('error','UNKNOWN_INLINE_KIND',label(start)+' retained as unidentified geometry.',[start]);
  let list=rows.slice(i,i+roles.length);
  // Zero-size olet header CP is explicitly witnessed by coincident 1/2
  // roles plus a finite branch port; no inferred centre coordinate.
  if(type==='OLET'&&list[1]?.endpoint===3&&list[2]?.endpoint===2&&list.slice(0,3).every(r=>r.ref===start.ref&&r.p)&&same(start.p,list[2].p)){
    list=list.slice(0,3);
    if(list.every((r,k)=>r.endpoint===[1,3,2][k]&&(r.type==='OLET'||k===0&&mixed))&&!same(start.p,list[1].p)){
      diag('warning','OLET_COINCIDENT_HEADER_CENTRE','Olet centre is witnessed by its coincident header ports.',list);
      return {type,rows:list,entry:start,exit:list[2],center:start,branchPort:list[1]};
    }
  }
  const matching=list.length===roles.length&&list.every((r,k)=>r.endpoint===roles[k]&&(r.type===(mixed?type:start.type)||(mixed&&k===0&&r.ref===start.ref)||(k===roles.length-1&&roles.length===2&&r.type==='RIGID'&&r.ref===start.ref)));
  if(!matching||list.some(r=>!r.p)||mixed&&list.some(r=>r.ref!==start.ref)){
    diag('error','INCOMPLETE_COMPONENT_PORTS',label(start)+' requires contiguous roles '+roles.join(',')+'.',[start]);
    return null;
  }
  // Some qualified PSI116 exports assign a distinct reference to each port.
  // A complete contiguous ordered role sequence is an explicit source witness.
  if(new Set(list.map(r=>r.ref)).size>1)diag('warning','PORT_REFERENCE_VARIATION',label(start)+' uses distinct per-port refs; ordered roles retained.',list);
  return {type,rows:list,entry:list[0],exit:list.at(-1),center:list.find(r=>r.endpoint===0),branchPort:list.find(r=>r.endpoint===3)};
}
export function occurrences(branch,diag) {
  const groups=[], carrierLayout=hasCarriers(branch);
  for(let i=0;i<branch.rows.length;){
    const r=branch.rows[i];
    if(!r.p){diag('error','INVALID_POSITION',label(r)+' lacks three finite coordinates.',[r]);i++;continue;}
    if(carrierLayout&&r.type==='PIPE'){
      if(!carrierPair(branch.rows,i)){diag('error','CARRIER_PORTS_INCOMPLETE','Explicit carrier requires a finite same-reference PIPE 1/2 pair.',[r]);i++;continue;}
      const exit=branch.rows[i+1];groups.push({type:'CARRIER',rows:[r,exit],entry:r,exit});i+=2;continue;
    }
    // RIGID at a branch boundary carrying the explicit BRAN connection is
    // a route marker, not an unmatched rigid fitting.
    if(r.type==='RIGID'&&r.connection==='BRAN'&&((i===0&&r.endpoint===1)||(i===branch.rows.length-1&&r.endpoint===2))){
      groups.push({type:'BRAN',rows:[r],entry:r,exit:r});i++;continue;
    }
    if(carrierLayout&&r.type==='ELBO'&&r.endpoint===0){
      groups.push({type:'CARRIER_ELBOW',rows:[r],entry:r,exit:r});i++;continue;
    }
    if(BOUNDARY.has(r.type)){
      groups.push({type:r.type||'PIPE',rows:[r],entry:r,exit:r});i++;continue;
    }
    const f=collectFitting(branch.rows,i,diag);
    if(!f){i++;continue;}
    if(f.type==='GASKET'&&same(f.entry.p,f.exit.p)&&f.entry.ref&&f.entry.ref===f.exit.ref&&f.rows.every(r=>r.nodeNumber<=0&&!r.name&&!r.restraints.length&&num(r.node,'Weight')===0)){
      diag('warning','ZERO_LENGTH_GASKET_EVIDENCE','Coincident zero-mass gasket is retained as source evidence, not a zero-length physical span.',f.rows);
      groups.push({...f,type:'GASKET_EVIDENCE'});
    }else groups.push(f);i+=f.rows.length;
  }
  return groups;
}
export function bendGeometry(g,units,diag) {
  const a=g.entry.p,c=g.center.p,b=g.exit.p,la=distance(a,c),lb=distance(b,c);
  if(Math.min(la,lb)<=1e-6){diag('error','BEND_TANGENT_MISSING','Elbow tangent coincides with its corner.',g.rows);return null;}
  const dot=a.reduce((s,v,i)=>s+(v-c[i])*(b[i]-c[i]),0)/(la*lb);
  const angle=Math.acos(Math.max(-1,Math.min(1,-dot)))*180/Math.PI;
  const radii=g.rows.map(r=>num(r.node,'BendRadius')).filter(v=>v>0).map(v=>v*units.distance);
  const radius=radii[0];
  if(!radius||angle<0.01||angle>=179.99||radii.some(v=>Math.abs(v-radius)>1e-6)){
    diag('error','BEND_RADIUS_OR_ANGLE_INVALID','Source elbow radius or included angle is missing or inconsistent.',g.rows);return null;
  }
  const tangent=radius*Math.tan(angle*Math.PI/360);
  if(Math.max(Math.abs(la-tangent),Math.abs(lb-tangent))>1){
    diag('error','BEND_TANGENT_RADIUS_CONFLICT','Source tangents disagree with radius by more than 1 mm.',g.rows);return null;
  }
  return {radius,angle};
}
export function routeEnds(g) {
  // Existing UXML/CII adapter convention: elbows overlay the route corner,
  // not a chord or a second set of pipe elements through the tangent records.
  return g.type==='ELBOW'&&!g.carrierBend?[g.center,g.center]:[g.entry,g.exit];
}
export function isMarker(g){return ['BRAN','ATTA','PIPE'].includes(g.type);}
