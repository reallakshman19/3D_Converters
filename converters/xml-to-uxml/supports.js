import { rowFromPsi116 } from '../../vendor/uxml-axes/uxml-axes.mjs';
import { addComponent, addAnchor } from './graph.js';
import { distance, num, value } from './source.js';

function restraint(ctx,row,record) {
  const type=value(record,'Type');
  const cos=['X','Y','Z'].map(a=>num(record,'DirectionCosine'+a));
  if(cos.some(v=>v!==null)&&!cos.every(v=>v!==null))throw Error('Partial restraint direction cosines.');
  if(value(record,'CNode')||value(record,'CNODE')||value(record,'ConnectingNode'))throw Error('Relative support cannot be converted as an absolute restraint.');
  const r=rowFromPsi116(type,cos.every(v=>v!==null)?{x:cos[0],y:cos[1],z:cos[2]}:null);
  const gap=num(record,'Gap'),stiffness=num(record,'Stiffness'),friction=num(record,'Friction');
  if(gap===null||gap<0||stiffness===null||stiffness<0||friction===null||(friction<0&&Math.abs(friction+1.0101)>1e-6))throw Error('Missing or invalid restraint gap, stiffness or friction.');
  // PSI116 passes stiffness through in N/cm, as documented in existing UXML→PSI writer.
  // Source zero means the rigid restraint sentinel, not zero stiffness.
  return {...r,gap:gap*ctx.units.distance,stiffness:stiffness===0||stiffness>=1e12?null:stiffness/10,
    frictionCoefficient:friction<0?null:friction,sourcePsi116:{type,stiffness,gap,friction,cosines:cos,recordKey:row.key}};
}
export function sourceRestraintRows(units,row){return row.restraints.map(record=>restraint({units},row,record));}
function incident(ctx,r) {
  return ctx.edges.filter(e=>e.c.type==='PIPE'&&[e.ra,e.rb].some(a=>ctx.key(a)===ctx.key(r)));
}
function axial(a,b) {
  const u=a.rb.p.map((v,i)=>v-a.ra.p[i]),v=b.rb.p.map((w,i)=>w-b.ra.p[i]);
  return Math.abs(u.reduce((s,t,i)=>s+t*v[i],0)/(a.length*b.length))>0.999999;
}
export function addSupports(ctx,plans) {
  for(const {branch,groups} of plans)for(const g of groups)for(const row of g.rows){
    if(!row.restraints.length)continue;
    try {
      const rows=sourceRestraintRows(ctx.units,row),hosts=incident(ctx,row);
      if(!hosts.length)throw Error('No source-attested pipe endpoint for support.');
      if(rows.some(r=>r.frame==='PIPE')&&hosts.some(h=>!axial(hosts[0],h)))throw Error('Pipe-relative support has divergent host directions.');
      if(rows.some(r=>r.stiffness!==null||r.frictionCoefficient>0||r.gap>0||r.kind==='RESTRAINT'))ctx.diag('warning','DOWNSTREAM_RESTRAINT_REVIEW','Source restraint values preserved; downstream support mapping may require review before analysis.',[row]);
      const c=addComponent(ctx,'SUPPORT',branch,[row],row,{raw:{'SUPPORT-KIND':rows[0].kind}});
      const anchor=addAnchor(ctx,c,'SUPPORT_POINT',row),host=hosts[0],station=distance(row.p,host.ra.p);
      const id=c.id+':SUPPORT';c.supportId=id;
      ctx.doc.supports.push({id,componentId:c.id,supportAnchorId:anchor,supportKind:rows[0].kind,
        restraint:{...rows[0],...(rows.length>1?{additionalRestraints:rows.slice(1)}:{})},
        hostCandidates:[{componentId:host.c.id,segmentId:host.c.segmentIds[0],stationMm:station,distanceMm:0,confidence:'EXACT_SOURCE'}]});
    }catch(e){ctx.diag('error','RESTRAINT_NOT_REPRESENTABLE',e.message,[row]);}
  }
}
