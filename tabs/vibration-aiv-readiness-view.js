import {
  aivAssumptionAcceptanceRequired,
  aivAssumptionResolutionFingerprint,
  isAivAssumptionAcceptanceCurrent,
} from './vibration-aiv-assumption-acceptance.js';
import { renderAivTopologyPathHtml } from './vibration-aiv-path-view.js';
import { isAivScreeningReady } from './vibration-aiv-screening-gate.js';

function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function issueItems(row, includeWarnings = true) {
  return [row.missing, row.invalid, row.methodGaps, includeWarnings ? row.warnings : null]
    .flatMap((group) => Array.isArray(group) ? group : []);
}

function issueList(groups) {
  const items = groups.flatMap((group) => Array.isArray(group) ? group : []);
  if (!items.length) return '<span class="aivq-empty">—</span>';
  return items.map((item) => `<div class="aivq-issue"><code>${esc(item.code)}</code><span>${esc(item.message)}</span></div>`).join('');
}

// Plain words for the readiness states; the stored state names stay as they are.
const STATUS_WORDS = Object.freeze({ READY_FOR_QUALIFICATION: 'Ready', NOT_APPLICABLE: 'Not applicable', NOT_READY: 'Not ready', METHOD_GAP: 'No method' });
const statusWord = (status) => STATUS_WORDS[status] ?? status;

function statusKind(status) {
  if (status === 'READY_FOR_QUALIFICATION' || status === 'NOT_APPLICABLE') return 'ok';
  if (status === 'METHOD_GAP') return 'gap';
  return 'bad';
}

function distanceCell(row) {
  if (!row.physicalDistance) return '<span class="aivq-empty">—</span>';
  return `${esc(row.physicalDistance.value)} ${esc(row.physicalDistance.unit)}`;
}

function readinessRows(state) {
  const rows = state.readinessEnvelope?.readiness?.rows ?? [];
  if (!rows.length) return '<tr><td colspan="13" class="aivq-empty-row">No source→assessment relationships have been checked.</td></tr>';
  return rows.map((row) => `<tr${state.selectedRowKey === row.rowKey ? ' class="is-selected"' : ''}>
    <td><button type="button" class="aivq-row-link" data-aiv-row="${esc(row.rowKey)}">${esc(row.sourceTag || row.sourceCanonicalId)}</button></td>
    <td>${esc(row.assessmentTag || row.assessmentCanonicalId)}</td>
    <td>${esc(row.caseId)}</td>
    <td>${esc(row.sourceDeviceType ?? '—')}</td>
    <td>${esc(row.sourceState ?? '—')}</td>
    <td>${esc(row.assessmentType ?? '—')}</td>
    <td>${esc(row.applicabilityDisposition)}</td>
    <td>${distanceCell(row)}</td>
    <td>${esc(row.simultaneousSourceGroup ?? '—')}</td>
    <td>${esc(row.phase ?? '—')}</td>
    <td>${esc(row.lowNoiseTrimState ?? '—')}</td>
    <td><span class="aivq-status ${statusKind(row.status)}">${esc(statusWord(row.status))}</span></td>
    <td>${issueList([row.missing, row.invalid, row.methodGaps, row.warnings])}</td>
  </tr>`).join('');
}

function summary(state) {
  const readiness = state.readinessEnvelope?.readiness;
  if (!readiness) return '';
  const cards = [
    ['Relationships', readiness.counts.rows],
    ['Ready', readiness.counts.readyForQualification],
    ['No method', readiness.counts.methodGap],
    ['Not ready', readiness.counts.notReady],
    ['Not applicable', readiness.counts.notApplicable],
  ];
  return `<div class="aivq-readiness-summary">${cards.map(([label, value]) => `<div><small>${esc(label)}</small><strong>${esc(value)}</strong></div>`).join('')}</div>`;
}

function blockerSummary(state) {
  const readiness = state.readinessEnvelope?.readiness;
  if (!readiness) return '';
  const blockers = (readiness.rows ?? []).filter((row) => !['READY_FOR_QUALIFICATION', 'NOT_APPLICABLE'].includes(row.status));
  if (!blockers.length) {
    return '<div class="aivq-banner is-qualified"><strong>Readiness clear</strong><span>No relationship is not ready or missing a method. Review any assumptions below before screening.</span></div>';
  }
  const rows = blockers.slice(0, 6).map((row) => {
    const issue = issueItems(row, false)[0];
    const label = `${row.sourceTag || row.sourceCanonicalId} → ${row.assessmentTag || row.assessmentCanonicalId} · ${row.caseId}`;
    return `<li><button type="button" class="aivq-row-link" data-aiv-row="${esc(row.rowKey)}">${esc(label)}</button><span> · ${esc(statusWord(row.status))}${issue ? ` · ${esc(issue.code)} — ${esc(issue.message)}` : ''}</span></li>`;
  }).join('');
  const more = blockers.length > 6 ? `<li>${esc(blockers.length - 6)} additional blocking relationships are listed in Engineering details below.</li>` : '';
  return `<div class="aivq-banner is-warning"><strong>${esc(blockers.length)} relationship${blockers.length === 1 ? '' : 's'} need engineering input</strong><span>Resolve these blockers before screening. Select a relationship to inspect its evidence path.</span><ol class="aivq-list">${rows}${more}</ol></div>`;
}

