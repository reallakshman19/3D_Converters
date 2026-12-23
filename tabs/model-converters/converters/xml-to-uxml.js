import { convertPsi116ToUxml } from '../../../converters/xml-to-uxml/convert.js';
import { geometryReview } from '../../../converters/xml-to-uxml/review.js';
import { toUxmlXml } from '../../../converters/uxml-cii/uxml-writer.js';
import { baseNameWithoutExtension,decodeTextUtf8 } from '../core/output-utils.js';

export async function run(context) {
  const input=context.inputFiles?.find(f=>f.role==='primary');
  if(!input?.bytes)throw Error('A PSI116 XML file is required.');
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',input.bytes)),n=>n.toString(16).padStart(2,'0')).join('');
  const result=convertPsi116ToUxml(decodeTextUtf8(input.bytes),{sourceName:input.name,sha256:hash});
  const {doc,...audit}=result,review=geometryReview(result);
  audit.geometryReviewAvailable=!!review;
  audit.analysisReleaseBlocked=result.releaseBlocked;
  if(review){audit.reviewKind=review.header.reviewKind;audit.reviewWarning=review.header.notes;audit.reviewDiagnostics=review.diagnostics.slice(result.diagnostics.length);}
  const stem=baseNameWithoutExtension(input.name);
  const outputs=[{name:stem+'.xml-to-uxml.audit.json',text:JSON.stringify(audit,null,2),mime:'application/json;charset=utf-8'}];
  if(!result.releaseBlocked)outputs.unshift({name:stem+'.uxml',text:toUxmlXml(doc),mime:'application/xml;charset=utf-8'});
  if(review)outputs.unshift({name:stem+'.geometry-review.uxml',text:toUxmlXml(review),mime:'application/xml;charset=utf-8'});
  if(review){
    const warning=review.header.notes;
    context.setStatus?.(warning,'warn');
    return {ok:true,blocked:false,reviewOnly:true,reviewMessage:warning,outputs,logs:{stdout:[warning,JSON.stringify(result.summary)],stderr:result.diagnostics.filter(d=>d.severity==='error').map(d=>d.code+': '+d.message)}};
  }
  context.setStatus?.(result.releaseBlocked?'XML → UXML blocked: download the conversion audit.':'XML → UXML complete: '+result.summary.segments+' physical segments.',result.releaseBlocked?'warn':'ok');
  return {ok:!result.releaseBlocked,blocked:result.releaseBlocked,blockedMessage:'XML → UXML blocked; no UXML was emitted. Review the audit.',outputs,logs:{stdout:[JSON.stringify(result.summary)],stderr:result.diagnostics.filter(d=>d.severity==='error').map(d=>d.code+': '+d.message)}};
}
