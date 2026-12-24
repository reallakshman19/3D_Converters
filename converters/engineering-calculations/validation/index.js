// Validation report registry: one benchmark suite per calculation, run on demand through the central engine.
// To add a calculation: write suites/<calc>.js (same shape as the others), add it to VALIDATION_SUITES,
// and put its benchmark fixture in tests/fixtures (mirrored to docs/tests/fixtures for the Pages build).

import { runValidationSuite } from './runner.js';
import { API610_VALIDATION_SUITE } from './suites/api610.js';
import { API617_VALIDATION_SUITE } from './suites/api617.js';
import { BRANCH_REINFORCEMENT_VALIDATION_SUITE } from './suites/branch-reinforcement.js';
import { EXTERNAL_PRESSURE_VALIDATION_SUITE } from './suites/external-pressure.js';
import { FLANGE_GRE_VALIDATION_SUITE } from './suites/flange-gre.js';
import { FLANGE_LEAKAGE_NC3658_VALIDATION_SUITE } from './suites/flange-leakage-nc3658.js';
import { FLANGE_UG44_VALIDATION_SUITE } from './suites/flange-ug44.js';
import { NEMA_SM23_VALIDATION_SUITE } from './suites/nema-sm23.js';
import { RELIEF_GAS_VALIDATION_SUITE } from './suites/relief-gas.js';
import { RELIEF_LIQUID_VALIDATION_SUITE } from './suites/relief-liquid.js';
import { VIBRATION_FIT_VALIDATION_SUITE } from './suites/vibration-fit.js';
import { VIBRATION_SURGE_VALIDATION_SUITE } from './suites/vibration-surge.js';
import { VIBRATION_SBC_VALIDATION_SUITE } from './suites/vibration-sbc.js';
import { VIBRATION_SLUG_VALIDATION_SUITE } from './suites/vibration-slug.js';
import { HAZARD_BLAST_VALIDATION_SUITE } from './suites/hazard-blast.js';
import { VIBRATION_CAVITATION_VALIDATION_SUITE } from './suites/vibration-cavitation.js';
import { VIBRATION_MECHANICAL_VALIDATION_SUITE } from './suites/vibration-mechanical.js';
import { VIBRATION_DEADLEG_VALIDATION_SUITE } from './suites/vibration-deadleg.js';
import { PIPE_THERMOWELL_VALIDATION_SUITE } from './suites/pipe-thermowell.js';
import { PIPE_THERMOWELL_STRESS_VALIDATION_SUITE } from './suites/pipe-thermowell-stress.js';
import { PIPE_B313_THICKNESS_VALIDATION_SUITE } from './suites/pipe-b313-thickness.js';
import { PIPE_B313_MATERIAL_DESIGN_VALIDATION_SUITE } from './suites/pipe-b313-material-design.js';
import { BOLT_SHORT_FORM_VALIDATION_SUITE } from './suites/bolt-short-form.js';
import { BOLT_DETAILED_FRICTION_VALIDATION_SUITE } from './suites/bolt-detailed-friction.js';
import { BOLT_INSTALLATION_STRENGTH_VALIDATION_SUITE } from './suites/bolt-installation-strength.js';
import { PIPE_B313_CH9_VALIDATION_SUITES } from './suites/pipe-b313-chapter-ix.js';

export { VALIDATION_BASIS_LABELS, VALIDATION_REPORT_VERSION, runValidationSuite } from './runner.js';

