import {NATIVE_RESTRAINT_TYPE_CODES as codes} from '../../../converters/xml-cii2019-core/restraint-type-codes.js';

const values=line=>line.slice(2).match(/.{1,13}/g)?.map(Number)||[];
const names=new Map(Object.entries(codes).map(([label,n])=>[n,label]));
export function dependencies(index,base){
  const {lines,ctrl,count,misc,owners}=index;
  const start=lines.findIndex(l=>l.trim()==='#$ RESTRANT')+1;
  const slots=[],hangers=[];
  const total=values(lines[ctrl+1])[3];
  for(let i=0;i<total;i++)for(let s=0;s<6;s++){
    const line=start+24*i+4*s;
    const [node,code,stiffness,gap,friction,cnode]=values(lines[line]);
    if(!node||!code)continue;
    const vector=values(lines[line+1]);
    const enu=base.header.axes.source.up==='+Y'?[vector[0],-vector[2],vector[1]]:vector;
    slots.push({record:i+1,slot:s+1,node,code,label:names.get(code)||String(code),
      cnode,stiffness,gap,friction,vector,enu,sourceLines:lines.slice(line,line+4),
      ownerRecords:owners['RESTRANT/'+(i+1)]||[]});
  }
  const [,nozzles,n]=values(lines[ctrl]);
  if(n&&!nozzles){
    const first=misc+Math.ceil(count/6)+2,packed=Math.ceil(n/6);
    const nodes=lines.slice(first,first+packed).flatMap(values);
    for(let i=0;i<n;i++){
      const j=first+packed+4*i;
      hangers.push({node:nodes[i],record:i+1,raw:lines.slice(j,j+4),data:[...values(lines[j]),...values(lines[j+1])]});
    }
  }
  return {basis:'Native values in CII units. enu is the UXML direction vector. No equivalent linear stiffness assumed.',
    slots,hangers,unindexedHangers:n-hangers.length,connected:slots.filter(s=>s.cnode),
    twoWayOrSigned:slots.filter(s=>s.code>=36&&s.code<=47)};
}
export function showDependencies(add,info,focus,graph){
  const custody=info.referenceCustody;
  if(custody){
    const native=add('details','');
    add('summary','Native custody · '+custody.totalOwners+' IEL owners · '+custody.totalNodeReferences+' node references',native);
    add('p','Material ordinals '+custody.materialOwners+' · '+custody.status+' · '+custody.opaque.length+' opaque / '+custody.errors.length+' errors. Raw source is preserved; inventory alone does not authorize a topology change.',native);
    add('p',custody.families.map(([name,count])=>name+' '+count).join(' · '),native);
    for(const issue of [...custody.errors,...custody.opaque].slice(0,15))
      add('p',(issue.family||issue.code||'Native')+' '+(issue.record??'')+' · '+(issue.reason||issue.detail||''),native);
    const witnesses=add('details','',native);add('summary','First '+custody.witnesses.length+' raw references · full inventory in revision packet',witnesses);
    for(const r of custody.witnesses)add('p',r.family+' #'+r.record+' · node '+r.node+' · '+r.role+' · source line '+r.line+' field '+r.field,witnesses);
  }
  const {sections,shortBends,bypasses}=info.junctions;
  const geometry=add('details','');
  add('summary',sections.length+' section transitions · '+shortBends.length+' short bend legs · '+bypasses.length+' outlet bypasses',geometry);
  for(const j of sections)add('p','Node '+j.node+' · OD × wall (mm) '+j.data.map(s=>s.odMm+' × '+s.wallThicknessMm).join(' → '),geometry);
  for(const b of shortBends)add('p','Bend '+b.node+' · leg '+b.record+' short by '+b.shortfallMm.toFixed(3)+' mm. Verify fit.',geometry);
  for(const b of bypasses)add('p','Bypass '+b.from+' → '+b.to+' · '+b.records.length+' native elements',geometry);
  const details=add('details','');
  const special=info.twoWayOrSigned;
  add('summary',special.length+' second-axis slots · '+info.connected.length+' CNode links · '+info.hangers.length+' hangers',details);
  add('p','Native records retained in CII. Direction vectors use UXML axes. Check nonlinear behavior in CAESAR II.',details);
  for(const r of [...special,...info.connected,...info.hangers]){
    const label=r.label?r.label+'   ['+r.enu.join(', ')+']'+(r.cnode?' ↔ '+r.cnode:''):'Hanger '+r.record;
    const row=add('div','Node '+r.node+' · '+label+' ',details);
    const a=graph.anchors.find(a=>a.meta?.ciiStationId===String(r.node)&&a.role.startsWith('EP'));
    if(a)add('button','Show axis',row).onclick=()=>focus(a.componentId);
  }
}
