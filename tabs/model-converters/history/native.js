import {auditNativeReferences} from './native-reference-inventory.js';
import {processField,nativeWallAndAllowance,scalarPipeEligible} from './native-fields.js';
// Source byte offsets remain valid even for non-UTF8 project descriptions.
const keys='BEND RIGID EXPJT RESTRANT DISPLMNT FORCMNT UNIFORM WIND OFFSETS ALLOWBLS SIF&TEES NODENAME REDUCERS FLANGES EQUIPMNT'.split(' ');
const controlRows=[
 ['ELEMENTS','NOZZLES','HANGERS','NODENAME','REDUCERS','FLANGES'],
 ['BEND','RIGID','EXPJT','RESTRANT','DISPLMNT','FORCMNT'],
 ['UNIFORM','WIND','OFFSETS','ALLOWBLS','SIF&TEES'],
 ['EQUIPMNT']
];
const field=(l,k)=>l.slice(2+13*k,15+13*k);
export function opaqueTopologyFamilies(index){
  return ['NOZZLES','EXPJT','DISPLMNT','FORCMNT','UNIFORM','WIND','OFFSETS','FLANGES','EQUIPMNT']
    .filter(k=>index.control?.[k]>0);
}
function bendNodeIds(comp){
  const value=comp.rawAttributes?.['CII-BEND-NODES'];
  if(value===undefined||value===null||value==='')return [];
  const nodes=(Array.isArray(value)?value:String(value).trim().split(/\s+/)).map(Number);
  if(nodes.some(n=>!Number.isSafeInteger(n)||n<=0))throw Error('Invalid native bend station ID');
  return nodes;
}
function binary(bytes){
  let s='';
  for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return s;
}
export function nativeIndex(bytes,graph){
  const source=binary(bytes),nl=source.includes('\r\n')?'\r\n':'\n',lines=source.split(nl);
  const at=name=>lines.findIndex(l=>l.trim()==='#$ '+name)+1;
  const ctrl=at('CONTROL'),start=at('ELEMENTS'),units=at('UNITS'),misc=at('MISCEL_1');
  const count=Number(field(lines[ctrl],0));
  if(!ctrl||!start||!units||!count||at('AUX_DATA')!==start+count*15+1)throw Error('Unsupported native layout');
  const control=Object.fromEntries(controlRows.flatMap((row,r)=>row.map((k,c)=>[k,Number(field(lines[ctrl+r],c))])));
  if(Object.values(control).some(n=>!Number.isSafeInteger(n)||n<0))throw Error('Invalid native CONTROL count');
  const elements=[],owners={};
  const ids=new Map(graph.components.filter(c=>['PIPE','RIGID','REDUCER'].includes(c.rawAttributes?.['CII-ELEMENT-TYPE']))
    .map(c=>[c.rawAttributes['CII-ELEMENT'],c]));
  for(let i=0;i<count;i++){
    const line=start+15*i,c=ids.get(i+1),raw=c?.rawAttributes;
    const from=+field(lines[line],0),to=+field(lines[line],1);
    if(!raw||from!==raw['CII-FROM-NODE']||to!==raw['CII-TO-NODE'])throw Error('Element mapping mismatch '+(i+1));
    const pointers={};
    keys.forEach((key,k)=>{
      const ptr=Number(field(lines[line+12+Math.floor(k/6)],k%6));
      if(!Number.isSafeInteger(ptr)||ptr<0||ptr>control[key])throw Error('Broken native pointer '+key+' on element '+(i+1));
      if(ptr){pointers[key]=ptr;(owners[key+'/'+ptr]??=[]).push(i+1);}
    });
    elements.push({id:c.id,record:i+1,from,to,type:c.type,line,pointers});
  }
  const coord=at('COORDS');
  const seedCount=coord?Number(field(lines[coord],0)):0;
  if(!Number.isSafeInteger(seedCount)||seedCount<0||coord+1+seedCount>lines.length)throw Error('Invalid coordinate seed count');
  const seeds=coord?lines.slice(coord+1,coord+1+seedCount).map(l=>Number(field(l,0))):[];
  if(seeds.some(n=>!Number.isSafeInteger(n)||n<=0))throw Error('Invalid coordinate seed');
  const referenceInventory=auditNativeReferences(source);
  return {elements,owners,control,seeds,referenceInventory,lines,nl,ctrl,start,misc,count,metric:+field(lines[units+3],3)===25.4};
}
function number13(value){
  const formatted=value.toExponential(6).replace(/e([+-])(\d+)$/,(_,sign,n)=>'E'+sign+n.padStart(2,'0'));
  if(formatted.length>13||!Number.isFinite(value)||Number(formatted)!==value)throw Error('Unrepresentable fixed field '+value);
  return formatted.padStart(13);
}
export function writeNative(index,changes){
  const {lines,nl,ctrl,start,misc,count,metric}=index,removed=new Set();
  for(const change of changes){
    const {record,kind,value}=change;
    const e=index.elements[record-1];
    if(kind==='remove'){removed.add(record-1);continue;}
    if(kind==='support-property'){
      const i=lines.findIndex(l=>l.trim()==='#$ RESTRANT')+1+24*(change.restraint-1)+4*(change.slot-1);
      const own=index.owners['RESTRANT/'+change.restraint];
      if(!own||own.length!==1||own[0]!==record||e.pointers.RESTRANT!==change.restraint||
        +field(lines[i],0)!==change.node||+field(lines[i],1)!==change.code||+field(lines[i],5)!==0)throw Error('Unverified native rest property owner');
      for(const f of change.fields){
        if(![2,4].includes(f.col)||+field(lines[i],f.col)!==f.before)throw Error('Native rest property baseline mismatch');
        const at=2+13*f.col;lines[i]=lines[i].slice(0,at)+number13(f.value)+lines[i].slice(at+13);
      }
      continue;
    }
    if(kind==='support'){
      const i=lines.findIndex(l=>l.trim()==='#$ RESTRANT')+1+24*(change.restraint-1)+4*(change.slot-1);
      if(+field(lines[i],0)!==change.node||+field(lines[lines.findIndex(l=>l.trim()==='#$ UNITS')+1],0)!==25.4)
        throw Error('Unverified rest node or units');
      if(change.side){
        if(+field(lines[i],1)!==change.code||+field(lines[i],3)!==change.oldGap)throw Error('Side restraint changed');
        lines[i]=lines[i].slice(0,41)+number13(change.gap)+lines[i].slice(54);
        continue;
      }
      lines[i]=lines[i].slice(0,15)+number13(14)+field(lines[i],2)+number13(change.gap)+lines[i].slice(54);
      lines[i+1]=lines[i+1].slice(0,15)+number13(1)+lines[i+1].slice(28);
      continue;
    }
    if(kind==='process'){
      for(const f of change.fields){
        const at=processField(index,e,f);if(!at)continue;
        const {line,col,value}=at,start=2+13*col;
        lines[line]=lines[line].slice(0,start)+number13(value)+lines[line].slice(start+13);
      }
      continue;
    }
    if(kind!=='wall')continue;
    const l=lines[e.line+1];
    if(!scalarPipeEligible(e)||!metric||Math.abs(+field(l,0)-change.before)>1e-6)throw Error('Source wall units or baseline mismatch');
    const basis=nativeWallAndAllowance(index,e);
    if(!basis||value<=basis.allowance)throw Error('Edited wall must exceed native corrosion allowance');
    lines[e.line+1]=l.slice(0,2)+number13(value)+l.slice(15);
  }
  if(removed.size){
    if(!misc||removed.size===count)throw Error('No material table or empty model');
    const material=Array.from({length:count},(_,i)=>field(lines[misc+Math.floor(i/6)],i%6)).filter((_,i)=>!removed.has(i));
    const rows=[];
    for(let i=0;i<material.length;i+=6)rows.push('  '+material.slice(i,i+6).join(''));
    lines.splice(misc,Math.ceil(count/6),...rows);
    for(const i of [...removed].sort((a,b)=>b-a))lines.splice(start+i*15,15);
    lines[ctrl]=lines[ctrl].slice(0,2)+String(material.length).padStart(13)+lines[ctrl].slice(15);
  }
  return Uint8Array.from(lines.join(nl),c=>c.charCodeAt(0));
}

