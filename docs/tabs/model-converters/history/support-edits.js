// Review exports carry live contacts separately from the original exchange.
export function supportReview(review,base){
  const anchors=new Map(review.anchors.map(a=>[a.id,a]));
  const rows=review.supports.map(s=>({...s,node:Number(anchors.get(s.supportAnchorId)?.meta?.ciiStationId)}));
  return base.supports.map(s=>{
    const node=Number(base.anchors.find(a=>a.id===s.supportAnchorId)?.meta?.ciiStationId);
    const matches=rows.filter(r=>r.node===node);
    const r=matches[0],meta=r?.meta?.isoSupport;
    const entry={node,id:s.componentId,source:s.supportKind,editor:r?.supportKind};
    if(matches.length!==1||!node||!meta||base.supports.filter(t=>t.supportAnchorId===s.supportAnchorId).length!==1||
      (meta.sourceSupportId?meta.sourceSupportId!==s.id:meta.supportLabel!==s.componentId))
      return {...entry,status:'Unverified identity · retain source'};
    const contact=r.contacts?.[0];
    if(r.supportKind!=='REST'||meta.preset!=='REST'||r.contacts?.length!==1||
      contact.axis!=='z'||contact.sign!==1||contact.normalStiffnessNPerMm!=null||
      !Number.isFinite(contact.gapMm)||contact.gapMm<0||meta.clearances?.[0]?.neg!==contact.gapMm)
      return {...entry,status:'Matched · retain source, outside simple rest scope'};
    return {...entry,gap:contact.gapMm,friction:contact.frictionCoefficient,status:'Matched'};
  });
}
export function supportChanges(rows,info,base){
  const changes=[];
  for(const r of rows||[]){
    if(r.status!=='Matched')continue;
    const slots=info.slots.filter(s=>s.node===r.node||s.cnode===r.node),s=slots[0];
    if(slots.length!==1||s.cnode||s.ownerRecords.length!==1||![1,14].includes(s.code)||
      base.header.axes.source.up!=='+Y'||s.friction!==r.friction||s.gap<0||
      (s.code===1?r.source!=='ANCHOR':r.source!=='REST')||
      info.hangers.some(h=>h.node===r.node)||s.vector.some((x,i)=>x!==(s.code===14&&i===1?1:0))){
      r.status='Matched · retain complex or conflicting native data';continue;
    }
    if(s.code===14&&s.gap===r.gap)continue;
    r.status='Proposed rest edit';
    changes.push({kind:'support',id:r.id,node:r.node,record:s.ownerRecords[0],restraint:s.record,
      slot:s.slot,before:s.label,oldGap:s.gap,gap:r.gap,friction:s.friction});
  }
  return changes;
}
export function verifySupports(before,after,changes){
  if(before.length!==after.length)throw Error('Restraint count changed');
  before.forEach((s,i)=>{
    const c=changes.find(x=>x.kind==='support'&&x.restraint===s.record&&x.slot===s.slot);
    const t=after[i];
    if(!c){
      if(JSON.stringify(s.sourceLines)!==JSON.stringify(t.sourceLines))throw Error('Unrelated restraint changed');
    }else if(t.node!==s.node||t.code!==14||t.gap!==c.gap||t.stiffness!==s.stiffness||
      t.friction!==s.friction||t.cnode!==s.cnode||t.vector.join()!=='0,1,0')throw Error('Rest readback mismatch');
  });
}
