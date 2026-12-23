import { validateUxmlDocument } from '../../vendor/UxmlValidationGate.js';
import { problems } from '../../vendor/uxml-axes/uxml-axes.mjs';
import { sourceBendProjection } from '../uxml-cii/source-bends.js';
import { readSource, distance, num, same, point } from './source.js';
import { occurrences, bendGeometry, routeEnds, isMarker } from './occurrences.js';
import { graphFor, addComponent, addAnchor, addSpan, pipeBetween, inline, branchFitting } from './graph.js';
import { identities, checkNumberedRows, resolveBranchStarts, linkPorts, guardCoincidence } from './connections.js';
import { addSupports } from './supports.js';
import { checkFiniteGeometry } from './geometry-checks.js';
import { isCondensed } from './condensed-fittings.js';
import { condensedPlans } from './condensed.js';
import { hasCarriers, prepareCarriers, emitCarrier, resolveCarrierBends } from './carriers.js';

export const XML_TO_UXML_SCHEMA='psi116-xml-to-uxml/v1';
function bend(ctx,branch,g) {
  const b=bendGeometry(g,ctx.units,ctx.diag);
  if(!b)return;
  const raw={'BEND-RADIUS-MM':b.radius,ANGLE:b.angle,'PSI116-SIF':num(g.center.node,'SIF')};
  const c=addComponent(ctx,'ELBOW',branch,g.rows,g.center,{raw:{...raw,...(g.carrierBend?{'PSI116-CORNER-BASIS':'CARRIER_AXES_RADIUS_INTERSECTION'}:{})}});
  if(g.carrierBend){
    for(const [a,z] of [[g.entry,g.center],[g.center,g.exit]])addSpan(ctx,'PIPE',branch,g.rows,a,z,g.entry,{raw:{'PSI116-ELBOW-OVERLAY':c.id}});
  }
  for(const [role,row] of [['EP1',g.entry],['CP',g.center],['EP2',g.exit]])addAnchor(ctx,c,role,row);
  ctx.bends.push({g,c,b});
}
function emitBranch(ctx,plan) {
  const {branch,groups}=plan, carrierLayout=hasCarriers(branch);
  if(carrierLayout)prepareCarriers(ctx,plan);
  const groupsSeen=new Set(groups.flatMap(g=>g.rows.map(r=>r.key)));
  let prev=null;
  for(const g of groups){
    if(carrierLayout&&g.type==='ATTA')continue;
    if(g.type==='UNRESOLVED_CARRIER_ELBOW'){prev=null;continue;}
    if(g.type==='OLET'&&(!same(g.entry.p,g.center.p)||!same(g.exit.p,g.center.p))){
      ctx.diag('error','OLET_HEADER_PORTS_UNSUPPORTED','Olet requires explicit coincident header-centre roles.',g.rows);continue;
    }
    const [entry,exit]=routeEnds(g);
    if(prev&&!plan.condensed&&!carrierLayout&&entry.index>prev.index+1 &&
       branch.rows.slice(prev.index+1,entry.index).some(r=>!r.p||!groupsSeen.has(r.key))){
      ctx.diag('error','UNRESOLVED_STREAM_BREAK','Skipped incomplete component between endpoints. No connecting pipe inferred.',[prev,entry]);
      prev=null;
    }
    if(prev&&!plan.condensed){
      if(!carrierLayout||same(prev.p,entry.p))pipeBetween(ctx,branch,prev,entry);
      else ctx.diag('error','CARRIER_ROUTE_GAP','No finite explicit carrier or fully witnessed fitting spans this source gap.',[prev,entry]);
    }
    if(g.type==='CARRIER')emitCarrier(ctx,branch,g);
    else if(g.type==='GASKET_EVIDENCE'){
      const c=addComponent(ctx,'UNKNOWN',branch,g.rows,g.entry,{raw:{'PSI116-ZERO-LENGTH-TYPE':'GASKET'}});
      addAnchor(ctx,c,'POS',g.entry);ctx.join(g.entry,g.exit);
    }else if(g.type==='ELBOW')bend(ctx,branch,g);
    else if(g.type==='TEE'||g.type==='OLET'){
      branchFitting(ctx,branch,g);
      if(g.type==='OLET'){ctx.join(entry,g.center);ctx.join(exit,g.center);}
    }else if(!isMarker(g))inline(ctx,branch,g);
    prev=exit;
  }
}
function checkBends(ctx) {
  // The main importers overlay bends on two incident straight corner spans.
  // A valid source radius alone does not prove the two available legs are long enough.
  for(const {g,b,c} of ctx.bends){
    const legs=ctx.edges.filter(e=>e.c.type==='PIPE'&&[e.ra,e.rb].some(r=>ctx.key(r)===ctx.key(g.center)));
    const others=legs.map(e=>ctx.key(e.ra)===ctx.key(g.center)?e.rb.p:e.ra.p);
    if(others.length!==2){ctx.diag('error','BEND_ROUTE_NOT_TWO_PIPES','Elbow has no unique two-leg corner route.',g.rows);continue;}
    const tangent=[g.entry.p,g.exit.p], cp=g.center.p;
    const onRay=(t,p)=>{
      const length=distance(cp,p),take=distance(cp,t);
      return length>0&&distance(t,cp.map((v,i)=>v+(p[i]-v)*take/length))<=0.002;
    };
    const ends=onRay(tangent[0],others[0])&&onRay(tangent[1],others[1])?others:
      onRay(tangent[0],others[1])&&onRay(tangent[1],others[0])?[others[1],others[0]]:null;
    if(!ends||ctx.doc.supports.some(s=>ctx.doc.anchors.some(a=>a.id===s.supportAnchorId&&distance([a.point.x,a.point.y,a.point.z],cp)<=1))){
      ctx.diag('error','BEND_LEG_NOT_QUALIFIED','Source elbow axes or support at its corner prevent qualified reconstruction.',g.rows);continue;
    }
    const projection=sourceBendProjection(b.angle,1,point(cp),tangent.map(point),ends.map(point),0.002);
    const long=ends.every((p,i)=>distance(cp,p)>distance(cp,tangent[i])+1);
    if(!long||Math.abs(b.angle-90)>1e-8){
      if(!Object.hasOwn(projection,'PIPETOOLS-ELBOW-TOLERANCE-MM'))
        ctx.diag('error','BEND_LEG_NOT_QUALIFIED','No exact circular source tangent projection for current importers.',g.rows);
      else Object.assign(c.rawAttributes,projection);
    }
  }
  for(const e of ctx.edges.filter(e=>e.c.type==='PIPE')){
    const ends=[e.ra,e.rb].map(r=>ctx.bends.find(b=>ctx.key(b.g.center)===ctx.key(r)));
    if(ends.every(Boolean)){
      const setback=ends.reduce((s,b)=>s+b.b.radius*Math.tan(b.b.angle*Math.PI/360),0);
      if(e.length-setback<=1)ctx.diag('error','ADJACENT_BENDS_OVERLAP','Adjacent source bends leave no qualified straight remainder.',[e.ra,e.rb]);
    }
  }
}
function validate(ctx) {
  if(!ctx.doc.segments.length)ctx.diag('error','NO_PHYSICAL_SEGMENTS','No finite physical piping segments were reconstructed.',[]);
  const gate=validateUxmlDocument(ctx.doc);
  for(const d of gate.blockers)ctx.diag('error',d.code,d.message,[]);
  for(const message of problems(ctx.doc))ctx.diag('error','UXML_AXES_CONTRACT',message,[]);
}
export function convertPsi116ToUxml(xml,{sourceName='model.xml',sha256,missingLengthUnit='mm'}={}) {
  const diagnostics=[],diag=(severity,code,message,rows)=>diagnostics.push({severity,code,message,sourceRecords:rows.map(r=>r.key)});
  let doc=null;
  try{
    if(!/^[a-f0-9]{64}$/i.test(sha256||''))throw Error('Measured input SHA-256 required.');
    const source=readSource(xml,missingLengthUnit);
    doc=graphFor(source,xml,sourceName,sha256);
    if(source.units.assumed||source.fragment){
      doc.header.reviewLengthUnit=source.units.assumed;
      diag('error','FRAGMENT_GEOMETRY','Incomplete PSI116 envelope. '+(source.units.assumed?'Length and OD interpreted as '+source.units.assumed+'. Process, mass and support values retained in source only.':'Unqualified namespace.'),[]);
    }
    const ids=identities(),ctx={doc,units:source.units,diag,...ids,edges:[],portRows:[],bends:[]};
    checkNumberedRows(source.branches,diag);
    const condensed=isCondensed(source);
    const plans=condensed?condensedPlans(source,ctx):source.branches.map(branch=>({branch,groups:resolveCarrierBends(ctx,occurrences(branch,diag))}));
    if(!condensed)resolveBranchStarts(plans,ctx);
    for(const plan of plans)emitBranch(ctx,plan);
    if(!source.units.assumed)addSupports(ctx,plans);
    // These identities come from witnessed stream links, not coordinate proximity.
    if(!condensed&&diagnostics.some(d=>d.severity==='error'))for(const a of doc.anchors)if(a.sourceRecordKey)
      a.meta={...a.meta,psiStationId:ctx.key({key:a.sourceRecordKey})};
    linkPorts(ctx);guardCoincidence(ctx);checkFiniteGeometry(ctx);checkBends(ctx);
    validate(ctx);
    // Raw source is carried in the source snapshot, including unprojected SIF,
    // materials and other unsupported native fields. Do not claim solver qualification.
    diag('warning','SOURCE_DATA_LIMITS','PSI116 material IDs, SIF codes and unsupported source fields retained as source evidence; no code allowables, material grade or nominal bore inferred. Physical OD is carried explicitly; review nominal size display.',[]);
  }catch(e){diag('error','XML_TO_UXML_REJECTED',e.message,[]);}
  const releaseBlocked=diagnostics.some(d=>d.severity==='error');
  if(doc)doc.diagnostics=diagnostics;
  const summary={components:doc?.components.length||0,anchors:doc?.anchors.length||0,segments:doc?.segments.length||0,supports:doc?.supports.length||0,
    elbows:doc?.components.filter(c=>c.type==='ELBOW').length||0,errors:diagnostics.filter(d=>d.severity==='error').length,warnings:diagnostics.filter(d=>d.severity==='warning').length};
  return {schema:XML_TO_UXML_SCHEMA,doc,diagnostics,summary,releaseBlocked,sourceName,sha256};
}
