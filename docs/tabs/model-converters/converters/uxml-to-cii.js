import {readCiiVersion} from '../../../converters/uxml-cii/cii-reader.js';
import {extractHistory} from '../history/embedded.js';
import {startHistory,reconcile,notice,unpackProject} from '../history/run.js';
import {hash} from '../history/archive.js';
import {applyLoopVectors} from '../../../converters/uxml-cii/loop-vectors.js';
import { fromUxmlXml } from '../../../vendor/from-uxml-xml.js';
import { convertUxmlToPsiXml, uxmlPsiTraceToCsv } from '../../../converters/uxml-cii/uxml-to-psi-xml.js';
import { convertCiiTextToUxml, parseStage1Trace } from '../../../converters/uxml-cii/cii-to-uxml.js';
import { toUxmlXml } from '../../../converters/uxml-cii/uxml-writer.js';
import { run as xmlToCiiRun } from './xmltocii2019_runner.js?v=20260620-weight-ready-1';
import { decodeTextUtf8, encodeTextUtf8, baseNameWithoutExtension } from '../core/output-utils.js';

/**
 * Runs "UXML <-> CII". Direction is taken from the file.
 * Parameters: converter context with a primary .uxml (stage 1) or .cii (stage 2) file and, for
 *   a .cii, an optional secondary stage 1 trace CSV (it names components; it never changes a
 *   CII value); extras.xmlToCiiDefaults are the XML->CII(2019) defaults. The CII step runs without that entry's browser
 *   enrichment (createEnrichedXml false): the enrichment replaces process data, wall and
 *   corrosion allowance from line lists or fixed defaults, and the PSI XML already
 *   carries the UXML's own values.
 * Outputs: CII (from the XML->CII(2019) engine), the PSI116 XML it was made from,
 *   a trace CSV (UXML id -> PSI row/node) and an audit JSON.
 * Outputs (.cii): the UXML (uxml-topology-v1), a trace CSV (CII element/node -> UXML id) and
 *   an audit JSON.
 * Fallback: none. Any error in the UXML->PSI step blocks the CII, and any error reading the
 *   CII blocks the UXML; the audit and trace say what could not be placed.
 */

function primaryInput(context) {
  const primary = context?.inputFiles?.find((file) => file.role === 'primary');
  if (!primary || !primary.bytes) throw new Error('Select a .uxml file (or a .cii file for the reverse direction).');
  return primary;
}

export function isCiiInput(name, text) {
  return /\.cii$/i.test(String(name || '')) || /^\s*#\$\s*VERSION/.test(String(text || '').slice(0, 200));
}

function readStatedUnits(text) {
  const m = String(text || '').match(/<Units\b[^>]*\bdata="([^"]*)"/);
  if (!m) return {};
  const json = m[1].replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  try { const v = JSON.parse(json); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}

function nativeHold(message) {
  return {...notice('native', {releaseBlocked:true},message),ok:false,blocked:true,blockedMessage:message};
}

// V11 files can use the same native revision contract without a dialect bridge.
// V14 wrappers call runCore for their already-validated bridge model.
export async function run(context,extras={}){
  let files=context.inputFiles;
  let primary=primaryInput(context);
  if(/\.project\.zip$/i.test(primary.name)){
    try{files=await unpackProject(primary);primary=files.find(f=>f.role==='primary');}
    catch(e){return nativeHold(e.message);}
  }
  const text=decodeTextUtf8(primary.bytes),options=context.options||{};
  if(isCiiInput(primary.name,text)){
    if(readCiiVersion(text)!==11)return runCore(context,extras);
    const result=await runCore({...context,inputFiles:files},{...extras,sourceVersion:11,nativeCustody:true});
    if(!result.ok)return result;
    const originalName=result.outputs[0].name;
    try{await startHistory(result,primary,{embed:true,external:options.generateHistory===true});
      if(options.generateHistory!==true)result.outputs[0].name=originalName;}
    catch(e){return nativeHold('Native V11 revision unavailable: '+e.message);}
    return result;
  }
  try{
    const embedded=await extractHistory(text),external=files.find(f=>f.role==='history');
    if(embedded&&external&&await hash(embedded.bytes)!==await hash(external.bytes))return nativeHold('External and embedded histories differ.');
    const side=external||embedded;
    if(side){
      if(options.useHistory===false)return nativeHold('Native history disabled.');
      const reopen=file=>runCore({...context,converterId:'history-readback',inputFiles:[file]},
        {...extras,sourceVersion:11,nativeCustody:true});
      return await reconcile(primary,side,{...options,preserveSource:true,expectedVersion:11,embeddedNative:!!embedded&&!external},reopen);
    }
    const doc=fromUxmlXml(text);
    if(doc.header?.ciiHistory||/^CII (11|14)$/.test(doc.header?.axes?.source?.format||'')||doc.sources.some(s=>s.kind==='cii14-source-v1'))
      return nativeHold('CII-origin UXML requires a valid native revision or original-source route. No geometry fallback.');
  }catch(e){return nativeHold('Native history could not be applied. '+e.message);}
  return runCore({...context,inputFiles:files},extras);
}

