import { loadPyodide } from '../../../vendor/pyodide/pyodide.mjs';
import { buildStandaloneCiiInvocation, outputStem } from './invocation-builder.js';
import { applyStandaloneSifFacts } from '../../../tabs/xml-cii-2019-standalone/xml-cii-standalone-sif-apply.js';
import { runPsi116TopologyStage, topologyRequested } from './topology-integration.js';
import { carryTransferNote } from '../../tabs/xml-cii-2019-standalone/xml-cii-transfer-protection.js';
import { CII_LINE_NUMBERS_ONCE_PER_BRANCH, writeCiiLineNumbersSameAsPrevious } from './cii-line-numbers.js';

const PYODIDE_INDEX_URL = new URL('../../../vendor/pyodide/', import.meta.url).href;
const SCRIPT_FILE_NAMES = Object.freeze([
  'xml_to_cii2019.py',
  'xml_to_cii2019_patched.py',
  'xml_to_cii2019_direction.py',
  'xml_to_cii2019_bend_radius_policy.py',
  'xml_to_cii2019_runtime_custody.py',
  'xml_to_cii2019_master_addon.py',
  'master_customization.py',
  'cii2019_section_rules.py',
  'cii_syntax_check_2019.py',
  'inputxml_to_cii2019.py',
  'inputxml_to_cii2019_config.json',
  'cii2019_hanger_miscel_control.py',
  'cii2019_reparse_proof.py', // R1 independent CII reparser for R4A bridge
  'cii2019_weight_custody.py', // component weight reconciliation
  'cii2019_weight_check.py', // the same for parts without the Rigid mark, and the warning
  'cii2019_plain_pipe.py', // a piece without a component is pipe, not rigid (switch on the Run page)
  'uxml_tree.py', // E3: the engine's input tree built from the UXML document (--input-uxml)
]);

const RUN_SNIPPET = `
import runpy
import sys
import traceback
exit_code = 0
sys.argv = list(job_argv)
try:
    runpy.run_path(job_script_path, run_name="__main__")
except SystemExit as exc:
    code = exc.code
    exit_code = 0 if code is None else (code if isinstance(code, int) else 1)
    if code is not None and not isinstance(code, int):
        print(code, file=sys.stderr)
except Exception:
    traceback.print_exc()
    exit_code = 1
exit_code
`;

const ENRICH_XML_SNIPPET = `
from pathlib import Path
import xml_to_cii2019_patched as patched
from xml_to_cii2019_bend_radius_policy import apply_bend_radius_policy
support_config = patched._load_support_config(job_support_config_json)
if job_split_condensed is not None:
    support_config["splitCondensedValveFlange"] = bool(job_split_condensed)
staged = Path(job_staged_json_path) if job_staged_json_path else None
support_config["_transferProtect"] = patched._load_transfer_protection(Path(job_input_path))
final_xml = patched._maybe_enrich_from_staged_json(Path(job_input_path), staged, support_config)
final_xml = patched._apply_process_data_to_xml(final_xml, support_config)
policy_xml, bend_policy = apply_bend_radius_policy(final_xml, support_config, Path(job_output_path))
print("BEND_RADIUS_POLICY enabled=%s published=%s removed=%s" % (bend_policy.get("enabled"), bend_policy.get("published"), bend_policy.get("removed")))
`;

let pyodidePromise = null;
let scriptsLoaded = false;

