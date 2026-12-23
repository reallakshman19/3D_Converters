import {
  ENGINEERING_CALCULATION_CONTRACT_VERSION,
  createEngineeringCalculationError,
} from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import { THERMOWELL_STRESS_SOURCE, evaluateThermowellStress } from '../../vibration/thermowell/stress-ptc193.js';

const ID = 'PIPE.THERMOWELL.STRESS';
const METHOD_REVISION = 'ptc193tw-public-example-v1';
const REASONS = Object.freeze(['PTC_19_3_TW_FORM_FROM_ASME_PUBLISHED_EXAMPLE', 'STANDARD_FACTORS_USER_ENTERED', 'NO_INPUT_DEFAULTS', 'DESIGN_AUTHORITY_FALSE']);
const OUTCOME = Object.freeze({ PASS: 'PASS', FAIL: 'FAIL', INDETERMINATE: 'INDETERMINATE' });

function qualification(mode) {
  const state = mode === 'screening' ? 'SCREENING' : 'BENCHMARK_ONLY';
  return composeEngineeringQualification({ method: state, data: state, designAuthority: false, reasons: REASONS });
}

function validateInput() {
  return { ok: true, errors: [], applicability: { applicable: true, limitations: ['Factors from ASME PTC 19.3 TW are user-entered; designAuthority=false.'] } };
}

function outputs(r) {
  const { frequencies: f, flow: fl, steady: st, dynamic: dy } = r;
  const mpa = (x) => (x == null ? null : x / 1e6);
  return {
    naturalFrequencyApproxHz: f.fa, naturalFrequencyIdealHz: f.fn, naturalFrequencyMountedHz: f.fc,
    sheddingFrequencyHz: fl.fs, reynoldsNumber: fl.re, frequencyRatio: fl.r, inLineResonanceVelocityMS: fl.vIr,
    liftMagnification: fl.fm, dragMagnification: fl.fmIn,
    radialStressMPa: mpa(st.sr), tangentialStressMPa: mpa(st.st), axialPressureStressMPa: mpa(st.sa),
    steadyDragStressMPa: mpa(st.sD), maximumSteadyStressMPa: mpa(st.sMax), vonMisesStressMPa: mpa(st.vonMises), steadyStressLimitMPa: mpa(st.limit),
    cyclicDragStressMPa: mpa(dy.sd), liftStressMPa: mpa(dy.sl), peakOscillatingStressMPa: mpa(dy.so),
    temperatureFactor: dy.ft, fatigueStressLimitMPa: mpa(dy.limit), inLineResonanceStressMPa: mpa(dy.resonance.soIr),
  };
}

function successResult(r, mode) {
  const screening = mode === 'screening';
  return {
    ok: true,
    outputs: outputs(r),
    intermediates: { verdict: r.verdict, averageDiameterM: r.frequencies.Da, inertiaM4: r.frequencies.I, massPerLengthKgM: r.frequencies.m, dynamicPressurePa: r.flow.q, resonanceMagnification: r.dynamic.resonance.magnification, methodSource: r.source },
    checks: r.checks.map((c) => ({ id: c.id, title: c.label, status: c.status, observed: c.observed, limit: c.limit, message: c.note ?? (c.status === 'PASS' ? 'Within the limit.' : 'Above the limit.') })),
    assessment: { outcome: OUTCOME[r.verdict], screeningAuthority: screening ? 'AUTHORIZED_BOUNDED' : 'NOT_AUTHORIZED', designAuthority: false },
    qualification: qualification(mode),
    applicability: { applicable: true, limitations: ['Valid only with Hf, Ha,f, Ha,s, Hc, GSP, Kt, Sf and the pressure ratings taken from ASME PTC 19.3 TW for this well.'] },
    provenance: { domainApi: 'evaluateThermowellStress', methodRevision: METHOD_REVISION, validationRecords: `ValidationRecords/EngineeringCalculations/${ID}` },
    evidence: { domainResult: r },
    warnings: [{ code: 'PTC_19_3_TW_FACTORS_USER_ENTERED', message: 'The PTC 19.3 TW factors and limits are entered by you; the app does not hold the standard.' }],
  };
}

