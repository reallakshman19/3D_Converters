// Reject backtracking/overlapping carriers and unrelated vertices that consumers
// would otherwise treat as one pipe. Broad-phase sweep only compares nearby AABBs.
import { distance } from './source.js';

const bounds=e=>[0,1,2].map(i=>[Math.min(e.ra.p[i],e.rb.p[i]),Math.max(e.ra.p[i],e.rb.p[i])]);
const boxesOverlap=(a,b)=>a.every(([lo,hi],i)=>lo<=b[i][1]+1&&hi>=b[i][0]-1);
function projection(p,e){
  const d=e.rb.p.map((v,i)=>v-e.ra.p[i]);
  const t=d.reduce((sum,v,i)=>sum+v*(p[i]-e.ra.p[i]),0)/(e.length*e.length);
  return {s:t*e.length,off:distance(p,e.ra.p.map((v,i)=>v+t*d[i]))};
}
function unsafe(a,b,ctx){
  const pa=projection(b.ra.p,a),pb=projection(b.rb.p,a);
  if(pa.off<=1&&pb.off<=1&&Math.min(a.length,Math.max(pa.s,pb.s))-Math.max(0,Math.min(pa.s,pb.s))>1)
    return 'FINITE_SPAN_OVERLAP';
  for(const [r,p] of [[b.ra,pa],[b.rb,pb]])if(p.off<=1&&p.s>1&&p.s<a.length-1&&ctx.key(r)!==ctx.key(a.ra)&&ctx.key(r)!==ctx.key(a.rb))
    return 'UNWITNESSED_INTERIOR_CONNECTION';
  return null;
}
export function checkFiniteGeometry(ctx){
  const spans=ctx.edges.filter(e=>e.length>1).map(e=>({e,b:bounds(e)})).sort((x,y)=>x.b[0][0]-y.b[0][0]);
  let active=[];
  for(const next of spans){
    active=active.filter(x=>x.b[0][1]+1>=next.b[0][0]);
    for(const prior of active){
      if(prior.e.c.id===next.e.c.id||!boxesOverlap(prior.b,next.b))continue;
      const code=unsafe(prior.e,next.e,ctx)||unsafe(next.e,prior.e,ctx);
      if(code)ctx.diag('error',code,'Overlapping or unproven interior connection between distinct source components.',[prior.e.ra,prior.e.rb,next.e.ra,next.e.rb]);
    }
    active.push(next);
  }
}