export const VALIDATION_SUITES = Object.freeze([
  FLANGE_GRE_VALIDATION_SUITE,
  FLANGE_UG44_VALIDATION_SUITE,
  NEMA_SM23_VALIDATION_SUITE,
  API617_VALIDATION_SUITE,
  API610_VALIDATION_SUITE,
  RELIEF_GAS_VALIDATION_SUITE,
  RELIEF_LIQUID_VALIDATION_SUITE,
  BRANCH_REINFORCEMENT_VALIDATION_SUITE,
  EXTERNAL_PRESSURE_VALIDATION_SUITE,
  FLANGE_LEAKAGE_NC3658_VALIDATION_SUITE,
  VIBRATION_FIT_VALIDATION_SUITE,
  VIBRATION_SURGE_VALIDATION_SUITE,
  VIBRATION_SBC_VALIDATION_SUITE,
  VIBRATION_SLUG_VALIDATION_SUITE,
  HAZARD_BLAST_VALIDATION_SUITE,
  VIBRATION_CAVITATION_VALIDATION_SUITE,
  VIBRATION_MECHANICAL_VALIDATION_SUITE,
  VIBRATION_DEADLEG_VALIDATION_SUITE,
  PIPE_THERMOWELL_VALIDATION_SUITE,
  PIPE_THERMOWELL_STRESS_VALIDATION_SUITE,
  PIPE_B313_THICKNESS_VALIDATION_SUITE,
  PIPE_B313_MATERIAL_DESIGN_VALIDATION_SUITE,
  BOLT_SHORT_FORM_VALIDATION_SUITE,
  BOLT_DETAILED_FRICTION_VALIDATION_SUITE,
  BOLT_INSTALLATION_STRENGTH_VALIDATION_SUITE,
  ...PIPE_B313_CH9_VALIDATION_SUITES,
]);

// Benchmark fixtures live with the calculation tests; this resolves them from the served app root.
export const VALIDATION_FIXTURE_BASE = new URL('../../../tests/fixtures/', import.meta.url);

const BY_ID = new Map(VALIDATION_SUITES.map((suite) => [suite.calculationId, suite]));

// A calculation whose benchmark cannot run through the suite runner (AIV runs as a network of sources,
// fittings and relationships) registers a builder that returns a finished EngineeringValidationReport.
const EXTERNAL_BUILDERS = new Map();

export function registerValidationReportBuilder(calculationId, build) {
  if (BY_ID.has(calculationId)) throw new Error(`${calculationId} already has a validation suite.`);
  EXTERNAL_BUILDERS.set(calculationId, build);
}

export function getValidationSuite(calculationId) {
  return BY_ID.get(calculationId) ?? null;
}

export function hasValidationReport(calculationId) {
  return BY_ID.has(calculationId) || EXTERNAL_BUILDERS.has(calculationId);
}

export function listValidationSuites() {
  return VALIDATION_SUITES.map((suite) => ({ calculationId: suite.calculationId, title: suite.title }));
}

export async function fetchValidationFixture(fileName, fetchImpl = globalThis.fetch) {
  const response = await fetchImpl(new URL(fileName, VALIDATION_FIXTURE_BASE));
  if (!response.ok) throw new Error(`Benchmark fixture ${fileName} could not be loaded (HTTP ${response.status}).`);
  return response.json();
}

export async function loadValidationFixtures(suite, loadFixture) {
  const entries = await Promise.all(Object.entries(suite.fixtures ?? {})
    .map(async ([key, fileName]) => [key, await loadFixture(fileName)]));
  return Object.fromEntries(entries);
}

export function buildValidationReportSummary(report) {
  return report?.summary ?? null;
}

export function getValidationReportCasePreset(report, caseId) {
  const c = report?.cases?.find((item) => item.id === caseId);
  if (!c || !c.loadable || !c.request?.inputs) return null;
  return {
    ok: true,
    calculationId: report.calculationId,
    caseId: c.id,
    label: c.label,
    inputs: structuredClone(c.request.inputs),
    inputUnits: { ...(c.request.inputUnits ?? {}) },
  };
}

// loadFixture(fileName) -> parsed JSON; calculate(request) -> engine result. Both are passed in explicitly.
export async function buildValidationReport(calculationId, { loadFixture, calculate }) {
  const suite = getValidationSuite(calculationId);
  if (!suite && EXTERNAL_BUILDERS.has(calculationId)) return EXTERNAL_BUILDERS.get(calculationId)();
  if (!suite) throw new Error(`No validation report is registered for ${calculationId}.`);
  const fixtures = await loadValidationFixtures(suite, loadFixture);
  return runValidationSuite(suite, fixtures, calculate);
}
