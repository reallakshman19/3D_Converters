import { recoverRunInputs } from '../xml-cii-run-recovery.js';
import { createFinalRigidWeightReviewButton } from './xml-cii-adapted-final-rigid-review.js?v=20261113-x5a-2';
import { buildStandaloneOutputRunReadiness } from '../xml-cii-output-run-readiness.js';
import { detectXmlCiiWorkflowSourceKind, maskedFileName } from '../../../../tabs/xml-cii-2019-standalone/xml-cii-workflow-source-detect.js';
import { createElement, createOption, downloadTextFile } from '../../../../tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-dom.js';
import { updateWorkflowOptions, applyStandaloneOutputRunReadiness, updateWorkflowState, xmlCiiEnrichedConfigFromState } from './xml-cii-adapted-state.js';
import { deriveLineKeyFromBranchName } from '../../../converters/xml-cii2019-core/regex-line-key.js';
import { renderAdaptedCiiPreviewCanvas } from './xml-cii-adapted-cii-preview-canvas.js';
import { createPlainPipeSwitch } from './xml-cii-adapted-plain-pipe-switch.js';

function rows(value) { return Array.isArray(value) ? value : []; }
function text(value) { return String(value ?? ''); }

function section(parent, title) {
  const el = createElement('section', '', 'xml-cii-weight-panel');
  el.appendChild(createElement('h3', title));
  parent.appendChild(el);
  return el;
}

function button(action, label, disabled = false) {
  const el = createElement('button', label);
  el.type = 'button';
  el.dataset.action = action;
  el.disabled = !!disabled;
  return el;
}

function table(headers, data, emptyText) {
  if (!data.length) return createElement('div', emptyText, 'xml-cii-phase-help');
  const el = createElement('table', '', 'xml-cii-weight-table');
  const head = createElement('thead');
  const hr = createElement('tr');
  for (const header of headers) hr.appendChild(createElement('th', header));
  head.appendChild(hr);
  el.append(head, tableBody(headers, data));
  return el;
}

function tableBody(headers, data) {
  const body = createElement('tbody');
  for (const item of data.slice(0, 80)) {
    const tr = createElement('tr');
    for (const header of headers) tr.appendChild(createElement('td', text(valueFor(item, header))));
    body.appendChild(tr);
  }
  return body;
}

function valueFor(item, header) {
  const key = { ID: 'id', Label: 'label', Status: 'status', Severity: 'severity', Blocking: 'blocking', Message: 'message', Kind: 'kind', Artifact: 'label', Available: 'available', Filename: 'filename', Bytes: 'bytes', Level: 'level', Source: 'source' }[header] || header;
  return item?.[key] ?? item?.[header];
}

function reportFromState(state) {
  return state.outputRunReadinessReport || buildStandaloneOutputRunReadiness(state);
}

function renderSummary(parent, report) {
  const panel = section(parent, 'Pre-run Summary');
  panel.appendChild(table(['Source', 'Status', 'Message'], [
    { Source: 'source mode', Status: report.summary.sourceMode, Message: `${report.summary.blockingCount} blocking items` },
    { Source: 'artifacts', Status: report.summary.artifactCount, Message: 'available artifacts' },
  ], 'No readiness summary yet.'));
}

function renderChecklist(parent, report) {
  const panel = section(parent, 'Pre-run Checklist');
  panel.appendChild(table(['ID', 'Label', 'Status', 'Severity', 'Blocking', 'Message'], rows(report.checklistRows), 'No checklist rows yet.'));
}

