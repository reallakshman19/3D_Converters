import {
  FIT_FACILITY_ENRICHMENT_PROPERTIES,
  FIT_FACILITY_PROCESS_REFERENCE_BASES,
  FIT_FACILITY_SPAN_DETERMINATION_METHODS,
  FIT_FACILITY_SUPPORT_EVIDENCE_STATUSES,
  FIT_FACILITY_WALL_BASES,
} from './fit-plan-contract.js';
import {
  fitFacilityEnrichmentRow,
  fitFacilityEnrichmentTrace,
} from './fit-plan-context.js';
import { resolveFitFacilityNaturalFrequencyCustody } from './fit-frequency-custody.js';
import { resolveFitFacilityGeometryCustody } from './fit-geometry-custody.js';

// v3 (audit F02): documentary provenance (wall basis, span method, support
// evidence, catalogue custody, frequency custody, scenario attestation) is
// reported in provenanceWarnings and never blocks a physically complete row.
// Physical gaps, invalid quantities, explicit non-ACTUAL process bases and
// explicit incoherence remain in missing/invalid.
export const FIT_FACILITY_ENGINEERING_BASIS_SCHEMA = 'FitFacilityEngineeringBasis.v3';
export {
  FIT_FACILITY_PROCESS_REFERENCE_BASES,
  FIT_FACILITY_SPAN_DETERMINATION_METHODS,
  FIT_FACILITY_SUPPORT_EVIDENCE_STATUSES,
  FIT_FACILITY_WALL_BASES,
} from './fit-plan-contract.js';

const BASIS_AUTHORITY = Object.freeze({
  authority: 'ENGINEERING_BASIS_CUSTODY_ONLY',
  engineeringAuthority: 'NONE',
  screeningAuthority: 'NOT_AUTHORIZED',
  designAuthority: false,
});

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}

function basisRow(index, canonicalId, property, caseId = null) {
  return fitFacilityEnrichmentRow(index, canonicalId, property, caseId);
}

function warn(acc, field, code) {
  acc.warnings.push(Object.freeze({ field, code, scope: 'PROVENANCE' }));
}

function documentaryText(row, field, acc, allowed) {
  if (!row) {
    warn(acc, field, 'PROVENANCE_NOT_DECLARED');
    return null;
  }
  const value = typeof row.value === 'string' ? row.value.trim().toUpperCase() : '';
  if (!value || !allowed.includes(value)) {
    warn(acc, field, 'PROVENANCE_VALUE_UNRECOGNIZED');
    return null;
  }
  return value;
}

function strictQuantity(row) {
  if (!row) return { state: 'ABSENT' };
  if (typeof row.value !== 'number' || !Number.isFinite(row.value) || row.value <= 0
      || typeof row.unit !== 'string' || !row.unit.trim()) return { state: 'INVALID' };
  return { state: 'VALID', value: Object.freeze({ value: row.value, unit: row.unit.trim() }) };
}

// The effective-support span is a physical input. The legacy maximum
// unsupported span is never substituted for it: it can include ineffective
// supports and so understate the span.
function resolveSpan(rows, acc) {
  const effective = strictQuantity(rows.maximumSpanBetweenEffectiveSupports);
  if (effective.state === 'INVALID') acc.invalid.push('maximumSpanBetweenEffectiveSupports');
  if (effective.state === 'ABSENT') acc.missing.push('maximumSpanBetweenEffectiveSupports');
  return effective.state === 'VALID' ? effective.value : null;
}

function supportMethodMatches(status, method) {
  if (status === 'BENCHMARK_REFERENCE' || method === 'BENCHMARK_REFERENCE') {
    return status === method;
  }
  if (status === 'METHOD_ACCEPTED_PROJECT_STANDARD') return method === 'PROJECT_PIPING_STANDARD';
  return ['LINE_WALK_EFFECTIVE_SUPPORTS', 'ISOMETRIC_EFFECTIVE_SUPPORTS'].includes(method);
}

function supportEvidence(rows, acc) {
  const method = documentaryText(
    rows.spanDeterminationMethod, 'spanDeterminationMethod', acc, FIT_FACILITY_SPAN_DETERMINATION_METHODS,
  );
  const status = documentaryText(
    rows.supportEvidenceStatus, 'supportEvidenceStatus', acc, FIT_FACILITY_SUPPORT_EVIDENCE_STATUSES,
  );
  if (method && status && !supportMethodMatches(status, method)) {
    warn(acc, 'supportEvidenceStatus', 'SUPPORT_EVIDENCE_METHOD_MISMATCH');
  }
  return { spanDeterminationMethod: method, evidenceStatus: status };
}

function processReferenceBasis(row, field, acc) {
  if (!row) {
    warn(acc, field, 'PROCESS_BASIS_NOT_DECLARED_VALUE_USED_AS_ENTERED');
    return 'UNDECLARED';
  }
  const value = typeof row.value === 'string' ? row.value.trim().toUpperCase() : '';
  if (!FIT_FACILITY_PROCESS_REFERENCE_BASES.includes(value)) {
    acc.invalid.push(field);
    return null;
  }
  if (value !== 'ACTUAL') {
    acc.invalid.push(field);
    acc.reasons.push(`PROCESS_BASIS_CONVERSION_REQUIRED:${field}`);
  }
  return value;
}

function processBasisRows(index, canonicalId, caseId) {
  const p = FIT_FACILITY_ENRICHMENT_PROPERTIES;
  return {
    densityBasis: basisRow(index, canonicalId, p.DENSITY_BASIS, caseId),
    velocityBasis: basisRow(index, canonicalId, p.VELOCITY_BASIS, caseId),
    gasDensityBasis: basisRow(index, canonicalId, p.GAS_DENSITY_BASIS, caseId),
    liquidDensityBasis: basisRow(index, canonicalId, p.LIQUID_DENSITY_BASIS, caseId),
  };
}

