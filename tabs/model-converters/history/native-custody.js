import {nativeProcessCoordinate} from './native-fields.js';
import {hash} from './archive.js';
const asBinary=bytes=>{
  let s='';
  for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return s;
};
const bytes=s=>Uint8Array.from(s,c=>c.charCodeAt(0));
export async function nativeSectionInventory(index){
  const starts=index.lines.flatMap((line,i)=>line.startsWith('#$ ')?[{name:line.trim().slice(3),startLine:i}]:[]);
  return Promise.all(starts.map(async(s,i)=>{
    const end=starts[i+1]?.startLine??index.lines.length;
    // Raw source includes all bytes; the sectional digest is an independent custody index.
    return {...s,endLineExclusive:end,sha256:await hash(bytes(index.lines.slice(s.startLine,end).join(index.nl)))};
  }));
}
// Scalar edits must not silently touch any other field/line, even in an opaque native section.
export function verifyScalarCustody(original,output,index,changes){
  const a=asBinary(original).split(index.nl),b=asBinary(output).split(index.nl);
  if(a.length!==b.length||original.length!==output.length)throw Error('Scalar edit changed native layout');
  const allowed=new Map();
  const permit=(line,col)=>{if(!allowed.has(line))allowed.set(line,new Set());allowed.get(line).add(col);};
  for(const change of changes){
    const e=index.elements[change.record-1];
    if(change.kind==='wall')permit(e.line+1,0);
    if(change.kind==='support-property'){
      const line=index.lines.findIndex(l=>l.trim()==='#$ RESTRANT')+1+24*(change.restraint-1)+4*(change.slot-1);
      for(const f of change.fields)permit(line,f.col);
    }
    if(change.kind==='process')for(const edit of change.fields){
      const at=nativeProcessCoordinate(index,e,edit.key);
      if(at)permit(at.line,at.col);
    }
  }
  for(let i=0;i<a.length;i++)if(a[i]!==b[i]){
    const columns=allowed.get(i);
    if(!columns)throw Error('Unapproved native line changed '+(i+1));
    const mask=line=>{let s=line;for(const col of columns){const p=2+13*col;s=s.slice(0,p)+' '.repeat(13)+s.slice(p+13);}return s;};
    if(mask(a[i])!==mask(b[i]))throw Error('Unapproved native field changed '+(i+1));
  }
}