function renderArtifacts(parent, state, report) {
  const panel = section(parent, 'Output Artifacts / Downloads');
  const warnings = state.result?.diagnostics?.warnings || [];
  if (state.result?.ciiText && warnings.length) {
    const note = createElement('div', 'CII generated with warnings. Check loads and process conditions before analysis.');
    note.setAttribute('role', 'status');
    note.style.cssText = 'color:#ffda83;background:#302513;padding:12px;overflow-wrap:anywhere';
    for (const message of warnings) {
      const details = createElement('details');
      const [code] = String(message).split(':');
      const title = {
        CII_PIPE_WALL: 'Check reclassified pipe walls (0.01 mm or less)',
        CII_RIGID_RETAINED: 'Original components retained as rigid',
        CII_WEIGHT_RECOVERED: 'Weight assignments from staged JSON',
        CII_WEIGHT_NOT_WRITTEN: 'Omitted component weights',
        CII_WEIGHT_NOT_IN_CII: 'Weights without a CII element',
        CII_WEIGHT_UNCLEAR: 'Check weight assignment',
        CII_WEIGHT_INCOMPLETE: 'Zero or missing weights',
        CII_PROCESS_INCOMPLETE: 'Incomplete process data',
        CII_PROCESS_SOURCE_GAPS: 'Check the source line list',
        CII_XML_NORMALIZED: 'XML formatting corrected',
        CII_ENRICHMENT_MISMATCH: 'Check values against the master data',
        CII_STAGED_SKIPPED: 'Staged JSON skipped',
        CII_CONFIG_SKIPPED: 'Support configuration skipped',
        CII_RESTRAINT_PARTIAL: 'Incomplete restraint history',
        CII_RESTRAINT_AUDIT: 'Restraint verification failed',
      }[code.split(' ')[0]];
      details.append(createElement('summary', title || code), createElement('div', String(message)));
      note.appendChild(details);
    }
    const assignments = state.result.diagnostics.assignments;
    if (assignments?.length) {
      const total = Number(assignments.reduce((sum, row) => sum + row.weight, 0).toFixed(9));
      const save = button('download-weight-assignments', 'Download weight assignments (JSON)');
      save.addEventListener('click', () => downloadTextFile('weight-assignments.json',
        JSON.stringify({ assignedKg: total, rows: assignments }, null, 2), 'application/json'));
      const confirmed = assignments.filter(row => row.verified).length;
      note.append(createElement('div', 'Assigned ' + total + ' kg. CII pointers verified — ' + confirmed + '/' + assignments.length + '.'), save);
    }
    const omissions = state.result.diagnostics.omissions;
    if (omissions?.rows?.length) {
      const points = omissions.rows.filter(row => row.pointReview).length;
      const count = omissions.rows.filter(row => row.review === 'Exact span for review').length;
      const guidance = omissions.rows.every(row => row.review === 'No staged JSON')
        ? ' Load matching staged JSON in JSON Trace to check for recoverable spans.'
        : points ? ' Review ' + points + ' coincident components for point loads. No mass added for these.'
        : count ? ' Exact spans for review — ' + count + '.' : '';
      note.appendChild(createElement('div', `Omitted ${omissions.omittedKg} kg across ${omissions.rows.length} components.${guidance}`));
      const save = button('download-omitted-weights', 'Download omitted weights (JSON)');
      save.addEventListener('click', () => downloadTextFile('omitted-weights.json', JSON.stringify(omissions, null, 2), 'application/json'));
      note.appendChild(save);
    }
    panel.appendChild(note);
  }
  panel.appendChild(table(['Kind', 'Artifact', 'Available', 'Filename', 'Bytes'], rows(report.artifactRows), 'No artifact rows yet.'));
  const buttonsDiv = createElement('div');
  buttonsDiv.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;';
  for (const row of rows(report.artifactRows)) {
    const btn = button(row.downloadAction || `download-${row.kind}`, `Download ${row.label}`, !row.available);
    btn.style.cssText = `cursor:pointer;padding:6px 12px;border-radius:6px;background:${row.available ? '#1e293b' : '#334155'};color:${row.available ? '#cbd5e1' : '#64748b'};border:1px solid #334155;font-size:12px;`;
    btn.dataset.action = row.downloadAction || `download-${row.kind}`;
    buttonsDiv.appendChild(btn);
  }
  const bends = createElement('input');
  bends.type = 'checkbox';
  bends.checked = true;
  if (state.result?.isoBendProofs?.length) {
    const label = createElement('label');
    label.append(bends, ' Use verified staged elbows in UXML (CII unchanged)');
    panel.appendChild(label);
  }
  const contacts = createElement('input');
  contacts.type = 'checkbox';
  contacts.checked = true;
  if (state.result?.restraintAudit?.records?.some(r=>r.source?.member?.fields?.CMPSUPTYPE?.startsWith?.('SH-'))) {
    const label = createElement('label');
    label.append(contacts, ' Use verified rigid first contact in UXML (keep both REST records in CII)');
    panel.appendChild(label);
  }
  const iso = button('download-uxml', 'Download UXML', !state.result?.ciiText);
  iso.title = 'Open this .uxml file in PipeComponentData → 3D Iso Draw → UXML import';
  const status = createElement('details');
  iso.addEventListener('click', async () => {
    status.replaceChildren();
    try {
      const { buildIsoDrawDownload } = await import('../xml-cii-iso-download.js');
      const file = buildIsoDrawDownload(state.result, { useStagedBends:bends.checked, useRigidContacts:contacts.checked });
      downloadTextFile(file.name, file.text, 'application/xml;charset=utf-8');
      status.append(createElement('summary', '3D Iso Draw · ' + file.axes + ' axes · ' + file.warnings.length + ' warnings'));
      for (const row of file.warnings) status.append(createElement('div', row.message));
    } catch (error) {
      status.append(createElement('summary', 'UXML export warning — ' + error.message));
    }
  });
  const repair = button('repair-uxml', 'UXML Repair', !state.result?.ciiText);
  repair.addEventListener('click', async () => {
    status.replaceChildren();
    try {
      const {buildIsoDrawDownload} = await import('../xml-cii-iso-download.js');
      const {openUxmlRepairPopup} = await import('../../../../tabs/model-converters/converters/uxml-repair-popup.js');
      const {toUxmlXml} = await import('../../../../converters/uxml-cii/uxml-writer.js');
      const file = buildIsoDrawDownload(state.result, {useStagedBends:bends.checked, useRigidContacts:contacts.checked});
      const choice = await openUxmlRepairPopup(file.doc, {sourceName:file.name});
      if (choice.action === 'original') downloadTextFile(file.name,file.text,'application/xml;charset=utf-8');
      if (choice.action === 'apply') downloadTextFile(file.name.replace(/\.uxml$/i,'.repaired.geometry-review.uxml'),
        toUxmlXml(choice.result.doc),'application/xml;charset=utf-8');
    } catch (e) { status.append(createElement('summary','Repair warning — '+e.message+' Original download available.')); }
  });
  buttonsDiv.append(iso, repair);
  panel.append(buttonsDiv, status);
  renderAdaptedCiiPreviewCanvas(panel, state, report);
}

