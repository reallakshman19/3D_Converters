// Review exports carry live contacts separately from the original exchange.
export function supportReview(review,base){
  const anchors=new Map(review.anchors.map(a=>[a.id,a]));
  const rows=review.supports.map(s=>({...s,node:Number(anchors.get(s.supportAnchorId)?.meta?.ciiStationId)}));
  return base.supports.map(s=>{
    const node=Number(base.anchors.find(a=>a.id===s.supportAnchorId)?.meta?.ciiStationId);
    const matches=rows.filter(r=>r.node===node);
    const r=matches[0],meta=r?.meta?.isoSupport;
    const entry={node,id:s.componentId,source:s.supportKind,editor:r?.supportKind};
    if(!matches.length&&node){
      const stations=review.anchors.filter(a=>Number(a.meta?.ciiStationId)===node);
      if(stations.length===1&&stations[0].meta.sourceNodeId===String(node)&&
         s.hostCandidates.some(h=>review.segments.some(seg=>seg.meta?.sourceComponentId===h.componentId&&
           [seg.startAnchorId,seg.endAnchorId].includes(stations[0].id))))
        return {...entry,station:stations[0].id,status:'Source station verified · editor omitted restraint, native retained'};
    }
    if(matches.length!==1||!node||!meta||base.supports.filter(t=>t.supportAnchorId===s.supportAnchorId).length!==1||
      (meta.sourceSupportId?meta.sourceSupportId!==s.id:meta.supportLabel!==s.componentId))
      return {...entry,status:'Unverified identity · retain source'};
    const contact=r.contacts?.find(c=>c.axis==='z');
    if(['REST_GUIDE','REST_STOP','REST_GUIDE_STOP'].includes(r.supportKind)&&meta.preset===r.supportKind&&
      contact?.sign===1&&contact.normalStiffnessNPerMm==null&&Number.isFinite(contact.gapMm)&&contact.gapMm>=0&&
      meta.clearances?.some(c=>c.role==='rest'&&c.axis==='Z'&&c.neg===contact.gapMm&&c.pos==='free')){
      return {...entry,gap:contact.gapMm,friction:contact.frictionCoefficient,
        sides:meta.clearances.filter(c=>c.role!=='rest'),status:'Matched'};
    }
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
    const slots=info.slots.filter(s=>s.node===r.node||s.cnode===r.node);
    const s=slots.find(x=>x.code===14)||slots[0];
    if(r.sides){
      const unequal=r.sides.filter(c=>Number.isFinite(c.neg)&&Number.isFinite(c.pos)&&c.neg!==c.pos);
      if(unequal.length){
        r.unequal=unequal.map(({axis,role,neg,pos})=>({axis,role,neg,pos}));
        r.status='Unequal gaps '+unequal.map(c=>c.role+' −'+c.axis+' '+c.neg+' / +'+c.axis+' '+c.pos+' mm').join(', ')+
          ' · cannot write two values to one native slot. Original station restraints retained.';
        continue;
      }
      const expected=[...(r.editor.includes('GUIDE')?['guide']:[]),...(r.editor.includes('STOP')?['stop']:[])];
      if(s?.code!==14||s.node!==r.node||slots.length!==expected.length+1||r.sides.length!==expected.length||
         !expected.every(role=>r.sides.some(c=>c.role===role&&c.neg===c.pos&&slots.some(x=>
           x.node===r.node&&!x.cnode&&x.record===s.record&&x.code===(role==='guide'?8:9)&&Number.isFinite(c.neg)&&c.neg>=0&&x.gap>=0&&x.ownerRecords.length===1)))){
        r.status='Side restraint conflict · source retained';continue;
      }
    }
    if(!s||(!r.sides&&slots.length!==1)||s.cnode||s.ownerRecords.length!==1||![1,14].includes(s.code)||
      base.header.axes.source.up!=='+Y'||s.friction!==r.friction||s.gap<0||
      (s.code===1?r.source!=='ANCHOR':r.source!=='REST')||
      info.hangers.some(h=>h.node===r.node)||s.vector.some((x,i)=>x!==(s.code===14&&i===1?1:0))){
      r.status='Matched · retain complex or conflicting native data';continue;
    }
    for(const side of r.sides||[]){
      const native=slots.find(x=>x.code===(side.role==='guide'?8:9));
      if(native.gap===side.neg)continue;
      r.status='Proposed lateral gap edit';
      changes.push({kind:'support',id:r.id,decision:r.id+'/'+side.role,node:r.node,record:native.ownerRecords[0],
        restraint:native.record,slot:native.slot,before:native.label,oldGap:native.gap,gap:side.neg,
        axis:side.axis,side:side.role,code:native.code,friction:native.friction});
    }
    if(s.code===14&&s.gap===r.gap)continue;
    r.status='Proposed rest edit';
    changes.push({kind:'support',id:r.id,node:r.node,record:s.ownerRecords[0],restraint:s.record,
      retainedAxes:r.sides?.map(c=>c.role),slot:s.slot,before:s.label,oldGap:s.gap,gap:r.gap,friction:s.friction});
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
    }else if(c.side){
      if(t.gap!==c.gap||t.code!==c.code||t.node!==c.node||
        t.sourceLines[0].slice(0,41)!==s.sourceLines[0].slice(0,41)||
        t.sourceLines[0].slice(54)!==s.sourceLines[0].slice(54)||
        t.sourceLines.slice(1).join()!==s.sourceLines.slice(1).join())throw Error('Side gap readback mismatch');
    }else if(t.node!==s.node||t.code!==14||t.gap!==c.gap||t.stiffness!==s.stiffness||
      t.friction!==s.friction||t.cnode!==s.cnode||t.vector.join()!=='0,1,0')throw Error('Rest readback mismatch');
  });
}

