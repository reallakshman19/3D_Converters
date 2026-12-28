import { preserveSource, restoreSource } from './cii14-source.js';
import { readCiiVersion } from '../../../converters/uxml-cii/cii-reader.js';
import { baseNameWithoutExtension, decodeTextUtf8, encodeTextUtf8 } from '../core/output-utils.js';
import { run as runVersionAdapter } from './cii-v11-v14.js?v=20260816-cii-v11-v14-import-rca-1';
import { isCiiInput, run as runUxmlCii } from './uxml-to-cii.js';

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
  if (version !== 14) return runUxmlCii(context, extras);
  let bridge;
  try {
    bridge = await changeVersion(context, primary, 11, adapter);
  } catch (error) {
    return blockedVersion(context, primary, 'CII v14 -> UXML', error);
  }
  const inputFiles = context.inputFiles.map((file) => (file === primary ? { ...file, bytes: encodeTextUtf8(bridge.output.text) } : file));
  const result = await runUxmlCii({ ...context, inputFiles }, { ...extras, sourceVersion: 14 });
  if (result.ok && context.options?.generateHistory) {
    try { await startHistory(result, primary); }
    catch(e){result.logs.stderr.push('History unavailable. '+e.message);}
  }
  if (result.ok && context.options?.preserveSource !== false) await preserveSource(result, primary);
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
    catch(e){return notice('project',{},e.message);}
  }
  const side=files.find(f=>f.role==='history'),input=files.find(f=>f.role==='primary');
  const ordinary=()=>convert({...context,inputFiles:files.filter(f=>f!==side)},extras);
  if(!side||options.useHistory===false||isCiiInput(input.name,decodeTextUtf8(input.bytes)))return ordinary();
  const reopen=file=>importCii({...context,converterId:'history-readback',inputFiles:[file],
    options:{...options,generateHistory:false,preserveSource:false}},file,14,extras,extras.versionAdapter||runVersionAdapter);
  try {return await reconcile(input,side,options,reopen,ordinary);}
  catch(e){
    const warning='History could not be applied. '+e.message;
    const fallback=await ordinary();
    fallback.logs.stderr.unshift(warning);
    fallback.outputs.push(...notice('history',{},warning).outputs);
    return fallback;
  }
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
  const stage = await runUxmlCii(route, extras);
  if (warning) stage.logs.stderr.unshift(warning + ' Using geometry conversion. Original-only records may be lost.');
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
  return { ok: true, outputs, logs: combinedLogs(stage.logs, bridge.logs) };
}
