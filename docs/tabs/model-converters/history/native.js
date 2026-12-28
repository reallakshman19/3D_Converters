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
