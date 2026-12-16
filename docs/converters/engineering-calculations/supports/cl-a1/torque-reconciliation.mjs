import {sourceReceipt,applyDrawingGeometry,historicalIdentity} from './source-authority.mjs';
import {torqueReference} from './source-data.mjs';
const finite=Number.isFinite,pos=v=>finite(v)&&v>0,nonneg=v=>finite(v)&&v>=0;
// A reverse torque sensitivity study, never a tightening recommendation or pressure assignment.
export function torqueReconciliation(b,db,target){
 const ref=b.drawingReference,d=db?.drawing?.find(x=>x.id===ref?.id),e=b.empirical??{},g=b.geometry??{},groups=e.groups??[];
 const receipt=d?sourceReceipt(db,d):null;
 const fresh=d&&pos(d.width)&&pos(d.thickness)?applyDrawingGeometry({},d,db,ref.arrangement).drawingReference:null;
 const verified=!!(receipt?.sha256&&fresh&&['id','sourceId','revision','locator','sha256','recordSnapshot','nps','nominalTorque'].every(k=>ref[k]===fresh[k]));
 const drawing=verified&&nonneg(d.torque)?d.torque:null;
 const validGroups=groups.length===2&&groups.every(q=>q&&Number.isSafeInteger(q.count)&&q.count>0&&pos(q.K)&&pos(q.d)&&nonneg(q.prev));
 const count=validGroups?groups.reduce((s,q)=>s+q.count,0):null;
 const reverse=(name,perBolt)=>({name,perBolt,splits:groups.map((q,i)=>{
  const force=validGroups&&nonneg(perBolt)&&perBolt>=q.prev?1000*(perBolt-q.prev)/(q.K*q.d):null;
  const groupForce=force!==null&&finite(force*q.count)?force*q.count:null;
  const p=groupForce!==null&&pos(g.radius)&&pos(g.width)?groupForce/(g.radius*g.width):null;
  const stress=force!==null&&pos(q.area)?force/q.area:null;
  return {split:i+1,force:finite(force)?force:null,groupForce,idealSplitPressure:finite(p)?p:null,tensileStress:finite(stress)?stress:null};
 })});
 const hypotheses=[];if(drawing!==null&&validGroups){hypotheses.push(reverse('drawing-as-individual',drawing),reverse('drawing-as-band-sum-equal-torque',drawing/count));}
 const selected=db?.historical?.find(h=>h.id===e.referenceId),identity=selected?historicalIdentity(db,selected):null;
 const h=identity?.lookup&&db.historicalBasis?torqueReference(selected,db.historicalBasis):null;
 const historical=h?.status==='HISTORICAL_REFERENCE'?{source:sourceReceipt(db,selected),headingNps:selected.nps,lookupNps:identity.lookup.nps,od:selected.od,width:selected.width,bolt:selected.bolt,count:selected.count,groupTorque:h.torque,roundedGroupTorque:selected.torqueRounded,equalShareTorque:h.equalShareTorque}:null;
 const conflicts=(db?.historical??[]).filter(x=>x.nps===ref?.nps).map(x=>({headingNps:x.nps,lookupNps:historicalIdentity(db,x).lookup?.nps??null,source:sourceReceipt(db,x)})).filter(x=>x.headingNps!==x.lookupNps);
 return {schema:'CL-A1.torque-reconciliation.v1',drawingReference:drawing,drawingSource:verified?receipt:null,drawingBasis:'UNRESOLVED',targetPressure:nonneg(target?.pressure)?target.pressure:null,splitTargets:target?.bolts?.map(q=>({split:q.split,count:q.count,perBolt:q.torque,stress:q.stress}))??[],historical,headingConflicts:conflicts,hypotheses,authority:'Sensitivity only: drawing torque basis unresolved; two alternative interpretations are not tightening instructions. Split pressures are separate ideal estimates, not achieved contact pressure. No service or installation input is changed.'};
}
