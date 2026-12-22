// R9.7: the FIT and AIV LOFs calculated in this browser session, so the SBC page can offer them.
// In memory only. It copies results; it never picks one or combines mechanisms.

const FIT_ID = 'VIB.FIV.FLOW_TURBULENCE';
const AIV_ID = 'VIB.AIV.ACOUSTIC';

let entries = [];

const isLof = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const keyOf = (row) => [row.calculationId, row.line, row.caseId, row.item].map((part) => part ?? '').join('|');

function record(calculationId, runAt, rows) {
  const added = rows.filter((row) => isLof(row.lof))
    .map((row) => Object.freeze({ ...row, calculationId, runAt, current: true, id: keyOf({ ...row, calculationId }) }));
  const ids = new Set(added.map((row) => row.id));
  const kept = entries.filter((row) => !ids.has(row.id))
    .map((row) => (row.calculationId === calculationId ? Object.freeze({ ...row, current: false }) : row));
  entries = [...added, ...kept];
}

function markNotCurrent(calculationId) {
  entries = entries.map((row) => (row.calculationId === calculationId && row.current ? Object.freeze({ ...row, current: false }) : row));
}

// Called with every audit event of the FIT page.
export function noteFitLofEvent(state, eventType, runAt = new Date()) {
  if (eventType === 'RESULT_STALE' || eventType === 'BENCHMARK_LOADED') markNotCurrent(FIT_ID);
  if (eventType !== 'FIT_RUN_COMPLETED') return;
  const rows = state?.envelope?.workflow?.register?.rows ?? [];
  record(FIT_ID, runAt, rows.map((row) => ({ line: row.line, caseId: row.caseId, item: row.canonicalId, lof: row.governingReferenceLof })));
  if (state.resultState !== 'CURRENT_RESULT') markNotCurrent(FIT_ID);
}

export function noteAivLofRun(result, runAt = new Date()) {
  const rows = result?.outputs?.assessmentResults ?? [];
  record(AIV_ID, runAt, rows.map((row) => ({ line: row.line, caseId: row.caseId, item: row.assessmentCanonicalId, lof: row.lof })));
}

export function noteAivLofNotCurrent() {
  markNotCurrent(AIV_ID);
}

export function listMainLineLofResults() {
  return [...entries].sort((a, b) => b.runAt - a.runAt || b.lof - a.lof);
}

export function findMainLineLofResult(id) {
  return entries.find((row) => row.id === id) ?? null;
}

export function clearMainLineLofResults() {
  entries = [];
}
