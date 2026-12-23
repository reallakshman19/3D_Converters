// The condensed PIPE AUTO writer retains one face of inline components.
// The adjacent station, not an assumed piping-class length, is its second face.
import {distance, num, same, value} from './source.js';
import {carrierPair} from './carriers.js';

export const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
export const unit=(a,b)=>sub(b,a).map(v=>v/distance(a,b));
export const along=(p,u,t)=>p.map((v,i)=>v+t*u[i]);
export const od=r=>num(r.node,'OutsideDiameter');
export const description=r=>value(r.node,'DTXR_POS').trim();
export const INLINE={FLAN:'FLANGE',GASK:'GASKET',VALV:'VALVE'};
export const fitting=(type,entry,exit,rows)=>({type,entry,exit,rows});
export const derived=(r,p,key)=>({...r,p,key:r.key+':'+key,nodeNumber:null,derivedPosition:true});
export const axis=g=>unit(g.entry.p,g.exit.p);
export const parallel=(u,v)=>dot(u,v)>0.999999;
export const sizeMatch=(a,b)=>od(a)>0&&od(a)===od(b);
export const finite=(a,b)=>distance(a.p,b.p)>1;

export function isCondensed(source){
  // Limit to the explicit automatic-carrier/condensed-face dialect, never
  // reinterpret ordinary PSI116 incomplete port streams.
  return source.units.distance===1&&source.units.bore===1&&source.branches.every(b=>b.rows.some((_,i)=>carrierPair(b.rows,i))&&
    b.rows.every(r=>r.p&&(['PIPE','ATTA','BRAN','OLET','ELBO','REDU',...Object.keys(INLINE)].includes(r.type)))&&
    b.rows.filter(r=>r.type==='PIPE').every(r=>r.ref.startsWith('PIPE AUTO '+b.name+'/'))&&
    b.rows.filter(r=>INLINE[r.type]).every(r=>r.endpoint===1&&description(r))&&
    b.rows.filter(r=>r.type==='ELBO').every(r=>r.endpoint===0)&&
    b.rows.filter(r=>r.type==='REDU').every(r=>r.endpoint===2)&&
    b.rows.filter(r=>r.type==='BRAN').every(r=>r.endpoint===1&&r.connection==='TEE'&&description(r).includes('TEE EQUAL')))&&
    source.branches.some(b=>b.rows.some(r=>INLINE[r.type]));
}
export function initialPlan(branch){
  const route=branch.rows.filter(r=>r.type!=='ATTA'),groups=[];
  for(let i=0;i<route.length;i++){
    const r=route[i],n=route[i+1];
    if(carrierPair(route,i)){groups.push(fitting('CARRIER',r,n,[r,n]));i++;}
    else if(r.type==='OLET'&&n?.type==='OLET'&&r.ref===n.ref&&r.endpoint===1&&n.endpoint===2&&same(r.p,n.p)){
      groups.push(fitting('OLET_MARKER',r,n,[r,n]));i++;
    }else groups.push(fitting('FACE',r,r,[r]));
  }
  return {branch,groups,attachments:branch.rows.filter(r=>r.type==='ATTA')};
}
const face=g=>g?.type==='FACE';
const inlineFace=g=>face(g)&&INLINE[g.entry.type];
const routeDirection=(groups,i,step)=>{
  for(let j=i+step;j>=0&&j<groups.length;j+=step){
    const g=groups[j];
    if(g.type==='CARRIER'||Object.values(INLINE).includes(g.type))return axis(g);
    if(!inlineFace(g))return null;
  }
  return null;
};
function aliasValve(groups,i,ctx){
  const g=groups[i],r=g.entry;
  if(!face(g)||r.type!=='VALV')return;
  const candidates=[i-1,i+1].filter(j=>{
    const c=groups[j],next=groups[Math.max(i,j)+1];
    return c?.type==='CARRIER'&&same(c.entry.p,r.p)&&sizeMatch(c.entry,r)&&
      next&&same(c.exit.p,next.entry.p)&&sizeMatch(r,next.entry);
  });
  if(candidates.length!==1)return;
  const j=candidates[0],c=groups[j];
  ctx.join(r,c.entry);
  groups[j]={...c,type:'VALVE',entry:r,rows:[r,...c.rows],carrierAlias:true,massOwner:r};
  groups[i]={...g,type:'SKIP'};
  ctx.diag('warning','CONDENSED_RIGID_CARRIER_ALIAS','Valve uses its explicitly coincident paired carrier endpoints; no duplicate pipe span.',[r,...c.rows]);
  if(/ANGLE CONTROL VALVE/i.test(description(r)))
    ctx.diag('warning','CONDENSED_ANGLE_VALVE_CHORD','Angle valve is represented by the original endpoint chord only; internal body geometry is not stated.',[r,...c.rows]);
}
export function recoverInline(plans,ctx){
  for(const plan of plans){
    for(let i=0;i<plan.groups.length;i++)aliasValve(plan.groups,i,ctx);
    const groups=plan.groups=plan.groups.filter(g=>g.type!=='SKIP');
    for(let i=0;i<groups.length;i++){
      const g=groups[i],r=g.entry;
      if(!inlineFace(g))continue;
      const next=groups[i+1],b=next?.entry;
      if(!b||!(inlineFace(next)||['CARRIER','VALVE'].includes(next.type))||!sizeMatch(r,b)||!finite(r,b))continue;
      // HEAD starts a physical source subbranch; a preceding incomplete
      // terminal fitting does not authorize joining it to another run.
      if(next.type==='CARRIER'&&/ HEAD$/.test(b.ref))continue;
      const u=unit(r.p,b.p);
      const directions=[routeDirection(groups,i,-1),routeDirection(groups,i,1)].filter(Boolean);
      // An angle valve has a diagonal carrier chord, not the direction of
      // its inlet flange. Two consecutive source fitting-face vectors on
      // the same diameter also independently witness the local axis.
      const prior=groups[i-1],following=groups[i+2];
      if(inlineFace(prior)&&sizeMatch(prior.entry,r)&&finite(prior.entry,r))
        directions.push(unit(prior.entry.p,r.p));
      if(inlineFace(next)&&following&&sizeMatch(b,following.entry)&&finite(b,following.entry))
        directions.push(unit(b.p,following.entry.p));
      // The face-to-face vector must agree with an adjacent directed carrier.
      // No span between unrelated branches solely because they are close.
      if(!directions.some(v=>parallel(u,v))||distance(r.p,b.p)>od(r)*10)continue;
      groups[i]={...fitting(INLINE[r.type],r,b,[r,b]),massOwner:r};
      ctx.diag('warning','CONDENSED_INLINE_FACE','Inline outlet witnessed by the next ordered face and carrier direction.',[r,b]);
    }
  }
}
function reducerShape(r,a,b,u,ctx){
  const dr=Math.abs(od(a)-od(b))*ctx.units.bore/2,alpha=num(r.node,'AlphaAngle');
  if(!(dr>0&&alpha>0&&alpha<90))return false;
  const delta=sub(b.p,a.p),axial=dot(delta,u),off=Math.sqrt(Math.max(0,dot(delta,delta)-axial*axial));
  return axial>1&&Math.abs(Math.atan2(dr,axial)*180/Math.PI-alpha)<0.002&&
    (description(r).includes('ECCENTRIC')?Math.abs(off-dr)<0.11:off<0.11);
}
function reducerOutlet(plans,r,a,u,ctx){
  const matches=plans.flatMap(p=>p.groups).filter(g=>['CARRIER','FLANGE','VALVE'].includes(g.type)||face(g)&&['ELBO','BRAN','FLAN'].includes(g.entry.type))
    .map(g=>g.entry).filter(b=>b!==r&&same(b.p,r.p)&&reducerShape(r,a,b,u,ctx));
  if(matches.length)return matches.every(b=>sizeMatch(matches[0],b))?matches[0]:null;
  // A terminal eccentric reducer may enter an equal tee whose outlet diameter
  // is explicit. Its taper and offset independently identify the outlet OD.
  const tees=plans.flatMap(p=>p.groups).filter(g=>face(g)&&g.entry.connection==='TEE'&&description(g.entry).includes('TEE EQUAL'))
    .map(g=>g.entry).filter(b=>distance(r.p,b.p)<=od(b)*4&&reducerShape(r,a,{...b,p:r.p},u,ctx));
  return tees.length===1?derived(tees[0],r.p,r.key+':REDUCER_OUTLET'):null;
}
export function recoverReducers(plans,ctx){
  const flanges=plans.flatMap(p=>p.groups).filter(g=>g.type==='FLANGE');
  for(const {groups} of plans)for(let i=0;i<groups.length;i++){
    const g=groups[i],r=g.entry,before=groups[i-1];
    if(!face(g)||r.type!=='REDU'||!before)continue;
    let a=before.exit,u;
    if(before.type==='CARRIER')u=axis(before);
    else if(inlineFace(before)&&a.type==='FLAN'){
      // A missing inlet is located by repeated identical source flange
      // face lengths, then independently checked against the reducer taper.
      const lengths=flanges.filter(f=>sizeMatch(f.entry,a)&&description(f.entry)===description(a)).map(f=>distance(f.entry.p,f.exit.p));
      const prior=groups[i-2];
      if(!lengths.length||lengths.some(l=>Math.abs(l-lengths[0])>0.001)||!prior||!['GASKET','CARRIER'].includes(prior.type))continue;
      u=axis(prior);a=derived(a,along(a.p,u,lengths[0]),'REDUCER_INLET');
    }else continue;
    if(!sizeMatch(a,r))continue;
    const b=reducerOutlet(plans,r,a,u,ctx);
    if(!b)continue;
    const outlet=derived(b,r.p,r.key+':OUTLET');
    // Bind to the original measured outlet coordinate; outlet section comes
    // from its witnessed adjoining component, not the reducer's inlet OD.
    if(same(b.p,r.p))ctx.join(outlet,b);
    ctx.join(outlet,r);
    if(before.type!=='CARRIER')groups[i-1]={...fitting('FLANGE',before.entry,a,[before.entry,r]),massOwner:before.entry};
    groups[i]={...fitting('REDUCER',a,outlet,[r,a,b]),massOwner:r};
    ctx.diag('warning','CONDENSED_REDUCER_PORTS','Reducer inlet, eccentric taper and outlet section reconstructed from source faces/adjacent section.',[r,a,b]);
  }
}