function topologyArtifactRows(result) {
  return [
    { kind: 'topology-findings', label: 'Topology Findings JSON', filename: result?.topologyFindingsName, value: result?.topologyFindingsText, mime: 'application/json;charset=utf-8' },
    { kind: 'topology-plan', label: 'Topology Fix Plan JSON', filename: result?.topologyFixPlanName, value: result?.topologyFixPlanText, mime: 'application/json;charset=utf-8' },
    { kind: 'topofix-xml', label: 'Committed TopoFix XML', filename: result?.topoFixXmlName, value: result?.topoFixXmlText, mime: 'application/xml;charset=utf-8' },
    { kind: 'topofix-transaction', label: 'TopoFix Transaction JSON', filename: result?.topoFixTransactionName, value: result?.topoFixTransactionText, mime: 'application/json;charset=utf-8' },
    { kind: 'topofix-validation', label: 'TopoFix Validation JSON', filename: result?.topoFixValidationName, value: result?.topoFixValidationText, mime: 'application/json;charset=utf-8' },
  ].map((row) => ({ ...row, available: text(row.value).length > 0, bytes: new TextEncoder().encode(text(row.value)).length }));
}

function renderTopologyArtifacts(parent, state) {
  const requested = state.options?.analyzeTopology === true || state.options?.generateTopoFix === true || !!state.result?.topologyFindingsText;
  if (!requested) return;
  const panel = section(parent, 'Topology Sidecars / Downloads');
  const data = topologyArtifactRows(state.result);
  panel.appendChild(table(['Kind', 'Artifact', 'Available', 'Filename', 'Bytes'], data.map((row) => ({ ...row, Artifact: row.label, Kind: row.kind, Available: row.available, Filename: row.filename || '', Bytes: row.bytes })), 'Run topology analysis to build sidecars.'));
  const actions = createElement('div');
  actions.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;';
  for (const row of data) {
    const control = button(`download-${row.kind}`, `Download ${row.label}`, !row.available);
    control.style.cssText = 'cursor:pointer;padding:6px 12px;border-radius:6px;background:#1e293b;color:#cbd5e1;border:1px solid #334155;font-size:12px;';
    control.addEventListener('click', () => {
      if (!row.available) return;
      downloadTextFile(maskedFileName(row.filename || `${row.kind}.txt`), row.value, row.mime);
    });
    actions.appendChild(control);
  }
  panel.appendChild(actions);
  if (state.result?.topologyFindingsText) {
    const status = state.result?.topoFixCommitted === true ? 'Committed TopoFix available.' : (state.options?.generateTopoFix ? 'TopoFix was not committed; inspect transaction/validation reports.' : 'Analysis-only sidecars available.');
    panel.appendChild(createElement('div', `${status} CII input: ${state.result?.ciiInputSource || 'original'}.`, 'model-converters-workflow-detail-note'));
  }
}

