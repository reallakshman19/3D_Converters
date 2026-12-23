import { RIGID_STIFFNESS } from '../../../converters/uxml-cii/cii-exchange-fields.js';
import { sourceClearanceAttributes } from '../../../converters/uxml-cii/source-clearances.js';

// For two rigid lower bounds on the same coordinate the admissible set
// is their intersection. This says nothing about reactions after penetration.
function verifiedSlot(row, slot, raw, point) {
  const o=row.observed, f=row.source?.member?.fields;
  if(row.status!=='VERIFIED'||!o||!f?.REF||!f.OWNER||!f.POS||
     row.target.nodeName!==raw.NAME||f.SUPPORT_TAG!==raw.NAME||
     row.target.branch!==raw['CII-LINE']||!f.OWNER.startsWith(row.target.branch+'/')||
     Number(o.node)!==raw['CII-NODE']||o.elements?.length!==1||
     o.elements[0].index!==raw['CII-ELEMENT']||o.typeCode!==slot.ciiRestraintCode||
     o.gap!==(slot.gap??0)||o.friction!==slot.frictionCoefficient||
     o.stiffness!==slot.ciiRigidStiffnessNPerCm||!(o.stiffness>=RIGID_STIFFNESS)||
     slot.stiffness!=null||slot.normalStiffness!=null||slot.vector||slot.reference)return false;
  if(!(Math.hypot(f.POS.x-point.x,f.POS.y-point.y,f.POS.z-point.z)<=0.02))return false;
  if(slot.kind==='LINESTOP')return o.typeCode===9 && f.SUPPORT_KIND==='LINESTOP';
  return slot.kind==='REST' && f.SUPPORT_KIND==='REST' && slot.frame==='GLOBAL' &&
    slot.direction==='Z' && slot.unilateral===true && o.typeCode===14 &&
    JSON.stringify(o.direction)==='[0,1,0]';
}

export function pairedContact(doc,support,records) {
  const raw=doc.components.find(c=>c.id===support.componentId)?.rawAttributes;
  const point=id=>doc.anchors.find(a=>a.id===id)?.point;
  const p=point(support.supportAnchorId);
  const {additionalRestraints=[],...first}=support.restraint;
  const slots=[first,...additionalRestraints];
  if(!raw||!p||slots.length>3)return;
  const rows=records.filter(r=>r.after&&Number(r.target.nodeNumber)===raw['CII-NODE']);
  if(rows.length!==slots.length)return;
  const matched=slots.map(s=>rows.filter(r=>verifiedSlot(r,s,raw,p)));
  if(matched.some(m=>m.length!==1))return;
  const proof=matched.map(m=>m[0]);
  const members=proof.map(r=>r.source.member.fields);
  if(new Set(members.map(m=>m.REF)).size!==slots.length||
     new Set(members.map(m=>m.OWNER)).size!==1||
     new Set(members.map(m=>JSON.stringify([m.POS.x,m.POS.y,m.POS.z]))).size!==1||
     new Set(proof.map(r=>r.observed.blockIndex)).size!==1||
     new Set(proof.map(r=>r.observed.slotIndex)).size!==slots.length)return;
  const rests=slots.filter(s=>s.kind==='REST').sort((a,b)=>(a.gap??0)-(b.gap??0));
  const [datum,shoe]=rests;
  if(rests.length!==2||(datum.gap??0)!==0||!(shoe.gap>0)||
     datum.frictionCoefficient!==shoe.frictionCoefficient||
     datum.ciiRigidStiffnessNPerCm!==shoe.ciiRigidStiffnessNPerCm||
     members[slots.indexOf(datum)].NAME!=='/'+raw.NAME+'/DATUM'||
     !/^SH-/.test(members[slots.indexOf(shoe)].CMPSUPTYPE))return;
  return contactPlan(doc,support,raw,point,slots,proof,datum,shoe);
}

function contactPlan(doc,support,raw,point,slots,proof,datum,shoe) {
  const host=support.hostCandidates[0];
  const seg=doc.segments.find(s=>s.id===host?.segmentId);
  if(!seg||host.distanceMm!==0||host.confidence!=='EXPLICIT_ENGINEERING')return;
  const carrier=doc.components.filter(c=>c.type==='PIPE'&&
    c.rawAttributes['CII-ELEMENT']===raw['CII-ELEMENT']);
  if(carrier.length!==1||carrier[0].id!==host.componentId)return;
  const ends=[point(seg.startAnchorId),point(seg.endAnchorId)];
  const sides=slots.filter(s=>s.kind!=='REST');
  const attrs=sourceClearanceAttributes([datum,...sides],ends,ends);
  if(!attrs['PIPETOOLS-SUPPORT-CLEARANCES'])return;
  const evidence=proof.map((r,i)=>({slot:slots[i],reference:r.source.member.fields.REF,
    name:r.source.member.fields.NAME,block:r.observed.blockIndex,index:r.observed.slotIndex,gapMm:r.observed.gap}));
  return {raw,attrs,evidence,secondaryGap:shoe.gap,
    restraint:{...datum,gap:0,...(sides.length?{additionalRestraints:sides}:{})}};
}

export function applyIsoContacts(doc,records,enabled,warn) {
  for(const s of doc.supports) {
    const r=s.restraint;
    if([r,...(r?.additionalRestraints||[])].filter(x=>x?.kind==='REST').length<2)continue;
    let plan;
    try { if(enabled)plan=pairedContact(doc,s,records); } catch { /* Retain the original pair. */ }
    if(!plan) {
      warn('ISO_MULTIPLE_RESTS',s.id+' has multiple REST entries. Iso Draw cannot apply them together. All entries retained for review.');
      continue;
    }
    Object.assign(plan.raw,plan.attrs,{'XML-RIGID-CONTACT-SOURCES':plan.evidence});
    s.restraint=plan.restraint;
    warn('ISO_RIGID_CONTACT',s.id+' uses the rigid 0 mm datum. The '+plan.secondaryGap+
      ' mm shoe is retained as evidence. Check finite contact forces separately. CII retains both.');
  }
}