export async function runCore(context, extras = {}) {
  const primary = primaryInput(context);
  const text = decodeTextUtf8(primary.bytes);
  if (isCiiInput(primary.name, text)) return runCiiToUxml(context, primary, text, extras.sourceVersion,extras.nativeCustody);
  const stem = baseNameWithoutExtension(primary.name);
  const doc = fromUxmlXml(text);
  // The reader fills unit defaults; pass the units the file states so "assumed" is reported.
  const statedUnits = readStatedUnits(text);
  const options = context.options || {};
  const result = convertUxmlToPsiXml(doc, {
    sourceName: primary.name,
    nodeStart: options.nodeStart,
    keepLoopVectors: options.keepLoopVectors === true,
    keepStationIdentity: options.keepStationIdentity === true,
    keepShortCiiSpans: options.keepShortCiiSpans === true,
    keepCiiStations: options.keepCiiStations === true,
    nodeStep: options.nodeStep,
    allowUnwrittenSprings: options.allowUnwrittenSprings === true,
    statedUnits,
  });
  const audit = {
    schema: 'uxml-to-cii-audit/v1',
    converter: context.converterId || 'uxml_cii',
    direction: 'UXML -> CII',
    inputName: primary.name,
    uxml: { schemaVersion: doc.schemaVersion, profile: doc.profile, units: doc.units },
    summary: result.summary,
    releaseBlocked: result.releaseBlocked,
    diagnostics: result.diagnostics,
  };
  const auditOutput = { name: `${stem}_uxml_cii.audit.json`, text: JSON.stringify(audit, null, 2), mime: 'application/json;charset=utf-8' };
  const traceOutput = { name: `${stem}_uxml_cii.trace.csv`, text: uxmlPsiTraceToCsv(result.trace), mime: 'text/csv;charset=utf-8' };
  const diagLines = result.diagnostics.map((d) => `${d.severity} ${d.code}: ${d.message}`);
  const summaryLine = `UXML read: ${result.summary.components} component(s), ${result.summary.placedComponents} placed, ${result.summary.branches} branch(es), ${result.summary.numberedRows} node(s), ${result.summary.restraints} restraint(s).`;

  if (result.releaseBlocked) {
    context.setStatus?.(`UXML -> CII blocked: ${result.summary.errors} error(s). See the audit; no CII was written.`, 'warn');
    return {
      ok: false,
      blocked: true,
      outputs: [auditOutput, traceOutput],
      logs: { stdout: [summaryLine, 'No CII written: the UXML has errors listed below.'], stderr: diagLines },
    };
  }

  const psiName = `${stem}_uxml.psi.xml`;
  context.setStatus?.('UXML mapped; running XML->CII(2019)...', 'running');
  const ciiResponse = await xmlToCiiRun({
    ...context,
    converterId: 'xml_to_cii',
    inputFiles: [{ role: 'primary', name: psiName, bytes: encodeTextUtf8(result.xmlText) }],
    // No popup callbacks: with createEnrichedXml false the XML->CII(2019) runner never calls them.
    options: { ...(extras.xmlToCiiDefaults || {}), createEnrichedXml: false },
  });
  const engineOutputs = Array.isArray(ciiResponse?.outputs) ? ciiResponse.outputs : [];
  const ciiOutputs = ciiResponse?.ok === false || ciiResponse?.blocked ? [] : engineOutputs.filter((o) => /\.cii$/i.test(o?.name || ''));
  if(ciiOutputs.length===1&&result.loopVectors?.length){
    const restored=applyLoopVectors(ciiOutputs[0].text,result.loopVectors);
    ciiOutputs[0]={...ciiOutputs[0],text:restored.text};
    audit.loopVectors=restored.applied;
    auditOutput.text=JSON.stringify(audit,null,2);
    diagLines.push('Review loop closure. Restored '+restored.applied.length+' of '+result.loopVectors.length+' matched source vectors.');
  }
  const otherOutputs = engineOutputs.filter((o) => !/\.cii$/i.test(o?.name || ''));
  if (!ciiOutputs.length) context.setStatus?.('XML->CII(2019) returned no CII; see the logs.', 'warn');
  else context.setStatus?.(`UXML -> CII done: ${ciiOutputs[0].name}.`, 'ok');
  return {
    ...ciiResponse,
    ok: ciiOutputs.length > 0,
    blocked: ciiOutputs.length === 0,
    outputs: [
      ...ciiOutputs,
      { name: psiName, text: result.xmlText, mime: 'application/xml;charset=utf-8' },
      traceOutput,
      auditOutput,
      ...otherOutputs,
    ],
    logs: {
      stdout: [summaryLine, ...(ciiResponse?.logs?.stdout || [])],
      stderr: [...diagLines, ...(ciiResponse?.logs?.stderr || [])],
    },
  };
}