function renderLogs(parent, report) {
  const panel = section(parent, 'Logs');
  panel.appendChild(table(['Level', 'Source', 'Message'], rows(report.logRows), 'No logs yet.'));
}

function renderManifest(parent, report) {
  const panel = section(parent, 'Run Manifest');
  panel.appendChild(createElement('pre', JSON.stringify(report.manifest || {}, null, 2)));
}

function renderRaw(parent, report) {
  const details = createElement('details', '', 'xml-cii-weight-panel');
  details.appendChild(createElement('summary', 'Raw JSON advanced/debug'));
  details.appendChild(createElement('pre', JSON.stringify(report.raw || {}, null, 2)));
  parent.appendChild(details);
}

function runStatusRow(ok, label, value) {
  const rowEl = createElement('div', '', 'model-converters-workflow-run-status-row');
  rowEl.append(
    createElement('span', ok ? 'OK' : '!', `model-converters-workflow-run-status-icon ${ok ? 'ok' : 'warn'}`),
    createElement('span', ` ${label} `),
    createElement('strong', value)
  );
  return rowEl;
}

function renderReadinessCard(parent, config) {
  const readyCard = createElement('div', '', 'model-converters-workflow-master-card');
  readyCard.appendChild(createElement('div', 'Readiness', 'model-converters-workflow-section-title'));
  const counts = {
    linelist: Array.isArray(config.linelist?.masterRows) ? config.linelist.masterRows.length : 0,
    pipingClass: Array.isArray(config.pipingClass?.masterRows) ? config.pipingClass.masterRows.length : 0,
    material: Array.isArray(config.material?.mapRows) ? config.material.mapRows.length : 0,
    weight: Array.isArray(config.weight?.masterRows) ? config.weight.masterRows.length : 0,
  };
  readyCard.append(
    runStatusRow(counts.linelist > 0, 'Line List', counts.linelist ? `${counts.linelist} row(s)` : 'not loaded'),
    runStatusRow(counts.pipingClass > 1, 'Piping Class Master', counts.pipingClass > 1 ? `${counts.pipingClass} row(s)` : 'not loaded'),
    runStatusRow(counts.material > 0, 'Material Map', counts.material ? `${counts.material} row(s)` : 'not loaded'),
    runStatusRow(counts.weight > 0, 'Valve Weights', counts.weight ? `${counts.weight} row(s)` : 'not loaded')
  );
  const sampleBranch = String(config.linelist?.sampleBranchName || '/ASIM-1885-10"-S8810101-91261M7-HC/B1');
  const lineKey = deriveLineKeyFromBranchName(sampleBranch, config);
  const sampleRow = createElement('div', '', 'model-converters-workflow-run-status-row');
  if (sampleRow.style) sampleRow.style.marginTop = '8px';
  sampleRow.append(
    createElement('span', lineKey ? 'OK' : '!', `model-converters-workflow-run-status-icon ${lineKey ? 'ok' : 'warn'}`),
    createElement('span', ' Sample line key from '),
    createElement('code', sampleBranch),
    createElement('strong', ` ${lineKey || '(no key derived)'}`)
  );
  readyCard.appendChild(sampleRow);
  parent.appendChild(readyCard);
}

function actualSourceKind(state) {
  return state.sourceKind === 'auto' ? detectXmlCiiWorkflowSourceKind(state.sourceText || '', 'xml') : (state.sourceKind || 'xml');
}

function parseActionIds(value) {
  return [...new Set(String(value ?? '').split(/[\s,;]+/).map((entry) => entry.trim()).filter(Boolean))];
}

function topologyOptionsPatch(options, key, checked) {
  const next = { [key]: checked };
  if (key === 'analyzeTopology' && !checked) Object.assign(next, { generateTopoFix: false, useTopoFixForCii: false });
  if (key === 'generateTopoFix' && checked) next.analyzeTopology = true;
  if (key === 'generateTopoFix' && !checked) next.useTopoFixForCii = false;
  if (key === 'useTopoFixForCii' && checked) Object.assign(next, { analyzeTopology: true, generateTopoFix: true });
  return next;
}

