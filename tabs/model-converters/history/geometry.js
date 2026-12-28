import {fromUxmlXml} from '../../../vendor/from-uxml-xml.js';
const xyz=p=>[p.x,p.y,p.z];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const dist=(a,b)=>Math.hypot(...sub(a,b));
const map=a=>new Map(a.map(x=>[x.id,x]));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const station=a=>a.meta?.ciiStationId;

// Review exports carry editor nodes separately from the source graph. Use only
// straight, unambiguous shared stations, never substitute tangent or CP nodes.
export function readEditor(text,base){
  if(!text.includes('ISO3D_ROUNDTRIP_ADAPTER'))return {current:fromUxmlXml(text)};
  const review=fromUxmlXml(text.replaceAll('&amp;','\\u0026'));
  const original=review.sources.find(s=>s.id==='original-exchange');
  if(!original?.sourceText||review.adapter.isoDocState?.unit!=='mm')throw Error('Missing original exchange or unsupported units');
  const current=fromUxmlXml(original.sourceText);
  const groups=new Map(),components=map(base.components),ignored=[],seen=new Set();
  for(const a of current.anchors){
    const key=station(a);
    if(!key)continue;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(a);
  }
  for(const a of review.anchors){
    const key=station(a),members=groups.get(key);
    if(!members||!Array.isArray(a.point)||a.point.length!==3||!a.point.every(Number.isFinite))continue;
    if(members.some(b=>dist(xyz(b.point),a.point)<1e-5))continue;
    if(members.length!==2||members.some(b=>components.get(b.componentId)?.type!=='PIPE'||!/^EP[12]$/.test(b.role))){
      ignored.push({station:key,point:a.point});continue;
    }
    if(seen.has(key))throw Error('Repeated review station '+key);
    seen.add(key);
    for(const b of members){
      const s=review.segments.find(s=>s.meta?.sourceComponentId===b.componentId&&[s.startAnchorId,s.endAnchorId].includes(a.id));
      if(!s)throw Error('Unverified station ownership '+key);
      const [x,y,z]=a.point;
      b.point={x,y,z};
    }
  }
  return {current,projection:{message:'Iso Draw review. Only matched straight station moves are applied. Other sketch edits, supports and tangent positions stay at source values.',ignored,
    diagnostics:review.diagnostics}};
}

function split(base,current,index,child){
  const parent=child.rawAttributes['ISO-SPLIT-PARENT'];
  const e=index.elements.find(r=>r.id===parent);
  if(!e||e.type!=='PIPE'||Object.keys(e.pointers).length)throw Error('Split needs an unencumbered pipe');
  const original=map(base.components).get(parent),first=map(current.components).get(parent);
  const anchors=map(current.anchors);
  const [a,b]=original.anchorIds.map(k=>anchors.get(k));
  const originals=map(base.anchors);
  if(!same(a.point,originals.get(a.id).point)||!same(b.point,originals.get(b.id).point))throw Error('Split endpoints changed');
  const left=anchors.get(first.anchorIds[1]),right=anchors.get(child.anchorIds[0]);
  if(!left||!right||left.sourceField!=='ISO_SPLIT'||right.sourceField!=='ISO_SPLIT'||
    !same(left.point,right.point)||child.anchorIds[1]!==b.id||first.anchorIds[0]!==a.id||
    station(a)!==String(e.from)||station(b)!==String(e.to))throw Error('Inconsistent split endpoints');
  const length=dist(xyz(a.point),xyz(b.point)),offset=dist(xyz(a.point),xyz(left.point));
  const ratio=offset/length;
  if(!(ratio>0&&ratio<1)||Math.abs(offset+dist(xyz(left.point),xyz(b.point))-length)>1e-5||
    Math.abs(child.rawAttributes['ISO-SPLIT-STATION-MM']-offset)>.001)throw Error('Off-axis split');
  const props={...child.rawAttributes};
  delete props['ISO-SPLIT-PARENT'];delete props['ISO-SPLIT-STATION-MM'];
  if(!same(props,original.rawAttributes)||!same(child.derived.engineeringGeometry,original.derived.engineeringGeometry)
    ||child.type!=='PIPE'||!same(first.rawAttributes,original.rawAttributes)||!same(first.derived.engineeringGeometry,original.derived.engineeringGeometry))
    throw Error('Split section or process changed');
  // Collapse the proven split for independent comparison of the rest of the graph.
  const ids=new Set([parent,child.id]);
  for(const key of ['components','anchors','ports','segments']){
    const owner=x=>key==='components'?x.id:x.componentId;
    const rows=current[key].filter(x=>ids.has(owner(x)));
    if(rows.length!==(key==='components'||key==='segments'?2:4))throw Error('Unexpected split cardinality');
    const old=map(base[key]);
    current[key]=current[key].filter(x=>!ids.has(owner(x))||old.has(x.id))
      .map(x=>ids.has(owner(x))?old.get(x.id):x);
  }
  return {kind:'split',record:e.record,id:e.id,from:e.from,to:e.to,ratio,offset,child:child.id};
}

export function geometryChanges(base,current,index){
  const changes=[],old=map(base.anchors),now=map(current.anchors),affected=new Map();
  const children=current.components.filter(c=>c.rawAttributes?.['ISO-SPLIT-PARENT']);
  if(children.length>1)throw Error('Apply one source split per revision');
  if(children.length)changes.push(split(base,current,index,children[0]));
  const elements=map(index.elements);
  for(const a of current.anchors){
    const before=old.get(a.id);
    if(!before||same(a.point,before.point))continue;
    const e=elements.get(a.componentId),node=Number(station(a));
    if(e?.type!=='PIPE'||!node||![e.from,e.to].includes(node)||station(a)!==station(before))continue;
    const delta=sub(xyz(a.point),xyz(before.point)).map(v=>+v.toFixed(6));
    if(!delta.every(Number.isFinite))throw Error('Nonfinite position');
    const entries=affected.get(node)||[];
    entries.push({id:e.id,record:e.record,delta});
    affected.set(node,entries);
  }
  for(const [node,list] of affected){
    const linked=index.elements.filter(e=>e.from===node||e.to===node);
    if(linked.length!==2||list.length!==2||linked.some(e=>!list.some(x=>x.id===e.id))||
      !same(list[0].delta,list[1].delta)||base.anchors.some(a=>+station(a)===node&&!elements.has(a.componentId)))
      throw Error('Incomplete or constrained station move '+node);
    changes.push({...list[0],kind:'move',node,records:linked.map(e=>e.record)});
  }
  const axes=map(base.segments);
  for(const s of current.segments){
    const original=axes.get(s.id);
    if(!original||s.length===original.length||s.type!=='PIPE_AXIS')continue;
    const a=now.get(s.startAnchorId),b=now.get(s.endAnchorId);
    if(a&&b&&[a,b].some(x=>affected.has(+station(x)))&&Math.abs(dist(xyz(a.point),xyz(b.point))-s.length)<1e-5)s.length=original.length;
  }
  for(const a of current.anchors)if(affected.has(+station(a)))a.point=old.get(a.id).point;
  if(children.length&&changes.length>1)throw Error('Separate movement and split revisions');
  return changes;
}
