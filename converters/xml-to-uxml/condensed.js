import {same} from './source.js';
import {initialPlan,recoverInline,recoverReducers,fitting,sizeMatch} from './condensed-fittings.js';
import {recoverBends,recoverTees,recoverOlets} from './condensed-junctions.js';

export function condensedPlans(source,ctx){
  const plans=source.branches.map(initialPlan);
  recoverInline(plans,ctx);recoverReducers(plans,ctx);
  recoverBends(plans,ctx);recoverTees(plans,ctx);recoverOlets(plans,ctx);
  for(const plan of plans){
    let previous=null;
    for(const g of plan.groups){
      if(g.type==='SKIP'||g.detached)continue;
      if(g.type==='FACE'){
        ctx.diag('error','INCOMPLETE_COMPONENT_PORTS','Condensed source face does not have a uniquely witnessed finite outlet; no fabricated span.',g.rows);
        previous=null;continue;
      }
      if(g.type==='OLET_MARKER'){
        ctx.diag('warning','CONDENSED_OLET_HEADER_ONLY','Header station retained; no unique exported branch outlet.',g.rows);
        ctx.join(g.entry,g.exit);
      }
      if(previous&&same(previous.p,g.entry.p)&&sizeMatch(previous,g.entry))ctx.join(previous,g.entry);
      previous=g.exit;
    }
    plan.groups=plan.groups.filter(g=>!['FACE','SKIP','OLET_MARKER'].includes(g.type));
    // Explicit header continuity for coincident olet port markers, including
    // unused outlet stubs that are absent from this source.
    for(const g of plan.groups.filter(g=>g.type==='OLET')){
      const adjacent=plan.groups.filter(h=>h.type==='CARRIER').flatMap(h=>[h.entry,h.exit]).filter(r=>same(r.p,g.center.p));
      if(adjacent.length===2)for(const r of adjacent)ctx.join(r,g.center);
    }
    plan.groups.push(...plan.attachments.map(r=>fitting('ATTA',r,r,[r])));
    plan.condensed=true;
  }
  ctx.diag('error','CONDENSED_GEOMETRY_REVIEW','Condensed source geometry was reconstructed from measured faces and fitting geometry. Missing source ports/engineering data require review; no analysis release.',[]);
  return plans;
}
