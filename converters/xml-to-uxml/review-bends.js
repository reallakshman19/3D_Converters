// Display-only circular projection of centesimal-mm PSI116 export rounding.
// The strict document retains ALL original points and remains blocked.
import {distance, same, point} from './source.js';
import {sourceBendProjection} from '../uxml-cii/source-bends.js';

const LIMIT=0.01;
const xyz=a=>[a.point.x,a.point.y,a.point.z];
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const along=(p,u,t)=>p.map((v,i)=>v+t*u[i]);
function pointsFor(doc,c){
  const anchors=doc.anchors.filter(a=>a.componentId===c.id);
  return ['CP','EP1','EP2'].map(role=>anchors.find(a=>a.role===role));
}
function cornerRays(doc,cp,byId){
  return doc.segments.filter(s=>s.type==='PIPE_AXIS').flatMap(s=>{
    const a=byId.get(s.startAnchorId),b=byId.get(s.endAnchorId);
    const end=same(xyz(a),cp)?b:same(xyz(b),cp)?a:null;
    if(!end)return [];
    const p=xyz(end),length=distance(cp,p);
    return [{p,length,u:p.map((v,i)=>(v-cp[i])/length)}];
  });
}
function prepare(doc,c,byId){
  const [center,...ports]=pointsFor(doc,c);
  if(!center||ports.some(p=>!p))return null;
  const cp=xyz(center),rays=cornerRays(doc,cp,byId);
  if(doc.supports.some(s=>distance(xyz(byId.get(s.supportAnchorId)),cp)<=1))return null;
  if(rays.length!==2)return null;
  const matches=ports.map(port=>rays.filter(r=>distance(xyz(port),along(cp,r.u,distance(cp,xyz(port))))<=LIMIT));
  if(matches.some(m=>m.length!==1)||matches[0][0]===matches[1][0])return null;
  const ordered=matches.map(m=>m[0]),angle=Math.acos(Math.max(-1,Math.min(1,-dot(ordered[0].u,ordered[1].u))))*180/Math.PI;
  const sourceCut=c.rawAttributes['BEND-RADIUS-MM']*Math.tan(angle*Math.PI/360);
  const ends=ordered.map((r,i)=>distance(r.p,xyz(ports[i]))<=LIMIT);
  const cut=ends.includes(true)?ordered[ends.indexOf(true)].length:sourceCut;
  if(Math.abs(cut-sourceCut)>LIMIT||!(cut>1))return null;
  const changes=new Map();
  for(let i=0;i<2;i++){
    const r=ordered[i],next=along(cp,r.u,cut),port=ports[i];
    if(distance(xyz(port),next)>LIMIT||(!ends[i]&&r.length-cut<=1))return null;
    changes.set(port.id,next);
    if(ends[i]){
      if(distance(r.p,next)>LIMIT)return null;
      for(const a of doc.anchors.filter(a=>same(xyz(a),r.p))){
        const owner=doc.components.find(q=>q.id===a.componentId);
        if(owner!==c&&!['PIPE','FLANGE','REDUCER','RIGID','GASKET','VALVE'].includes(owner?.type))return null;
        changes.set(a.id,next);
      }
    }
  }
  return {cp,angle,cut,ordered,ends,changes};
}
function apply(doc,c,plan,byId){
  const {cp,angle,cut,ordered,ends,changes}=plan;
  const ports=ordered.map(r=>point(along(cp,r.u,cut))),endPts=ordered.map((r,i)=>ends[i]?ports[i]:point(r.p));
  const projection=sourceBendProjection(angle,1,point(cp),ports,endPts,LIMIT);
  if(!Object.hasOwn(projection,'PIPETOOLS-ELBOW-TOLERANCE-MM'))return false;
  const applied=[];
  for(const [id,p] of changes){
    const a=byId.get(id),original=xyz(a),delta=distance(original,p);
    if(delta<=1e-8)continue;
    applied.push({anchorId:id,sourcePoint:a.point,reviewPoint:point(p),deltaMm:delta});
    a.meta={...a.meta,originalSourcePoint:a.point,reviewProjection:'BOUNDED_EXPORT_ROUNDING'};
    a.point=point(p);a.confidence='DERIVED';
  }
  for(const s of doc.segments)if(changes.has(s.startAnchorId)||changes.has(s.endAnchorId))
    s.length=distance(xyz(byId.get(s.startAnchorId)),xyz(byId.get(s.endAnchorId)));
  Object.assign(c.rawAttributes,projection,{'PSI116-REVIEW-TANGENT-PROJECTION':applied,'PSI116-REVIEW-RADIUS-MM':cut/Math.tan(angle*Math.PI/360)});
  doc.diagnostics.push({severity:'warning',code:'REVIEW_BEND_ROUNDING',message:c.id+' display-only tangent projection within 0.01 mm; original source points and radius retained.',sourceRecords:c.rawAttributes['PSI116-RECORD-KEYS'],changes:applied});
  return true;
}
export function projectReviewBends(doc) {
  const byId=new Map(doc.anchors.map(a=>[a.id,a]));
  const unresolved=doc.diagnostics.filter(d=>d.code==='BEND_LEG_NOT_QUALIFIED');
  for(const c of doc.components.filter(c=>c.type==='ELBOW')){
    if(!unresolved.some(d=>d.sourceRecords.every(k=>c.rawAttributes['PSI116-RECORD-KEYS'].includes(k))))continue;
    const plan=prepare(doc,c,byId);
    if(plan)apply(doc,c,plan,byId);
  }
}
