import {fromUxmlXml} from '../../../vendor/from-uxml-xml.js';
const REVIEW='uxml-topology-v1-cii14-review';
const stable=v=>JSON.stringify(v,(_k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
export function isPtsReviewArchive(text){
  return /^\s*<UXML\b[^>]*\bschemaVersion=["']uxml-topology-v1-cii14-review["']/.test(text);
}
export function ptsOriginalSource(text){
  if(!isPtsReviewArchive(text))throw Error('Not a PipingTools CII14 review archive');
  // PipingTools' native review serializer escapes nested original XML; protect
  // literal ampersands from the legacy converter reader's second decode.
  const outer=fromUxmlXml(text.replaceAll('&amp;','\\u0026'));
  const archive=outer.adapter?.isoDocState?.ciiReviewArchive;
  if(outer.schemaVersion!==REVIEW||outer.header?.analysisRelease!=='BLOCKED'||outer.adapter?.kind!=='ISO3D_ROUNDTRIP_ADAPTER'
    ||archive?.review?.schema!=='iso-cii14-source-review/v1'||archive.review.analysisRelease!=='BLOCKED'
    ||typeof archive.review.rawText!=='string'||!archive.sourceMap?.graph)
    throw Error('Invalid CII14 review source envelope');
  const inner=fromUxmlXml(archive.review.rawText);
  if(inner.schemaVersion!=='uxml-topology-v1'||inner.adapter?.name!=='cii-to-uxml'
    ||inner.header?.axes?.source?.format!=='CII 14'||inner.header?.analysisRelease!=='BLOCKED'
    ||stable(inner)!==stable(archive.sourceMap.graph))throw Error('Review archive original source map differs');
  return archive.review.rawText;
}
export async function confirmPtsOriginal(options={}){
  if(typeof document==='undefined')return options.historyDecisions?.action==='original';
  const dialog=document.createElement('dialog');
  dialog.style.cssText='max-width:600px;padding:24px;background:#102139;color:white;border:1px solid #64748b;border-radius:10px';
  const title=document.createElement('h2');title.textContent='CII14 review archive · recover original only';
  const detail=document.createElement('p');detail.textContent='The original exchange is retained in this review project. Sketch changes and engineering reviews are NOT applied. Recover the byte-identical original native revision for review, or cancel.';
  const cancel=document.createElement('button');cancel.textContent='Cancel';cancel.onclick=()=>dialog.close('cancel');
  const original=document.createElement('button');original.textContent='Recover original CII (exclude sketch edits)';original.onclick=()=>dialog.close('original');
  dialog.append(title,detail,cancel,original);document.body.append(dialog);dialog.showModal();
  const choice=await new Promise(resolve=>dialog.onclose=()=>resolve(dialog.returnValue));dialog.remove();
  return choice==='original';
}
