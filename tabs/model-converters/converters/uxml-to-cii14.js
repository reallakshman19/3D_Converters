import {isPtsReviewArchive,ptsOriginalSource,confirmPtsOriginal} from '../history/pts-review-source.js';
import {extractHistory} from '../history/embedded.js';
import {hash} from '../history/archive.js';
import { fromUxmlXml } from '../../../vendor/from-uxml-xml.js';
import { preserveSource, restoreSource } from './cii14-source.js';
import { readCiiVersion } from '../../../converters/uxml-cii/cii-reader.js';
import { baseNameWithoutExtension, decodeTextUtf8, encodeTextUtf8 } from '../core/output-utils.js';
import { run as runVersionAdapter } from './cii-v11-v14.js?v=20260816-cii-v11-v14-import-rca-1';
import { isCiiInput, run as runV11, runCore as runUxmlCii } from './uxml-to-cii.js';

const converterId = 'uxml_cii_v14';
const isNeutralOutput = (output) => /\.cii$/i.test(output.name);

async function changeVersion(context, primary, targetVersion, adapter) {
  const result = await adapter({
    ...context,
    inputFiles: [primary],
    options: { targetVersion: String(targetVersion), allowLossy: targetVersion === 11 && context.options?.allowLossy === true },
  });
  const output = result?.outputs?.find(isNeutralOutput);
  if (!result?.ok || !output?.text || readCiiVersion(output.text) !== targetVersion) {
    throw new Error(`The CAESAR version adapter returned no valid version ${targetVersion} CII.`);
  }
  return { ...result, output };
}

function combinedLogs(first, second) {
  return {
    stdout: [...(first?.stdout || []), ...(second?.stdout || [])],
    stderr: [...(first?.stderr || []), ...(second?.stderr || [])],
  };
}

function blockedVersion(context, primary, direction, error, details) {
  const message = `CAESAR version conversion failed. ${error?.message || error}`;
  const diagnostic = { severity: 'error', code: 'CII_VERSION_CONVERSION_FAILED', message };
  const audit = { converter: converterId, direction, inputName: primary.name, releaseBlocked: true, diagnostics: [diagnostic] };
  context.setStatus?.(message, 'warn');
  return {
    ok: false,
    blocked: true,
    blockedMessage: message,
    outputs: [{ name: `${baseNameWithoutExtension(primary.name)}_version.audit.json`, text: JSON.stringify(audit, null, 2), mime: 'application/json;charset=utf-8' },
      ...(details?.outputs || []).filter((output) => !isNeutralOutput(output))],
    logs: combinedLogs(details?.logs, { stderr: [message] }),
  };
}

async function importCii(context, primary, version, extras, adapter) {
  if(version===11){
    const result=await runV11(context,extras);
    result.logs.stderr.push('V11 native custody retained. Use the V11 converter for exact return; use the explicit version adapter for dialect conversion.');
    return result;
  }
  if (version !== 14) return runUxmlCii(context, extras);
  let bridge;
  try {
    bridge = await changeVersion(context, primary, 11, adapter);
  } catch (error) {
    return blockedVersion(context, primary, 'CII v14 -> UXML', error);
  }
  const inputFiles = context.inputFiles.map((file) => (file === primary ? { ...file, bytes: encodeTextUtf8(bridge.output.text) } : file));
  const result = await runUxmlCii({ ...context, inputFiles }, { ...extras, sourceVersion: 14 });
  let embedded=false;
  if (result.ok && (context.options?.generateHistory || context.options?.preserveSource !== false)) {
    try {
      await startHistory(result,primary,{embed:context.options?.preserveSource!==false,external:context.options?.generateHistory===true});
      embedded=context.options?.preserveSource!==false;
    } catch(e){result.logs.stderr.push('History unavailable. '+e.message);}
  }
  // Legacy unchanged-only snapshot is retained if the native revision cannot be indexed.
  if (result.ok && !embedded && context.options?.preserveSource !== false) await preserveSource(result, primary);
  if (result.ok && bridge.logs?.audit?.loss_events?.length) {
    context.setStatus?.('UXML written with the allowed v14 extension losses. See the version audit.', 'warn');
  }
  return { ...result, outputs: [...result.outputs, ...bridge.outputs.filter((output) => !isNeutralOutput(output))],
    logs: combinedLogs(bridge.logs, result.logs) };
}

import { startHistory, reconcile, unpackProject, notice } from '../history/run.js';

