// Coordinate-station projection for the physical exchange (not raw evidence anchors).
// The converter has already rejected unexplained coincidences inside the consumer weld envelope.
export const xyz = a => [a.point.x, a.point.y, a.point.z];
// Separate coincident CII networks, even when a header and a tap share a source reference.
export const station = a => (a.meta?.ciiStationId ? 'cii:'+a.meta.ciiStationId+'@' : a.meta?.psiStationId?'psi:'+a.meta.psiStationId+'@':'') + xyz(a).map(n => Math.round(n * 1e6)).join(',');
export const subtract = (a,b) => a.map((v,i) => v-b[i]);
export const dot = (a,b) => a.reduce((s,v,i) => s+v*b[i],0);
export const length = a => Math.hypot(...a);
export const gap = (a,b) => length(subtract(a,b));
export const unit = a => a.map(v => v/length(a));
const index = list => new Map(list.map(x => [x.id,x]));

export function routeGraph(doc) {
  const anchors=index(doc.anchors), components=index(doc.components), ports=index(doc.ports);
  const nodes=new Map(), edges=[], missing=[];
  const add=(a,s)=> {
    const key=station(a);
    if(!nodes.has(key))nodes.set(key,{key,point:xyz(a),anchors:[],edges:[]});
    const n=nodes.get(key);
    n.edges.push(s);return n;
  };
  for(const s of doc.segments){
    if(s.type==='SUPPORT_ASSOCIATION')continue;
    const a=anchors.get(s.startAnchorId),b=anchors.get(s.endAnchorId);
    if(!a||!b){missing.push(s.id);continue;}
    // A CII point tee marks the junction of three incident spans, not a fourth span.
    if(s.type==='TEE_MAIN_RUN' && components.get(s.componentId)?.rawAttributes?.SOURCE==='cii-to-uxml'
      && station(a)===station(b))continue;
    const center=s.type==='TEE_MAIN_RUN'&&components.get(s.componentId)?.anchorIds.map(id=>anchors.get(id)).find(x=>x?.role==='CP');
    const legs=center?[[a,center],[center,b]]:[[a,b]];
    for(const [left,right] of legs){
      const e={id:s.id,segment:s,a:station(left),b:station(right)};
      add(left,e);add(right,e);edges.push(e);
    }
  }
  for(const a of doc.anchors)nodes.get(station(a))?.anchors.push(a);
  let groups=0;
  for(const n of nodes.values()){
    if(n.group!=null)continue;
    const queue=[n];n.group=groups++;
    for(let i=0;i<queue.length;i++)for(const e of queue[i].edges){
      const other=nodes.get(e.a===queue[i].key?e.b:e.a);
      if(other.group==null){other.group=n.group;queue.push(other);}
    }
  }
  return {anchors,components,ports,nodes,edges,groups,missing};
}
export function auditRepairTopology(doc,g=routeGraph(doc)){
  const incident=new Set(doc.segments.map(s=>s.componentId));
  const hosts=new Set(doc.segments.map(s=>s.id));
  const supportComponents=new Set(doc.supports.filter(s=>s.hostCandidates?.some(h=>hosts.has(h.segmentId))).map(s=>s.componentId));
  const overlay=c=>(['ELBOW','BEND'].includes(c.type)||c.type==='TEE'&&c.rawAttributes?.SOURCE==='cii-to-uxml')&&c.anchorIds.some(id=>{
    const a=g.anchors.get(id);return a?.role==='CP'&&(g.nodes.get(station(a))?.edges.length??0)>=(c.type==='TEE'?3:1);
  });
  const evidence=c=>c.type==='UNKNOWN'&&c.rawAttributes?.['PSI116-ZERO-LENGTH-TYPE']==='GASKET'&&c.anchorIds.some(id=>{
    const a=g.anchors.get(id);return a&&g.nodes.has(station(a));
  });
  const orphanComponents=doc.components.filter(c=>!incident.has(c.id)&&!supportComponents.has(c.id)&&!overlay(c)&&!evidence(c)).map(c=>c.id);
  return {networkCount:g.groups,routeNodes:g.nodes.size,freeEnds:[...g.nodes.values()].filter(n=>n.edges.length===1).length,
    orphanComponents,missingEndpoints:g.missing,selfLoops:g.edges.filter(e=>e.a===e.b).map(e=>e.id)};
}
