// The V14->V11 adapter deliberately normalizes default/rigid stiffness markers.
// Only these exact active-slot pairs may be restored to original native
// authority in the review UXML. Never use the adapter's approximate matching.
// Source: converters/scripts/cii_v11_v14_format.py and
// converters/scripts/cii_v11_v14_records.py (_convert_restraint...).
import {readCiiVersion} from '../../../converters/uxml-cii/cii-reader.js';
const MARKERS=new Map([[1.75120e12,1.75127e12],[9.419142e19,9.41952e19]]);
const field=(line,col)=>Number(line?.slice(2+13*col,15+13*col));
const unitKey=s=>String(s||'').toUpperCase().replace(/\s|\./g,'');
function sourceUnitsVerified(index){
  const lines=index.lines,u=lines.findIndex(l=>l.trim()==='#$ UNITS')+1;
  if(!u)return false;
  const lf=field(lines[u],0),sf=field(lines[u+2],1);
  return unitKey(lines[u+6])==='MM'&&Math.abs(lf/25.4-1)<=.005&&
    unitKey(lines[u+19])==='N/CM'&&Math.abs(sf/1.75127-1)<=.005;
}
function bendNode(graph,index,node){
  return index.elements.some(e=>e.pointers.BEND&&e.to===node)||graph.components.some(c=>{
    const v=c.rawAttributes?.['CII-BEND-NODES'];
    return (Array.isArray(v)?v:String(v||'').trim().split(/\s+/)).map(Number).includes(node);
  });
}
export function restoreNativeRestBaseline(graph,index,info){
  const corrections=[];
  if(readCiiVersion(index.lines.slice(0,8).join(index.nl))!==14||
    graph.header?.axes?.source?.format!=='CII 14'||!sourceUnitsVerified(index)||info.unindexedHangers)return corrections;
  const up=graph.header.axes.source.up,code=up==='+Y'?14:up==='+Z'?15:null;
  if(code===null)return corrections;
  const components=new Map(graph.components.map(c=>[c.id,c]));
  for(const support of graph.supports){
    const old=support.restraint,c=components.get(support.componentId),raw=c?.rawAttributes;
    if(!old||old.kind!=='REST'||support.supportKind!=='REST'||old.frame!=='GLOBAL'||old.direction!=='Z'||
      old.unilateral!==true||old.ciiRestraintCode!==code||old.stiffness!==null||old.additionalRestraints?.length||
      raw?.['CII-ELEMENT-TYPE']!=='RESTRAINT'||c.supportId!==support.id)continue;
    const node=raw['CII-NODE'],ownerRecord=raw['CII-ELEMENT'];
    if(!Number.isSafeInteger(node)||node<=0||!Number.isSafeInteger(ownerRecord)||ownerRecord<=0||
      graph.supports.filter(t=>components.get(t.componentId)?.rawAttributes?.['CII-NODE']===node).length!==1||
      bendNode(graph,index,node)||info.hangers.some(h=>h.node===node))continue;
    const slots=info.slots.filter(s=>s.node===node||s.cnode===node),s=slots[0],e=index.elements[ownerRecord-1];
    if(slots.length!==1||s.node!==node||s.cnode!==0||s.code!==code||s.ownerRecords.length!==1||
      s.ownerRecords[0]!==ownerRecord||s.vector.some((v,i)=>v!==(i===code-13?1:0))||
      s.gap<0||s.gap!==(old.gap??0)||s.friction<0||s.friction!==old.frictionCoefficient||
      !e||e.type!=='PIPE'||e.record!==ownerRecord||e.pointers.RESTRANT!==s.record||
      ![e.from,e.to].includes(node)||['BEND','RIGID','EXPJT','OFFSETS','SIF&TEES','REDUCERS','FLANGES','EQUIPMNT'].some(k=>e.pointers[k])||
      !support.hostCandidates?.some(h=>h.componentId===e.id&&h.confidence==='EXPLICIT_ENGINEERING'))continue;
    const projected=MARKERS.get(s.stiffness);
    if(projected===undefined||old.ciiRigidStiffnessNPerCm!==projected)continue;
    old.ciiRigidStiffnessNPerCm=s.stiffness;
    corrections.push({componentId:c.id,supportId:support.id,key:'ciiRigidStiffnessNPerCm',
      bridge:projected,native:s.stiffness,units:'N/cm',source:'Exact V14-to-V11 rigid marker normalization',
      node,ownerRecord,restraint:s.record,slot:s.slot});
  }
  return corrections;
}