function renderRunOptions(parent, stateRef, state, render) {
  const optCard = createElement('div', '', 'model-converters-workflow-master-card');
  optCard.appendChild(createElement('div', 'Run Options', 'model-converters-workflow-section-title'));
  const optGrid = createElement('div', '', 'model-converters-workflow-regex-grid');
  const coordsLabel = createElement('label', '', 'model-converters-workflow-regex-field');
  coordsLabel.appendChild(createElement('span', 'Coords Mode'));
  const coordsSelect = createElement('select');
  for (const opt of ['first', 'all', 'none']) coordsSelect.appendChild(createOption(opt, opt, (state.options?.coordsMode || 'first') === opt));
  coordsSelect.addEventListener('change', (e) => { stateRef.current = updateWorkflowOptions(stateRef.current, { coordsMode: e.target.value }); if (typeof render === 'function') render(); });
  coordsLabel.appendChild(coordsSelect);
  optGrid.append(coordsLabel, optionCheckbox('createEnrichedXml', 'Create enriched XML before CII', !!state.options?.createEnrichedXml, stateRef, render), optionCheckbox('kgToNewton', 'kg -> N weight conversion (x10)', state.options?.kgToNewton !== false, stateRef, render));
  if (actualSourceKind(state) === 'xml') optGrid.append(optionCheckbox('numberInteriorSupports',
    'Split straight pipe at verified interior ATTA stations (uses configured restraints)', state.options?.numberInteriorSupports === true, stateRef, render));
  if (actualSourceKind(state) === 'xml') optGrid.append(optionCheckbox('recoverVerifiedWeights',
    'Recover rigid weights from verified staged spans (restore verified terminal gasket faces and reducer inlets)', state.options?.recoverVerifiedWeights !== false, stateRef, render));
  optCard.appendChild(optGrid);

  const topologyCard = createElement('div', '', 'model-converters-workflow-master-card');
  topologyCard.appendChild(createElement('div', 'PSI116 Topology Sidecar', 'model-converters-workflow-section-title'));
  const xmlMode = actualSourceKind(state) === 'xml';
  const topologyGrid = createElement('div', '', 'model-converters-workflow-regex-grid');
  topologyGrid.append(
    optionCheckbox('analyzeTopology', 'Analyze PSI116 topology', state.options?.analyzeTopology === true, stateRef, render, !xmlMode, topologyOptionsPatch),
    optionCheckbox('generateTopoFix', 'Generate reviewed TopoFix XML', state.options?.generateTopoFix === true, stateRef, render, !xmlMode, topologyOptionsPatch),
    optionCheckbox('useTopoFixForCii', 'Use committed TopoFix XML for CII', state.options?.useTopoFixForCii === true, stateRef, render, !xmlMode, topologyOptionsPatch),
  );
  const actionField = createElement('label', '', 'model-converters-workflow-regex-field');
  actionField.appendChild(createElement('span', 'Reviewed TopoFix action IDs'));
  const actionInput = createElement('textarea');
  actionInput.dataset.field = 'topology-action-ids';
  actionInput.rows = 3;
  actionInput.placeholder = 'ACT-000184, ACT-000185';
  actionInput.value = rows(state.options?.topologyActionIds).join('\n');
  actionInput.disabled = !xmlMode || state.options?.generateTopoFix !== true;
  actionInput.addEventListener('change', (event) => {
    stateRef.current = updateWorkflowOptions(stateRef.current, { topologyActionIds: parseActionIds(event.target.value) });
    if (typeof render === 'function') render();
  });
  actionField.appendChild(actionInput);
  topologyCard.append(topologyGrid, actionField, createElement('div', xmlMode
    ? 'Analysis is non-mutating. TopoFix requires explicit reviewed action IDs and is used for CII only after the atomic transaction commits.'
    : 'Topology controls are available only for PSI116 XML source mode.', 'model-converters-workflow-detail-note'));
  parent.append(optCard, topologyCard);
}

