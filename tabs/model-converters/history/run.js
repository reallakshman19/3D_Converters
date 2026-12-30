import {restoreNativeRestBaseline} from './native-rest-baseline.js';
import {initialNativeLineage,nextNativeLineage,loadNativeLineage} from './native-lineage.js';
import {auditTopologyFootprint} from './native-reference-inventory.js';
import {legacySourceText} from '../converters/cii14-source.js';
import {nativeProcessValues} from './native-fields.js';
import {readCiiVersion} from '../../../converters/uxml-cii/cii-reader.js';
import {verifyScalarCustody,nativeSectionInventory} from './native-custody.js';
import {embedHistory,stripHistory} from './embedded.js';
import {projectSplit} from './review-split.js';
import {directGaps,directRestProperties,supportChanges,verifySupports} from './support-edits.js';
import {encode,decode,hash,zip,unzip} from './archive.js';
import {readEditor,geometryChanges} from './geometry.js';
import {junctions} from './junctions.js';
import {dependencies} from './dependencies.js';
import {applyJoin,joinOptions,opaqueTopologyFamilies,nativeIndex,writeNative,planGeometry,verifyVector,joinSplit} from './native.js';
import {compare,review} from './compare.js';
import {arrayBufferToBase64} from '../core/output-utils.js';
import {fromUxmlXml} from '../../../vendor/from-uxml-xml.js';
import {toUxmlXml} from '../../../converters/uxml-cii/uxml-writer.js';

