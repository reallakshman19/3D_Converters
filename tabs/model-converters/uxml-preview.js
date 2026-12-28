import { fromUxmlXml } from '../../vendor/from-uxml-xml.js';

export function uxmlPreview(text, name) {
  const doc = fromUxmlXml(text);
  const points = new Map(doc.anchors.map(a => [a.id, a.point]));
  const nodes = doc.anchors.map(({id,point}) => ({id, position:point, normalized:{position:point}}));
  const segments = [];
  for (const {id,type,startAnchorId:fromNodeId,endAnchorId:toNodeId} of doc.segments) {
    if (type === 'SUPPORT_ASSOCIATION') continue;
    const ep1 = points.get(fromNodeId), ep2 = points.get(toNodeId);
    if (!ep1 || !ep2 || ![ep1,ep2].every(p=>[p.x,p.y,p.z].every(Number.isFinite))) continue;
    segments.push({id,fromNodeId,toNodeId,normalized:{ep1,ep2},attributes:{TYPE:type}});
  }
  const supports = doc.supports.filter(s=>points.has(s.supportAnchorId)).map(s=>({
    id:s.id, normalized:{supportCoord:points.get(s.supportAnchorId), supportKind:s.restraint?.kind}
  }));
  if (!segments.length) throw Error('UXML has no drawable axes.');
  return {id:'uxml-preview', name, nodes, segments, supports, annotations:[]};
}