const CII_TRACE_COLUMNS = ['ciiElement', 'ciiNodes', 'uxmlId', 'uxmlType', 'position', 'note'];
function ciiTraceToCsv(rows) {
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return [CII_TRACE_COLUMNS.join(','), ...(rows || []).map((row) => CII_TRACE_COLUMNS.map((k) => cell(row?.[k])).join(','))].join('\n');
}

/** Stage 2: CII -> UXML, in the browser (no Python). */
async function runCiiToUxml(context, primary, text, sourceVersion,nativeCustody) {
  const stem = baseNameWithoutExtension(primary.name);
  const traceFile = context?.inputFiles?.find((file) => file.role === 'secondary' && file.bytes);
  const labels = traceFile ? parseStage1Trace(decodeTextUtf8(traceFile.bytes)) : null;
  const options = { sourceName: primary.name, sourceVersion, nativeCustody, labels: labels || [], unreadableTrace: traceFile && !labels ? traceFile.name : '' };
  const strict = convertCiiTextToUxml(text, options);
  let result = strict;
  // Reuse Standalone's axis-preserving conversion for uncertain junctions.
  // Keep strict diagnostics for audit. Never release a review for analysis.
  if (strict.releaseBlocked) {
    const review = convertCiiTextToUxml(text, {...options, isoDrawReview:true});
    const {doc}=review;
    const points=new Map(doc.anchors.map(a=>[a.id,a.point]));
    // CII tees use a coincident point marker, not a drawable segment.
    const markers=new Set(doc.segments.filter(s=>{
      const a=points.get(s.startAnchorId),b=points.get(s.endAnchorId);
      return s.type==='TEE_MAIN_RUN' && a && b && ['x','y','z'].every(k=>Number.isFinite(a[k])&&a[k]===b[k]);
    }).map(s=>s.id));
    if(markers.size){
      doc.segments=doc.segments.filter(s=>!markers.has(s.id));
      for(const c of doc.components)c.segmentIds=c.segmentIds.filter(id=>!markers.has(id));
      review.diagnostics.push({severity:'warning',code:'CII_POINT_TEE_REVIEW',
        message:markers.size+' coincident tee markers retained without zero-length axes.'});
    }
    const usable=doc.segments.filter(s=>s.type!=='SUPPORT_ASSOCIATION').every(s=>{
      const a=points.get(s.startAnchorId),b=points.get(s.endAnchorId);
      const length=a&&b&&Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
      return Number.isFinite(length)&&length>0.001;
    });
    // These two diagnostics are emitted after the axes have been built.
    const pending=review.diagnostics.filter(d=>d.severity==='error');
    if (usable && doc.segments.some(s=>s.type!=='SUPPORT_ASSOCIATION') &&
        pending.every(d=>['CII_UXML_BEND_DOES_NOT_FIT','CII_UXML_BEND_NODE_IS_ELEMENT_NODE'].includes(d.code))) {
      const diagnostics=review.diagnostics.map(d=>d.severity==='error'?{...d,severity:'warning',sourceSeverity:'error'}:d);
      result={...review,releaseBlocked:false,diagnostics,
        summary:{...review.summary,errors:0,warnings:diagnostics.filter(d=>d.severity==='warning').length}};
      doc.header.purpose='geometry-review-only';
      doc.header.analysisRelease='BLOCKED';
      doc.header.notes='Geometry review only. Verify CII sections, junctions and bend exits before analysis.';
      doc.diagnostics.push(...diagnostics);
    }
  }
  // Audit warnings are part of the interchange document, not only a detached log.
  result.doc.diagnostics=result.diagnostics.map((d,i)=>({id:'CII-DIAG-'+(i+1),...d}));
  const uncarried=result.diagnostics.filter(d=>['CII_NOT_CARRIED','CII_HANGER_NOT_SUPPORTED',
    'CII_EXPANSION_JOINT_NOT_SUPPORTED','CII_OFFSETS_NOT_SUPPORTED','CII_BEND_DATA_NOT_CARRIED',
    'CII_UXML_RESTRAINT_CNODE','CII_UXML_RESTRAINT_TYPE_NOT_MAPPED'].includes(d.code));
  result.doc.lossContract=uncarried.map((d,i)=>({id:'CII-LOSS-'+(i+1),severity:'warning',code:d.code,
    message:d.message,status:'UNRESOLVED',scope:'engineering projection; original may be retained in native packet'}));
  if(uncarried.length){
    result.doc.header.analysisRelease='BLOCKED';
    result.doc.header.purpose='geometry-review-only';
    result.doc.header.notes='Geometry retained; native engineering records need review.';
  }
  const reviewOnly = result!==strict||uncarried.length>0;
  const audit = {
    schema: 'cii-to-uxml-audit/v1',
    converter: context.converterId || 'uxml_cii',
    direction: 'CII -> UXML',
    ...(reviewOnly ? {reviewOnly, strictDiagnostics:strict.diagnostics, analysisRelease:'BLOCKED'} : {}),
    inputName: primary.name,
    traceName: traceFile?.name || '',
    summary: result.summary,
    releaseBlocked: result.releaseBlocked,
    diagnostics: result.diagnostics,
    ...(result.psi2014 ? { psi2014: result.psi2014 } : {}),
  };
  const auditOutput = { name: `${stem}_cii_uxml.audit.json`, text: JSON.stringify(audit, null, 2), mime: 'application/json;charset=utf-8' };
  const traceOutput = { name: `${stem}_cii_uxml.trace.csv`, text: ciiTraceToCsv(result.trace), mime: 'text/csv;charset=utf-8' };
  const diagLines = result.diagnostics.map((d) => `${d.severity} ${d.code}: ${d.message}`);
  const s = result.summary;
  const summaryLine = `CII read: ${s.elements} element(s) -> ${s.components} component(s): ${s.pipes} pipe(s), ${s.elbows} elbow(s), ${s.tees} tee(s), ${s.olets} olet(s), ${s.reducers} reducer(s), ${s.rigids} rigid(s), ${s.supports} support(s).`;
  if (result.releaseBlocked) {
    context.setStatus?.(`CII -> UXML blocked: ${s.errors} error(s). See the audit; no UXML was written.`, 'warn');
    return { ok: false, blocked: true, blockedMessage: 'UXML <-> CII blocked; no UXML was written (see the audit).', outputs: [auditOutput, traceOutput], logs: { stdout: [summaryLine, 'No UXML written: the CII has errors listed below.'], stderr: diagLines } };
  }
  const outputs = [{ name: stem+(reviewOnly?'.geometry-review.uxml':'.uxml'), text: toUxmlXml(result.doc), mime: 'application/xml;charset=utf-8' }, traceOutput, auditOutput];
  if (typeof document !== 'undefined' && document.body && ['uxml_cii','uxml_cii_v14'].includes(context.converterId)) {
    try {
      const {openUxmlRepairPopup} = await import('./uxml-repair-popup.js');
      const choice = await openUxmlRepairPopup(result.doc, {sourceName:primary.name});
      if (choice.action === 'cancel') return {ok:false, blocked:false, outputs:[], logs:{stdout:['Cancelled'],stderr:[]}};
      audit.repairScan=choice.scan;
      if (choice.action === 'apply') {
        const review=choice.result.doc;
        audit.repair=review.header.repairSummary;
        outputs.push({name:stem+'.repaired.geometry-review.uxml',text:toUxmlXml(review),mime:'application/xml;charset=utf-8'});
      }
      auditOutput.text=JSON.stringify(audit,null,2);
    } catch (e) { diagLines.push('UXML repair warning: '+e.message); }
  }
  const reviewMessage=result.doc.header.notes;
  context.setStatus?.(reviewOnly?reviewMessage:`CII -> UXML done: ${stem}.uxml (${s.warnings} warning(s) in the audit).`, reviewOnly?'warn':'ok');
  return {
    ok: true,
    blocked: false,
    ...(reviewOnly?{reviewOnly,reviewMessage}:{}),
    outputs,
    logs: { stdout: [summaryLine], stderr: diagLines },
  };
}