function optionCheckbox(optionKey, labelText, checked, stateRef, render, disabled = false, patcher = null) {
  const label = createElement('label', '', 'model-converters-workflow-map-field');
  if (label.style) Object.assign(label.style, { display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '8px' });
  const input = createElement('input');
  input.type = 'checkbox';
  input.checked = checked;
  input.disabled = disabled;
  input.addEventListener('change', (e) => {
    const patch = typeof patcher === 'function' ? patcher(stateRef.current.options || {}, optionKey, e.target.checked) : { [optionKey]: e.target.checked };
    stateRef.current = updateWorkflowOptions(stateRef.current, patch);
    if (typeof render === 'function') render();
  });
  label.append(input, createElement('span', labelText));
  return label;
}

function renderRunControls(parent, stateRef, state, report, render) {
  const ctrlCard = section(parent, 'Run Conversion');
  const actionDiv = createElement('div');
  if (actionDiv.style) Object.assign(actionDiv.style, { marginTop: '12px', display: 'flex', gap: '8px', flexDirection: 'column' });
  const runReviewBtn = createElement('button', 'Run - Review Weight Matches', 'model-converters-run-btn');
  if (runReviewBtn.style) Object.assign(runReviewBtn.style, { width: '100%', padding: '12px' });
  runReviewBtn.addEventListener('click', () => { stateRef.current = updateWorkflowState(stateRef.current, { activePhaseId: 'weight-match' }); if (typeof render === 'function') render(); });
  const noteDiv = createElement('div', '', 'model-converters-workflow-detail-note');
  noteDiv.innerHTML = 'Opens <strong>4A Weight Match</strong> to review approximate weights, then Finalize and Run.';
  const refreshBtn = button('refresh-output-run', 'Refresh readiness / checklist');
  refreshBtn.style.cssText = 'cursor:pointer;padding:12px;border-radius:6px;background:#1e293b;color:#cbd5e1;border:1px solid #334155;font-size:12px;width:100%;text-align:center;font-weight:700;';
  refreshBtn.addEventListener('click', () => { stateRef.current = applyStandaloneOutputRunReadiness(stateRef.current, buildStandaloneOutputRunReadiness(stateRef.current)); if (typeof render === 'function') render(); });
  const finalizeBtn = createElement('button', state.running ? 'Running...' : 'Finalise and Run Conversion', 'model-converters-download-btn');
  if (finalizeBtn.style) Object.assign(finalizeBtn.style, { width: '100%', padding: '12px', background: (state.running || report.summary.blockingCount > 0) ? '#334155' : '#1e4ed8', color: '#fff', border: 'none', fontWeight: '700' });
  finalizeBtn.disabled = !!(state.running || report.summary.blockingCount > 0);
  finalizeBtn.dataset.action = 'run';
  const review = optionCheckbox('reviewWeightsBeforeRun', 'Review unresolved rigid weights before conversion',
    state.options?.reviewWeightsBeforeRun === true, stateRef, render);
  const setPlainPipe = (on) => {
    stateRef.current = updateWorkflowOptions(stateRef.current, { plainPipeAsPipe: on });
    if (typeof render === 'function') render();
  };
  const plainPipe = actualSourceKind(state) === 'xml' ? [createPlainPipeSwitch(state.options, setPlainPipe, { disabled: !!state.running })] : [];
  actionDiv.append(runReviewBtn, noteDiv, review, ...plainPipe, refreshBtn, finalizeBtn, createFinalRigidWeightReviewButton(state, () => stateRef.current?.result, () => stateRef.current));
  ctrlCard.appendChild(actionDiv);
}

export function renderStandaloneOutputRunPanel(card, stateOrRef, render) {
  const isRef = stateOrRef && 'current' in stateOrRef;
  const stateRef = isRef ? stateOrRef : { current: stateOrRef };
  const state = stateRef.current;
  const report = reportFromState(state);
  const config = xmlCiiEnrichedConfigFromState(recoverRunInputs(state).input);
  card.innerHTML = '';
  const title = createElement('div', '5 Run', 'model-converters-workflow-detail-title');
  const desc = createElement('div', 'Run the conversion — optionally analyze PSI116 topology, generate a reviewed TopoFix sidecar, and use only a committed fix for CII.', 'model-converters-workflow-detail-text');
  card.append(title, desc);
  renderSummary(card, report);
  renderChecklist(card, report);
  renderReadinessCard(card, config);
  renderRunOptions(card, stateRef, state, render);
  renderRunControls(card, stateRef, state, report, render);
  renderArtifacts(card, state, report);
  renderTopologyArtifacts(card, state);
  renderLogs(card, report);
  renderManifest(card, report);
  renderRaw(card, report);
}
