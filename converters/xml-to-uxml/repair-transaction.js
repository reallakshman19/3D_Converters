import {proposeRepairs} from './repair-candidates.js';
import {repairSupportSelections} from './repair-support-transaction.js';
import {auditRepairTopology} from './repair-topology.js';
import {validateUxmlDocument} from '../../vendor/UxmlValidationGate.js';
import {problems} from '../../vendor/uxml-axes/uxml-axes.mjs';

export const REPAIR_WARNING='GEOMETRY REVIEW ONLY — user-approved pipe-end or support-location repairs require engineering verification. No stress-analysis release. Original source and all unresolved conversion warnings retained.';

function selection(plan,ids){
  if(!ids.length||new Set(ids).size!==ids.length)throw Error('Select one or more eligible connections.');
  const all=new Map(plan.candidates.map(c=>[c.id,c])),groups=new Set();
  return ids.map(id=>{
    const c=all.get(id);
    if(!c?.eligible)throw Error('Selection is no longer eligible. Review the candidates.');
    if(groups.has(c.keepGroup)||groups.has(c.moveGroup))throw Error('Select at most one connection per existing network in each repair batch.');
    groups.add(c.keepGroup);groups.add(c.moveGroup);return c;
  });
}
function updatePair(doc,c){
  const a=doc.anchors.find(x=>x.id===c.moveAnchorId);
  const seg=doc.segments.find(x=>x.id===c.segmentId);
  const comp=doc.components.find(x=>x.id===seg.componentId);
  const keep=doc.ports.find(x=>x.id===c.keepPortId),move=doc.ports.find(x=>x.id===c.movePortId);
  const oldPoint=structuredClone(a.point);
  const [x,y,z]=c.keepPoint;a.point={x,y,z};a.confidence='DERIVED';
  a.repairOriginalPoint=oldPoint;
  const kept=doc.anchors.find(x=>x.id===c.keepAnchorId);
  if(kept.meta?.psiStationId && a.meta?.psiStationId){
    a.meta.originalPsiStationId=a.meta.psiStationId;
    a.meta.psiStationId=kept.meta.psiStationId;
  }
  if (kept.meta?.ciiStationId && a.meta?.ciiStationId) {
    a.meta.originalCiiStationId=a.meta.ciiStationId;
    a.meta.ciiStationId=kept.meta.ciiStationId;
  }
  keep.connectsTo=move.id;move.connectsTo=keep.id;seg.length=c.newLengthMm;
  comp.rawAttributes['UXML-USER-REPAIR']={movedAnchorId:a.id,oldPoint,newPoint:a.point,keptAnchorId:c.keepAnchorId,
    oldLengthMm:c.oldLengthMm,newLengthMm:c.newLengthMm,distanceMm:c.distanceMm};
  doc.diagnostics.push({severity:'warning',code:'USER_APPROVED_PIPE_END_REPAIR',message:'Explicitly selected straight-pipe gap repair; original position retained.',sourceRecords:[a.sourceRecordKey],
    repair:comp.rawAttributes['UXML-USER-REPAIR']});
}
export function previewRepairs(doc,toleranceMm,ids,{ids:supportIds=[],toleranceMm:supportToleranceMm=5}={}){
  if(!ids.length&&!supportIds.length)throw Error('Select one or more eligible repairs.');
  const plan=proposeRepairs(doc,toleranceMm),chosen=ids.length?selection(plan,ids):[],next=structuredClone(doc);
  for(let i=0;i<chosen.length;i++)for(let j=0;j<i;j++){
    const a=chosen[i],b=chosen[j];
    if([0,1,2].every(k=>Math.min(a.keepPoint[k],a.movePoint[k])<=Math.max(b.keepPoint[k],b.movePoint[k])+1&&
      Math.min(b.keepPoint[k],b.movePoint[k])<=Math.max(a.keepPoint[k],a.movePoint[k])+1))
      throw Error('Selected gap repairs may intersect. Preview one at a time.');
  }
  for(const c of chosen)updatePair(next,c);
  const supportRepair=supportIds.length?repairSupportSelections(doc,next,supportToleranceMm,supportIds):null;
  const after=auditRepairTopology(next);
  if(after.networkCount!==plan.before.networkCount-chosen.length||after.freeEnds!==plan.before.freeEnds-2*chosen.length||
    after.missingEndpoints.length||after.selfLoops.length||after.orphanComponents.length>plan.before.orphanComponents.length||
    validateUxmlDocument(next).blockers.length||problems(next).length||next.segments.some(s=>s.type!=='SUPPORT_ASSOCIATION' && s.length!=null && s.length<=1))
    throw Error('Repair did not pass the topology and exchange validation gates. No changes applied.');
  return {before:plan.before,after,chosen,doc:next,toleranceMm:plan.toleranceMm,supportRepair};
}
export function applyRepairs(doc,toleranceMm,ids,supportOptions){
  // Recompute rather than trusting cached preview data or a caller-modified candidate.
  const preview=previewRepairs(doc,toleranceMm,ids,supportOptions),next=preview.doc;
  const warning=[next.header.notes,REPAIR_WARNING].filter(Boolean).join(' ');
  next.header={...next.header,purpose:'geometry-review-only',analysisRelease:'BLOCKED',reviewKind:'USER_REPAIR',notes:warning};
  next.header.repairSummary={toleranceMm:preview.toleranceMm,before:preview.before,after:preview.after,repairs:preview.chosen,...(preview.supportRepair?{supportRepair:preview.supportRepair}:{})};
  // Retain stated physical dimensions separately. Working sections are withheld
  // as in the existing partial-carrier review, so legacy consumers cannot solve it as ready.
  for(const c of next.components){
    const g=c.derived?.engineeringGeometry;
    if(!g||c.type==='SUPPORT'||c.type==='UNKNOWN')continue;
    c.rawAttributes['PSI116-REVIEW-SOURCE-SECTION']??=structuredClone(g);
    c.rawAttributes['PSI116-ANALYSIS-HOLD']=warning;
    c.rawAttributes['WALL-SPEC-UNAVAILABLE']=true;c.rawAttributes['WALL-THICKNESS']=0;
    for(const key of ['wallThicknessMm','branchWallThicknessMm','reducerSmallWallThicknessMm'])
      if(Object.hasOwn(g,key))g[key]=0;
  }
  if(validateUxmlDocument(next).blockers.length||problems(next).length)throw Error('Repaired review failed validation.');
  return preview;
}