function nativeVector(line){
  return [2,3,4].map(i=>+field(line,i));
}
function vectorLine(line,vector){
  if(!Math.hypot(...vector))throw Error('Zero length pipe');
  return line.slice(0,28)+vector.map(x=>number13(+x.toFixed(6))).join('')+line.slice(67);
}
export function planGeometry(index,changes,base,info){
  const moves=new Map(),split=changes.find(c=>c.kind==='split');
  if(split&&changes.length!==1)throw Error('Split requires an isolated revision');
  if(!split&&!changes.some(c=>c.kind==='move'))return;
  if(opaqueTopologyFamilies(index).length||info.unindexedHangers)throw Error('Topology edit held: unqualified native dependencies '+opaqueTopologyFamilies(index).join(', '));
  const {lines,elements,ctrl}=index;
  const units=lines.findIndex(l=>l.trim()==='#$ UNITS')+1;
  if(+field(lines[units],0)!==25.4)throw Error('Only mm geometry is supported');
  for(const c of changes.filter(x=>x.kind==='move')){
    if(info.slots.some(s=>s.node===c.node||s.cnode===c.node)||info.hangers.some(s=>s.node===c.node))
      throw Error('Station carries native restraint '+c.node);
    const [x,y,z]=c.delta;
    moves.set(c.node,base.header.axes.source.up==='+Y'?[x,z,-y]:[x,y,z]);
  }
  for(const e of elements){
    if(!moves.has(e.from)&&!moves.has(e.to))continue;
    const old=nativeVector(lines[e.line]);
    const next=old.map((v,i)=>v+(moves.get(e.to)?.[i]||0)-(moves.get(e.from)?.[i]||0));
    const scale=Math.hypot(...next)/Math.hypot(...old);
    if(old.some((v,i)=>Math.abs(v*scale-next[i])>1e-5)){
      if(old.reduce((sum,v,i)=>sum+v*next[i],0)<=0||e.pointers.OFFSETS)
        throw Error('Reversal or offset-dependent movement');
      for(const c of changes)if(c.kind==='move'&&c.records.includes(e.record))
        (c.rotatedRecords??=[]).push(e.record);
    }
    lines[e.line]=vectorLine(lines[e.line],next);
    e.expected=nativeVector(lines[e.line]);
  }
  if(!split)return;
  const e=elements[split.record-1],old=nativeVector(lines[e.line]);
  split.nativeOffset=Math.hypot(...old)*split.ratio;
  // The exchange rounds both endpoints to hundredths of a millimetre.
  if(Math.abs(Math.hypot(...old)-split.offset/split.ratio)>Math.sqrt(3)*.01)throw Error('Source span mismatch');
  const used=new Set([...elements.flatMap(x=>[x.from,x.to]),...index.seeds,...(index.referenceInventory?.reservedNodeIds||[])]);
  for(const s of info.slots){used.add(s.node);used.add(s.cnode);}
  for(const a of base.components)for(const n of bendNodeIds(a))used.add(Number(n));
  for(const h of info.hangers)used.add(h.node);
  const node=split.newNode;
  if(!Number.isSafeInteger(node)||node<1||node>9999999||used.has(node))throw Error('Choose an unused station number');
  const left=old.map(v=>+(v*split.ratio).toPrecision(7));
  const right=old.map((v,i)=>+(v-left[i]).toFixed(6));
  const a=lines.slice(e.line,e.line+15),b=a.slice();
  const first={...e.pointers},second={...e.pointers};
  if(e.pointers.RESTRANT){
    const slots=info.slots.filter(s=>s.record===e.pointers.RESTRANT);
    const endpoint=slots[0]?.node;
    if(![e.from,e.to].includes(endpoint)||slots.some(s=>s.node!==endpoint||s.ownerRecords.length!==1))
      throw Error('Restraint does not belong to a unique endpoint');
    const clear=endpoint===e.from?b:a;
    clear[12]=clear[12].slice(0,41)+'0'.padStart(13)+clear[12].slice(54);
    delete (clear===a?first:second).RESTRANT;
    split.restraintEndpoint=endpoint;
  }
  if(e.pointers.NODENAME){
    const name=lines[lines.findIndex(l=>l.trim()==='#$ NODENAME')+e.pointers.NODENAME];
    const from=name.slice(2,28).trim(),to=name.slice(28).trim();
    if(Boolean(from)===Boolean(to))throw Error('Split needs a single named endpoint');
    const clear=from?b:a;
    clear[13]=clear[13].slice(0,67)+'0'.padStart(13)+clear[13].slice(80);
    delete (from?second:first).NODENAME;
  }
  a[0]=vectorLine(a[0].slice(0,15)+number13(node)+a[0].slice(28),left);
  b[0]=vectorLine('  '+number13(node)+b[0].slice(15),right);
  const {misc,count}=index,n=Math.ceil(count/6);
  const values=Array.from({length:count},(_,i)=>field(lines[misc+Math.floor(i/6)],i%6));
  values.splice(e.record,0,values[e.record-1]);
  const rows=[];
  for(let i=0;i<values.length;i+=6)rows.push('  '+values.slice(i,i+6).join(''));
  lines.splice(misc,n,...rows);
  lines.splice(e.line,15,...a,...b);
  lines[ctrl]=lines[ctrl].slice(0,2)+String(count+1).padStart(13)+lines[ctrl].slice(15);
  elements.splice(e.record-1,1,{...e,pointers:first,to:node,expected:left},{...e,pointers:second,from:node,expected:right});
}
export function verifyVector(old,index,e){
  if(old.expected&&nativeVector(index.lines[e.line]).some((v,i)=>Math.abs(v-old.expected[i])>1e-6))throw Error('Vector readback mismatch');
}

