// Local ZIP32 subset for history and project downloads. No filesystem extraction.
export const HISTORY_MEMORY_BUDGET=256*1024*1024;
export const encode=s=>new TextEncoder().encode(s);
export const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
export async function hash(b){
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),n=>n.toString(16).padStart(2,'0')).join('');
}
const table=Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++) n=n&1?0xedb88320^(n>>>1):n>>>1;
  return n;
});
function crc(b){
  let n=-1;
  for(const v of b)n=table[(n^v)&255]^(n>>>8);
  return (n^-1)>>>0;
}
const join=async parts=>new Uint8Array(await new Blob(parts).arrayBuffer());
async function stream(b,limit){
  const codec=limit===undefined?new CompressionStream('deflate-raw'):new DecompressionStream('deflate-raw');
  const reader=new Blob([b]).stream().pipeThrough(codec).getReader(),chunks=[];
  let total=0;
  for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    total+=value.length;
    if(total>limit){await reader.cancel();throw Error('ZIP size mismatch');}
    chunks.push(value);
  }
  return join(chunks);
}
function header(size,fields){
  const v=new DataView(new ArrayBuffer(size));
  for(const [offset,value,width] of fields) v[width===4?'setUint32':'setUint16'](offset,value,true);
  return v.buffer;
}
export function assertZipBudget(sizes){
  let total=0,count=0;
  for(const size of sizes){
    if(!Number.isSafeInteger(size)||size<0||++count>65535)throw Error('Invalid ZIP32 size or entry count');
    total+=size;
    if(total>HISTORY_MEMORY_BUDGET)throw Error('History exceeds browser memory budget; no unreadable archive written');
  }
  return total;
}
export async function zip(files){
  assertZipBudget(Array.from(files.values(),b=>b.byteLength));
  const data=[],dir=[];
  let offset=0,size=0;
  for(const [path,bytes] of files){
    const name=encode(path),packed=await stream(bytes);
    const fields=[[4,20],[6,2048],[8,8],[12,33],[14,crc(bytes),4],[18,packed.length,4],[22,bytes.length,4],[26,name.length]];
    data.push(header(30,[[0,0x04034b50,4],...fields]),name,packed);
    dir.push(header(46,[[0,0x02014b50,4],[4,20],...fields.map(([o,...r])=>[o+2,...r]),[42,offset,4]]),name);
    offset+=30+name.length+packed.length;
    size+=46+name.length;
  }
  return join([...data,...dir,header(22,[[0,0x06054b50,4],[8,files.size],[10,files.size],[12,size,4],[16,offset,4]])]);
}
export async function unzip(bytes){
  const b=new Uint8Array(bytes),v=new DataView(b.buffer),files=new Map();
  const u=i=>v.getUint16(i,true),n=i=>v.getUint32(i,true);
  const end=b.length-22;
  if(end<0||n(end)!==0x06054b50)throw Error('Expected a ZIP32 project or history');
  let i=n(end+16),total=0;
  for(let k=0;k<u(end+10);k++){
    const start=n(i+42),len=n(i+24),method=u(i+10);
    const name=decode(b.slice(i+46,i+46+u(i+28)));
    if(n(i)!==0x02014b50||n(start)!==0x04034b50||u(i+8)&1||![0,8].includes(method)
       ||files.has(name)||name.includes('..')||!/^([\w.-]+\/)*[\w.-]+$/.test(name))throw Error('Invalid ZIP entry');
    total+=len;
    if(total>HISTORY_MEMORY_BUDGET)throw Error('History exceeds browser memory budget');
    const pos=start+30+u(start+26)+u(start+28);
    const body=b.slice(pos,pos+n(i+20)),raw=method?await stream(body,len):body;
    if(raw.length!==len||crc(raw)!==n(i+16))throw Error('History CRC mismatch');
    files.set(name,raw);
    i+=46+u(i+28)+u(i+30)+u(i+32);
  }
  return files;
}
