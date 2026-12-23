// Only the optional Iso Draw exchange uses these projections. The source
// document, CII, committed TopoFix and original element numbers stay intact.
import { sourceRows } from './xml-cii-weight-spans.js';
import { indexReferences, xyz, valid, same } from './xml-cii-omission-review.js';

const minus=(p,q)=>p.map((x,i)=>x-q[i]);
const plus=(p,q)=>p.map((x,i)=>x+q[i]);
const length=v=>Math.hypot(...v);
const dot=(p,q)=>p.reduce((sum,x,i)=>sum+x*q[i],0);
const cii=([x,y,z])=>[x,z,-y];
const number=row=>Number(row.nodeNumber);
const equalDirection=(p,q)=>length(p)>0 && length(q)>0 &&
  Math.abs(dot(p,q)/(length(p)*length(q))-1)<1e-12;
const close=(p,q)=>length(minus(p,q))<=0.02; // CII coordinate roundoff, mm

function witness(rows,i,refs) {
  const elbow=rows[i],next=rows[i+1],a=refs.get(elbow.reference);
  if(!next || !i || !elbow.branch || a?.TYPE!=='ELBO' || a.ANGL!=='90degree' ||
     !a.OWNER?.startsWith(elbow.branch+'/') || elbow.weight>0) return;
  const start=xyz(a.APOS),corner=xyz(a.POS),end=xyz(a.LPOS);
  if(!same(start,elbow.position)||!valid(corner)||!valid(end)||!valid(next.position))return;
  const u=minus(corner,start),v=minus(end,corner),radius=length(u);
  if(!radius||Math.abs(radius-length(v))>1e-6||Math.abs(dot(u,v))>1e-6)return;
  if(a.RADI && !['0mm',radius+'mm'].includes(a.RADI))return;
  const station=row=>row.type==='ATTA' && refs.get(row.reference)?.OWNER===a.OWNER &&
    refs.get(row.reference)?.TYPE==='ATTA' && same(row.position,xyz(refs.get(row.reference)?.POS));
  if(!(next.type==='PIPE'&&same(next.position,end)) &&
      !(station(next)&&equalDirection(minus(next.position,end),v)))return;
  let j=i-1;
  while(j>0 && station(rows[j])) j--;
  const pipe=rows[j],head=rows[j-1];
  if(!head||pipe.type!=='PIPE'||pipe.endpoint!=='2'||!same(pipe.position,start)||
     !valid(head.position)||!equalDirection(minus(start,head.position),u))return;
  const stations=rows.slice(j+1,i);
  const chain=[head,...stations,elbow];
  if(!chain.slice(1).every((r,k)=>equalDirection(minus(r.position,chain[k].position),u)))return;
  // Short-drop may retain the first number of a coincident source run.
  const aliases=[];
  for(let k=j-1;k>=0&&same(rows[k].position,head.position);k--)aliases.push(number(rows[k]));
  const section=head.type==='PIPE' && head.endpoint==='1' && head.reference===pipe.reference &&
    next.type==='PIPE' && next.endpoint==='1' && elbow.wallMm>0 && elbow.wallMm<elbow.odMm/2 &&
    pipe.wallMm>0 && pipe.wallMm<pipe.odMm/2 && pipe.odMm===elbow.odMm &&
    [head,...stations,next].every(s=>s.odMm===pipe.odMm && s.wallMm===pipe.wallMm)
    ? {pipeMm:pipe.wallMm,elbowMm:elbow.wallMm,odMm:pipe.odMm,pipeReference:pipe.reference}
    : undefined;
  return {section,aliases,branch:elbow.branch,reference:elbow.reference,owner:a.OWNER,radius,start,corner,end,
    head:number(head),tip:number(pipe),stations:stations.map(number),node:number(elbow),next:number(next),
    entry:cii(u),exit:cii(v),outgoing:cii(minus(next.position,start)),lead:cii(minus(start,head.position)),
    offsets:stations.map(s=>cii(minus(s.position,start)))};
}

export function elbowWitnesses(xml,staged) {
  if(!xml||!staged)return [];
  const groups=sourceRows(xml),seen=new Set(),duplicate=new Set();
  for(const row of groups.flat()) {
    if(seen.has(row.reference))duplicate.add(row.reference);
    seen.add(row.reference);
  }
  const refs=indexReferences(staged,seen);
  for(const key of duplicate)refs.delete(key);
  const proofs=[];
  for(const rows of groups) for(const [i,row] of rows.entries()) if(row.type==='ELBO') {
    const proof=witness(rows,i,refs);
    if(proof)proofs.push(proof);
  }
  return proofs;
}

