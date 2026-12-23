// Canonical engineering assessment outcome for the console (restores #760/#765, lost in the 11 Sep squash e16fe79f).
// The outcome comes from the calculator's assessment, or from its checks; numerical execution alone is never a PASS.
import {
  normalizeEngineeringCalculationAssessment,
  normalizeEngineeringCalculationCheck,
} from '../converters/engineering-calculations/contracts.js';

const NOT_COUNTED = new Set(['NOT_APPLICABLE', 'NOT_EVALUATED']);

export function normalizeEngineeringCheck(check = {}, result = null) {
  const normalized = normalizeEngineeringCalculationCheck(check);
  return { ...normalized, authority: check.authority ?? result?.qualification?.effective ?? normalized.authority };
}

const OUTCOMES = new Set(['PASS', 'FAIL', 'INDETERMINATE', 'NOT_ASSESSED']);

// An outcome the calculator states wins. When it states none, its checks decide, so a failed check is never
// hidden behind the NOT_ASSESSED default that normalisation gives an assessment with no outcome.
function explicitOutcome(raw, assessment) {
  const stated = OUTCOMES.has(raw?.outcome) || typeof raw?.pass === 'boolean' || OUTCOMES.has(raw?.status);
  return stated ? assessment.outcome : null;
}

function assessmentStatus(result, checks, assessment) {
  if (!result) return 'NOT RUN';
  if (!result.ok) return 'NOT AVAILABLE';
  const stated = explicitOutcome(result.assessment, assessment);
  if (stated) return stated;
  if (checks.some((check) => check.status === 'FAIL')) return 'FAIL';
  if (checks.some((check) => check.status === 'INDETERMINATE')) return 'INDETERMINATE';
  const evaluated = checks.filter((check) => !NOT_COUNTED.has(check.status));
  if (evaluated.length && evaluated.every((check) => check.status === 'PASS')) return 'PASS';
  return 'NOT_ASSESSED';
}

function outputRows(definition, result) {
  const metadata = new Map((definition?.outputs ?? []).map((output) => [output.key, output]));
  return Object.entries(result?.outputs ?? {}).map(([key, value]) => ({
    key,
    label: metadata.get(key)?.label ?? key,
    value,
    unit: metadata.get(key)?.canonicalUnit ?? null,
    quantity: metadata.get(key)?.quantity ?? null,
  }));
}

export function buildEngineeringResultViewModel(definition, result) {
  const checks = (result?.checks ?? []).map((check) => normalizeEngineeringCheck(check, result));
  const assessment = normalizeEngineeringCalculationAssessment(result?.assessment ?? null);
  return {
    execution: {
      status: !result ? 'NOT RUN' : result.ok ? 'COMPLETED' : 'FAILED',
      executionId: result?.execution?.executionId ?? null,
      errorCode: result?.ok === false ? result.errors?.[0]?.code ?? 'CALCULATION_FAILED' : null,
    },
    assessment: {
      status: assessmentStatus(result, checks, assessment),
      disposition: assessment?.disposition ?? null,
      governingEligible: assessment?.governingEligible ?? null,
    },
    authority: {
      effective: result?.qualification?.effective
        ?? definition?.authority?.qualificationState ?? definition?.authority?.calculationState ?? null,
      designAuthority: assessment?.designAuthority ?? result?.qualification?.designAuthority ?? null,
      codeCompliance: assessment?.codeCompliance ?? definition?.authority?.codeCompliance ?? null,
    },
    outputs: outputRows(definition, result),
    checks,
  };
}

export function displayEngineeringAssessmentStatus(status) {
  return status === 'NOT_ASSESSED' ? 'NOT ASSESSED' : status;
}

export function engineeringAssessmentKind(status) {
  if (status === 'PASS') return 'ok';
  if (status === 'FAIL' || status === 'NOT AVAILABLE') return 'bad';
  if (status === 'INDETERMINATE' || status === 'NOT_ASSESSED') return 'warn';
  return '';
}

function canonicalInputs(resolved = {}) {
  return Object.fromEntries(Object.entries(resolved).map(([key, item]) => [key, item?.canonicalValue]));
}

function inputTransformations(resolved = {}) {
  return Object.fromEntries(Object.entries(resolved).map(([key, item]) => [key, {
    inputValue: item?.value ?? null, inputUnit: item?.unit ?? null,
    canonicalValue: item?.canonicalValue ?? null, canonicalUnit: item?.canonicalUnit ?? null,
    transformation: item?.transformation ?? null, source: item?.source ?? null, overridden: Boolean(item?.overridden),
  }]));
}

function calculationIdentity(definition, result) {
  return {
    calculationId: definition.id,
    family: definition.family ?? result.family ?? null,
    name: definition.name ?? null,
    methodRevision: result.methodRevision ?? definition.methodRevision ?? null,
    solverRevision: result.execution?.implementationRevision ?? definition.implementationVersion ?? null,
    definitionContractVersion: definition.contractVersion ?? null,
    resultContractVersion: result.contractVersion ?? null,
  };
}

export function buildEngineeringAuditManifest(definition, result) {
  if (!definition || !result) return null;
  return {
    schemaVersion: 'engineering-calculation-audit/v1',
    calculation: calculationIdentity(definition, result),
    execution: result.execution ?? null,
    authority: definition.authority ?? null,
    qualification: result.qualification ?? null,
    qualificationRecordId: result.qualification?.recordId ?? result.provenance?.qualificationRecordId
      ?? result.evidence?.qualificationRecordId ?? null,
    applicability: result.applicability ?? null,
    inputs: result.inputs ?? {},
    resolvedInputs: result.resolvedInputs ?? {},
    canonicalInputs: canonicalInputs(result.resolvedInputs ?? {}),
    inputTransformations: inputTransformations(result.resolvedInputs ?? {}),
    outputs: result.outputs ?? {},
    intermediates: result.intermediates ?? {},
    checks: result.checks ?? [],
    assessment: result.assessment ?? null,
    warnings: result.warnings ?? [],
    errors: result.errors ?? [],
    provenance: result.provenance ?? {},
    evidence: result.evidence ?? {},
  };
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}

const BANNERS = Object.freeze({
  FAIL: ['bad', 'Assessment failed.', ''],
  PASS: ['', 'Assessment passed.', ''],
  NOT_ASSESSED: ['warn', 'No top-level acceptance decision.', ' Numerical execution is not an engineering PASS.'],
  INDETERMINATE: ['warn', 'Assessment indeterminate.', ' Review the checks and evidence before using the result.'],
});

export function renderEngineeringAssessmentBanner(view) {
  const banner = BANNERS[view.assessment.status];
  if (!banner) return '';
  const [tone, heading, tail] = banner;
  const disposition = view.assessment.disposition;
  const detail = disposition ? (view.assessment.status === 'FAIL' || view.assessment.status === 'PASS'
    ? ` ${escapeHtml(disposition)}` : ` Disposition: ${escapeHtml(disposition)}.`) : '';
  return `<div class="engineering-console-banner ${tone}"><strong>${heading}</strong>${detail}${tail}</div>`;
}
