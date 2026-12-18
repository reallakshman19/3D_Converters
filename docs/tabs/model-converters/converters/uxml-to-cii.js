import { fromUxmlXml } from '../../../vendor/from-uxml-xml.js';
import { convertUxmlToPsiXml, uxmlPsiTraceToCsv } from '../../../converters/uxml-cii/uxml-to-psi-xml.js';
import { run as xmlToCiiRun } from './xmltocii2019_runner.js?v=20260620-weight-ready-1';
import { decodeTextUtf8, encodeTextUtf8, baseNameWithoutExtension } from '../core/output-utils.js';

/**
 * Runs "UXML <-> CII". Direction is taken from the file.
 * Parameters: converter context with a primary .uxml (stage 1) file; extras.xmlToCiiDefaults
 *   are the XML->CII(2019) defaults. The CII step runs without that entry's browser
 *   enrichment (createEnrichedXml false): the enrichment replaces process data, wall and
 *   corrosion allowance from line lists or fixed defaults, and the PSI XML already
 *   carries the UXML's own values.
 * Outputs: CII (from the XML->CII(2019) engine), the PSI116 XML it was made from,
 *   a trace CSV (UXML id -> PSI row/node) and an audit JSON.
 * Fallback: none. Any error in the UXML->PSI step blocks the CII; the audit and
 *   trace say what could not be placed. A .cii input reports that CII -> UXML is stage 2.
 */

function primaryInput(context) {
  const primary = context?.inputFiles?.find((file) => file.role === 'primary');
  if (!primary || !primary.bytes) throw new Error('Select a .uxml file (or a .cii file for the reverse direction).');
  return primary;
}

function isCii(name, text) {
  return /\.cii$/i.test(String(name || '')) || /^\s*#\$\s*VERSION/.test(String(text || '').slice(0, 200));
}

function readStatedUnits(text) {
  const m = String(text || '').match(/<Units\b[^>]*\bdata="([^"]*)"/);
  if (!m) return {};
  const json = m[1].replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  try { const v = JSON.parse(json); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}

export async function run(context, extras = {}) {
  const primary = primaryInput(context);
  const text = decodeTextUtf8(primary.bytes);
  if (isCii(primary.name, text)) {
    throw new Error('CII -> UXML is stage 2 and is not built yet. Load a .uxml file to convert UXML -> CII.');
  }
  const stem = baseNameWithoutExtension(primary.name);
  const doc = fromUxmlXml(text);
  // The reader fills unit defaults; pass the units the file states so "assumed" is reported.
  const statedUnits = readStatedUnits(text);
  const options = context.options || {};
  const result = convertUxmlToPsiXml(doc, {
    sourceName: primary.name,
    nodeStart: options.nodeStart,
    nodeStep: options.nodeStep,
    allowUnwrittenSprings: options.allowUnwrittenSprings === true,
    statedUnits,
  });
  const audit = {
    schema: 'uxml-to-cii-audit/v1',
    converter: 'uxml_cii',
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
  const ciiOutputs = engineOutputs.filter((o) => /\.cii$/i.test(o?.name || ''));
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
