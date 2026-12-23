import { createUxmlDocument } from '../../vendor/UxmlTypes.js';
import { axesBlock } from '../../vendor/uxml-axes/uxml-axes.mjs';
import { distance, num, point, processAttrs, section, same } from './source.js';

export function graphFor(source,xml,sourceName,hash) {
  return createUxmlDocument({
    schemaVersion:'uxml-topology-v1',profile:'UXML-TOPOLOGY-FULL',
    header:{modelId:sourceName,createdBy:'xml-to-uxml',purpose:'cross-repo-piping-exchange',axes:axesBlock('PSI116','+Z')},
    units:{coordinates:'MM',bore:'MM',length:'MM',weight:'KG',pressure:'kPa',temperature:'C',rotation:'DEGREES'},
    adapter:{name:'xml-to-uxml',version:'1',schema:'piping-adapter/v1',idNamespace:'PSI116'},
    sources:[{id:'PSI116',format:'PSI116',name:sourceName,hash,sourceText:xml,role:'PRIMARY'}],
    pipelines:source.branches.map(b=>({id:'B'+b.index,name:b.name,lineKey:b.name,sourceRefs:['PSI116']})),
  });
}
const valid = g => g.odMm>0 && g.wallThicknessMm>0 && 2*g.wallThicknessMm<g.odMm;
const rkey = r=>r.key;
export function addComponent(ctx,type,branch,rows,representative,extra={}) {
  const {doc,units,diag}=ctx, geometry=section(representative,units);
  if(type!=='SUPPORT'&&!valid(geometry))diag('error','SECTION_NOT_STATED','Positive source OD and wall are required; no schedule or wall was guessed.',rows);
  const id='PSI:B'+branch.index+':C'+(doc.components.length+1);
  const raw={...processAttrs(branch,representative,units),'PSI116-RECORD-KEYS':rows.map(rkey),
    'PSI116-REFS':rows.map(r=>r.ref),'PSI116-SIF-RECORDS':rows.map(r=>({key:r.key,sif:num(r.node,'SIF')})),'PIPELINE-REFERENCE':'B'+branch.index,'PSI116-BORE-BASIS':'SOURCE_OUTSIDE_DIAMETER_MM',...extra.raw};
  const attr={...geometry,...extra.geometry};
  const c={id,type,normalizedType:type,name:representative.name||id,lineKey:branch.name,pipelineRef:'B'+branch.index,
    sourceRefs:['PSI116'],refNo:representative.ref,bore:geometry.odMm,boreUnit:'MM',rawAttributes:raw,
    normalized:{type},derived:{bore:geometry.odMm,sourceAnchorRolesExplicit:true,engineeringGeometry:attr},
    anchorIds:[],portIds:[],segmentIds:[],confidence:'EXACT_SOURCE',diagnostics:[]};
  if(extra.geometry?.branchOdMm)c.branchBore=extra.geometry.branchOdMm;
  doc.components.push(c);
  return c;
}
export function addAnchor(ctx,c,role,r) {
  const id=c.id+':'+role;
  ctx.doc.anchors.push({id,componentId:c.id,role,point:point(r.p),sourceField:r.derivedPosition?'Derived from witnessed source geometry':'Position',
    nodeNumber:r.nodeNumber===null?'':String(r.nodeNumber),sourceRefs:['PSI116'],sourceRecordKey:r.key,confidence:r.derivedPosition?'DERIVED':'EXACT_SOURCE'});
  c.anchorIds.push(id);
  return id;
}
export function addPort(ctx,c,role,r) {
  const anchor=addAnchor(ctx,c,role,r);
  const portRole=c.type==='TEE'?({EP1:'TEE_RUN_IN',EP2:'TEE_RUN_OUT',BP:'TEE_BRANCH_OUT'}[role]):
    c.type==='OLET'?({EP1:'OLET_HEADER_TAP',EP2:'OLET_BRANCH_OUT'}[role]):c.type+'_END_'+(role==='EP1'?1:2);
  const p={id:c.id+':'+portRole,componentId:c.id,anchorId:anchor,role:portRole,
    bore:role==='BP'?c.branchBore:c.bore,connectsTo:'ENDPOINT',maxDegree:1,diagnostics:[]};
  ctx.doc.ports.push(p);c.portIds.push(p.id);
  ctx.portRows.push({p,row:r});
  return anchor;
}
export function addSegment(ctx,c,type,a,b,ra,rb) {
  const id=c.id+':SEG'+(c.segmentIds.length+1);
  const len=distance(ra.p,rb.p);
  if(len<=1)ctx.diag('error','SPAN_UNDER_CONSUMER_TOLERANCE','Finite span '+len+' mm cannot safely be represented in both current main importers.',[ra,rb]);
  ctx.doc.segments.push({id,componentId:c.id,type,startAnchorId:a,endAnchorId:b,bore:c.bore,length:len,lengthUnit:'MM',diagnostics:[]});
  c.segmentIds.push(id);
  ctx.edges.push({c,ra,rb,length:len});
}
export function addSpan(ctx,type,branch,rows,a,b,sectionRow,extra={}) {
  const c=addComponent(ctx,type,branch,rows,sectionRow,extra);
  const start=addPort(ctx,c,'EP1',a),end=addPort(ctx,c,'EP2',b);
  addSegment(ctx,c,type==='PIPE'?'PIPE_AXIS':type+'_AXIS',start,end,a,b);
  return c;
}
export function pipeBetween(ctx,branch,a,b) {
  if(same(a.p,b.p)){
    if(a.nodeNumber>0&&b.nodeNumber>0&&a.nodeNumber!==b.nodeNumber)ctx.diag('warning','STREAM_ENDPOINT_ALIAS','Consecutive source ports share the exact station; source node numbers retained in evidence.',[a,b]);
    ctx.join(a,b);return;
  }
  const s=section(a,ctx.units),t=section(b,ctx.units);
  const marker=r=>['BRAN','ATTA','PIPE',''].includes(r.type);
  const owner=marker(a)===marker(b)?a:marker(a)?a:b;
  if(marker(a)===marker(b)&&valid(s)&&valid(t)&&(Math.abs(s.odMm-t.odMm)>1e-6||Math.abs(s.wallThicknessMm-t.wallThicknessMm)>1e-6)){
    ctx.diag('error','IMPLICIT_SECTION_CONFLICT','Implicit pipe ends specify different sections without a reducer.',[a,b]);
  }
  const span=addSpan(ctx,'PIPE',branch,[a,b],a,b,owner);
  // A zero instrument outlet is not a usable OD. Save the two bracketing
  // observations for review only. Never change the strict conversion.
  const entry=branch.rows[a.index-1];
  if(owner===a && a.type==='INST' && a.endpoint===2 && a.ref && entry?.type==='INST'
    && entry.endpoint===1 && entry.ref===a.ref && branch.rows[a.index+1]===b
    && s.odMm===0 && t.odMm>0 && section(entry,ctx.units).odMm===t.odMm
    && b.type==='RIGID' && entry.p && !same(entry.p,a.p)){
    span.rawAttributes['PSI116-BRACKETING-OD']={odMm:t.odMm,sourceRecords:[entry.key,b.key]};
  }
}
export function inline(ctx,branch,g) {
  const {entry:a,exit:b}=g, geometry={}, raw={};
  const massRows=g.massOwner?[g.massOwner]:g.rows;
  if(g.massOwner)raw['PSI116-CONDENSED-MASS-OWNER']=g.massOwner.key;
  const span=(type,left,right,owner,extra)=>{
    const c=addSpan(ctx,type,branch,g.rows,left,right,owner,extra);
    if(g.massOwner){c.refNo=g.massOwner.ref;c.confidence='DERIVED';if(g.massOwner.name)c.name=g.massOwner.name;}
    return c;
  };
  const weights=ctx.units.assumed?[]:[...new Set(massRows.map(r=>num(r.node,'Weight')).filter(v=>v!==null&&v!==0))];
  if(weights.length>1||weights.some(v=>v<0))ctx.diag('error','WEIGHT_OWNER_CONFLICT','Unclear inline component mass ownership.',g.rows);
  if(weights.length===1)raw.WEIGHT=weights[0];
  else if(!ctx.units.assumed&&massRows.every(r=>num(r.node,'Weight')===0))raw.WEIGHT=0;
  if(g.type==='REDUCER'){
    const end=section(b,ctx.units);
    if(!valid(end))ctx.diag('error','REDUCER_OUTLET_SECTION_MISSING','Reducer needs a physical outlet OD and wall.',g.rows);
    geometry.reducerSmallOdMm=Math.min(section(a,ctx.units).odMm??Infinity,end.odMm??Infinity);
    // Existing reverse writer and consumers use large-to-small EP1/EP2.
    if(section(a,ctx.units).odMm<end.odMm)return span(g.type,b,a,b,{raw,geometry:{...geometry,reducerSmallWallThicknessMm:section(a,ctx.units).wallThicknessMm}});
    geometry.reducerSmallWallThicknessMm=end.wallThicknessMm;
  }
  if(['RIGID','INSTRUMENT','COUPLING'].includes(g.type))raw['PSI116-RIGID-TYPE']=g.type;
  const c=span(['INSTRUMENT','COUPLING'].includes(g.type)?'RIGID':g.type||'UNKNOWN',a,b,a,{raw,geometry});
  return c;
}
export function branchFitting(ctx,branch,g) {
  const {entry:a,exit:b,center:m,branchPort:t}=g;
  const header=section(m,ctx.units), stated=section(t,ctx.units);
  const bs=section(g.boundBranchRow||t,ctx.units);
  if(g.boundBranchRow&&valid(stated)&&valid(bs)&&
    (Math.abs(stated.odMm-header.odMm)>1e-6||Math.abs(stated.wallThicknessMm-header.wallThicknessMm)>1e-6)&&
    (Math.abs(stated.odMm-bs.odMm)>1e-6||Math.abs(stated.wallThicknessMm-bs.wallThicknessMm)>1e-6))
    ctx.diag('error','BRANCH_SECTION_CONFLICT','Outlet port and its witnessed branch disagree on physical section.',[t,g.boundBranchRow]);
  if(g.type==='TEE'&&valid(bs)&&(Math.abs(header.odMm-bs.odMm)>1e-6||Math.abs(header.wallThicknessMm-bs.wallThicknessMm)>1e-6))
    ctx.diag('warning','REDUCING_TEE_CONSUMER_REVIEW','Distinct branch section is preserved; confirm reducing tee arm section in downstream analysis before solving.',g.rows);
  if(g.type==='TEE'&&(Math.abs(distance(a.p,m.p)+distance(m.p,b.p)-distance(a.p,b.p))>0.002||Math.min(distance(a.p,m.p),distance(m.p,b.p),distance(m.p,t.p))<=1))
    ctx.diag('error','TEE_PORT_GEOMETRY_UNQUALIFIED','Tee needs a finite straight main run through its centre and a finite branch arm.',g.rows);
  if(!valid(bs))ctx.diag('error','BRANCH_SECTION_MISSING','Branch port needs its declared section.',g.rows);
  const c=addComponent(ctx,g.type,branch,g.boundBranchRow?[...g.rows,g.boundBranchRow]:g.rows,g.type==='OLET'?(g.boundBranchRow||t):m,
    {geometry:{branchOdMm:bs.odMm,branchWallThicknessMm:bs.wallThicknessMm}});
  if(g.detached){c.refNo=m.ref;c.confidence='DERIVED';}
  if(g.type==='OLET')c.derived.engineeringGeometry.headerOdMm=header.odMm;
  const cp=addAnchor(ctx,c,'CP',m);
  if(g.type==='TEE'){
    const aa=addPort(ctx,c,'EP1',a),bb=addPort(ctx,c,'EP2',b),tt=addPort(ctx,c,'BP',t);
    addSegment(ctx,c,'TEE_MAIN_RUN',aa,bb,a,b);
    addSegment(ctx,c,'TEE_BRANCH',cp,tt,m,t);
  } else {
    // Olet header route is split at its centre. The finite outlet is a separate span.
    const aa=addPort(ctx,c,'EP1',m),bb=addPort(ctx,c,'EP2',t);
    ctx.portRows.at(-2).oletTap=true;
    addAnchor(ctx,c,'BP',t);
    addSegment(ctx,c,'OLET_BRANCH',aa,bb,m,t);
  }
  return c;
}