function assumptionReview(state) {
  const resolution = state.assumptionResolution;
  if (!aivAssumptionAcceptanceRequired(resolution)) return '';
  const accepted = isAivAssumptionAcceptanceCurrent(resolution, state.assumptionAcceptance);
  const count = Number(resolution?.assumptionCount ?? resolution?.assumptions?.length ?? 0);
  const fingerprint = aivAssumptionResolutionFingerprint(resolution);
  return `<div class="aivq-banner ${accepted ? 'is-qualified' : 'is-warning'} aivq-assumption-review">
    <strong>${accepted ? 'Assumptions accepted for this run' : 'Assumption review required before screening'}</strong>
    <span>${esc(count)} ${count === 1 ? 'assumption is' : 'assumptions are'} part of the current screening inputs · set ${esc(fingerprint)}. Accepting ${count === 1 ? 'it' : 'them'} only lets this run go ahead; it changes no result.</span>
    <div class="aivq-actions"><button type="button" class="engineering-console-btn" data-aiv-action="review-assumptions">Review assumptions</button>${accepted ? '<span class="aivq-status ok">Accepted</span>' : `<button type="button" class="engineering-console-btn primary" data-aiv-action="accept-assumptions">Accept ${esc(count)} ${count === 1 ? 'assumption' : 'assumptions'} for this run</button>`}</div>
  </div>`;
}

function selectedPath(state) {
  const rows = state.readinessEnvelope?.readiness?.rows ?? [];
  const row = rows.find((item) => item.rowKey === state.selectedRowKey);
  if (!row) return '';
  const relationship = row.relationshipTrace;
  return `<section class="aivq-card"><div class="aivq-section-head"><div><h4>Selected source → assessment evidence</h4><p>${esc(row.sourceTag || row.sourceCanonicalId)} → ${esc(row.assessmentTag || row.assessmentCanonicalId)} · ${esc(row.caseId)} · ${esc(statusWord(row.status))}</p></div></div>
    <div class="aivq-import-facts"><span>Applicability <strong>${esc(row.applicabilityDisposition)}</strong></span><span>Engineering distance <strong>${distanceCell(row)}</strong></span><span>Distance source <strong>${esc(relationship?.distanceSource ?? '—')}</strong></span><span>Simultaneous group <strong>${esc(row.simultaneousSourceGroup ?? '—')}</strong></span></div>
    ${renderAivTopologyPathHtml(row.topology)}</section>`;
}

function hasWorkingInput(state) {
  return Boolean(state.topologyInput && state.tables?.sources?.rows?.length && state.tables?.assessments?.rows?.length && state.tables?.relationships?.rows?.length);
}

export function renderAivReadinessPanelHtml(state = {}) {
  const busy = state.busy === true;
  const imports = state.readinessEnvelope?.imports;
  return `<section class="aivq-card">
    <div class="aivq-section-head"><div><h4>AIV readiness & screening</h4><p>Readiness joins the current visible Sources, Assessments and Source→Assessment tables to topology. The calc runs once at least one source and assessment pair is ready and none is not ready or missing a method.</p></div></div>
    <div class="aivq-actions">
      <button type="button" class="engineering-console-btn" data-aiv-action="check-readiness"${!busy && hasWorkingInput(state) ? '' : ' disabled'}>${busy ? 'Working…' : 'Check AIV readiness'}</button>
      <button type="button" class="engineering-console-btn primary" data-aiv-action="run-screening"${!busy && isAivScreeningReady(state) ? '' : ' disabled'}>Run AIV screening</button>
    </div>
    ${state.error ? `<div class="aivq-error"><strong>AIV action failed.</strong><span>${esc(state.error)}</span></div>` : ''}
    ${imports ? `<div class="aivq-import-facts"><span>Topology integrity <strong>${esc(imports.exchangeIntegrityStatus)}</strong></span><span>Sources <strong>${esc(imports.sourceCount)}</strong></span><span>Assessments <strong>${esc(imports.assessmentCount)}</strong></span><span>Relationships <strong>${esc(imports.sourceAssessmentCount)}</strong></span></div>` : ''}
    ${summary(state)}${blockerSummary(state)}${assumptionReview(state)}
    <details class="aivq-inline-disclosure" data-aiv-disclosure-key="readiness-engineering-details"><summary>Engineering details</summary><div class="aivq-example-table"><table><thead><tr><th>Source</th><th>Assessment</th><th>Case</th><th>Device</th><th>Source state</th><th>Assessment type</th><th>Applicability</th><th>Physical distance</th><th>Simultaneous group</th><th>Phase</th><th>Trim</th><th>Readiness</th><th>Issues / gaps</th></tr></thead><tbody>${readinessRows(state)}</tbody></table></div></details>
    <div class="aivq-readiness-note">Results are the likelihood of failure at each assessment point. Missing values may come from the assumption profile shown and exported with the run. The line and case summary is a candidate only, not a result for the line.</div>
  </section>${selectedPath(state)}`;
}