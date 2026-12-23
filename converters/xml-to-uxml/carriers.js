// A paired PIPE occurrence is a finite source carrier, not two successive
// waypoints. Attachment rows in the carrier dialect can occur after its exit.
import {distance, same, section, num} from './source.js';
import {addSpan} from './graph.js';

export function carrierPair(rows,i) {
  const a=rows[i],b=rows[i+1];
  return a?.type==='PIPE'&&b?.type==='PIPE'&&a.endpoint===1&&b.endpoint===2&&
    a.ref&&a.ref===b.ref&&a.p&&b.p&&!same(a.p,b.p);
}
export const hasCarriers = branch => branch.rows.some((_,i)=>carrierPair(branch.rows,i));

function station(p,a,b) {
  const d=b.map((v,i)=>v-a[i]),length=distance(a,b);
  const t=d.reduce((sum,v,i)=>sum+v*(p[i]-a[i]),0)/(length*length);
  return t>=0&&t<=1&&distance(p,a.map((v,i)=>v+t*d[i]))<=1e-6?t:null;
}
function attach(ctx,row,carriers) {
  const candidates=carriers.map(g=>({g,t:station(row.p,g.entry.p,g.exit.p)})).filter(x=>x.t!==null);
  // No proximity or ordering fallback: an ambiguous station remains a blocker.
  if(candidates.length!==1){
    ctx.diag('error','CARRIER_SUPPORT_HOST_UNRESOLVED','Attachment does not identify exactly one finite source carrier at its stated position.',[row]);return;
  }
  const {g,t}=candidates[0];
  const a=section(g.entry,ctx.units),b=section(row,ctx.units);
  if(b.odMm>0&&a.odMm!==b.odMm||b.wallThicknessMm>0&&a.wallThicknessMm!==b.wallThicknessMm){
    ctx.diag('error','CARRIER_SUPPORT_SECTION_CONFLICT','Attachment and its carrier have conflicting stated sections.',[g.entry,row]);return;
  }
  if(t===0||t===1)ctx.join(row,t===0?g.entry:g.exit);
  else if(Math.min(t,1-t)*distance(g.entry.p,g.exit.p)<=1){
    ctx.diag('error','CARRIER_SUPPORT_SUBTOLERANCE','Attachment is too close to a carrier end to split without consumer welding; no support moved.',[row,g.entry,g.exit]);
  }
  else {
    const old=g.stations.find(x=>same(x.row.p,row.p));
    if(old)ctx.join(row,old.row);
    else g.stations.push({row,t});
  }
}
export function prepareCarriers(ctx,plan) {
  const carriers=plan.groups.filter(g=>g.type==='CARRIER');
  for(const g of carriers)g.stations=[];
  for(const g of plan.groups.filter(g=>g.type==='ATTA'&&g.entry.restraints.length))
    attach(ctx,g.entry,carriers);
}
export function emitCarrier(ctx,branch,g) {
  const a=section(g.entry,ctx.units),b=section(g.exit,ctx.units);
  if(a.odMm!==b.odMm||a.wallThicknessMm!==b.wallThicknessMm)
    ctx.diag('error','CARRIER_SECTION_CONFLICT','One source carrier has different endpoint sections.',g.rows);
  const points=[g.entry,...g.stations.sort((a,b)=>a.t-b.t).map(x=>x.row),g.exit];
  for(let i=1;i<points.length;i++)addSpan(ctx,'PIPE',branch,g.rows,points[i-1],points[i],g.entry,
    {raw:{'PSI116-EXPLICIT-CARRIER':g.entry.ref}});
}

// A carrier-layout "CP" can be an arrive tangent (measured at the preceding
// carrier end). Only reconstruct the corner when BOTH adjacent carriers of
// the same source branch and the stated radius prove the common intersection.
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const unit=(a,b)=>{const l=distance(a,b);return sub(b,a).map(v=>v/l);};
const branchRef=r=>r.ref.replace(/\s+\S+$/,'');
function carrierBend(g,before,after,ctx) {
  const r=g.entry,a=before?.exit,b=after?.entry;
  if(before?.type!=='CARRIER'||after?.type!=='CARRIER'||!same(a.p,r.p)||
     branchRef(a)!==branchRef(b)||same(a.p,b.p))return null;
  const u=unit(before.entry.p,a.p),v=unit(b.p,after.exit.p),d=sub(b.p,a.p);
  const cos=dot(u,v),den=1-cos*cos;
  if(den<1e-8)return null;
  const t=(dot(d,u)-cos*dot(d,v))/den,s=(dot(d,v)-cos*dot(d,u))/den;
  const cp=a.p.map((x,i)=>x+t*u[i]),other=b.p.map((x,i)=>x-s*v[i]);
  const radius=num(r.node,'BendRadius')*ctx.units.distance;
  const take=radius*Math.tan(Math.acos(Math.max(-1,Math.min(1,cos)))/2);
  if(!(radius>0&&t>1&&s>1)||Math.max(distance(cp,other),Math.abs(t-take),Math.abs(s-take))>1e-6)return null;
  return {...g,type:'ELBOW',carrierBend:true,entry:a,exit:b,center:{...r,key:r.key+':INTERSECTION',nodeNumber:null,p:cp,derivedPosition:true},
    rows:[r,...before.rows,...after.rows]};
}
export function resolveCarrierBends(ctx,groups) {
  const route=groups.filter(g=>g.type!=='ATTA');
  return groups.map(g=>{
    if(g.type!=='CARRIER_ELBOW')return g;
    const i=route.indexOf(g),resolved=carrierBend(g,route[i-1],route[i+1],ctx);
    if(!resolved){
      ctx.diag('error','CARRIER_BEND_PORTS_UNRESOLVED','Carrier elbow needs two adjacent same-branch axes, an inlet tangent witness and the stated radius.',g.rows);
      return {...g,type:'UNRESOLVED_CARRIER_ELBOW'};
    }
    ctx.diag('warning','CARRIER_BEND_INTERSECTION','Elbow corner derived from both source carrier axes and stated circular radius; source tangent record unchanged.',resolved.rows);
    return resolved;
  });
}