export async function run(context, extras = {}) {
  const primary=context.inputFiles.find(f=>f.role==='primary');
  const options=context.options||{};
  let files=context.inputFiles;
  if(/\.zip$/i.test(primary?.name)){
    try { files=await unpackProject(primary); }
    catch(e){return held('project',e.message);}
  }
  const external=files.find(f=>f.role==='history'),input=files.find(f=>f.role==='primary');
  if(!input?.bytes)throw Error('Select a UXML or CII file.');
  const text=decodeTextUtf8(input.bytes);
  const ordinary=()=>convert({...context,inputFiles:files.filter(f=>f!==external)},extras);
  if(isCiiInput(input.name,text))return ordinary();
  if(isPtsReviewArchive(text)){
    try{
      const original=ptsOriginalSource(text);
      if(!await confirmPtsOriginal(options))return held('review','CII14 review archive: original recovery requires explicit approval; sketch edits not applied.');
      const restored=await run({...context,inputFiles:[{role:'primary',name:'review-original.uxml',bytes:encodeTextUtf8(original)},...(external?[external]:[])],
        options:{...options,useHistory:true,historyDecisions:undefined,requireUnchangedNative:true,generateHistory:false}},extras);
      if(!restored.ok)return restored;
      const message='Original CII revision recovered from PipingTools review archive; all sketch edits excluded. Analysis remains HOLD.';
      restored.logs.stdout.unshift(message);
      const native=restored.outputs.find(isNeutralOutput);
      if(!native)return held('review','Original native revision unavailable.');
      native.name=baseNameWithoutExtension(input.name)+'-original.cii';
      restored.outputs.push({name:'review-original.audit.json',text:JSON.stringify({reviewOnly:true,analysisRelease:'BLOCKED',mode:'original-only',sketchEditsApplied:false,message},null,2),mime:'application/json'});
      return {...restored,reviewOnly:true,reviewMessage:message};
    }catch(e){return held('review',e.message);}
  }
  let embedded;
  try {
    embedded=await extractHistory(text);
    if (embedded&&external&&await hash(embedded.bytes)!==await hash(external.bytes))
      throw Error('External and embedded revision histories differ.');
  }catch(e){return held('history',e.message);}
  const side=external||embedded;
  if(!side)return ordinary();
  if(options.useHistory===false)return held('history','Native history disabled; export held. Enable history to preserve source data.');
  const reopen=file=>importCii({...context,converterId:'history-readback',inputFiles:[file],
    options:{...options,generateHistory:false,preserveSource:false}},file,14,extras,extras.versionAdapter||runVersionAdapter);
  try {return await reconcile(input,side,{...options,embeddedNative:!!embedded&&!external,expectedVersion:14},reopen,ordinary);}
  catch(e){
    return held('history','History could not be applied. '+e.message+' Native export held; no geometry fallback.');
  }
}

function held(stem,message) {
  const r=notice(stem,{releaseBlocked:true},message);
  return {...r,ok:false,blocked:true,blockedMessage:message};
}

async function convert(context, extras) {
  const primary = context.inputFiles?.find((file) => file.role === 'primary');
  if (!primary?.bytes) throw new Error('Select a UXML or CII file.');
  const text = decodeTextUtf8(primary.bytes);
  const route = { ...context, converterId };
  const adapter = extras.versionAdapter || runVersionAdapter;
  if (isCiiInput(primary.name, text)) return importCii(route, primary, readCiiVersion(text), extras, adapter);

  let warning;
  if (text.includes('cii14-source-v1')) {
    try {
      if (context.options?.preserveSource === false) throw Error('Restoration disabled.');
      const restored = await restoreSource(route, primary, text, file => changeVersion(route, file, 11, adapter));
      if (restored) return restored;
      warning = 'Source envelope changed.';
    } catch (error) { warning = error.message; }
  }
  const doc=fromUxmlXml(text);
  if (warning || doc.header?.ciiHistory || /^CII (11|14)$/.test(doc.header?.axes?.source?.format||'')) return held(baseNameWithoutExtension(primary.name),
    (warning || 'Native revision has no applicable history.')+' Native export held; use the original revision or validated history.');
  const stage = await runUxmlCii(route, extras);
  if (!stage.ok) return stage;
  const native = stage.outputs.find(isNeutralOutput);
  const input = { role: 'primary', name: `${baseNameWithoutExtension(primary.name)}.cii`, bytes: encodeTextUtf8(native.text) };
  let bridge;
  try {
    bridge = await changeVersion(route, input, 14, adapter);
  } catch (error) {
    return blockedVersion(route, primary, 'UXML -> CII v14', error, stage);
  }
  const outputs = [{ ...bridge.output, mime: 'application/octet-stream' },
    ...bridge.outputs.filter((output) => !isNeutralOutput(output)), ...stage.outputs.filter((output) => !isNeutralOutput(output))];
  return { ok: true, ...(stage.reviewOnly ? {reviewOnly:true,reviewMessage:stage.reviewMessage} : {}), outputs, logs: combinedLogs(stage.logs, bridge.logs) };
}