const pipeEdge=e=>e && Object.entries(e.ptr).every(([k,v])=>!v||['restraint','nodename','bend'].includes(k));
const slots=(m,e)=>m.restraints[e.ptr.restraint-1]?.slots||[];
const degree=(m,n)=>m.elements.filter(e=>e.from===n||e.to===n).length;

function plan(m,p) {
  const leaders=m.elements.filter(e=>e.lineName===p.branch&&e.to===p.tip&&p.aliases.includes(e.from));
  if(leaders.length!==1)return;
  const nodes=[leaders[0].from,p.tip,...p.stations,...(p.stations.length?[p.node]:[]),p.next];
  if(!nodes.every(x=>Number.isSafeInteger(x)&&x>0)||new Set(nodes).size!==nodes.length)return;
  const chain=[];
  for(let i=1;i<nodes.length;i++){
    const edges=m.elements.filter(e=>e.lineName===p.branch&&e.from===nodes[i-1]&&e.to===nodes[i]);
    if(edges.length!==1||!pipeEdge(edges[0]))return;
    chain.push(edges[0]);
  }
  const [head,back]=chain, incoming=chain.at(-2),out=chain.at(-1);
  if(!chain.every(e=>e.od===head.od && (!e.ptr.bend||e===incoming))||
     !close(head.delta,p.lead)||!close(out.delta,p.outgoing)||degree(m,incoming.to)!==2||
     m.coords.some(c=>c.node===incoming.to||c.node===p.tip))return;
  const rec=m.bends[incoming.ptr.bend-1];
  if(rec&&(rec.miters>1||rec.radius>0&&Math.abs(rec.radius-p.radius)>1e-6))return;
  if(slots(m,incoming).some(s=>s.node===incoming.to)||slots(m,out).some(s=>s.node===incoming.to))return;
  if(p.stations.length){
    if(!rec||degree(m,p.tip)!==2||slots(m,head).some(s=>s.node!==head.from||s.type!==1)||
       slots(m,back).some(s=>s.node!==back.to)||head.materialNumber!==back.materialNumber)return;
    let offset=[0,0,0];
    for(const [k,e] of chain.slice(1,-1).entries()){
      offset=plus(offset,e.delta);
      if(!close(offset,p.offsets[k]||[0,0,0]))return;
    }
  }
  return {head,back,incoming,out,rec};
}

export function projectIsoElbows(m,proofs,warn) {
  const applied=new Map();
  if(m.izup!==0)return applied;
  for(const p of proofs||[]) {
    const match=plan(m,p);
    if(!match)continue;
    const {head,back,incoming,out,rec}=match;
    if(p.stations.length){
      // The source lists the pipe end before intermediate supports, then
      // repeats it as ELBO. Keep all station positions, including the first.
      back.from=head.from;
      back.delta=plus(head.delta,back.delta);
      const name=m.nodenames[head.ptr.nodename-1]?.from;
      if(name){m.nodeNames ??= new Map();m.nodeNames.set(head.from,name);}
      if(head.ptr.restraint){
        m.restraints.push({slots:[...slots(m,head),...slots(m,back)]});
        back.ptr.restraint=m.restraints.length;
      }
      m.elements=m.elements.filter(e=>e!==head);
      if(head.wall!==back.wall)warn('ISO_SECTION_REVIEW',p.reference+' uses the station pipe wall '+back.wall+' mm. Start section '+head.wall+' mm retained in the CII.');
    }
    incoming.delta=plus(incoming.delta,p.entry);
    out.delta=minus(out.delta,p.entry);
    m.bends.push({...rec,radius:p.radius,points:rec?.points||[],miters:0});
    incoming.ptr.bend=m.bends.length;
    const section=p.section?.odMm===incoming.od && p.section.pipeMm===incoming.wall &&
      p.section.elbowMm===out.wall ? p.section : undefined;
    applied.set(incoming.index,{section,reference:p.reference,owner:p.owner,arrival:p.start,corner:p.corner,
      departure:p.end,radiusMm:p.radius,stations:p.stations,pipeEnd:p.tip,sourceNode:p.node,
      sourceElements:[...new Set([head.index,back.index,incoming.index,out.index])]});
  }
  if(applied.size)warn('ISO_SOURCE_BENDS',applied.size+' right-angle elbows use verified staged tangent points. Review projected axes separately from CII.');
  return applied;
}
