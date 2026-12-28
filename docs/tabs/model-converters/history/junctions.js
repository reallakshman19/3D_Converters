// Source corners and header-centre nodes are authoritative for CII. UXML
// tangent points and header-surface taps are display geometry, not new spans.
export function junctions(index,graph){
  const at=new Map(),sections=[],shortBends=[],bypasses=[],outlets=new Map();
  const components=new Map(graph.components.map(c=>[c.id,c]));
  const ports=new Map(graph.ports.map(p=>[p.id,p]));
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  const points=new Map(graph.anchors.map(a=>[a.id,a.point]));
  for(const e of index.elements)for(const node of [e.from,e.to]){
    if(!at.has(node))at.set(node,[]);
    at.get(node).push(e);
  }
  for(const [node,legs] of at){
    if(legs.length!==2||legs.some(e=>e.type!=='PIPE'))continue;
    const data=legs.map(e=>components.get(e.id).derived.engineeringGeometry);
    if(data[0].odMm!==data[1].odMm||data[0].wallThicknessMm!==data[1].wallThicknessMm)
      sections.push({node,records:legs.map(e=>e.record),data});
  }
  for(const c of graph.components){
    if(c.type==='OLET'){
      const branch=c.portIds.map(id=>ports.get(id)).find(p=>p.role==='OLET_BRANCH_OUT');
      if(branch)outlets.set(c.rawAttributes['CII-NODE'],ports.get(branch.connectsTo)?.componentId);
    }
    if(c.type!=='ELBOW')continue;
    const node=c.rawAttributes['CII-TO-NODE'],cp=points.get(c.id+':CP');
    for(const e of at.get(node)||[]){
      const ep=points.get(c.id+(e.to===node?':EP1':':EP2'));
      const a=points.get(e.id+':EP1'),b=points.get(e.id+':EP2');
      if(!a||!b||!cp||!ep)continue;
      const shortfall=distance(cp,ep)-distance(a,b);
      if(shortfall>1e-6)shortBends.push({node,record:e.record,shortfallMm:shortfall});
    }
  }
  for(const [from,id] of outlets){
    let node=from,e=at.get(node)?.find(r=>r.id===id);
    const records=[];
    while(e&&records.length<index.elements.length){
      records.push(e.record);
      node=e.from===node?e.to:e.from;
      if(outlets.has(node)){
        if(from<node&&outlets.get(node)===e.id)bypasses.push({from,to:node,records});
        break;
      }
      const next=at.get(node).filter(r=>r!==e);
      e=next.length===1?next[0]:null;
    }
  }
  return {sections,shortBends,bypasses};
}