function calculate(input = {}, runtime = {}) {
  const mode = runtime.options?.qualificationMode;
  if (!['benchmark', 'screening'].includes(mode)) {
    return {
      ok: false,
      errors: [createEngineeringCalculationError('ENGINEERING_METHOD_NOT_QUALIFIED', 'The thermowell stress check needs qualificationMode benchmark or screening.', { allowedQualificationModes: ['benchmark', 'screening'] })],
      qualification: qualification('screening'),
    };
  }
  const r = evaluateThermowellStress(input);
  if (r.ok) return successResult(r, mode);
  return {
    ok: false,
    errors: r.errors.map((e) => createEngineeringCalculationError(/_REQUIRED$/u.test(e.code) ? 'INPUT_REQUIRED' : 'INPUT_INVALID', e.message, { domainCode: e.code }, e.field)),
    qualification: qualification(mode),
    evidence: { domainResult: r },
  };
}

const num = (key, label, quantity, canonicalUnit, help) => ({ key, label, type: 'number', quantity, canonicalUnit, minExclusive: 0, required: true, help });
const factor = (key, label, help) => num(key, label, 'dimensionless', null, `${help} From ASME PTC 19.3 TW; no default.`);
const inputs = Object.freeze([
  num('rootDiameterMm', 'Root diameter A', 'length', 'mm', 'Diameter at the support.'),
  num('tipDiameterMm', 'Tip diameter B', 'length', 'mm', 'Diameter at the tip.'),
  num('boreDiameterMm', 'Bore diameter d', 'length', 'mm'),
  num('unsupportedLengthMm', 'Unsupported length L', 'length', 'mm', 'From the support plane to the tip.'),
  num('fluidDensityKgM3', 'Fluid density', 'density', 'kg/m3'),
  num('fluidViscosityPaS', 'Fluid dynamic viscosity', 'dynamic_viscosity', 'Pa*s'),
  num('velocityMS', 'Fluid velocity V', 'velocity', 'm/s', 'Average velocity past the well.'),
  num('pressureMPa', 'Operating pressure P', 'pressure', 'MPa'),
  num('elasticModulusGPa', 'Modulus of elasticity at temperature E', 'stress', 'GPa'),
  num('referenceModulusGPa', 'Reference modulus E_ref', 'stress', 'GPa', 'Modulus the fatigue limit is based on.'),
  num('allowableStressMPa', 'Allowable stress S at temperature', 'stress', 'MPa'),
  num('fatigueLimitMPa', 'Fatigue endurance limit Sf', 'stress', 'MPa', 'From the PTC 19.3 TW fatigue table for the material class and construction; no default.'),
  factor('environmentFactor', 'Environment factor FE', 'Reduction for the fluid environment.'),
  num('materialDensityKgM3', 'Thermowell material density', 'density', 'kg/m3'),
  factor('dampingRatio', 'Damping ratio', 'Intrinsic damping.'),
  factor('strouhalNumber', 'Strouhal number Ns', 'Fixed value or the Reynolds-number curve.'),
  factor('steadyDragCoefficient', 'Steady drag coefficient C_D', 'Force coefficient.'),
  factor('cyclicDragCoefficient', 'Cyclic drag coefficient C_d', 'Force coefficient.'),
  factor('liftCoefficient', 'Lift coefficient C_l', 'Force coefficient.'),
  factor('hf', 'Non-uniform shank factor Hf', 'Taper or step correction to the natural frequency.'),
  factor('haFluid', 'Fluid added-mass factor Ha,f', 'Added mass of the displaced fluid.'),
  factor('haSensor', 'Sensor added-mass factor Ha,s', 'Added mass of the sensor in the bore.'),
  factor('hc', 'Mounting compliance factor Hc', 'Correction for the support flexibility.'),
  factor('gsp', 'Bending geometry factor GSP', 'Converts the force pressure to bending stress at the root.'),
  factor('kt', 'Stress concentration factor Kt', 'At the root of the well.'),
  num('shankPressureRatingMPa', 'Shank pressure rating Pc', 'pressure', 'MPa', 'From PTC 19.3 TW or ASME VIII UG-28; no default.'),
  num('tipPressureRatingMPa', 'Tip pressure rating Pt', 'pressure', 'MPa', 'From PTC 19.3 TW; no default.'),
  { key: 'tag', label: 'Thermowell tag', type: 'string', required: false },
]);

