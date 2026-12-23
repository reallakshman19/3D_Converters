// Source-backed support-location audit. A location is not a restraint.
// Only valid source restraint rows can become active supports; otherwise
// user-selected locations remain non-restraint exchange hints.
import {readSource,section,value,same} from './source.js';
import {carrierPair} from './carriers.js';
import {sourceRestraintRows} from './supports.js';
import {repairTolerance} from './repair-candidates.js';
import {xyz,subtract,dot,length,gap,unit} from './repair-topology.js';
export const LOCATION_HINT='SUPPORT_LOCATION_REVIEW';
const EXACT=1e-6, WELD=1;
const finite=p=>p?.length===3&&p.every(Number.isFinite);

export function supportSource(doc){
  const source=doc.sources.find(s=>s.id==='PSI116'&&typeof s.sourceText==='string');
  return source?readSource(source.sourceText,doc.header.reviewLengthUnit):null;
}
function indexes(doc){
  const anchors=new Map(doc.anchors.map(a=>[a.id,a])),components=new Map(doc.components.map(c=>[c.id,c]));
  const segments=doc.segments.flatMap(s=>{
    const a=anchors.get(s.startAnchorId),b=anchors.get(s.endAnchorId),c=components.get(s.componentId);
    if(!a||!b||!c||!finite(xyz(a))||!finite(xyz(b)))return [];
    const u=xyz(a),v=xyz(b),l=gap(u,v);
    return l>WELD?[{s,c,a:u,b:v,l,d:unit(subtract(v,u)),plain:s.type==='PIPE_AXIS'&&c.type==='PIPE'&&!c.rawAttributes?.['PSI116-ELBOW-OVERLAY']}]:[];
  });
  const existing=new Map();
  for(const s of doc.supports){
    const a=anchors.get(s.supportAnchorId),key=a?.sourceRecordKey;
    if(key){if(!existing.has(key))existing.set(key,[]);existing.get(key).push({s,a});}
  }
  return {anchors,components,segments,segmentMap:new Map(segments.map(e=>[e.s.id,e])),existing};
}
function project(p,e,tol){
  if(p.some((v,i)=>v<Math.min(e.a[i],e.b[i])-tol||v>Math.max(e.a[i],e.b[i])+tol))return null;
  const raw=dot(subtract(p,e.a),e.d);
  if(raw< -WELD||raw>e.l+WELD)return null; // no location on a missing extension
  const clamped=Math.max(0,Math.min(e.l,raw));
  // Both importers weld near ends; make the intended endpoint explicit.
  const s=clamped<=WELD?0:e.l-clamped<=WELD?e.l:clamped;
  const q=s===0?e.a:s===e.l?e.b:e.a.map((v,i)=>v+e.d[i]*s),distanceMm=gap(p,q);
  if(distanceMm>tol+EXACT)return null;
  return {e,q,stationMm:s,distanceMm};
}
function existingLocated(item,g,branch,row){
  const {s,a}=item,h=s.hostCandidates??[];
  if(h.length!==1||!['EXACT_SOURCE','EXPLICIT_ENGINEERING'].includes(h[0].confidence)||!finite(xyz(a)))return false;
  if(!finite(row.p)||gap(row.p,xyz(a))>EXACT&&!(a.repairOriginalPoint&&gap(row.p,[a.repairOriginalPoint.x,a.repairOriginalPoint.y,a.repairOriginalPoint.z])<=EXACT&&g.components.get(s.componentId)?.rawAttributes?.['UXML-USER-SUPPORT-REPAIR']))return false;
  const x=h[0],e=g.segmentMap.get(x.segmentId);
  return !!(e?.plain&&e.c.pipelineRef==='B'+branch.index&&e.c.id===x.componentId&&
    Number.isFinite(x.stationMm)&&x.stationMm>=0&&x.stationMm<=e.l+EXACT&&
    gap(xyz(a),e.a.map((v,i)=>v+e.d[i]*x.stationMm))<=EXACT&&x.distanceMm===0);
}
function sectionMatches(row,units,e){
  const actual=section(row,units),host=e.c.rawAttributes?.['PSI116-REVIEW-SOURCE-SECTION']??e.c.derived?.engineeringGeometry;
  return (!actual.odMm||Math.abs(actual.odMm-host?.odMm)<=EXACT)&&
    (!actual.wallThicknessMm||Math.abs(actual.wallThicknessMm-host?.wallThicknessMm)<=EXACT);
}
function uniqueHost(g,row,branch,units,tol){
  const all=g.segments.map(e=>project(row.p,e,tol)).filter(Boolean);
  const exact=all.filter(x=>x.distanceMm<=EXACT),pool=exact.length?exact:all;
  const candidates=pool.filter(x=>x.e.plain&&x.e.c.pipelineRef==='B'+branch.index&&sectionMatches(row,units,x.e));
  if(!candidates.length)return {reason:'No compatible straight pipe on the same source branch within tolerance'};
  const h=candidates[0];
  // Several split spans at a single existing collinear junction are one
  // physical station, not competing parallel pipes.
  if(pool.some(x=>!x.e.plain||x.e.c.pipelineRef!==h.e.c.pipelineRef||
    !sectionMatches(row,units,x.e)||gap(x.q,h.q)>EXACT||Math.abs(dot(x.e.d,h.e.d))<1-1e-8))
    return {reason:'Ambiguous host, fitting or multiple pipe locations'};
  // The target must not coincide with an unrelated route inside the weld envelope.
  const nearby=g.segments.filter(e=>e.s.id!==h.e.s.id).map(e=>{
    const s=Math.max(0,Math.min(e.l,dot(subtract(h.q,e.a),e.d)));
    const q=e.a.map((v,i)=>v+e.d[i]*s);
    return gap(q,h.q)<=WELD?{e,q}:null;
  }).filter(Boolean);
  if(nearby.some(x=>!x.e.plain||x.e.c.pipelineRef!==h.e.c.pipelineRef||
    gap(x.q,h.q)>EXACT||Math.abs(dot(x.e.d,h.e.d))<1-1e-8))
    return {reason:'Target is near a fitting, crossing or unrelated host'};
  return {host:h};
}
function nearBendWitness(doc,g,p){
  for(const c of doc.components){
    if(!['ELBOW','BEND'].includes(c.type))continue;
    const aa=c.anchorIds.map(id=>g.anchors.get(id)),cp=aa.find(a=>a?.role==='CP');
    if(!cp)continue;
    const a=xyz(cp);
    for(const end of aa.filter(a=>['EP1','EP2'].includes(a?.role))){
      const b=xyz(end),l=gap(a,b);if(l<=0)continue;
      const d=unit(subtract(b,a)),s=Math.max(0,Math.min(l,dot(subtract(p,a),d)));
      if(gap(p,a.map((v,i)=>v+d[i]*s))<=WELD)return true;
    }
  }
  return false;
}
// A newly reconstructed fitting may touch a previously eligible support
// station. Preserve exact original carrier endpoint evidence, never promote
// such a fitting-adjacent station into an active restraint.
function condensedEndpointEvidence(doc,g,source,branch,row){
  if(doc.header.reviewKind!=='PARTIAL_CARRIER'||!doc.diagnostics.some(d=>d.code==='CONDENSED_GEOMETRY_REVIEW'))return null;
  const actual=section(row,source.units),pairs=branch.rows.flatMap((a,i)=>{
    if(!carrierPair(branch.rows,i))return [];
    const b=branch.rows[i+1],s=section(a,source.units);
    return (same(a.p,row.p)||same(b.p,row.p))&&actual.odMm===s.odMm&&actual.wallThicknessMm===s.wallThicknessMm?[[a,b]]:[];
  });
  if(pairs.length!==1)return null;
  const [a,b]=pairs[0],candidates=g.segments.filter(e=>e.c.pipelineRef==='B'+branch.index&&
    (e.c.rawAttributes?.['PSI116-EXPLICIT-CARRIER']===a.ref||
     e.c.rawAttributes?.['PSI116-CONDENSED-MASS-OWNER']&&[a.key,b.key].every(k=>e.c.rawAttributes['PSI116-RECORD-KEYS'].includes(k)))&&
    (same(e.a,row.p)||same(e.b,row.p)));
  if(candidates.length!==1)return null;
  const e=candidates[0];
  return {e,q:row.p,stationMm:same(e.a,row.p)?0:e.l,distanceMm:0};
}
function sourceCandidate(doc,g,source,branch,row,tol){
  const base={id:'SUPPORT:'+row.key,sourceRecordKey:row.key,nodeNumber:row.nodeNumber,sourceLine:branch.name,
    originalPoint:row.p,sourceTypes:row.restraints.map(r=>value(r,'Type')),eligible:false,status:'blocked'};
  const existing=g.existing.get(row.key)??[];
  if(existing.length>1)return {...base,reason:'Duplicate support records for the same source row'};
  if(existing.length===1&&existingLocated(existing[0],g,branch,row))
    return {...base,status:'located',reason:'Existing source support has a matching host and station',supportId:existing[0].s.id,
      segmentId:existing[0].s.hostCandidates[0].segmentId,targetPoint:xyz(existing[0].a),stationMm:existing[0].s.hostCandidates[0].stationMm,distanceMm:gap(row.p??xyz(existing[0].a),xyz(existing[0].a))};
  if(doc.topologyHints.some(h=>h.type===LOCATION_HINT&&h.sourceRecordKey===row.key))
    return {...base,status:'location-only',reason:'Location-only evidence already retained; no active restraint'};
  if(!finite(row.p))return {...base,reason:'Missing or invalid source coordinates'};
  if(row.type!=='ATTA')return {...base,reason:'Support is not a standalone source attachment; manual review required'};
  const found=uniqueHost(g,row,branch,source.units,tol);
  const evidence=!found.host&&!existing.length?condensedEndpointEvidence(doc,g,source,branch,row):null;
  if(!found.host&&!evidence)return {...base,reason:found.reason};
  const h=found.host||evidence,host={componentId:h.e.c.id,segmentId:h.e.s.id,stationMm:h.stationMm,distanceMm:0,confidence:'EXPLICIT_ENGINEERING'};
  const result={...base,host,segmentId:host.segmentId,targetPoint:h.q,stationMm:h.stationMm,distanceMm:h.distanceMm,supportId:existing[0]?.s.id};
  if(evidence)return {...result,eligible:true,status:'location-only',reason:'Exact original carrier endpoint at reconstructed fitting — location evidence only'};
  let restraints;
  try{restraints=sourceRestraintRows(source.units,row);}
  catch(e){
    if(existing.length)return {...result,reason:'Existing support restraint cannot be revalidated: '+e.message};
    return {...result,eligible:true,status:'location-only',reason:'Location evidence only — '+e.message};
  }
  if(nearBendWitness(doc,g,h.q))
    return {...result,eligible:!existing.length,status:existing.length?'blocked':'location-only',reason:'Location evidence only — source elbow tangent or corner is protected'};
  if(restraints.some(r=>r.frame==='PIPE')&&h.e.d.filter(v=>Math.abs(v)>1e-5).length!==1)
    return {...result,eligible:!existing.length,status:existing.length?'blocked':'location-only',reason:'Location evidence only — pipe-relative restraint needs a Cartesian host'};
  if(doc.supports.some(s=>s.id!==result.supportId&&g.anchors.has(s.supportAnchorId)&&gap(xyz(g.anchors.get(s.supportAnchorId)),h.q)<=WELD))
    return {...result,reason:'Another active support occupies this station'};
  // Preserve the complete source restraint record; no assumptions about missing fields.
  return {...result,eligible:true,status:'restraint',reason:'Unique straight-pipe host; source restraint inputs complete',restraints};
}
export function proposeSupportLocations(doc,value){
  const toleranceMm=repairTolerance(value),source=supportSource(doc),g=indexes(doc);
  const candidates=source&&!source.units.assumed?source.branches.flatMap(b=>b.rows.filter(r=>r.restraints.length).map(r=>sourceCandidate(doc,g,source,b,r,toleranceMm))):[];
  const keys=new Set(candidates.map(c=>c.sourceRecordKey));
  const unmatched=doc.supports.filter(s=>!keys.has(g.anchors.get(s.supportAnchorId)?.sourceRecordKey)).map(s=>({
    id:'UNMATCHED:'+s.id,supportId:s.id,eligible:false,status:'blocked',reason:'No matching immutable source support record'}));
  candidates.push(...unmatched);
  // Stable order; status is independent of the selected checkbox.
  candidates.sort((a,b)=>Number(b.eligible)-Number(a.eligible)||String(a.id).localeCompare(String(b.id)));
  const summary={sourceRecords:candidates.length-unmatched.length,located:candidates.filter(c=>c.status==='located').length,
    eligibleRestraints:candidates.filter(c=>c.eligible&&c.status==='restraint').length,
    eligibleLocationOnly:candidates.filter(c=>c.eligible&&c.status==='location-only').length,
    retainedLocationOnly:candidates.filter(c=>!c.eligible&&c.status==='location-only').length,
    blocked:candidates.filter(c=>c.status==='blocked').length,activeSupports:doc.supports.length};
  return {toleranceMm,summary,candidates};
}
