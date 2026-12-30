import { fromUxmlXml } from '../../../vendor/from-uxml-xml.js';
import { arrayBufferToBase64, baseNameWithoutExtension, decodeTextUtf8 } from '../core/output-utils.js';
import { readCiiVersion } from '../../../converters/uxml-cii/cii-reader.js';

const marker = '  <Sources>\n';
const prefix = '    <Item data="{&quot;kind&quot;:&quot;cii14-source-v1&quot;,&quot;payload&quot;:&quot;';
const suffix = '&quot;}"/>\n';

async function digest(model, data) {
  const bytes = new TextEncoder().encode(model + '\0' + data);
  return arrayBufferToBase64(await crypto.subtle.digest('SHA-256', bytes));
}

// Temporary compatibility witness for downstream reviewers that still consume
// the original v14-only source marker. It is embedded, never a second sidecar.
export async function legacySourceText(text,bytes){
  if(!text.includes(marker)||text.includes(prefix))throw Error('Missing Sources or duplicate legacy source.');
  const data=arrayBufferToBase64(bytes),hash=await digest(text,data);
  return {text:text.replace(marker,marker+prefix+hash+'.'+data+suffix),hash,data};
}

// Bind every serialized field and the original bytes. No normalization of edits.
// This detects stale data, not authorship. Revalidate the neutral before use.
export async function preserveSource(result, primary) {
  const model = result.outputs.find(o => /\.uxml$/i.test(o.name));
  if (!model) return;
  const audit = result.outputs.find(o => o.name.endsWith('_cii_uxml.audit.json'));
  try {
    const packet=await legacySourceText(model.text,primary.bytes);
    const hash=packet.hash;
    model.text=packet.text;
    audit.text = JSON.stringify({...JSON.parse(audit.text), embeddedSource: {
      version:14, bytes:primary.bytes.byteLength, digest:hash, scope:'unchanged UXML only'
    }}, null, 2);
    result.logs.stdout.push('Original v14 included in UXML Sources (including records omitted from geometry). Share as source data.');
  } catch (error) {
    result.logs.stderr.push('Source preservation unavailable. ' + error.message);
  }
}

export async function restoreSource(context, primary, text, validate) {
  const start = text.indexOf(marker + prefix);
  if (start < 0) return null;
  const index = start + marker.length;
  const end = text.indexOf(suffix, index);
  if (end < 0) throw Error('Incomplete v14 source.');
  const payload = text.slice(index + prefix.length, end);
  const [hash, data, ...extra] = payload.split('.');
  const model = text.slice(0, index) + text.slice(end + suffix.length);
  if (extra.length || !data || model.includes(prefix) || hash !== await digest(model, data)) {
    throw Error('UXML or source changed.');
  }
  const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
  const original = decodeTextUtf8(bytes);
  if (readCiiVersion(original) !== 14) throw Error('Invalid embedded version.');
  const stem = baseNameWithoutExtension(primary.name);
  const checked = await validate({role:'primary', name:stem+'.cii', bytes});
  const message = 'Restored original CII v14 bytes from unchanged UXML. No model regeneration or repairs applied.';
  const audit = { converter:context.converterId, inputName:primary.name, mode:'unchanged-source-restore',
    bytes:bytes.length, digest:hash, version:14, message };
  context.setStatus?.(message, 'ok');
  const doc=fromUxmlXml(model);
  const reviewOnly=String(doc.header?.analysisRelease).toUpperCase()==='BLOCKED'||doc.header?.purpose==='geometry-review-only';
  return {ok:true, blocked:false, ...(reviewOnly?{reviewOnly:true,reviewMessage:'Original bytes restored; source analysis remains HOLD.'}:{}), outputs:[
    {name:stem+'_restored.cii', base64:data, text:original, mime:'application/octet-stream'},
    {name:stem+'_restore.audit.json', text:JSON.stringify(audit,null,2), mime:'application/json'},
    ...checked.outputs.filter(o=>o.name.endsWith('.json'))
  ], logs:{stdout:[message], stderr:checked.logs?.stderr || []}};
}