const out = (key, label, quantity, canonicalUnit) => Object.freeze({ key, label, type: 'number', quantity, canonicalUnit });
const OUTPUTS = Object.freeze([
  out('naturalFrequencyApproxHz', 'Approximate natural frequency fa', 'frequency', 'Hz'),
  out('naturalFrequencyIdealHz', 'Natural frequency, ideal support fn', 'frequency', 'Hz'),
  out('naturalFrequencyMountedHz', 'Natural frequency, as mounted fc', 'frequency', 'Hz'),
  out('sheddingFrequencyHz', 'Vortex shedding frequency fs', 'frequency', 'Hz'),
  out('reynoldsNumber', 'Reynolds number', 'dimensionless', null),
  out('frequencyRatio', 'Frequency ratio fs / fc', 'dimensionless', null),
  out('inLineResonanceVelocityMS', 'In-line resonance velocity', 'velocity', 'm/s'),
  out('liftMagnification', 'Lift magnification FM', 'dimensionless', null),
  out('dragMagnification', 'Drag magnification F\'M', 'dimensionless', null),
  out('radialStressMPa', 'Radial pressure stress', 'stress', 'MPa'),
  out('tangentialStressMPa', 'Tangential pressure stress', 'stress', 'MPa'),
  out('axialPressureStressMPa', 'Axial pressure stress', 'stress', 'MPa'),
  out('steadyDragStressMPa', 'Steady drag stress', 'stress', 'MPa'),
  out('maximumSteadyStressMPa', 'Maximum steady stress', 'stress', 'MPa'),
  out('vonMisesStressMPa', 'Von Mises stress', 'stress', 'MPa'),
  out('steadyStressLimitMPa', 'Steady stress limit 1.5 S', 'stress', 'MPa'),
  out('cyclicDragStressMPa', 'Cyclic drag stress', 'stress', 'MPa'),
  out('liftStressMPa', 'Lift stress', 'stress', 'MPa'),
  out('peakOscillatingStressMPa', 'Peak oscillating stress', 'stress', 'MPa'),
  out('temperatureFactor', 'Temperature factor FT = E / E_ref', 'dimensionless', null),
  out('fatigueStressLimitMPa', 'Fatigue stress limit FT FE Sf', 'stress', 'MPa'),
  out('inLineResonanceStressMPa', 'Peak stress at in-line resonance', 'stress', 'MPa'),
]);

export const PIPE_THERMOWELL_STRESS_ENGINEERING_CALCULATION_DEFINITION = Object.freeze({
  contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
  id: ID,
  family: 'PIPE',
  name: 'Thermowell Frequency and Stress (PTC 19.3 TW form)',
  shortName: 'Thermowell Stress',
  methodRevision: METHOD_REVISION,
  purpose: 'Runs the PTC 19.3 TW frequency, steady stress, dynamic stress and pressure checks with the standard\'s factors entered by you, in the form ASME\'s published worked example shows.',
  authority: Object.freeze({
    calculationState: 'IMPLEMENTED', qualificationState: 'SCREENING', engineeringAuthority: 'SCREENING',
    screeningAuthority: 'AUTHORIZED_BOUNDED', designAuthority: false, codeCompliance: false,
  }),
  applicability: Object.freeze({
    description: `Form of the checks from ${THERMOWELL_STRESS_SOURCE.document}. The standard's factors and limits are user inputs.`,
    limitations: Object.freeze([
      'Screening only; designAuthority=false.',
      'Hf, Ha,f, Ha,s, Hc, GSP, Kt, Sf and the shank and tip pressure ratings must come from ASME PTC 19.3 TW; the app has no defaults.',
      'Above fs / fc = 0.4 the frequency check is indeterminate: the higher bands need the standard\'s Scruton-number rules.',
      'Run the geometry scope check (PIPE.THERMOWELL.SCOPE) first.',
    ]),
  }),
  inputs,
  outputs: OUTPUTS,
  ui: Object.freeze({
    visible: true, productSurface: 'ENGINEERING_CALCULATIONS', executionModes: Object.freeze(['single', 'sandbox', 'batch']),
    minimumQualificationToShow: 'SCREENING', requiredQualificationMode: 'screening',
    warning: 'SCREENING ONLY: the PTC 19.3 TW factors and limits are entered by you.',
  }),
  validateInput,
  calculate,
});
