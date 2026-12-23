// Union only witnessed stream adjacency or explicitly identified cross-branch ports.
import { distance, same } from './source.js';

export function identities() {
  const parents=new Map();
  const root=k=>{let p=k;while(parents.has(p)&&parents.get(p)!==p)p=parents.get(p);
    let q=k;while(parents.has(q)&&parents.get(q)!==p){const next=parents.get(q);parents.set(q,p);q=next;}return p;};
  return {key:r=>root(r.key),join:(a,b)=>{const x=root(a.key),y=root(b.key);if(x!==y)parents.set(y,x);}};
}
export function checkNumberedRows(branches,diag) {
  const numbers=new Map();
  for(const r of branches.flatMap(b=>b.rows)){
    if(!(r.nodeNumber>0)||!r.p)continue;
    const before=numbers.get(r.nodeNumber);
    if(before&&!same(before.p,r.p))diag('error','NODE_POSITION_CONFLICT','Positive node '+r.nodeNumber+' has conflicting source coordinates.',[before,r]);
    if(!before)numbers.set(r.nodeNumber,r);
  }
}
function resolveClosure(r,ends,ctx){
  const matches=ends.filter(t=>t!==r&&t.nodeNumber===r.nodeNumber&&same(t.p,r.p));
  if(r.nodeNumber>0&&matches.length===1)ctx.join(r,matches[0]);
  else ctx.diag('error','UNRESOLVED_CLOS','CLOS has no unique declared same-number/same-position endpoint.',[r]);
}
export function resolveBranchStarts(plans,ctx) {
  const taps=new Map(),ends=[];
  for(const plan of plans)for(const g of plan.groups){
    if(g.center&&g.branchPort&&g.center.nodeNumber>0){
      const list=taps.get(g.center.nodeNumber)||[];list.push(g);taps.set(g.center.nodeNumber,list);
    }
    for(const row of [g.entry,g.exit])if(row.connection&&row.nodeNumber>0&&!ends.includes(row))ends.push(row);
  }
  // Explicit BRAN ends on different branches with the same positive node
  // number and position witness a continuation, unlike proximity welding.
  const boundaries=plans.flatMap(({groups})=>[groups[0],groups.at(-1)].filter(g=>g?.type==='BRAN'&&g.entry.connection==='BRAN').map(g=>g.entry));
  for(const a of new Set(boundaries)){
    if(a.endpoint!==2||!(a.nodeNumber>0))continue;
    const matches=boundaries.filter(b=>b!==a&&b.branch!==a.branch&&b.endpoint===1&&b.nodeNumber===a.nodeNumber&&same(a.p,b.p));
    if(matches.length===1&&boundaries.filter(b=>b.endpoint===2&&b.nodeNumber===a.nodeNumber&&same(a.p,b.p)).length===1)ctx.join(a,matches[0]);
    else if(matches.length)ctx.diag('error','BRANCH_CONTINUATION_AMBIGUOUS','Numbered BRAN continuation has multiple possible endpoints.',[a,...matches]);
  }
  for(const {groups} of plans){
    for(const g of groups){
      const r=g.entry;
      if(g.exit!==r&&g.exit.connection==='CLOS')resolveClosure(g.exit,ends,ctx);
      if(!['TEE','OLET','CLOS'].includes(r.connection))continue;
      const targets=(taps.get(r.nodeNumber)||[]).filter(t=>t.center.branch!==r.branch&&same(t.center.p,r.p));
      if(targets.length===1&&r.connection!=='CLOS'){
        const target=targets[0],tap=target.branchPort;
        if(g.type!=='BRAN'){ctx.diag('error','BRANCH_MARKER_REQUIRED','Branch takeoff must be an explicit BRAN marker.',[r]);continue;}
        // Preserve original source record; physical branch begins at the stated outlet.
        if(target.boundBranchRow){ctx.diag('error','BRANCH_PORT_REUSED','More than one branch claims the same source outlet.',[r,target.boundBranchRow]);continue;}
        target.boundBranchRow=r;
        const bound={...r,p:tap.p,key:r.key+':OUTLET'};
        g.entry=bound;g.exit=bound;ctx.join(bound,tap);
        ctx.diag('warning','BRANCH_OUTLET_PROJECTION','Declared branch marker binds to the witnessed finite outlet port; original centre position retained in source.',[r,tap]);
      }else if(r.connection==='CLOS'){
        resolveClosure(r,ends,ctx);
      }else ctx.diag('error','UNRESOLVED_BRANCH_PORT','Branch takeoff has no unique matching source outlet.',[r]);
    }
  }
}
export function linkPorts(ctx) {
  const byIdentity=new Map();
  for(const item of ctx.portRows){
    const id=ctx.key(item.row),list=byIdentity.get(id)||[];list.push(item);byIdentity.set(id,list);
  }
  for(const all of byIdentity.values()){
    const list=all.filter(item=>!item.oletTap);
    if(list.length===2){
      const [a,b]=list;
      if(!same(a.row.p,b.row.p))ctx.diag('error','PORT_COORDINATE_CONFLICT','Witnessed ports disagree in position.',[a.row,b.row]);
      else {a.p.connectsTo=b.p.id;b.p.connectsTo=a.p.id;}
    }else if(list.length>2)ctx.diag('error','PORT_DEGREE_UNSUPPORTED','Multiple physical ports share an identity without a fully represented fitting.',list.map(x=>x.row));
  }
}
export function guardCoincidence(ctx) {
  // Legacy consumers merge <=1 mm. Refuse distinct physical route vertices in that envelope.
  // Use a grid (27 adjacent buckets) rather than a quadratic scan for plant files.
  const seen=new Map(), examined=new Set();
  for(const {row} of ctx.portRows){
    if(examined.has(row.key))continue;examined.add(row.key);
    const cell=row.p.map(Math.floor);
    for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
      const near=seen.get([cell[0]+x,cell[1]+y,cell[2]+z].join(','))||[];
      for(const other of near)if(ctx.key(row)!==ctx.key(other)&&distance(row.p,other.p)<=1)
        ctx.diag('error','UNWITNESSED_NEAR_NODES','Independent route vertices are within the current importers’ 1 mm weld tolerance.',[other,row]);
    }
    const key=cell.join(','),list=seen.get(key)||[];list.push(row);seen.set(key,list);
  }
}
