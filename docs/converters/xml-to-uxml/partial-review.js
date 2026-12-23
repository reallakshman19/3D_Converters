import {preserveReviewStations} from './review-stations.js';
// Preserve the source snapshot and isolate only the unusable portion of a route.
// An omitted fitting never authorizes a replacement span between its neighbours.
export function retainReviewGeometry(doc) {
  const {points:markers,short}=preserveReviewStations(doc);
  const omit=new Map();
  const reject=(id,reason)=>omit.set(id,reason);
  const points=new Map(doc.anchors.map(a=>[a.id,a.point]));
  for(const c of doc.components){
    if(!['SUPPORT','UNKNOWN'].includes(c.type)&&!(Number.isFinite(c.bore)&&c.bore>0))
      reject(c.id,'Source diameter unavailable');
    if(c.type==='TEE'&&!markers.has(c.id)){
      const center=points.get(c.id+':CP');
      if(!center||['EP1','EP2','BP'].some(role=>{
        const p=points.get(c.id+':'+role);
        return !p||Math.hypot(p.x-center.x,p.y-center.y,p.z-center.z)<=1;
      }))reject(c.id,'Unresolved tee arm');
    }
  }
  for(const s of doc.segments)if(!Number.isFinite(s.length)||s.length<=1&&!short.has(s.id))
    reject(s.componentId,'Span at or below consumer tolerance');
  const removed=new Set(doc.segments.filter(s=>omit.has(s.componentId)).map(s=>s.id));
  for(const s of doc.supports)if(s.hostCandidates.some(h=>removed.has(h.segmentId)))
    reject(s.componentId,'Unresolved support host');
  const keep=x=>!omit.has(x.componentId);
  for(const key of ['segments','anchors','ports','supports'])doc[key]=doc[key].filter(keep);
  const ports=new Set(doc.ports.map(p=>p.id));
  for(const p of doc.ports)if(p.connectsTo!=='ENDPOINT'&&!ports.has(p.connectsTo)){
    p.connectsTo='ENDPOINT';
    const owner=doc.components.find(c=>c.id===p.componentId);
    owner.rawAttributes['UNRESOLVED-SOURCE-PORT']=true;
  }
  for(const c of doc.components)if(omit.has(c.id)){
    const record={kind:'unprojected-component',componentId:c.id,reason:omit.get(c.id),
      sourceRecords:c.rawAttributes['PSI116-RECORD-KEYS']};
    doc.lossContract.push(record);
    doc.diagnostics.push({...record,code:'SOURCE_COMPONENT_RETAINED',severity:'warning',message:record.reason});
  }
  doc.components=doc.components.filter(c=>!omit.has(c.id));
  return doc.segments.length>0;
}
