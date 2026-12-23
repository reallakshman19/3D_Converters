import {proposeSupportLocations,supportSource,LOCATION_HINT} from './repair-support-locations.js';
import {addComponent,addAnchor} from './graph.js';
import {gap} from './repair-topology.js';
const objectPoint=([x,y,z])=>({x,y,z});
function select(plan,ids){
  if(new Set(ids).size!==ids.length)throw Error('Duplicate support-location selection.');
  const map=new Map(plan.candidates.map(c=>[c.id,c]));
  return ids.map(id=>{
    const c=map.get(id);if(!c?.eligible)throw Error('Support location is no longer eligible. Scan again.');
    return c;
  });
}
function addLocationHint(doc,c){
  doc.topologyHints.push({id:'USER-LOCATION:'+c.sourceRecordKey,type:LOCATION_HINT,sourceRecordKey:c.sourceRecordKey,
    componentId:c.host.componentId,segmentId:c.host.segmentId,stationMm:c.stationMm,
    originalPoint:objectPoint(c.originalPoint),point:objectPoint(c.targetPoint),displacementMm:c.distanceMm,
    sourceTypes:c.sourceTypes,confidence:'USER_REVIEWED_LOCATION',restraintStatus:'UNRESOLVED_NO_ACTIVE_RESTRAINT',reason:c.reason});
  doc.diagnostics.push({severity:'warning',code:'USER_REVIEWED_SUPPORT_LOCATION_ONLY',message:'Support location retained as evidence only; no active restraint created.',sourceRecords:[c.sourceRecordKey]});
}
function placeSupport(doc,source,c){
  const branch=source.branches.find(b=>b.rows.some(r=>r.key===c.sourceRecordKey)),row=branch.rows.find(r=>r.key===c.sourceRecordKey);
  let support=doc.supports.find(s=>s.id===c.supportId),anchor,comp;
  if(support){
    anchor=doc.anchors.find(a=>a.id===support.supportAnchorId);comp=doc.components.find(x=>x.id===support.componentId);
    // Source values are authoritative. Existing restraint rows are not edited.
    const expected={...c.restraints[0],...(c.restraints.length>1?{additionalRestraints:c.restraints.slice(1)}:{})};
    if(JSON.stringify(support.restraint)!==JSON.stringify(expected))throw Error('Existing support restraint differs from its source; manual review required.');
  }else{
    const ctx={doc,units:source.units,diag:()=>{}};
    comp=addComponent(ctx,'SUPPORT',branch,[row],row,{raw:{'SUPPORT-KIND':c.restraints[0].kind}});
    const anchorId=addAnchor(ctx,comp,'SUPPORT_POINT',row);anchor=doc.anchors.find(a=>a.id===anchorId);
    support={id:comp.id+':SUPPORT',componentId:comp.id,supportAnchorId:anchorId,supportKind:c.restraints[0].kind,
      restraint:{...c.restraints[0],...(c.restraints.length>1?{additionalRestraints:c.restraints.slice(1)}:{})}};
    comp.supportId=support.id;doc.supports.push(support);
  }
  anchor.repairOriginalPoint=objectPoint(c.originalPoint);anchor.point=objectPoint(c.targetPoint);
  anchor.confidence='DERIVED';anchor.sourceField='Position (user-approved support-location repair)';
  support.hostCandidates=[structuredClone(c.host)];
  comp.rawAttributes['UXML-USER-SUPPORT-REPAIR']={sourceRecordKey:c.sourceRecordKey,originalPoint:anchor.repairOriginalPoint,point:anchor.point,
    distanceMm:c.distanceMm,host:c.host};
  doc.diagnostics.push({severity:'warning',code:'USER_APPROVED_SUPPORT_LOCATION_REPAIR',message:'Support location explicitly selected; source restraint inputs unchanged.',sourceRecords:[c.sourceRecordKey]});
}
export function repairSupportSelections(original,next,toleranceMm,ids){
  const plan=proposeSupportLocations(original,toleranceMm),chosen=select(plan,ids);
  const refreshed=select(proposeSupportLocations(next,toleranceMm),ids);
  for(let i=0;i<chosen.length;i++){
    const a=chosen[i],b=refreshed[i];
    if(a.status!==b.status||a.segmentId!==b.segmentId||gap(a.targetPoint,b.targetPoint)>1e-6||Math.abs(a.stationMm-b.stationMm)>1e-6)
      throw Error('A pipe repair changed a selected support host. Preview these repairs separately.');
  }
  // Current consumers do not apply two separate active restraints at a single station.
  const active=chosen.filter(c=>c.status==='restraint');
  for(let i=0;i<active.length;i++)for(let j=0;j<i;j++)if(gap(active[i].targetPoint,active[j].targetPoint)<=1)
    throw Error('Selected active supports share a station. Review their restraint ownership manually.');
  const source=supportSource(next);
  for(const c of chosen)c.status==='restraint'?placeSupport(next,source,c):addLocationHint(next,c);
  const after=proposeSupportLocations(next,toleranceMm),verified=new Map(after.candidates.map(c=>[c.id,c]));
  if(after.summary.activeSupports!==plan.summary.activeSupports+active.filter(c=>!c.supportId).length||
    after.summary.retainedLocationOnly!==plan.summary.retainedLocationOnly+chosen.length-active.length||
    chosen.some(c=>verified.get(c.id)?.eligible||verified.get(c.id)?.status!==(c.status==='restraint'?'located':'location-only')))
    throw Error('Support-location repair failed its post-application host or evidence check.');
  return {toleranceMm:plan.toleranceMm,before:plan.summary,after:after.summary,chosen};
}
