// A standalone file is an evidence container here, never executable HTML.
const tags={
 'embedded-source-library': ['catalogue','CL-A1.source.v1'],
 'embedded-xlsx-benchmarks': ['workbook','CL-A1.xlsx-benchmarks.v1'],
 'embedded-empirical-fea-report': ['fea','CL-A1.empirical-fea-report.v1']
};
export const MAX_EVIDENCE_BYTES=16*1024*1024;
export function standaloneEvidence(text){
 if(typeof text!=='string'||text.length>MAX_EVIDENCE_BYTES)throw Error('Choose a CL-A1 evidence file up to 16 MB.');
 const found=new Map();
 const scripts=/<!--[^]*?-->|<script\b((?:"[^"]*"|'[^']*'|[^'">])*)>([\s\S]*?)<\/script\s*>/gi;
 for(const [,rawAttrs,raw] of text.matchAll(scripts)){
  if(rawAttrs==null)continue;
  const attrs=new Map();
  for(const [,name,dq,sq,bare] of rawAttrs.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>\x60]+)))?/g)){
   if(!attrs.has(name.toLowerCase()))attrs.set(name.toLowerCase(),dq??sq??bare??'');
  }
  const id=attrs.get('id');
  if(!Object.hasOwn(tags,id))continue;
  if(found.has(id)||attrs.has('src')||attrs.get('type')?.toLowerCase()!=='application/json')
   throw Error('Invalid or duplicate embedded CL-A1 data block: '+id+'.');
  const [family,schema]=tags[id];
  let data;try{data=JSON.parse(raw)}catch{throw Error('Invalid JSON in '+id+'.');}
  if(data?.schema!==schema)throw Error('Unexpected schema in '+id+'.');
  found.set(id,{family,raw,data});
 }
 if(!found.size)return null;
 if(found.size!==Object.keys(tags).length)throw Error('This standalone file is missing part of the CL-A1 catalogue, workbook or FEA evidence.');
 return Object.keys(tags).map(id=>found.get(id));
}

export function prepareStandaloneEvidence(text,importers){
 const rows=standaloneEvidence(text);
 if(!rows)return null;
 return validateEvidencePorts(rows,importers);
}

function validateEvidencePorts(rows,importers){
 return rows.map(row=>{
  const port=importers.get(row.family);
  if(!port||!port.accept(row.data,row.raw)||typeof port.validate!=='function')
   throw Error('CL-A1 import is unavailable for '+row.family+'.');
  port.validate(row.data,row.raw);
  return {...row,load:port.load};
 });
}

export function prepareRememberedEvidence(pack,importers){
 const order=Object.values(tags);
 if(pack?.version!==1||!Array.isArray(pack.packets)||pack.packets.length!==order.length)
  throw Error('Saved R50 data is incomplete.');
 let bytes=0;
 const rows=pack.packets.map((packet,index)=>{
  const [family,schema]=order[index];
  if(packet?.family!==family||typeof packet.raw!=='string')throw Error('Saved R50 data has an invalid block.');
  bytes+=new TextEncoder().encode(packet.raw).length;
  if(bytes>MAX_EVIDENCE_BYTES)throw Error('Saved R50 data exceeds 16 MB.');
  let data;try{data=JSON.parse(packet.raw)}catch{throw Error('Saved R50 data contains invalid JSON.');}
  if(data?.schema!==schema)throw Error('Saved R50 data has an invalid schema.');
  return {family,raw:packet.raw,data};
 });
 return validateEvidencePorts(rows,importers);
}
