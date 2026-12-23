// PSI116 rows are a component-port stream, never a flat list of numbered nodes.
import { distance, num } from './source.js';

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
  const start=rows[i], type=fittingType(start), roles=rolesFor(type), list=rows.slice(i,i+roles.length);
  const matching=list.length===roles.length&&list.every((r,k)=>r.endpoint===roles[k]&&(r.type===start.type||(k===roles.length-1&&roles.length===2&&r.type==='RIGID'&&r.ref===start.ref)));
  if(!matching||list.some(r=>!r.p)){
    diag('error','INCOMPLETE_COMPONENT_PORTS',label(start)+' requires contiguous roles '+roles.join(',')+'.',[start]);
    return null;
  }
  // Some qualified PSI116 exports assign a distinct reference to each port.
  // A complete contiguous ordered role sequence is an explicit source witness.
  if(new Set(list.map(r=>r.ref)).size>1)diag('warning','PORT_REFERENCE_VARIATION',label(start)+' uses distinct per-port refs; ordered roles retained.',list);
  return {type,rows:list,entry:list[0],exit:list.at(-1),center:list.find(r=>r.endpoint===0),branchPort:list.find(r=>r.endpoint===3)};
}
export function occurrences(branch,diag) {
  const groups=[];
  for(let i=0;i<branch.rows.length;){
    const r=branch.rows[i];
    if(!r.p){diag('error','INVALID_POSITION',label(r)+' lacks three finite coordinates.',[r]);i++;continue;}
    if(BOUNDARY.has(r.type)){
      groups.push({type:r.type||'PIPE',rows:[r],entry:r,exit:r});i++;continue;
    }
    const f=collectFitting(branch.rows,i,diag);
    if(!f){i++;continue;}
    groups.push(f);i+=f.rows.length;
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
  return g.type==='ELBOW'?[g.center,g.center]:[g.entry,g.exit];
}
export function isMarker(g){return ['BRAN','ATTA','PIPE'].includes(g.type);}