function text(value) { return value === undefined || value === null ? '' : String(value); }
function safeName(name) { return (text(name).trim() || 'input.xml').replace(/[\/:*?"|]/g, '_'); }
function logs(values) { return values.map((line) => text(line).trimEnd()).filter(Boolean); }
function outputKindFor(sourceKind) { return sourceKind === 'inputxml' ? 'enrichedInputXML' : 'enrichedXML'; }
function enrichedNameFor(job) { const stem = outputStem(job.sourceName); return job.sourceKind === 'inputxml' ? `${stem}_enriched.input.xml` : `${stem}_enriched.xml`; }
function splitValue(job) { const v = job?.options?.splitCondensedValveFlange; return v === true || v === false ? v : null; }
function diagnostics(job, extra = {}) { return { schema: 'xml-cii-2019-workflow-diagnostics/v1', engine: 'standalone-compatibility-engine', sourceKind: job.sourceKind === 'inputxml' ? 'inputxml' : 'xml', outputMode: job.options?.outputMode || 'enriched-only', warnings: [], ...extra }; }

function emptyTopologyResult() {
  return {
    topologyFindingsText: '', topologyFindingsName: '', topologyFixPlanText: '', topologyFixPlanName: '',
    topoFixXmlText: '', topoFixXmlName: '', topoFixTransactionText: '', topoFixTransactionName: '',
    topoFixValidationText: '', topoFixValidationName: '', topoFixCommitted: false,
    ciiInputSource: 'original', topologySummary: null,
  };
}

function errorResult(job, error, logLines = [], partial = {}) {
  const sourceKind = job?.sourceKind === 'inputxml' ? 'inputxml' : 'xml';
  return {
    ok: false,
    sourceKind,
    outputKind: outputKindFor(sourceKind),
    enrichedText: text(partial.enrichedText),
    enrichedName: text(partial.enrichedName),
    ciiText: null,
    ciiName: null,
    ...emptyTopologyResult(),
    ...partial,
    diagnostics: null,
    logs: logLines,
    error: text(error?.message || error || 'Standalone engine failed.'),
  };
}

async function getPyodide() {
  if (!pyodidePromise) pyodidePromise = loadPyodide({ indexURL: PYODIDE_INDEX_URL });
  return pyodidePromise;
}

async function ensureScripts(pyodide) {
  if (scriptsLoaded) return;
  pyodide.FS.mkdirTree('/scripts');
  pyodide.FS.mkdirTree('/work');
  for (const fileName of SCRIPT_FILE_NAMES) {
    const url = new URL(`../scripts/${fileName}`, import.meta.url);
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Failed to load standalone script ${fileName}: HTTP ${response.status}`);
    const fileText = await response.text();
    if (!fileText.trim()) throw new Error(`Standalone script ${fileName} loaded as empty text.`);
    pyodide.FS.writeFile(`/scripts/${fileName}`, fileText, { encoding: 'utf8' });
  }
  pyodide.runPython('import sys\nif "/scripts" not in sys.path:\n    sys.path.insert(0, "/scripts")');
  scriptsLoaded = true;
}

function writeTextFile(pyodide, dir, name, body) {
  const path = `${dir}/${safeName(name)}`;
  pyodide.FS.writeFile(path, text(body), { encoding: 'utf8' });
  return path;
}

async function runPythonScript(pyodide, scriptPath, argv, stdout, stderr) {
  pyodide.globals.set('job_script_path', scriptPath);
  pyodide.globals.set('job_argv', argv);
  const exitCode = await pyodide.runPythonAsync(RUN_SNIPPET);
  if (Number(exitCode) === 0) return;
  // A warning that names the weights is the whole message; the lines before it are other notes of the run.
  const refused = logs(stderr).filter((line) => line.startsWith('CII_WEIGHT_NOT_WRITTEN')).at(-1);
  throw new Error(refused || `Converter exited with code ${exitCode}. ${logs(stderr).slice(-6).join(' | ')}`);
}

async function runEnrichedXml(pyodide, job, paths, jobDir, stdout) {
  const outputName = enrichedNameFor(job);
  const outputPath = `${jobDir}/${outputName}`;
  pyodide.globals.set('job_input_path', paths.inputPath);
  pyodide.globals.set('job_staged_json_path', paths.stagedJsonPath || '');
  pyodide.globals.set('job_output_path', outputPath);
  pyodide.globals.set('job_support_config_json', text(job.supportConfigJson || '{}'));
  pyodide.globals.set('job_split_condensed', splitValue(job));
  await pyodide.runPythonAsync(ENRICH_XML_SNIPPET);
  stdout.push(`Wrote ${outputName} through standalone PSI116 XML enrichment branch.`);
  return { enrichedText: pyodide.FS.readFile(outputPath, { encoding: 'utf8' }), enrichedName: outputName };
}

async function runCii(pyodide, job, paths, jobDir, stdout, stderr) {
  const invocation = buildStandaloneCiiInvocation(job, paths, jobDir);
  await runPythonScript(pyodide, invocation.scriptPath, invocation.argv, stdout, stderr);
  return { ciiText: pyodide.FS.readFile(invocation.outputPath, { encoding: 'utf8' }), ciiName: invocation.outputName, argv: invocation.argv.slice(1) };
}

/**
 * End-to-end plan E3 (Owner 21 Nov 2026, "Yes, build E3"): the CII engine reads the UXML document step 10's route
 * made (job.engineUxml, the revision the engine XML is written from, before the "|" names), not that XML. The engine's
 * prepare steps change the tree it builds and list what they changed by UXML uid and rule (engine:process-data,
 * engine:bend-radius). If the engine refuses the document, the CII is made from the XML as before and the log says why.
 */
async function runCiiFromUxml(pyodide, job, paths, jobDir, stdout, stderr) {
  const docPath = `${jobDir}/engine-input.uxml.json`;
  const changesPath = `${jobDir}/engine-changes.json`;
  pyodide.FS.writeFile(docPath, JSON.stringify(job.engineUxml), { encoding: 'utf8' });
  const invocation = buildStandaloneCiiInvocation(job, { ...paths, inputPath: docPath }, jobDir);
  const argv = [...invocation.argv, '--input-uxml', '--uxml-changes-out', changesPath];
  const before = stderr.length;
  try {
    await runPythonScript(pyodide, invocation.scriptPath, argv, stdout, stderr);
  } catch (error) {
    const why = String(error?.message || error).slice(0, 300);
    stderr.splice(before);
    stdout.push(`Engine reads UXML: the engine refused the document (${why}); making the CII from the XML instead.`);
    // PR 439 review N5: a failing XML run throws as today; the line above then names only the warning.
    const cii = await runCii(pyodide, job, paths, jobDir, stdout, stderr);
    stdout.push('Engine reads UXML: the CII was made from the XML.');
    return { ...cii, engineUxml: { used: false, warning: why } };
  }
  const changes = JSON.parse(pyodide.FS.readFile(changesPath, { encoding: 'utf8' }));
  const rows = Array.isArray(changes?.rows) ? changes.rows : [];
  stdout.push(`Engine reads UXML: the CII engine read the UXML document (revision ${job.engineUxml?.revision?.id || '?'}), no XML file; `
    + `its prepare steps changed ${rows.length} value(s).`);
  return { ciiText: pyodide.FS.readFile(invocation.outputPath, { encoding: 'utf8' }), ciiName: invocation.outputName, argv: argv.slice(1),
    // E4b step 2: which UXML node ids made each CII node number (the engine's node map), for the CII sidecar.
    engineUxml: { used: true, revision: job.engineUxml?.revision?.id || null, changes: rows, nodeMap: changes?.nodeMap || null,
      ...(changes?.nodeMapError ? { nodeMapError: String(changes.nodeMapError) } : {}) } };
}

export async function runXmlCii2019StandaloneEngine(job) {
  const sourceKind = job.sourceKind === 'inputxml' ? 'inputxml' : 'xml';
  const outputMode = ['cii-only', 'both'].includes(job.options?.outputMode) ? job.options.outputMode : 'enriched-only';
  const normalizedJob = { ...job, sourceKind, options: { ...(job.options || {}), outputMode } };
  const stdout = [];
  const stderr = [];
  const partial = { enrichedText: '', enrichedName: '', ...emptyTopologyResult() };
  try {
    const pyodide = await getPyodide();
    await ensureScripts(pyodide);
    pyodide.setStdout({ batched: (line) => stdout.push(line) });
    pyodide.setStderr({ batched: (line) => stderr.push(line) });
    const jobDir = `/work/xml_cii_standalone_${Date.now()}_${Math.floor(Math.random() * 1000000)}`;
    pyodide.FS.mkdirTree(jobDir);
    const inputPath = writeTextFile(pyodide, jobDir, normalizedJob.sourceName || (sourceKind === 'inputxml' ? 'input.input.xml' : 'input.xml'), normalizedJob.sourceText);
    const stagedJsonPath = normalizedJob.stagedJsonText ? writeTextFile(pyodide, jobDir, `${outputStem(normalizedJob.sourceName)}_staged.json`, normalizedJob.stagedJsonText) : null;
    const paths = { inputPath, stagedJsonPath };
    let enrichedText = '';
    let enrichedName = '';
    let ciiText = null;
    let ciiName = null;
    const postprocess = [];

    let topology = emptyTopologyResult();
    if (topologyRequested(normalizedJob)) {
      topology = await runPsi116TopologyStage(pyodide, normalizedJob, inputPath, jobDir, stdout);
      Object.assign(partial, topology);
      postprocess.push({ branch: 'psi116-topology-sidecars', ...topology.topologySummary, findingsName: topology.topologyFindingsName, planName: topology.topologyFixPlanName });
    }

    const xmlEnrichedPass = async () => {
      const enriched = await runEnrichedXml(pyodide, normalizedJob, paths, jobDir, stdout);
      const sif = applyStandaloneSifFacts(enriched.enrichedText, 'xml', normalizedJob.sifFacts);
      enrichedText = carryTransferNote(normalizedJob.sourceText, sif.text);
      enrichedName = enriched.enrichedName;
      partial.enrichedText = enrichedText;
      partial.enrichedName = enrichedName;
      postprocess.push({ branch: 'psi116-enriched-xml', outputName: enrichedName, sifDiagnostics: sif.diagnostics });
    };
    // E4 (Owner 21 Nov 2026): when the engine reads the UXML document, step 10 writes the Enriched XML from the
    // document after the engine (xml-cii-uxml-enriched.js), so this pass over the XML is skipped; it still runs if the
    // engine did not read the document after all (a warning, a TopoFix-fixed input).
    const deferEnriched = sourceKind === 'xml' && outputMode === 'both' && normalizedJob.engineUxml && normalizedJob.enrichedFromUxml;
    if (outputMode !== 'cii-only') {
      if (sourceKind === 'xml' && deferEnriched) {
        enrichedName = enrichedNameFor(normalizedJob);
        partial.enrichedName = enrichedName;
      } else if (sourceKind === 'xml') {
        await xmlEnrichedPass();
      } else {
        enrichedText = normalizedJob.sourceText;
        enrichedName = enrichedNameFor(normalizedJob);
        partial.enrichedText = enrichedText;
        partial.enrichedName = enrichedName;
        stdout.push(`Wrote ${enrichedName} from the enriched InputXML source.`);
        postprocess.push({ branch: 'inputxml-enriched-passthrough', outputName: enrichedName });
      }
    }
    let ciiLineNumbers = null;
    if (outputMode === 'cii-only' || outputMode === 'both') {
      const ciiPaths = { ...paths, inputPath: topology.ciiInputPath || paths.inputPath };
      // E3: the document only when the engine would read the route's own XML (not a TopoFix-fixed input).
      const fromUxml = sourceKind === 'xml' && normalizedJob.engineUxml && !topology.ciiInputPath;
      const cii = fromUxml ? await runCiiFromUxml(pyodide, normalizedJob, ciiPaths, jobDir, stdout, stderr)
        : await runCii(pyodide, normalizedJob, ciiPaths, jobDir, stdout, stderr);
      if (normalizedJob.engineUxml && !fromUxml) stdout.push('Engine reads UXML: not used for this input (the engine read the XML).');
      if (cii.engineUxml) partial.engineUxml = cii.engineUxml;
      if (deferEnriched && cii.engineUxml?.used) stdout.push('Engine reads UXML: no Enriched XML pass on the XML; step 10 writes the Enriched XML from the document.');
      else if (deferEnriched) await xmlEnrichedPass();
      ciiText = cii.ciiText;
      ciiName = cii.ciiName;
      // E6 (Owner 1 Dec 2026; PR 450 review round 1, "Yes, repair with B"): with its switch on, the CII files downloaded
      // for CAESAR II give each element's line number only where a branch run starts and leave it empty after ("same as
      // previous", as CAESAR II writes it). The result's own CII keeps it on every element: the app's checks, fingerprints,
      // replays and preview read that one. The result only records the choice (ciiDownloadText applies it).
      if (sourceKind === 'xml' && normalizedJob.options?.ciiLineNumbers === CII_LINE_NUMBERS_ONCE_PER_BRANCH) {
        const lined = writeCiiLineNumbersSameAsPrevious(ciiText);
        if (lined.ok) {
          ciiLineNumbers = CII_LINE_NUMBERS_ONCE_PER_BRANCH;
          stdout.push(`CII line numbers: the downloaded CII writes the line number on ${lined.written} of ${lined.elements} elements `
            + `(where a branch run starts) and leaves it empty on the other ${lined.emptied} ("same as previous", as CAESAR II `
            + 'writes them). The app\'s own CII, its checks and its preview keep it on every element.');
        } else stdout.push(`CII line numbers: on every element as before (${lined.error}).`);
      }
      postprocess.push({ branch: `${sourceKind}-cii`, outputName: ciiName, argv: cii.argv, inputSource: topology.ciiInputSource || 'original' });
    }
    const warnings = logs(stdout).filter(line => /^CII_(WEIGHT_RECOVERED|WEIGHT_INCOMPLETE|WEIGHT_NOT_WRITTEN|WEIGHT_UNCLEAR|WEIGHT_NOT_IN_CII|PIPE_WALL|RIGID_RETAINED|PROCESS_INCOMPLETE)[: ]/.test(line));
    return {
      ok: true,
      sourceKind,
      outputKind: outputKindFor(sourceKind),
      enrichedText,
      enrichedName,
      ciiText,
      ciiName,
      ...(ciiLineNumbers ? { ciiLineNumbers } : {}),
      ...topology,
      ...(partial.engineUxml ? { engineUxml: partial.engineUxml } : {}),
      diagnostics: diagnostics(normalizedJob, { postprocess, warnings, topology: topology.topologySummary }),
      logs: [...logs(stdout), ...logs(stderr).map((line) => `stderr: ${line}`)],
      error: null,
    };
  } catch (error) {
    return errorResult(normalizedJob, error, [...logs(stdout), ...logs(stderr)], partial);
  }
}


// R4A observational bridge reuses R1's actual Python preprocessing and
// final ELEMENT/RIGID source map. It never invokes a second CII writer.
const R4A_MODULES = Object.freeze([
  'roundtrip_foundation/snapshot_replay.py',
  'roundtrip_foundation/full_pointer_validation.py',
  'roundtrip_foundation/ledger_integrity.py',
  'roundtrip_foundation/lineage.py',
  'roundtrip_foundation/browser_r4a_bridge.py',
]);
let r4aScriptsLoaded = false;

async function ensureR4aLineageModules(pyodide) {
  if (r4aScriptsLoaded) return;
  pyodide.FS.mkdirTree('/r4a_repo/roundtrip_foundation');
  pyodide.FS.mkdirTree('/r4a_repo/converters/scripts');
  for (const fileName of SCRIPT_FILE_NAMES) {
    const original = pyodide.FS.readFile('/scripts/'+fileName, {encoding:'utf8'});
    pyodide.FS.writeFile('/r4a_repo/converters/scripts/'+fileName, original, {encoding:'utf8'});
  }
  for (const relativePath of R4A_MODULES) {
    const url = new URL('../../'+relativePath, import.meta.url);
    const response = await fetch(url, {cache:'no-store'});
    if (!response.ok) throw Error('R4A lineage module '+relativePath+' HTTP '+response.status);
    const python = await response.text();
    if (!python.trim()) throw Error('R4A module '+relativePath+' was empty');
    pyodide.FS.writeFile('/r4a_repo/'+relativePath, python, {encoding:'utf8'});
  }
  await pyodide.runPythonAsync(
    "import sys\nif '/r4a_repo' not in sys.path: sys.path.insert(0, '/r4a_repo')\n");
  r4aScriptsLoaded = true;
}

const R4A_LINEAGE_SNIPPET = [
  'import json',
  'from roundtrip_foundation.browser_r4a_bridge import browser_verified_lineage',
  'def run_r4a_bridge():',
  '  evidence = browser_verified_lineage(',
  '    original_xml=r4a_original_xml.encode("utf-8"),',
  '    original_cii=r4a_original_cii.encode("utf-8"),',
  '    replay_cii=r4a_no_edit_cii.encode("utf-8"),',
  '    config_json=r4a_config_json.encode("utf-8"),',
  '    staged_json=(r4a_staged_json.encode("utf-8") if r4a_has_staged else None),',
  '    options=json.loads(r4a_options_json), run_id=r4a_run_id,',
  '    original_input_sha256=r4a_original_input_sha or None)',
  '  return json.dumps(evidence, separators=(",",":"), ensure_ascii=False, allow_nan=False)',
  'run_r4a_bridge()',
].join('\n');

/** No editing. Observes exact converter input and the real no-edit replay. */
export async function buildR4aBrowserSourceLineage({
  engineInputText, originalCiiText, noEditCiiText, supportConfigJson,
  stagedJsonText = '', effectiveOptions, runId, originalInputSha256,
}) {
  if (![engineInputText, originalCiiText, noEditCiiText, supportConfigJson]
    .every(value => typeof value === 'string' && value.length) ||
    !effectiveOptions || typeof effectiveOptions !== 'object' || !runId) {
    throw Error('CONFIGURATION_NOT_FROZEN: R4A Python lineage requires exact source, CII, config and options');
  }
  const pyodide = await getPyodide();
  await ensureScripts(pyodide);
  await ensureR4aLineageModules(pyodide);
  const derived = {
    coordsMode:effectiveOptions.coordsMode,
    weightScale:String(effectiveOptions.kgToNewton === false ? 1 : 10),
    splitCondensedValveFlange:effectiveOptions.splitCondensedValveFlange,
    useRestraintTypeBasedOnJson:effectiveOptions.useRestraintTypeBasedOnJson,
    stagedJsonPresent:Boolean(stagedJsonText),
    templateCiiPresent:false,
  };
  if (!['first','all','none'].includes(derived.coordsMode) ||
    typeof derived.splitCondensedValveFlange !== 'boolean' ||
    typeof derived.useRestraintTypeBasedOnJson !== 'boolean') {
    throw Error('CONFIGURATION_NOT_FROZEN: Exact converter flags are missing');
  }
  pyodide.globals.set('r4a_original_xml', engineInputText);
  pyodide.globals.set('r4a_original_cii', originalCiiText);
  pyodide.globals.set('r4a_no_edit_cii', noEditCiiText);
  pyodide.globals.set('r4a_config_json', supportConfigJson);
  pyodide.globals.set('r4a_staged_json', stagedJsonText || '');
  pyodide.globals.set('r4a_has_staged', Boolean(stagedJsonText));
  pyodide.globals.set('r4a_options_json', JSON.stringify(derived));
  pyodide.globals.set('r4a_run_id', String(runId));
  pyodide.globals.set('r4a_original_input_sha', originalInputSha256 || '');
  const value = await pyodide.runPythonAsync(R4A_LINEAGE_SNIPPET);
  const ledger = JSON.parse(String(value));
  if (ledger?.status !== 'PASS_R1_STRUCTURAL_LINEAGE_WITH_UNATTESTED_MASS')
    throw Error('R4A structural source lineage was not qualified');
  return ledger;
}
