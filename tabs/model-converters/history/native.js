// Source byte offsets remain valid even for non-UTF8 project descriptions.
const keys='BEND RIGID EXPJT RESTRANT DISPLMNT FORCMNT UNIFORM WIND OFFSETS ALLOWBLS SIF&TEES NODENAME REDUCERS FLANGES EQUIPMNT'.split(' ');
const field=(l,k)=>l.slice(2+13*k,15+13*k);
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
      if(ptr){pointers[key]=ptr;(owners[key+'/'+ptr]??=[]).push(i+1);}
    });
    elements.push({id:c.id,record:i+1,from,to,type:c.type,line,pointers});
  }
  return {elements,owners,lines,nl,ctrl,start,misc,count,metric:+field(lines[units+3],3)===25.4};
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
    if(kind!=='wall')continue;
    const l=lines[e.line+1];
    if(!metric||Math.abs(+field(l,0)-change.before)>1e-6)throw Error('Source wall units or baseline mismatch');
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
    if(old.some((v,i)=>Math.abs(v*scale-next[i])>1e-5))throw Error('Direction change requires bend review');
    lines[e.line]=vectorLine(lines[e.line],next);
    e.expected=nativeVector(lines[e.line]);
  }
  if(!split)return;
  const e=elements[split.record-1],old=nativeVector(lines[e.line]);
  if(Math.abs(Math.hypot(...old)*split.ratio-split.offset)>.001)throw Error('Source span mismatch');
  const used=new Set(elements.flatMap(x=>[x.from,x.to]));
  for(const s of info.slots){used.add(s.node);used.add(s.cnode);}
  for(const a of base.components)for(const n of a.rawAttributes?.['CII-BEND-NODES']||[])used.add(Number(n));
  for(const h of info.hangers)used.add(h.node);
  const node=split.newNode;
  if(!Number.isSafeInteger(node)||node<1||node>9999999||used.has(node))throw Error('Choose an unused station number');
  const left=old.map(v=>+(v*split.ratio).toFixed(6));
  const right=old.map((v,i)=>+(v-left[i]).toFixed(6));
  const a=lines.slice(e.line,e.line+15),b=a.slice();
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
  elements.splice(e.record-1,1,{...e,to:node,expected:left},{...e,from:node,expected:right});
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
     Object.keys(left.pointers).length||Object.keys(right.pointers).length)throw Error('Split descendants changed');
  const lines=index.lines;
  const a=nativeVector(lines[left.line]),b=nativeVector(lines[right.line]);
  const sum=a.map((v,i)=>v+b[i]);
  const original=parent.lines[parent.elements[record-1].line];
  if(nativeVector(original).some((v,i)=>Math.abs(v-sum[i])>1e-6))throw Error('Merge vector mismatch');
  lines[left.line]=original.slice(0,67)+lines[left.line].slice(67);
  const bytes=writeNative(index,[{record:record+1,kind:'remove'}]);
  return bytes;
}