// Rejoin only the two descendants of a verified history split. Do not
// reinterpret an arbitrary missing pipe as a merge.
export function joinSplit(index,change,parent){
  const {record,newNode,from,to}=change;
  const left=index.elements[record-1],right=index.elements[record];
  if(left.from!==from||left.to!==newNode||right.from!==newNode||right.to!==to||
     Object.keys(left.pointers).length+Object.keys(right.pointers).length!==Object.keys(parent.elements[record-1].pointers).length||
     JSON.stringify({...left.pointers,...right.pointers})!==JSON.stringify(parent.elements[record-1].pointers))throw Error('Split descendants changed');
  const lines=index.lines;
  const a=nativeVector(lines[left.line]),b=nativeVector(lines[right.line]);
  const sum=a.map((v,i)=>v+b[i]);
  const original=parent.lines[parent.elements[record-1].line];
  if(nativeVector(original).some((v,i)=>Math.abs(v-sum[i])>1e-6))throw Error('Merge vector mismatch');
  lines[left.line+12]=parent.lines[parent.elements[record-1].line+12];
  lines[left.line+13]=parent.lines[parent.elements[record-1].line+13];
  lines[left.line]=original.slice(0,67)+lines[left.line].slice(67);
  const bytes=writeNative(index,[{record:record+1,kind:'remove'}]);
  return bytes;
}

