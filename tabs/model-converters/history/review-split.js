// Review sketches split the visible straight length between tangent points.
// Measure against the original CII corner span, not the displayed fraction.
export function reviewSplit(review,base,id){
  const parts=review.segments.filter(s=>s.meta?.sourceComponentId===id);
  const comp=base.components.find(c=>c.id===id);
  const geom=comp.derived.engineeringGeometry;
  if(parts.length!==2||parts.some(s=>s.type!=='PIPE'||s.diameter!==geom.odMm||s.thickness!==geom.wallThicknessMm))
    return null;
  const left=parts.find(s=>parts.some(t=>s!==t&&t.startAnchorId===s.endAnchorId));
  if(!left)return null;
  const right=parts.find(s=>s!==left);
  const mid=left.endAnchorId;
  if(review.segments.filter(s=>s.startAnchorId===mid||s.endAnchorId===mid).length!==2||
     review.supports.some(s=>s.supportAnchorId===mid))return null;
  const points=[left.startAnchorId,mid,right.endAnchorId].map(k=>review.anchors.find(a=>a.id===k)?.point);
  const [a,b]=comp.anchorIds.map(k=>base.anchors.find(x=>x.id===k).point);
  const d=[b.x-a.x,b.y-a.y,b.z-a.z],len=Math.hypot(...d),origin=[a.x,a.y,a.z];
  const stations=points.map(p=>{
    if(!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite))return NaN;
    const v=p.map((x,i)=>x-origin[i]);
    const offset=v.reduce((sum,x,i)=>sum+x*d[i],0)/len;
    return Math.hypot(...v.map((x,i)=>x-offset*d[i]/len))<=.001?offset:NaN;
  });
  const [start,offset,end]=stations;
  if(!(start>=-.001&&end<=len+.001&&start<offset&&offset<end&&offset>0&&offset<len))return null;
  return {id,offset,ratio:offset/len,child:right.id,sketchNode:mid};
}
export function projectSplit(projection,index,edits){
  if(!projection?.splits?.length)return;
  const [item]=projection.splits;
  const e=index.elements.find(e=>e.id===item.id);
  if(!e||projection.splits.length!==1||edits.length||Object.keys(e.pointers).some(k=>!['RESTRANT','NODENAME'].includes(k))){
    for(const s of projection.splits)projection.ignored.push({station:s.id,reason:'Split needs a separate compatible pipe revision. Source retained.'});
    return;
  }
  edits.push({...item,kind:'split',record:e.record,from:e.from,to:e.to});
}
