import {routeGraph,auditRepairTopology,xyz,subtract,dot,gap,length,unit} from './repair-topology.js';

export function repairTolerance(value){
  const n=value==null||String(value).trim()===''?NaN:Number(value);
  if(!Number.isFinite(n)||n<0||n>500)throw Error('Enter a connection tolerance from 0 to 500 mm.');
  return n;
}
function endpoint(node,g,hosted){
  const e=node.edges[0],s=e.segment,c=g.components.get(s.componentId);
  const a=node.anchors.find(a=>a.id===s.startAnchorId||a.id===s.endAnchorId);
  const p=c?.portIds.map(id=>g.ports.get(id)).find(p=>p?.anchorId===a?.id);
  const other=g.nodes.get(e.a===node.key?e.b:e.a);
  const section=c?.rawAttributes?.['PSI116-REVIEW-SOURCE-SECTION']??c?.derived?.engineeringGeometry;
  const protectedEnd=!a||!p||p.connectsTo!=='ENDPOINT'||node.anchors.length!==1||c?.type!=='PIPE'||s.type!=='PIPE_AXIS'||
    c.segmentIds.length!==1||c.rawAttributes?.['PSI116-ELBOW-OVERLAY']||hosted.has(s.id)||c.rawAttributes?.['UNRESOLVED-SOURCE-PORT']||c.rawAttributes?.['UXML-USER-REPAIR'];
  return {node,s,c,a,p,other,section,protectedEnd};
}
function matchSections(a,b){
  const x=a.section,y=b.section;
  const mat = c => c.rawAttributes?.['CII-MATERIAL-NUMBER'] ?? c.rawAttributes?.['PSI116-MATERIAL-NUMBER'];
  if (a.a.meta?.ciiStationId && (!(x?.wallThicknessMm>0) || mat(a.c)==null)) return false;
  return x?.odMm>0&&y?.odMm>0&&Math.abs(x.odMm-y.odMm)<=1e-6&&
    x.wallThicknessMm===y.wallThicknessMm&&mat(a.c)===mat(b.c);
}
function blockedBySource(doc,a,b){
  const keys=new Set([a.a.sourceRecordKey,b.a.sourceRecordKey]);
  return doc.diagnostics.some(d=>(d.severity==='error'||d.sourceSeverity==='error')&&/CARRIER_ROUTE_GAP|INCOMPLETE_COMPONENT_PORTS|UNRESOLVED_BRANCH_PORT|CARRIER_BEND_PORTS_UNRESOLVED|CARRIER_SUPPORT/.test(d.code)&&
    d.sourceRecords?.some(k=>keys.has(k)));
}
const nearGap=(a,b,left,right)=>[0,1,2].every(i=>Math.min(a[i],b[i])<=Math.max(left[i],right[i])+1&&Math.max(a[i],b[i])>=Math.min(left[i],right[i])-1);
function clearGap(doc,g,a,b){
  const p=a.node.point,q=b.node.point;
  // Reject other geometry in the 1 mm expanded gap box rather than inventing a junction.
  for(const e of g.edges){
    if(e.id===a.s.id||e.id===b.s.id)continue;
    if(nearGap(p,q,g.nodes.get(e.a).point,g.nodes.get(e.b).point))return false;
  }
  for(const x of doc.anchors){
    if(x.id===a.a.id||x.id===b.a.id)continue;
    if(nearGap(p,q,xyz(x),xyz(x)))return false;
  }
  return true;
}
function reason(doc,g,a,b){
  if(a.protectedEnd||b.protectedEnd)return 'Fitting, supported span, source witness or non-free port';
  if(!matchSections(a,b))return 'Different or unavailable section/material evidence';
  if(blockedBySource(doc,a,b))return 'Unresolved source route, fitting or support evidence';
  const p=a.node.point,q=b.node.point,d=subtract(q,p);
  const u=unit(subtract(p,a.other.point)),v=unit(subtract(q,b.other.point));
  // Facing, collinear plain pipes only; neither an elbow nor overlapping pipes.
  if(length(d)<=1e-6||dot(u,v)>-1+1e-8||dot(u,unit(d))<1-1e-8||dot(v,unit(d))>-1+1e-8)
    return 'Not facing collinear pipe ends';
  if(gap(p,b.other.point)<=1||!clearGap(doc,g,a,b))return 'Gap intersects other geometry or would create an unsafe span';
  return '';
}
function gridPairs(ends,tol){
  const size=Math.max(tol,1e-6),cells=new Map(),pairs=[];
  for(const a of ends){
    const c=a.node.point.map(v=>Math.floor(v/size));
    for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++)
      for(const b of cells.get([c[0]+x,c[1]+y,c[2]+z].join(','))??[])
        if(a.node.group!==b.node.group&&gap(a.node.point,b.node.point)<=tol)pairs.push([b,a]);
    const key=c.join(',');if(!cells.has(key))cells.set(key,[]);cells.get(key).push(a);
  }
  return pairs;
}
export function proposeRepairs(doc,value){
  const toleranceMm=repairTolerance(value),g=routeGraph(doc),before=auditRepairTopology(doc,g);
  const hosted=new Set(doc.supports.flatMap(s=>(s.hostCandidates??[]).map(h=>h.segmentId)));
  const ends=[...g.nodes.values()].filter(n=>n.edges.length===1).map(n=>endpoint(n,g,hosted));
  const pairs=gridPairs(ends,toleranceMm),counts=new Map();
  for(const p of pairs)for(const e of p)counts.set(e.node.key,(counts.get(e.node.key)??0)+1);
  const candidates=pairs.map(([a,b])=>{
    const ambiguous=counts.get(a.node.key)!==1||counts.get(b.node.key)!==1;
    const why=ambiguous?'Multiple nearby ends — ambiguous':reason(doc,g,a,b);
    return {id:[a.node.key,b.node.key].join('|'),eligible:!why,reason:why||'Facing plain pipe ends',
      keepAnchorId:a.a?.id??a.node.anchors[0]?.id,moveAnchorId:b.a?.id??b.node.anchors[0]?.id,
      keepPortId:a.p?.id,movePortId:b.p?.id,segmentId:b.s.id,keepGroup:a.node.group,moveGroup:b.node.group,
      keepNode:a.a?.nodeNumber||a.node.anchors[0]?.nodeNumber||a.node.key,moveNode:b.a?.nodeNumber||b.node.anchors[0]?.nodeNumber||b.node.key,
      keepPoint:a.node.point,movePoint:b.node.point,distanceMm:gap(a.node.point,b.node.point),
      oldLengthMm:b.s.length??gap(b.node.point,b.other.point),newLengthMm:gap(a.node.point,b.other.point),keepLine:a.c?.lineKey??'',moveLine:b.c?.lineKey??''};
  });
  candidates.sort((a,b)=>Number(b.eligible)-Number(a.eligible)||a.distanceMm-b.distanceMm||a.id.localeCompare(b.id));
  return {toleranceMm,before,candidates};
}
