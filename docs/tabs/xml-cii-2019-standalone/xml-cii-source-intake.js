import { detectXmlCiiWorkflowSourceKind } from './xml-cii-workflow-source-detect.js?v=20260813-mode-a-full-propagation-2';
// Keep uploads immutable. Reports live only as long as the working File.
const receipts = new WeakMap();
const unsafe = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g;

export function repairSourceXml(input) {
  const changes = [];
  // Entity declarations and internal subsets require a real DTD parser.
  if (/<!DOCTYPE\b/i.test(input)) return { text:input, changes };
  const starts = [0];
  for (const m of input.matchAll(/\r\n?|\n/g)) starts.push(m.index+m[0].length);
  function note(offset, action) {
    let lo=0, hi=starts.length;
    while (lo+1<hi) {
      const mid=(lo+hi)>>1;
      if (starts[mid]<=offset) lo=mid;
      else hi=mid;
    }
    changes.push({line:lo+1,column:offset-starts[lo]+1,action});
  }
  const prefix=input.match(/^[^<]+(?=<\?xml\s)/)?.[0] || '';
  if (prefix) note(0,'Removed text before XML declaration');
  // Never interpret ampersands inside CDATA, comments or processing instructions.
  const parts=/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|[^<]+|</g;
  const text=input.slice(prefix.length).replace(parts,(part,index)=>{
    const start=index+prefix.length;
    const protectedPart=part.startsWith('<');
    const pattern=protectedPart ? unsafe : /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);)/g;
    return part.replace(pattern,(value,i)=>{
      if(value==='&'){
        note(start+i,'Escaped literal & as &amp;');
        return '&amp;';
      }
      note(start+i,'Replaced invalid XML character U+'+value.charCodeAt(0).toString(16).padStart(4,'0')+' with a space');
      return ' '; // never join two number fragments
    });
  });
  return {text,changes};
}

export function sourceReceipt(file) { return receipts.get(file); }

function decode(buffer) {
  const bytes=new Uint8Array(buffer);
  const encoding=bytes[0]===255&&bytes[1]===254?'utf-16le':bytes[0]===254&&bytes[1]===255?'utf-16be':'utf-8';
  const text=new TextDecoder(encoding,{fatal:true}).decode(bytes);
  return {text,encoding,bom:encoding==="utf-8" && bytes[0]===239 && bytes[1]===187 && bytes[2]===191};
}

// Standalone scales PSI mass when writing CII. Only bypass the legacy
// force conversion when both source fields independently confirm kg.
export function useSourceMassKg(comp,weight) {
  const raw=comp.rawAttributes||{};
  const mass=raw['PIPETOOLS-COMPONENT-MASS-KG'];
  const field=raw['CII-ORIGINAL-RIGID-FIELD'];
  const scale=Number(raw['CII-ORIGINAL-WEIGHT-SCALE']);
  return [1,10].includes(scale) && weight>0 && Math.abs(Number(mass)-weight)<1e-9
    && Math.abs(Number(field)-weight*scale)<1e-7;
}

export async function prepareSourceFile(file) {
  const decoded=file.arrayBuffer ? decode(await file.arrayBuffer()) : {text:await file.text(),encoding:'utf-8'};
  const repaired=repairSourceXml(decoded.text);
  let text=repaired.text;
  const changes=repaired.changes;
  if(decoded.encoding!=='utf-8'){
    text=text.replace(/^(<\?xml\s[^?]*encoding\s*=\s*["'])utf-16(?:le|be)?/i,'$1utf-8');
    changes.unshift({line:1,column:1,action:'Decoded '+decoded.encoding+' BOM and converted to UTF-8'});
  }
  const isUxml=/\.uxml$/i.test(file.name)||/^\s*(?:<\?xml[^?]*\?>\s*)?<UXML\b/i.test(text);
  if(!isUxml && !changes.length) return {file,text};
  const parsed=new DOMParser().parseFromString(text,'application/xml');
  if(parsed.querySelector('parsererror'))throw Error('XML still malformed. '+parsed.querySelector('parsererror').textContent.slice(0,220));
  let diagnostics=[],summary;
  if(isUxml){
    const root=parsed.documentElement;
    if(root.localName!=='UXML')throw Error('Expected an Iso Draw UXML document.');
    const {fromUxmlXml}=await import('../../vendor/from-uxml-xml.js');
    const {convertUxmlToPsiXml}=await import('../../converters/uxml-cii/uxml-to-psi-xml.js');
    const graph=fromUxmlXml(new XMLSerializer().serializeToString(root));
    const statedUnits=JSON.parse(root.querySelector('Units')?.getAttribute('data')||'{}');
    const result=convertUxmlToPsiXml(graph,{sourceName:file.name,statedUnits,useSourceMassKg});
    if(!result.summary.rows)throw Error(result.diagnostics[0]?.message||'No usable UXML geometry.');
    diagnostics=result.diagnostics.map(d=>({code:d.code,message:d.message,severity:'warning'}));
    for(const loss of graph.lossContract||[])if(loss.written===false)
      diagnostics.push({code:'SOURCE_OMISSION',message:JSON.stringify(loss),severity:'warning'});
    summary=result.summary;
    text=result.xmlText;
  }
  const name=file.name.replace(/\.[^.]+$/,'')+(isUxml?'-from-UXML':'-repaired')+'.xml';
  const working=new File([decoded.bom?'\uFEFF':'',text],name,{type:'application/xml'});
  receipts.set(working,{original:file,isUxml,changes,diagnostics,summary});
  return {file:working,text};
}

export async function sourceRows(files, state) {
  const rows = [];
  const rejected = [];
  const sharedSupportConfigJson = state.sourceBatch?.sharedSupportConfigJson || state.supportConfigJson;
  for (const file of files) {
    try {
      const {file:working,text:sourceText} = await prepareSourceFile(file);
      if (!String(sourceText || '').trim()) {
        rejected.push(`${file.name} is empty; no XML text was read (${Number(file.size || 0)} bytes reported by browser).`);
        continue;
      }
      const kind = detectXmlCiiWorkflowSourceKind(sourceText, 'xml');
      if (kind !== 'xml') {
        rejected.push(`${file.name} is ${kind}; Choose PSI116 XML or Iso Draw UXML.`);
        continue;
      }
      rows.push({
        sourceFile: working,
        fileName: working.name,
        sourceText,
        supportConfigJson: sharedSupportConfigJson,
      });
    } catch (error) {
      rejected.push(`${file.name}: ${error?.message || error}`);
    }
  }
  return { rows, rejected };
}
