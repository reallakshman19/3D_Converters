// Only the review path permits small spans. Iso Draw rejects spans <= 0.001 mm.
// Distinct source identities are required because proximity is ambiguous here.
export function preserveReviewStations(doc) {
  for(const c of doc.components){
    const evidence=c.rawAttributes['PSI116-BRACKETING-OD'];
    if(!evidence||c.type!=='PIPE'||c.bore!==0)continue;
    const {odMm,sourceRecords}=evidence;
    c.rawAttributes['PSI116-ORIGINAL-OD']=c.bore;
    c.rawAttributes['PSI116-BORE-BASIS']='DERIVED_REVIEW_ONLY';
    c.rawAttributes['PSI116-UNCONFIRMED-SPAN-TYPE']=true;
    c.confidence='DERIVED';
    c.bore=c.derived.bore=c.derived.engineeringGeometry.odMm=odMm;
    for(const row of [...doc.ports,...doc.segments])if(row.componentId===c.id)row.bore=odMm;
    doc.diagnostics.push({severity:'warning',code:'BRACKETED_OD_REVIEW',componentId:c.id,sourceRecords,
      message:'Instrument outlet OD is zero. Showing '+odMm+' mm from matching inlet and next endpoint. Verify span type and OD.'});
  }
  const anchors=new Map(doc.anchors.map(a=>[a.id,a]));
  const points=new Set(),short=new Set();
  for(const c of doc.components){
    if(!['TEE','UNKNOWN'].includes(c.type))continue;
    const rows=c.anchorIds.map(id=>anchors.get(id));
    if(rows.length!==(c.type==='TEE'?4:2)||!rows.every(a=>a?.meta?.psiStationId))continue;
    const origin=rows[0].point;
    if(!rows.every(a=>['x','y','z'].every(k=>Number.isFinite(origin[k])&&origin[k]===a.point[k])))continue;
    if(c.type==='TEE'&&!(c.bore>0&&c.branchBore>0))continue;
    points.add(c.id);
    c.rawAttributes['PSI116-POINT-RECORD']=true;
    c.segmentIds=[];
    doc.diagnostics.push({severity:'warning',code:'SOURCE_POINT_RECORD',componentId:c.id,
      sourceRecords:c.rawAttributes['PSI116-RECORD-KEYS'],
      message:'Coincident source ports retained as a point record. No fitting length or weld connectivity inferred.'});
  }
  doc.segments=doc.segments.filter(s=>!points.has(s.componentId));
  for(const s of doc.segments){
    if(s.type!=='PIPE_AXIS'||!(s.length>0.001&&s.length<=1&&s.bore>0))continue;
    const a=anchors.get(s.startAnchorId),b=anchors.get(s.endAnchorId);
    if(!a?.meta?.psiStationId||!b?.meta?.psiStationId||a.meta.psiStationId===b.meta.psiStationId)continue;
    const length=Math.hypot(...['x','y','z'].map(k=>a.point[k]-b.point[k]));
    if(!Number.isFinite(length)||Math.abs(length-s.length)>1e-9)continue;
    short.add(s.id);
    doc.diagnostics.push({severity:'warning',code:'SHORT_SOURCE_SPAN',componentId:s.componentId,
      sourceRecords:[a.sourceRecordKey,b.sourceRecordKey],
      message:'Short source span retained with distinct stations for review. Verify before analysis.'});
  }
  return {points,short};
}