// A lossless Iso Draw export edits both the clearance attribute and the
// structured restraint. Require both copies and the native slot to agree.
export function directGaps(base,current,info){
  const key='PIPETOOLS-SUPPORT-CLEARANCES', changes=[];
  for(const original of base.supports){
    const component=base.components.find(c=>c.id===original.componentId);
    const edited=current.components.find(c=>c.id===original.componentId);
    if(!component?.rawAttributes?.[key]||!edited?.rawAttributes?.[key]||
        component.rawAttributes[key]===edited.rawAttributes[key])continue;
    const support=current.supports.find(s=>s.id===original.id);
    if(!support?.restraint||original.supportKind!=='REST')continue;
    let before,after;
    try {
      before=JSON.parse(component.rawAttributes[key]);
      after=JSON.parse(edited.rawAttributes[key]);
    } catch { continue; } // Leave the edit untouched for the normal difference review.
    if(![before,after].every(value=>Array.isArray(value?.clearances)&&
      value.clearances.every(row=>row&&typeof row.role==='string')))continue;
    const copy=structuredClone(original),slots=[copy.restraint,...(copy.restraint.additionalRestraints||[])];
    const sides=after.clearances.filter(c=>c.role!=='rest');
    if(!sides.length||before.clearances.length!==slots.length||after.clearances.length!==slots.length)continue;
    const actual=[support.restraint,...(support.restraint.additionalRestraints||[])];
    const roles={14:'rest',8:'guide',9:'stop'};
    const valid=slots.every((slot,i)=>{
      const role=roles[slot.ciiRestraintCode],old=before.clearances[i],row=after.clearances[i];
      if(!role||old.role!==role||row.role!==role||old.neg!==(slot.gap??0)||!Number.isFinite(row.neg)||
        row.neg<0||row.neg!==actual[i]?.gap||(role==='rest'?row.pos!=='free':row.pos!==row.neg))return false;
      slot.gap=row.neg;old.neg=row.neg;old.pos=row.pos;
      return true;
    });
    if(!valid||JSON.stringify(copy)!==JSON.stringify(support)||JSON.stringify(before)!==JSON.stringify(after))continue;
    const row={id:component.id,node:component.rawAttributes['CII-NODE'],source:'REST',status:'Matched',
      gap:copy.restraint.gap,friction:copy.restraint.frictionCoefficient,sides,
      editor:['REST',...sides.map(s=>s.role.toUpperCase())].join('_')};
    const proposals=supportChanges([row],info,base);
    if(!proposals.length)continue;
    changes.push(...proposals);
    edited.rawAttributes[key]=component.rawAttributes[key];
    support.restraint=structuredClone(original.restraint);
  }
  return changes;
}