function processBasis(process, rows, acc) {
  const result = {
    densityReferenceBasis: null, velocityReferenceBasis: null,
    gasDensityReferenceBasis: null, liquidDensityReferenceBasis: null,
  };
  if (process.phase === 'MULTIPHASE' && process.mode === 'COMPONENT_DERIVED') {
    result.gasDensityReferenceBasis = processReferenceBasis(rows.gasDensityBasis, 'gasDensityReferenceBasis', acc);
    result.liquidDensityReferenceBasis = processReferenceBasis(
      rows.liquidDensityBasis, 'liquidDensityReferenceBasis', acc,
    );
    return result;
  }
  result.densityReferenceBasis = processReferenceBasis(rows.densityBasis, 'densityReferenceBasis', acc);
  if (process.resolved?.velocity?.value) {
    result.velocityReferenceBasis = processReferenceBasis(rows.velocityBasis, 'velocityReferenceBasis', acc);
  }
  return result;
}

function scenarioCoherence(row, acc) {
  if (!row) {
    warn(acc, 'operatingScenarioCoherent', 'SCENARIO_COHERENCE_NOT_DECLARED');
    return null;
  }
  if (row.value === true) return true;
  acc.invalid.push('operatingScenarioCoherent');
  acc.reasons.push('OPERATING_SCENARIO_NOT_COHERENT');
  return false;
}

function custodyWarnings(acc, custody, prefix) {
  for (const field of [...custody.missing, ...custody.invalid]) {
    warn(acc, field, `${prefix}_PROVENANCE_INCOMPLETE`);
  }
  acc.reasons.push(...custody.reasons);
}

function traces(rows, geometryCustody, frequencyCustody) {
  return Object.freeze({
    ...Object.fromEntries(
      Object.entries(rows).map(([key, row]) => [
        key,
        fitFacilityEnrichmentTrace(row, row?.caseId ? 'CASE_SPECIFIC' : 'GLOBAL'),
      ]),
    ),
    geometryCustody: geometryCustody.trace,
    frequencyCustody: frequencyCustody.trace,
  });
}

function basisRows(index, canonicalId, caseId) {
  const p = FIT_FACILITY_ENRICHMENT_PROPERTIES;
  return {
    wallBasis: basisRow(index, canonicalId, p.WALL_BASIS),
    maximumSpanBetweenEffectiveSupports: basisRow(index, canonicalId, p.MAXIMUM_SPAN_BETWEEN_EFFECTIVE_SUPPORTS),
    spanDeterminationMethod: basisRow(index, canonicalId, p.SPAN_DETERMINATION_METHOD),
    supportEvidenceStatus: basisRow(index, canonicalId, p.SUPPORT_EVIDENCE_STATUS),
    ...processBasisRows(index, canonicalId, caseId),
    operatingScenarioCoherent: basisRow(index, canonicalId, p.OPERATING_SCENARIO_COHERENT, caseId),
  };
}

function provenanceState(warnings, support) {
  if (warnings.length) return 'INCOMPLETE';
  return support.evidenceStatus === 'BENCHMARK_REFERENCE' ? 'BENCHMARK_REFERENCE' : 'SOURCE_BOUND';
}

export function resolveFitFacilityEngineeringBasis({
  index, canonicalId, line, caseId, process, geometryCustody,
} = {}) {
  const acc = { missing: [], invalid: [], reasons: [], warnings: [] };
  const rows = basisRows(index, canonicalId, caseId);
  const wallBasis = documentaryText(rows.wallBasis, 'wallBasis', acc, FIT_FACILITY_WALL_BASES);
  const geometry = resolveFitFacilityGeometryCustody({ wallBasis, custody: geometryCustody });
  custodyWarnings(acc, geometry, 'GEOMETRY');
  const span = resolveSpan(rows, acc);
  const support = supportEvidence(rows, acc);
  const resolvedProcess = processBasis(process, rows, acc);
  const scenarioCoherent = scenarioCoherence(rows.operatingScenarioCoherent, acc);
  const frequency = resolveFitFacilityNaturalFrequencyCustody({ index, canonicalId, caseId });
  custodyWarnings(acc, { ...frequency, invalid: [] }, 'NATURAL_FREQUENCY');
  acc.invalid.push(...frequency.invalid);
  const uniqueMissing = [...new Set(acc.missing)].sort();
  const uniqueInvalid = [...new Set(acc.invalid)].sort();
  return deepFreeze({
    schema: FIT_FACILITY_ENGINEERING_BASIS_SCHEMA,
    status: uniqueMissing.length || uniqueInvalid.length ? 'NOT_READY' : 'READY',
    provenanceState: provenanceState(acc.warnings, support),
    provenanceWarnings: acc.warnings,
    scope: { line, caseId: caseId ?? null, canonicalId },
    geometry: {
      wallBasis,
      geometrySource: geometry.geometrySource,
      catalogueAuthority: geometry.catalogueAuthority,
      catalogueRecordId: geometry.catalogueRecordId,
      nominalDescriptor: geometry.nominalDescriptor,
    },
    support: { maximumSpanBetweenEffectiveSupports: span, ...support },
    process: resolvedProcess,
    frequency,
    scenario: { coherent: scenarioCoherent },
    missing: uniqueMissing,
    invalid: uniqueInvalid,
    reasons: [...new Set(acc.reasons)],
    trace: traces(rows, geometry, frequency),
    authority: BASIS_AUTHORITY,
  });
}
