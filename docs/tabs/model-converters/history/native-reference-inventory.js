// Native fixed-row node and pointer custody. Read-only; no source mutation.
// Basis: cii-reader.js, cii2019_section_rules.py, cii2019_multi_merge.py,
// cii_v11_v14_records.py, CII Workbench native-profile/hanger-inventory.
// Non-endpoint references (e.g., auxiliary bend nodes and CNodes) are reserved,
// never assumed dangling or converted into physical nodes.
const keys='BEND RIGID EXPJT RESTRANT DISPLMNT FORCMNT UNIFORM WIND OFFSETS ALLOWBLS SIF&TEES NODENAME REDUCERS FLANGES EQUIPMNT'.split(' ');
const widths11=[3,1,1,24,20,20,6,1,1,26,10,1,1,12,6];
const ctrlRows=[['ELEMENTS','NOZZLES','HANGERS','NODENAME','REDUCERS','FLANGES'],['BEND','RIGID','EXPJT','RESTRANT','DISPLMNT','FORCMNT'],['UNIFORM','WIND','OFFSETS','ALLOWBLS','SIF&TEES','IZUP'],['EQUIPMNT']];
const number=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[EeDd][+-]?\d+)?$/;
const integer=/^[+-]?\d+$/;
const parsed=(s)=>number.test(s)?Number(s.replace(/[dD]/g,'E')):NaN;
const exactInt=(v)=>Number.isSafeInteger(v);
const rowFields=(row,n,lexical=false)=>{
  if(typeof row!=='string'||row.length<2+13*n||row.slice(0,2).trim()||row.slice(2+13*n).trim())throw Error('Wrong fixed row width');
  return Array.from({length:n},(_,i)=>{
    const raw=row.slice(2+13*i,15+13*i).trim(),value=parsed(raw);
    if(!Number.isFinite(value)||lexical&&(!integer.test(raw)||!exactInt(value)))throw Error('Unreadable fixed field');
    return {raw,value};
  });
};
const sectionNames=new Set(['VERSION','CONTROL','ELEMENTS','AUX_DATA',...keys,'MISCEL_1','UNITS','COORDS']);
const rowCount=(r)=>Math.ceil(Math.max(0,(r.length-2))/13);
function splitSections(text){
  if(typeof text!=='string'||text.length>128*1024*1024||!text.length)throw Error('Empty or oversized native text');
  const sections=new Map();let cur=null;
  for(const [i,line] of text.split(/\r?\n/).entries()){
    const m=/^#\$ +([A-Z0-9&_]+)\s*$/.exec(line);
    if(m){if(sections.has(m[1]))throw Error('Duplicate section '+m[1]);sections.set(m[1],[]);cur=m[1];}
    else if(cur)sections.get(cur).push({line,text:line,sourceLine:i+1});
  }
  for(const a of sections.values())while(a.length&&!a.at(-1).text.trim())a.pop();
  return sections;
}
const val=(r,n)=>rowFields(r.text,n);
const loc=(r,field)=>({line:r.sourceLine,field:field+1});
const packed=(rows,count)=>{
  const cells=[];
  for(const r of rows){
    const n=rowCount(r.text);if(n<1||n>6)throw Error('Bad packed integer row');
    for(const [k,f] of rowFields(r.text,n,true).entries())cells.push({...f,...loc(r,k)});
  }
  if(cells.length<count||cells.length>Math.ceil(count/6)*6||cells.slice(count).some(x=>x.value!==0))throw Error('Packed integer count/padding mismatch');
  return cells.slice(0,count);
};
/** auditNativeReferences(text) provides exact raw witnesses; topology authority is always REVIEW_ONLY/HOLD. */
export function auditNativeReferences(text){
  const errors=[],opaque=[],references=[],nonpositiveSlots=[],elements=[],owners=[],records=[],physical=new Set(),referenced=new Set();
  let version=null,control=null;
  const fail=(code,detail)=>errors.push({code,detail});
  const ref=(family,record,slot,role,cell,ownerRecords=[],sentinel=false)=>{
    const {value,raw,line,field}=cell;
    const witness={family,record,slot,role,raw,value,line,field,ownerRecords:[...ownerRecords]};
    // cii2019_displmnt_sync.spec_values(None) / multi_merge._nodal20:
    // 9999.99 is only admitted for DISPLMNT/FORCMNT node-slot sentinel.
    if(sentinel&&Math.abs(value-9999.99)<=1e-6){nonpositiveSlots.push({...witness,status:'KNOWN_LOAD_UNSET_9999.99'});return;}
    if(!exactInt(value)){nonpositiveSlots.push({...witness,status:'INVALID_NONINTEGER_NODE'});fail('NODE_SLOT_INVALID',family+' '+record+' slot '+slot+' non-integer node field');return;}
    // Native reader ignores zero bend/SIF slots, zero RESTRANT slots/CNodes
    // and native merge preserves zero for nodal fields; no pointer assigned.
    if(value===0){nonpositiveSlots.push({...witness,status:'ZERO_NO_POSITIVE_NODE'});return;}
    // Multi-merge preserves all non-positive fields without assigning semantics.
    // Retain the exact raw negative; it is not an inferred absent node or -1 alias.
    if(value<0){nonpositiveSlots.push({...witness,status:'OPAQUE_NEGATIVE_NODE_VALUE'});addOpaque(family,'Negative node-slot value preserved; semantics unqualified',record);return;}
    referenced.add(value);
    references.push({family,record,slot,role,node:value,raw,line,field,ownerRecords:[...ownerRecords]});
  };
  const addOpaque=(family,reason,record=null)=>opaque.push({family,record,reason});
  try{
    const s=splitSections(text);
    for(const name of s.keys())if(!sectionNames.has(name))addOpaque(name,'Unknown native section; references not assessed');
    if(s.get('AUX_DATA')?.length)addOpaque('AUX_DATA','Unexpected auxiliary header payload; references not assessed');
    for(const name of ['VERSION','CONTROL','ELEMENTS','AUX_DATA','UNITS','MISCEL_1'])if(!s.has(name))throw Error('Missing '+name);
    const vr=s.get('VERSION')[0].text.trim().split(/\s+/).map(raw=>({raw,value:parsed(raw)})); // VERSION first row contains explicit numeric version, variable-width header
    version=vr[1].value;if(vr[0].value!==5||![11,14].includes(version))throw Error('Only explicit native v11/v14');
    const widths=widths11.slice();if(version===14){widths[9]=28;widths[10]=14;widths[12]=2;}
    const cr=s.get('CONTROL');if(cr.length!==4)throw Error('CONTROL row count mismatch');
    control=Object.fromEntries(ctrlRows.flatMap((ks,r)=>rowFields(cr[r].text,ks.length,true).map((n,c)=>[ks[c],n.value])));
    if(Object.values(control).some(v=>v<0)||control.ELEMENTS<1||control.ELEMENTS>60000||![0,1].includes(control.IZUP))throw Error('Invalid CONTROL counts');
    const el=s.get('ELEMENTS');if(el.length!==15*control.ELEMENTS)throw Error('ELEMENTS count mismatch');
    const byOwner=new Map();
    for(let i=0;i<control.ELEMENTS;i++){
      const record=i+1,b=i*15,e=val(el[b],6);const from=e[0].value,to=e[1].value;
      if(!exactInt(from)||!exactInt(to)||from<=0||to<=0)throw Error('Invalid element endpoints '+record);
      physical.add(from);physical.add(to);
      const eRef=rowFields(el[b+11].text,2,true);
      if(eRef.some(v=>v.value!==-1))addOpaque('ELEMENTS_NODE_REFERENCE','Non-default two-field metadata; semantic node/reference interpretation not established',record);
      const ptr=rowFields(el[b+12].text,6,true).concat(rowFields(el[b+13].text,6,true),rowFields(el[b+14].text,3,true));
      const pointers={};
      for(const [j,f] of keys.entries()){
        const v=ptr[j].value;if(v<0||v>control[f])throw Error('IEL out of range '+f+' on '+record);
        if(v){pointers[f]=v;const k=f+'/'+v,l=byOwner.get(k)||[];l.push(record);byOwner.set(k,l);
          owners.push({family:f,pointer:v,element:record,from,to,...loc(el[b+12+Math.floor(j/6)],j%6),raw:ptr[j].raw});
        }
      }
      elements.push({record,from,to,pointers,metadataReferenceRaw:el[b+11].text});
    }
    const knownNodeFamilies=new Set(['BEND','RESTRANT','SIF&TEES','NODENAME','DISPLMNT','FORCMNT']);
    const knownElementFamilies=new Set(['RIGID','REDUCERS','ALLOWBLS']);
    for(const [j,f] of keys.entries()){
      const rows=s.get(f)||[],w=widths[j],n=control[f];
      if(rows.length!==n*w){fail('AUX_COUNT',f+' '+rows.length+' != '+n*w);continue;}
      if(n&&!knownNodeFamilies.has(f)&&!knownElementFamilies.has(f))addOpaque(f,'IEL ownership mapped; additional native node slots or semantics unqualified');
      for(let i=0;i<n;i++){
        const record=i+1,q=rows.slice(i*w,(i+1)*w),ownerRecords=byOwner.get(f+'/'+record)||[];
        const witness={family:f,record,ownerRecords,sourceStartLine:q[0].sourceLine,sourceEndLine:q.at(-1).sourceLine,
          authority:knownNodeFamilies.has(f)?'RAW_NODE_SLOTS':knownElementFamilies.has(f)?'RAW_ELEMENT_OWNER':'OPAQUE_RAW_OWNER'};
        records.push(witness);
        if(!ownerRecords.length)fail('UNOWNED_AUX',f+' '+record+' no IEL owner');
        // Shared record ownership is retained, not silently collapsed.
        if(ownerRecords.length>1)addOpaque(f,'Shared IEL record; split or mutation must be explicitly reviewed',record);
        const add=(row,col,n,slot,role,sentinel=false)=>{const c=val(q[row],n)[col];ref(f,record,slot,role,{...c,...loc(q[row],col)},ownerRecords,sentinel);};
        if(f==='BEND'){add(0,3,6,1,'BEND_AUX_NODE');add(0,5,6,2,'BEND_AUX_NODE');add(1,1,6,3,'BEND_AUX_NODE');}
        if(f==='RESTRANT')for(let k=0;k<6;k++){add(k*4,0,6,k+1,'RESTRAINT_NODE');add(k*4,5,6,k+1,'CNODE');}
        if(f==='SIF&TEES')for(let k=0;k<2;k++)add(k*(w/2),0,6,k+1,'TEE_NODE');
        if(f==='DISPLMNT'||f==='FORCMNT')for(let k=0;k<2;k++)add(10*k,0,1,k+1,f==='DISPLMNT'?'DISPLACEMENT_NODE':'FORCE_MOMENT_NODE',true);
        if(f==='NODENAME')for(const owner of ownerRecords){
          const e=elements[owner-1],a=q[0];
          for(const [slot,role,node,label] of [[1,'NAME_FROM',e.from,a.text.slice(2,28).trim()],[2,'NAME_TO',e.to,a.text.slice(28,53).trim()]])
            if(label)ref(f,record,slot,role,{value:node,raw:label,line:a.sourceLine,field:slot},[owner]);
        }
      }
    }
    const co=s.get('COORDS')||[];
    if(co.length){const num=val(co[0],1)[0].value;if(!exactInt(num)||num!==co.length-1)throw Error('COORDS count mismatch');
      const used=new Set();for(let i=1;i<=num;i++){const f=val(co[i],4)[0];if(!exactInt(f.value)||f.value<=0||used.has(f.value))throw Error('Invalid/duplicate COORDS node');used.add(f.value);
        ref('COORDS',i,1,'COORDINATE_SEED',{...f,...loc(co[i],0)});
      }}
    const misc=s.get('MISCEL_1'),n=control.HANGERS,materialRows=Math.ceil(control.ELEMENTS/6),p=materialRows+control.NOZZLES*4,pack=Math.ceil(n/6);
    if(control.NOZZLES)addOpaque('NOZZLES','MISCEL_1 nozzle block present; additional node slots unqualified');
    const needed=p+(n?2+5*pack+5*n:0)+4;
    // RRMAT ownership is implicit by original native element ordinal, not an IEL pointer.
    const materialFields=[];
    for(let i=0;i<materialRows;i++){
      const r=misc[i],nFields=rowCount(r.text);if(nFields<1||nFields>6)throw Error('Invalid native material row');
      for(const [j,c] of val(r,nFields).entries())materialFields.push({...c,...loc(r,j)});
    }
    if(materialFields.length<control.ELEMENTS||materialFields.slice(control.ELEMENTS).some(f=>f.value!==0))throw Error('RRMAT count/padding mismatch');
    for(const [i,e] of elements.entries()){
      const f=materialFields[i];if(!exactInt(f.value))throw Error('Non-integral native material number');
      e.materialOwner={family:'MISCEL_1/RRMAT',element:e.record,raw:f.raw,value:f.value,line:f.line,field:f.field,authority:'RAW_ELEMENT_ORDINAL'};
    }
    if(misc.length!==needed){addOpaque('MISCEL_1','Declared exact hanger/nozzle/material/execution layout mismatch; hanger references not assessed');}
    else if(n){
      const start=p+2,dat=start+pack,free=dat+4*n,arrays=free+n;
      const nodes=packed(misc.slice(start,start+pack),n),cnode=packed(misc.slice(arrays+3*pack,arrays+4*pack),n);
      for(let i=0;i<n;i++){
        const a=misc[free+i],f=rowFields(a.text,4,true);
        if(nodes[i].value<=0)fail('HANGER_NODE_MISSING','Hanger slot '+(i+1)+' has no positive native node');
        ref('HANGERS',i+1,1,'HANGER_NODE',nodes[i]);
        ref('HANGERS',i+1,2,'HANGER_CNODE',cnode[i]);
        for(let k=0;k<2;k++)ref('HANGERS',i+1,k+3,'FREE_ANCHOR_'+(k+1),{...f[k],...loc(a,k)});
      }
    }
  }catch(e){fail('NATIVE_REFERENCE_PARSE',String(e.message||e));}
  const all=[...references].map(r=>({...r,endpoint:physical.has(r.node)}));
  const byNode={};for(const r of all)(byNode[r.node]??=[]).push(r);
  return {schema:'cii-native-reference-inventory/v1',version,control,ok:!!version&&errors.length===0,
    engineeringAuthority:'RAW_REFERENCE_REVIEW_ONLY',topologyAuthority:errors.length||opaque.length?'HOLD':'REFERENCE_REVIEW_REQUIRED',
    errors,opaque,elements,owners,records,references:all,nonpositiveSlots,byNode,
    physicalNodeIds:[...physical].sort((a,b)=>a-b),reservedNodeIds:[...new Set([...physical,...referenced])].sort((a,b)=>a-b)};
}
// Conservative decision aid only. Even an empty result requires reviewed
// topology/engineering validation; never grants a native write.
export function auditTopologyFootprint(inventory,{newNodes=[],movedNodes=[],removedElements=[]}={}){
  const blockers=[];
  if(!inventory.ok||inventory.opaque.length)blockers.push({code:'SOURCE_REFERENCE_CUSTODY_HOLD'});
  const reserved=new Set(inventory.reservedNodeIds);
  const physical=new Set(inventory.physicalNodeIds);
  for(const node of newNodes){if(!exactInt(node)||node<=0||reserved.has(node))blockers.push({code:'NEW_NODE_RESERVED_OR_INVALID',node});else reserved.add(node);}
  for(const node of movedNodes)if(!physical.has(node))blockers.push({code:'MOVE_SOURCE_NODE_UNKNOWN',node});
    else if(inventory.byNode[node]?.length)blockers.push({code:'NODE_HAS_SOURCE_REFERENCE',node,witnesses:inventory.byNode[node]});
  const elementsByRecord=new Map(inventory.elements.map(e=>[e.record,e])),ownersByRecord=new Map();
  for(const owner of inventory.owners){const list=ownersByRecord.get(owner.element)||[];list.push(owner);ownersByRecord.set(owner.element,list);}
  for(const record of removedElements){
    const e=elementsByRecord.get(record);
    if(!e){blockers.push({code:'ELEMENT_UNKNOWN',record});continue;}
    const own=ownersByRecord.get(record)||[];
    const station=[...inventory.byNode[e.from]||[],...inventory.byNode[e.to]||[]];
    if(own.length||station.length)blockers.push({code:'ELEMENT_OR_ENDPOINT_REFERENCED',record,owners:own,station});
  }
  return {status:blockers.length?'HOLD':'REFERENCE_REVIEW_REQUIRED',writeAuthority:'NONE',blockers};
}