// Explicit join selected on an unchanged model. No dependency on a prior
// split revision. Only contiguous records with identical pipe data qualify.
export function joinOptions(index,info,base){
  const {lines,elements,misc}=index;
  const choices=[];
  const material=i=>field(lines[misc+Math.floor(i/6)],i%6);
  const coord=lines.findIndex(l=>l.trim()==='#$ COORDS')+1;
  if(!coord||!misc||info.unindexedHangers||opaqueTopologyFamilies(index).length||!index.referenceInventory?.ok||index.referenceInventory.opaque.length)return choices;
  const protectedNodes=new Set([...lines.slice(coord+1,coord+1+Number(lines[coord])).map(l=>+field(l,0)),...Object.keys(index.referenceInventory.byNode).map(Number)]);
  for(const s of info.slots){protectedNodes.add(s.node);protectedNodes.add(s.cnode);}
  for(const h of info.hangers)protectedNodes.add(h.node);
  for(const c of base.components)for(const n of bendNodeIds(c))protectedNodes.add(+n);
  for(const a of elements){
    const b=elements[a.record],node=a.to;
    if(!b||node!==b.from||a.type!=='PIPE'||b.type!=='PIPE'||protectedNodes.has(node)||
       elements.filter(e=>e.from===node||e.to===node).length!==2||material(a.record-1)!==material(a.record))continue;
    if(lines[a.line].slice(67)!==lines[b.line].slice(67)||
       lines.slice(a.line+1,a.line+12).some((l,i)=>l!==lines[b.line+1+i]))continue;
    if(![a,b].every(e=>outerPointers(index,info,e,node)))continue;
    const x=nativeVector(lines[a.line]),y=nativeVector(lines[b.line]);
    if(!Math.hypot(...x)||!Math.hypot(...y)||x.some((v,k)=>Math.abs(v/Math.hypot(...x)-y[k]/Math.hypot(...y))>1e-9))continue;
    if(Object.keys(a.pointers).some(k=>b.pointers[k]))continue;
    const vector=x.map((v,k)=>+(v+y[k]).toFixed(6));
    try{vector.forEach(number13);}catch{continue;}
    choices.push({node,from:a.from,to:b.to,record:a.record,id:a.id,vector});
  }
  return choices;
}
function outerPointers(index,info,e,node){
  for(const [key,ref] of Object.entries(e.pointers)){
    if(key==='RESTRANT'){
      const slots=info.slots.filter(s=>s.record===ref);
      if(!slots.length||slots.some(s=>s.node!==(e.from===node?e.to:e.from)||s.ownerRecords.length!==1))return false;
    }else if(key==='NODENAME'){
      const l=index.lines[index.lines.findIndex(l=>l.trim()==='#$ NODENAME')+ref];
      if(!l||(e.from===node?l.slice(2,28):l.slice(28)).trim())return false;
    }else return false;
  }
  return true;
}
export function applyJoin(index,choice){
  const {lines,elements}=index,a=elements[choice.record-1],b=elements[choice.record];
  const line=lines[a.line];
  lines[a.line]=vectorLine(line.slice(0,15)+field(lines[b.line],1)+line.slice(28),choice.vector);
  for(const key of Object.keys(b.pointers)){
    const k=keys.indexOf(key),row=Math.floor(k/6)+12,start=2+13*(k%6);
    const l=lines[a.line+row];
    lines[a.line+row]=l.slice(0,start)+field(lines[b.line+row],k%6)+l.slice(start+13);
  }
  Object.assign(a,{to:b.to,expected:choice.vector,pointers:Object.fromEntries(keys.filter(k=>a.pointers[k]||b.pointers[k]).map(k=>[k,a.pointers[k]||b.pointers[k]]))});
  return {kind:'remove',reason:'explicit join',record:b.record,id:b.id};
}
