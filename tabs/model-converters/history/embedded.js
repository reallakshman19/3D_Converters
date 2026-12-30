import {fromUxmlXml} from '../../../vendor/from-uxml-xml.js';
import {toUxmlXml} from '../../../converters/uxml-cii/uxml-writer.js';
import {arrayBufferToBase64} from '../core/output-utils.js';
import {hash} from './archive.js';

export const NATIVE_ENVELOPE='cii-native-history-v1';
const MAX_BYTES=256*1024*1024;

// UXML carries one compressed immutable native revision journal. The existing
// history manifest validates every entry; the outer hash checks payload integrity.
export async function embedHistory(model,bytes){
  const graph=fromUxmlXml(model);
  if(graph.sources.some(s=>s.kind===NATIVE_ENVELOPE))throw Error('Duplicate embedded native history');
  const payload=arrayBufferToBase64(bytes);
  graph.sources.push({id:'cii-native-history',kind:NATIVE_ENVELOPE,encoding:'base64-zip32',
    bytes:bytes.length,sha256:await hash(bytes),payload});
  return toUxmlXml(graph);
}
export async function extractHistory(text){
  const outer=fromUxmlXml(text);
  const nested=outer.sources.filter(s=>s.id==='original-exchange'&&s.sourceText);
  if(nested.length>1)throw Error('Ambiguous original exchange');
  const graph=nested.length?fromUxmlXml(nested[0].sourceText):outer;
  const matches=graph.sources.filter(s=>s.kind===NATIVE_ENVELOPE||s.id==='cii-native-history');
  if(matches.length===0)return null;
  if(matches.length!==1)throw Error('Duplicate embedded native history');
  const entry=matches[0];
  if(entry.kind!==NATIVE_ENVELOPE||entry.encoding!=='base64-zip32'||!Number.isSafeInteger(entry.bytes)
     ||entry.bytes<=0||entry.bytes>MAX_BYTES||typeof entry.payload!=='string'||entry.payload.length!==4*Math.ceil(entry.bytes/3))
    throw Error('Invalid embedded native history');
  const bytes=Uint8Array.from(atob(entry.payload),c=>c.charCodeAt(0));
  if(bytes.length!==entry.bytes||await hash(bytes)!==entry.sha256)throw Error('Embedded native history hash mismatch');
  return {role:'history',name:'embedded.ciihistory.zip',bytes};
}
export function stripHistory(graph){
  graph.sources=graph.sources.filter(s=>!['cii14-source-v1',NATIVE_ENVELOPE].includes(s.kind));
}
