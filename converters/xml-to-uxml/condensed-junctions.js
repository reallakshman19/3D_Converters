import {distance,num,same} from './source.js';
import {along,axis,description,derived,dot,fitting,od,parallel,sizeMatch,sub,unit} from './condensed-fittings.js';
const face=g=>g?.type==='FACE';
const physical=g=>!['FACE','SKIP','OLET_MARKER','ATTA'].includes(g.type);
const routePorts=plans=>plans.flatMap(plan=>plan.groups.filter(physical).flatMap(g=>[
  {g,plan,row:g.entry,u:axis(g),side:'start'},{g,plan,row:g.exit,u:axis(g).map(v=>-v),side:'end'}
]));
function bendCandidate(r,out,radius){
  if(!sizeMatch(r,out.row))return null;
  const cp=along(out.row.p,out.u,-radius);
  return Math.abs(distance(r.p,cp)-radius)<1e-6&&Math.abs(dot(unit(r.p,cp),out.u))<1e-8?cp:null;
}
export function recoverBends(plans,ctx){
  const ports=routePorts(plans);
  for(const plan of plans)for(let i=0;i<plan.groups.length;i++){
    const g=plan.groups[i],r=g.entry;
    if(!face(g)||r.type!=='ELBO')continue;
    const radius=num(r.node,'BendRadius')*ctx.units.distance;
    if(!(radius>1)||!/ELBOW\s+90\s+DEG/i.test(description(r)))continue;
    const before=plan.groups[i-1],after=plan.groups[i+1];
    const incoming=ports.filter(p=>p.side==='end'&&same(p.row.p,r.p)&&sizeMatch(p.row,r));
    if(incoming.length!==1)continue;
    const candidate=ports.filter(p=>p.side==='start'&&p.g.type==='CARRIER'&&p.plan===plan&&
      (after?.type==='CARRIER'?p.g===after:before?.type==='CARRIER'&&p.g===plan.groups[0]))
      .map(p=>({...p,cp:bendCandidate(r,p,radius)})).filter(p=>p.cp&&
        (incoming[0].g.type==='REDUCER'||parallel(unit(r.p,p.cp),incoming[0].u.map(v=>-v))));
    if(candidate.length!==1)continue;
    const q=candidate[0],center=derived(r,q.cp,'CORNER'),a=incoming[0].row;
    ctx.join(r,a);
    plan.groups[i]={...fitting('ELBOW',r,q.row,[r,...incoming[0].g.rows,...q.g.rows]),center,carrierBend:true};
    ctx.diag('warning','CONDENSED_ELBOW_PORTS','90 degree bend has a witnessed inlet, exit carrier and radius intersection.',[r,a,q.row]);
  }
}
function outward(p,c){
  // Reducer endpoints are eccentric; the chord need not be axial, but it
  // must depart the junction in the same direction as its adjoining run.
  return dot(p.u,unit(c,p.row.p))>(p.g.type==='REDUCER'?0.9:0.999999);
}
function teeShape(ports,marker){
  for(const [i,j,k] of [[0,1,2],[0,2,1],[1,2,0]]){
    const a=ports[i],b=ports[j],t=ports[k];
    const cp=a.row.p.map((v,l)=>(v+b.row.p[l])/2),radius=distance(cp,a.row.p);
    if(radius<=1||radius>od(marker)*2||Math.abs(distance(cp,t.row.p)-radius)>1e-6||
      Math.abs(dot(unit(cp,a.row.p),unit(cp,t.row.p)))>1e-8||!ports.every(p=>outward(p,cp)))continue;
    return {a,b,t,cp};
  }
  return null;
}
export function recoverTees(plans,ctx){
  const ports=routePorts(plans).filter(p=>['CARRIER','REDUCER'].includes(p.g.type));
  for(const plan of plans)for(let i=0;i<plan.groups.length;i++){
    const g=plan.groups[i],r=g.entry;
    if(!face(g)||r.connection!=='TEE'||!description(r).includes('TEE EQUAL'))continue;
    const origin=ports.filter(p=>p.plan===plan&&p.side==='start'&&p.g===plan.groups[i+1]&&same(p.row.p,r.p));
    if(origin.length!==1)continue;
    const others=ports.filter(p=>p!==origin[0]&&sizeMatch(r,p.row)&&!same(r.p,p.row.p)&&distance(r.p,p.row.p)<=od(r)*4);
    const candidates=[];
    for(let j=0;j<others.length;j++)for(let k=j+1;k<others.length;k++){
      const t=teeShape([origin[0],others[j],others[k]],r);if(t)candidates.push(t);
    }
    if(candidates.length!==1)continue;
    const {a,b,t,cp}=candidates[0],center=derived(r,cp,'TEE_CENTER');
    ctx.join(r,origin[0].row);
    plan.groups[i]={...fitting('TEE',a.row,b.row,[r,a.row,b.row,t.row]),center,branchPort:t.row,detached:true};
    ctx.diag('warning','CONDENSED_EQUAL_TEE_PORTS','Equal tee centre and three outlets witnessed by opposite run ports and perpendicular equal takeout.',[r,a.row,b.row,t.row]);
  }
}
function adjacent(groups,i,step){
  for(let j=i+step;j>=0&&j<groups.length;j+=step){
    if(groups[j].type!=='SKIP')return groups[j];
  }
  return null;
}
export function recoverOlets(plans,ctx){
  for(const plan of plans){
    const {groups}=plan,markers=groups.filter(g=>g.type==='OLET_MARKER'),candidates=[];
    for(let i=0;i<groups.length;i++){
      const g=groups[i];if(!physical(g)||!['CARRIER','FLANGE'].includes(g.type))continue;
      const prev=adjacent(groups,i,-1);
      if(prev&&same(prev.exit.p,g.entry.p))continue;
      for(const m of markers){
        const j=groups.indexOf(m),before=groups[j-1],after=groups[j+1];
        if(before?.type!=='CARRIER'||after?.type!=='CARRIER'||!same(before.exit.p,m.entry.p)||!same(after.entry.p,m.entry.p))continue;
        const p=m.entry,b=g.entry,l=distance(p.p,b.p);
        if(!(od(b)<od(p)&&l>od(p)/2&&l<2*od(p))||Math.abs(dot(axis(before),unit(p.p,b.p)))>1e-8||!parallel(axis(g),unit(p.p,b.p)))continue;
        candidates.push({m,g});
      }
    }
    for(const {m,g} of candidates){
      if(candidates.filter(x=>x.m===m||x.g===g).length!==1)continue;
      const j=groups.indexOf(m),center=m.entry;
      ctx.join(center,m.exit);
      groups[j]={...fitting('OLET',center,center,m.rows),center,branchPort:g.entry,boundBranchRow:g.entry,detached:true};
      ctx.diag('warning','CONDENSED_OLET_BRANCH','Coincident source header ports and unique radial smaller branch start witness the outlet.',[...m.rows,g.entry]);
    }
  }
}