const json=o=>JSON.stringify(o,null,2);
const binary=(name,bytes)=>({name,base64:arrayBufferToBase64(bytes),mime:'application/octet-stream'});
const audit=(stem,report)=>({name:stem+'.history.audit.json',text:json(report),mime:'application/json'});
const schema='cii-history/v1';
const stemOf=name=>name.replace(/\.[^.]+$/,'').replace(/[^\w-]+/g,'_');
async function checkpoint(files,name,bytes,text,report,parent=null,embed=false,external=true){
  const rev=parent?'R'+(Number(parent.slice(1))+1):'R0';
  const graph=fromUxmlXml(text),sourceHash=await hash(bytes);
  const project=parent?await hash(files.get('R0/original.CII')):sourceHash;
  graph.header.ciiHistory={project,revision:rev,sourceHash};
  const prefix=rev+'/',native=nativeIndex(bytes,graph);
  const {elements,owners,control,seeds,referenceInventory}=native;
  let lineage;
  if(!parent)lineage=initialNativeLineage(project,elements);
  else{
    const {current,cache}=loadNativeLineage(files,project,parent);
    const merge=report.changes?.some(c=>c.kind==='merge');
    const ancestor=merge&&cache.get(JSON.parse(decode(files.get(parent+'/revision.json'))).parent);
    lineage=nextNativeLineage(current.lineage,current.elements,elements,rev,report,
      {ancestor:ancestor?.lineage,ancestorElements:ancestor?.elements});
  }
  const lineageByRecord=new Map(lineage.records.map(r=>[r.record,r]));
  // Source references bind the projected component to a native record within
  // its immutable revision, not to a mutable display node number.
  graph.sources=graph.sources.filter(s=>s.id!=='cii-native-index');
  graph.sources.push({id:'cii-native-index',kind:'cii-native-revision-index',project,revision:rev,
    sha256:sourceHash,dialect:readCiiVersion(new TextDecoder().decode(bytes)),records:elements.length});
  const records=new Map(elements.map(e=>[e.id,e])),projectionCorrections=[];
  for(const c of graph.components){
    const e=records.get(c.id);
    if(!e)continue;
    // The dialect bridge can round native values in the preview. Use the original
    // native fields (not the rounded bridge) as the revision's engineering basis.
    for(const [key,value] of Object.entries(nativeProcessValues(native,e))){
      const prior=c.rawAttributes[key]??null;
      if(prior!==value)projectionCorrections.push({componentId:c.id,key,bridge:prior,native:value});
      if(value===null)delete c.rawAttributes[key];else c.rawAttributes[key]=value;
    }
    c.sourceRefs=[...(c.sourceRefs||[]).filter(r=>r.sourceId!=='cii-native-index'),
      {sourceId:'cii-native-index',record:e.record,section:'ELEMENTS',revision:rev,from:e.from,to:e.to,pointers:e.pointers,physicalUid:lineageByRecord.get(e.record).uid,fromUid:lineageByRecord.get(e.record).fromUid,toUid:lineageByRecord.get(e.record).toUid}];
  }
  const sourceDependencies=dependencies(native,graph);
  projectionCorrections.push(...restoreNativeRestBaseline(graph,native,sourceDependencies));
  const model=toUxmlXml(graph);
  files.set(prefix+'dependencies.json',encode(json(sourceDependencies)));
  files.set(prefix+'original.CII',bytes);
  files.set(prefix+'baseline.uxml',encode(model));
  files.set(prefix+'elements.json',encode(json({elements,owners,control,seeds})));
  files.set(prefix+'native-sections.json',encode(json(await nativeSectionInventory(native))));
  files.set(prefix+'native-references.json',encode(json(referenceInventory)));
  files.set(prefix+'native-lineage.json',encode(json(lineage)));
  files.set(prefix+'revision.json',encode(json({rev,parent,sourceHash,report,projectionCorrections})));
  files.delete('manifest.json');
  const sums={};
  for(const [k,v] of files)sums[k]=await hash(v);
  files.set('manifest.json',encode(json({schema,project,head:rev,sourceName:name,files:sums})));
  const stem=stemOf(name)+'-'+rev,history=await zip(files);
  const modelName=stem+'.uxml',historyName=stem+'.ciihistory.zip';
  const bundle=external?await zip(new Map([[modelName,encode(model)],[historyName,history]])):null;
  let standalone=embed?await embedHistory(model,history):model;
  if(embed&&readCiiVersion(new TextDecoder().decode(bytes))===14)
    standalone=(await legacySourceText(standalone,bytes)).text;
  return [{name:modelName,text:standalone,mime:'application/xml'},...(external?[binary(historyName,history),binary(stem+'.project.zip',bundle)]:[])];
}
export async function startHistory(result,primary,{embed=false,external=true}={}){
  const model=result.outputs[0];
  const report=JSON.parse(result.outputs.find(o=>o.name.endsWith('_cii_uxml.audit.json')).text);
  const [working,...files]=await checkpoint(new Map(),primary.name,new Uint8Array(primary.bytes),model.text,report,null,embed,external);
  Object.assign(model,working);
  if(external)result.outputs.push(...files);
  result.logs.stdout.push(embed?'R0 native revision embedded in UXML; supported edits do not require an external history ZIP.':'R0 saved. Project ZIP includes private original CII and editable UXML.');
}
async function open(files){
  const manifest=JSON.parse(decode(files.get('manifest.json')));
  if(![schema,'cii-history/example-0.1'].includes(manifest.schema)||!/^R\d+$/.test(manifest.head))throw Error('Unknown history format');
  for(const [k,v] of files){
    if(k!=='manifest.json'&&await hash(v)!==manifest.files[k])throw Error('History hash mismatch '+k);
  }
  for(const k of Object.keys(manifest.files))if(!files.has(k))throw Error('Incomplete history');
  return manifest;
}
export async function unpackProject(primary){
  const entries=await unzip(primary.bytes);
  const pick=ext=>{
    const matches=[...entries].filter(([k])=>k.endsWith(ext));
    if(matches.length!==1)throw Error('Project requires one '+ext);
    return {name:matches[0][0],bytes:matches[0][1]};
  };
  return [{...pick('.uxml'),role:'primary'},{...pick('.ciihistory.zip'),role:'history'}];
}
export function notice(stem,report,message){
  return {ok:true,reviewOnly:true,reviewMessage:message,outputs:[audit(stem,{...report,message})],
    logs:{stdout:[],stderr:[message]}};
}
export async function reconcile(primary,side,options,reopen,regenerate){
  const files=await unzip(side.bytes),manifest=await open(files);
  const rev=manifest.head,prefix=rev+'/',src=files.get(prefix+'original.CII');
  if(!src||options.expectedVersion&&readCiiVersion(new TextDecoder().decode(src))!==options.expectedVersion)
    throw Error('Native revision dialect does not match selected converter');
  let baseline=decode(files.get(prefix+'baseline.uxml'));
  let base=fromUxmlXml(baseline),source=src;
  const {current,projection}=readEditor(decode(primary.bytes),base);
  const prior=JSON.parse(decode(files.get(prefix+'revision.json')));
  let merge,joined;
  if(prior.parent&&current.header.ciiHistory?.revision===prior.parent&&prior.report?.changes?.length===1&&prior.report.changes[0].kind==='split'){
    const parent=fromUxmlXml(decode(files.get(prior.parent+'/baseline.uxml')));
    source=files.get(prior.parent+'/original.CII');
    if(await hash(src)!==prior.report.outputHash||await hash(source)!==prior.report.sourceHash)
      throw Error('Split lineage mismatch');
    joined=joinSplit(nativeIndex(src,base),prior.report.changes[0],nativeIndex(source,parent));
    if(await hash(joined)!==prior.report.sourceHash)throw Error('Merged records differ from original');
    base=parent;
    merge={...prior.report.changes[0],kind:'merge'};
  }
  // Legacy consumers still need the exact v14 source snapshot. A legitimate
  // model edit invalidates its whole-document hash, but its native bytes must
  // still match the immutable revision packet. Never accept two source truths.
  const snapshots=current.sources.filter(s=>s.kind==='cii14-source-v1');
  if(snapshots.length>1)throw Error('Duplicate legacy native source');
  if(snapshots.length){
    const parts=String(snapshots[0].payload||'').split('.');
    if(parts.length!==2||!parts[0]||!parts[1])throw Error('Malformed legacy native source');
    const compatibility=Uint8Array.from(atob(parts[1]),c=>c.charCodeAt(0));
    if(await hash(compatibility)!==await hash(source))throw Error('Legacy and native revision source bytes differ');
  }
  stripHistory(current);
  if(base.header.modelId!==current.header.modelId||base.header.createdAt!==current.header.createdAt||
     json(base.header.ciiHistory)!==json(current.header.ciiHistory))throw Error('Different project or parent revision');
  if(!merge&&manifest.schema===schema&&(base.header.ciiHistory?.sourceHash!==await hash(src)||
    base.header.ciiHistory?.revision!==rev||base.header.ciiHistory?.project!==await hash(files.get('R0/original.CII'))))throw Error('Revision binding failed');
  const index=nativeIndex(source,base),stem=stemOf(manifest.sourceName);
  const historyLineage=loadNativeLineage(files,manifest.project,rev).current.lineage;
  const info=dependencies(index,base),inventory=index.referenceInventory;
  info.referenceCustody={ok:inventory.ok,status:inventory.topologyAuthority??(inventory.opaque.length||!inventory.ok?'HOLD':'REFERENCE_REVIEW_REQUIRED'),
    totalOwners:inventory.owners.length,totalNodeReferences:inventory.references.length,
    materialOwners:inventory.elements.filter(e=>e.materialOwner).length,
    families:Object.entries(inventory.references.reduce((m,r)=>(m[r.family]=(m[r.family]||0)+1,m),{})),
    opaque:inventory.opaque,errors:inventory.errors,witnesses:inventory.references.slice(0,40)};
  info.junctions=junctions(index,base);
  let edits=[],issue;
  try {edits=geometryChanges(base,current,index);if(!projection)edits.push(...directRestProperties(base,current,index,info));edits.push(...(projection?supportChanges(projection.supports,info,base):directGaps(base,current,info)));}
  catch(e){issue=e.message;}
  projectSplit(projection,index,edits);
  for(const c of edits.filter(x=>x.kind==='move')){
    const ends=index.elements.filter(e=>c.records.includes(e.record)).flatMap(e=>[e.from,e.to]);
    c.bends=index.elements.filter(e=>e.pointers.BEND&&ends.includes(e.to)).map(e=>e.to);
  }
  const report={revision:rev,projection,elements:index.count,inputHash:await hash(primary.bytes),...compare(base,current,index)};
  if(issue)report.unsupported.push({reason:issue});
  if(merge&&(edits.length||report.unsupported.length||report.changes.length))throw Error('Merge requires the exact unsplit parent');
  report.changes.push(...(merge?[merge]:edits));
  if(report.changes.some(c=>c.kind==='support-property')&&report.changes.some(c=>!['support-property','wall','process'].includes(c.kind)))
    report.unsupported.push({reason:'Native rest property edit must be a scalar-only revision'});
  report.sourceHash=await hash(src);
  report.nativeContext={secondAxes:info.twoWayOrSigned.length,connected:info.connected.length,hangers:info.hangers.length,
    bends:base.components.filter(c=>c.type==='ELBOW').length,olets:base.components.filter(c=>c.type==='OLET').length};
  const split=edits.find(c=>c.kind==='split');
  if(split)split.newNode=[index.referenceInventory.reservedNodeIds,historyLineage.everNodeNumbers].reduce((max,ids)=>ids.reduce((m,n)=>Math.max(m,n),max),0)+1;
  report.unchangedPrimary=index.count-new Set(report.changes.filter(c=>c.record).flatMap(c=>c.records||[c.record])).size;
  if(report.unsupported.length)delete report.unchangedPrimary;
  report.auxiliaryReferences=Object.values(index.owners).reduce((n,refs)=>n+refs.length,0);
  if(options.requireUnchangedNative&&(projection||merge||report.changes.length||report.unsupported.length))
    throw Error('Review recovery requires the unchanged native revision; edited projection excluded');
  if((options.embeddedNative||options.requireUnchangedNative)&&!options.historyDecisions&&!projection&&!merge&&!report.changes.length&&!report.unsupported.length){
    const checked=await reopen({role:'primary',name:manifest.sourceName,bytes:src});
    if(!checked.ok||!checked.outputs.some(o=>o.name.endsWith('.uxml')))throw Error('Embedded original native readback failed');
    const message='Restored exact original native revision; analysis qualification not asserted.';
    const restored=notice(stem,{...report,outputHash:await hash(src),mode:'embedded exact restore'},message);
    restored.outputs.unshift(binary(stem+'-'+rev+'-restored.cii',src));
    return restored;
  }
  if(!projection&&!report.changes.length&&!report.unsupported.length)info.joins=joinOptions(index,info,base);
  const picks=await review(report,rev,options,base,info);
  if(picks.action==='audit')return notice(stem,report,'Comparison only');
  if(picks.action==='original'){
    const r=notice(stem,report,'Original revision only. Edits excluded.');
    r.outputs.unshift(binary(stem+'-'+rev+'-original.cii',src));return r;
  }
  if(report.unsupported.length){
    const message='Native export held: changes outside verified native scope. No geometry fallback; original revision remains available.';
    return {...notice(stem,{...report,releaseBlocked:true},message),ok:false,blocked:true,blockedMessage:message};
  }
  for(const item of report.changes){
    if(['wall','process','move','split','merge','support','support-property'].includes(item.kind))continue;
    const choice=picks[item.id];
    if(choice==='recover'||(choice==='remove'&&item.removable)){item.was=item.kind;item.kind=choice;}
    else {
      const r=notice(stem,report,'Unresolved omission. Original available separately. Pending changes excluded.');
      r.outputs.push(binary(stem+'-'+rev+'-original.cii',src));return r;
    }
  }
  if(report.changes.some(c=>c.kind==='remove')&&(opaqueTopologyFamilies(index).length||info.unindexedHangers)){
    const message='Deletion held: opaque native dependencies must be mapped before topology changes.';
    return {...notice(stem,{...report,releaseBlocked:true},message),ok:false,blocked:true,blockedMessage:message};
  }
  for(const c of report.changes)if(c.kind==='support'&&picks[c.decision||c.id]==='retain')c.kind='retain';
  if(split&&picks.newNode!==undefined)split.newNode=Number(picks.newNode);
  const footprint={newNodes:split?[split.newNode]:[],movedNodes:report.changes.filter(c=>c.kind==='move').map(c=>c.node),
    removedElements:report.changes.filter(c=>c.kind==='remove').map(c=>c.record)};
  if(Object.values(footprint).some(a=>a.length)){
    const custody=auditTopologyFootprint(index.referenceInventory,footprint);
    if(split&&historyLineage.everNodeNumbers.includes(split.newNode))custody.blockers.push({code:'HISTORICAL_NODE_NUMBER_RESERVED',node:split.newNode});
    if(custody.blockers.length){
      const message='Topology mutation held by native node-reference custody.';
      return {...notice(stem,{...report,referenceCustody:custody,releaseBlocked:true},message),ok:false,blocked:true,blockedMessage:message};
    }
  }
  try{planGeometry(index,report.changes,base,info);}
  catch(error){
    const message=error.message+'. Native export held; original revision is available separately.';
    return {...notice(stem,{...report,releaseBlocked:true},message),ok:false,blocked:true,blockedMessage:message};
  }
  const choice=info.joins?.find(c=>c.node===Number(picks.joinNode));
  if(choice){
    report.join=choice;
    report.changes.push(applyJoin(index,choice));
    report.unchangedPrimary-=2;
  }
  const bytes=joined??writeNative(index,report.changes);
  const scalarOnly=report.changes.every(c=>['wall','process','support-property','recover','retain'].includes(c.kind));
  if(scalarOnly)verifyScalarCustody(source,bytes,index,report.changes);
  const removed=report.changes.filter(c=>c.kind==='remove');
  const result=await reopen({role:'primary',name:manifest.sourceName,bytes});
  const model=result.outputs.find(o=>o.name.endsWith('.uxml'));
  if(!result.ok||!model){
    const r=notice(stem,report,'Native readback failed. See diagnostics for unresolved geometry.');
    r.outputs.push(binary(stem+'-'+rev+'-original.cii',src),...result.outputs);
    r.logs.stderr.push(...result.logs.stderr);
    return r;
  }
  const graph=fromUxmlXml(model.text),check=nativeIndex(bytes,graph);
  if(check.count!==index.elements.length-removed.length)throw Error('Readback count mismatch');
  const retained=index.elements.filter(e=>!removed.some(c=>c.record===e.record));
  const byId=new Map(graph.components.map(c=>[c.id,c]));
  check.elements.forEach((e,i)=>{
    const old=retained[i],wall=report.changes.find(c=>c.record===old.record&&c.kind==='wall');
    verifyVector(old,check,e);
    const process=report.changes.find(c=>c.record===old.record&&c.kind==='process');
    if(process&&process.fields.some(f=>nativeProcessValues(check,e)[f.key]!==f.value))
      throw Error('Native process readback mismatch '+old.record);
    if(e.from!==old.from||e.to!==old.to||json(e.pointers)!==json(old.pointers)||
      (wall&&byId.get(e.id).derived.engineeringGeometry.wallThicknessMm!==wall.value))throw Error('Native readback mismatch '+old.record);
  });
  verifySupports(info.slots,dependencies(check,graph).slots,report.changes);
  for(const c of report.changes.filter(c=>c.kind==='support-property')){
    const restraint=graph.supports.find(s=>s.id===c.supportId)?.restraint;
    if(!restraint||c.fields.some(f=>restraint[f.key]!==(f.uxmlValue??f.value)))throw Error('Native rest UXML readback mismatch');
  }
  const confirm=report.changes.filter(c=>c.kind==='support'&&c.side&&
    !byId.get(c.id)?.rawAttributes?.['PIPETOOLS-SUPPORT-CLEARANCES']).map(c=>c.node);
  if(confirm.length)report.confirmSideAt=confirm;
  report.outputHash=await hash(bytes);
  report.readbackJunctions=junctions(check,graph);
  if(report.changes.some(c=>c.bends?.length)){
    const legs=report.readbackJunctions.shortBends;
    report.bendReview={before:info.junctions.shortBends,after:legs};
  }
  report.preservedNativeSlots=info.slots.length;
  report.mode=choice?'explicit pipe join':merge?'merge verified split':split?'split':edits.some(c=>['move','support'].includes(c.kind))?'connected geometry edit':removed.length?'deletion review':report.changes.some(c=>['wall','process','support-property'].includes(c.kind))?'native edit':'source recovery';
  const outputs=[binary(stem+'-'+rev+'-export.cii',bytes),audit(stem,report)];
  if(options.generateHistory!==false||options.preserveSource!==false){
    const [working,...external]=await checkpoint(files,manifest.sourceName,bytes,model.text,report,rev,options.preserveSource!==false,options.generateHistory!==false);
    outputs.push(working,...(options.generateHistory!==false?external:[]));
  } else outputs.push(model);
  outputs.push(audit(stem+'.dependencies',info));
  const unequal=projection?.supports.filter(r=>r.unequal).map(r=>r.node)||[];
  const message=(unequal.length?'Unequal gaps excluded. Original restraints retained at '+unequal.join(', ')+'. ':'')+(confirm.length?'Confirm guide or stop sides in Iso Draw at '+confirm.join(', ')+'. ':'')+(report.bendReview?'Check bend fit after rotation. Short legs in mm '+report.bendReview.after.map(x=>x.node+' ('+x.shortfallMm.toFixed(4)+')').join(', ')+'. ':'')+(projection?'Review projection · verified pipe, split and support changes only. ':'')+report.mode+' · '+check.count+' elements. Verify geometry and supports before analysis.';
  outputs.push(...result.outputs.filter(o=>o.name.endsWith('.audit.json')));
  return {ok:true,reviewOnly:true,reviewMessage:message,outputs,logs:{stdout:[message],stderr:result.logs.stderr}};
}
