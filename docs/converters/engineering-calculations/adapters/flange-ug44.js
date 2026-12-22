import { ENGINEERING_CALCULATION_CONTRACT_VERSION, createEngineeringCalculationError } from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import { calculateUg44RatedFlange } from '../flange/ug44.js';
import { UG44_FLANGE_AXIS_VALUES, resolveUg44FaceLoads } from '../flange/ug44-face-loads.js';

export const FLANGE_UG44_ENGINEERING_CALCULATION_ID = 'FLANGE.RATED_LOAD.UG44B';

const AUTHORITY = Object.freeze({
  calculationState: 'BENCHMARK_ONLY',
  qualificationState: 'BENCHMARK_ONLY',
  codeCompliance: false,
});

const APPLICABILITY = Object.freeze({
  description: 'Benchmark-only UG-44(b) form check of a rated (B16.5 / B16.47) flange under external loads at the flange face, as in the Flange Rating Vs Nozzle loads Rev.3 workbook and the PV Elite C101 report.',
  limitations: Object.freeze([
    'Primary Code source qualification is pending; this result is not Code/design authority.',
    'Flange pressure-temperature rating, moment factor FM and gasket reaction diameter G are entered by the user; no value is defaulted and no governed master-data lookup is used. Workbook values are shown as hints only.',
    'Design pressure is taken as entered; add any static head yourself (the workbook adds SG x height x 9.80665 kPa/m).',
    'Loads are entered either already resolved (resultant bending moment and opening axial force) or as force and moment components at the flange face with the flange axis; enter one set, not both.',
    'Only tensile (opening) axial force counts; a closing axial force is taken as zero. Torsion and transverse shear are reported but do not enter the UG-44(b) relationship.',
  ]),
});

const HELP = Object.freeze({
  ratedPressure: 'Flange pressure-temperature rating at design temperature (B16.5 / B16.47). Workbook Rev.3 used 1380 / 4660 / 9320 / 13980 kPa for Class 150 / 300 / 600 / 900; enter the value for your material group and temperature.',
  designPressure: 'Design pressure at the flange, including any static head. Gauge.',
  gasketReactionDiameter: 'Workbook value: mean of gasket sealing ID and OD (for example NPS 6 Class 300: 196.1 mm; PV Elite C101 uses 196.088 mm). Enter the value for your gasket.',
  momentFactor: 'Moment factor FM from Table UG-44-1 of your Code edition. Workbook values: Class 150 1.2 (NPS 2-24) and 0.6 (NPS 26-48); Class 300 and 600 0.5 (NPS 2-24) and 0.1 (NPS 26-48); Class 900 0.5 (NPS 2-12), 0.3 (NPS 14-24) and 0.1 (NPS 26-48).',
  resolved: 'Enter both resolved values, or leave both blank and enter the flange axis and the six components below.',
  flangeAxis: 'Direction from the vessel or nozzle side into the attached pipe, in model axes. Needed only when loads are entered as components.',
  force: 'Force applied by the attached piping on the flange (restraint-load convention), model axes. A force along the flange axis is opening (tension).',
  moment: 'Moment applied by the attached piping on the flange, model axes.',
});

const RESOLVED_KEYS = Object.freeze(['bendingMoment', 'openingAxialForce']);
const COMPONENT_KEYS = Object.freeze(['forceX', 'forceY', 'forceZ', 'momentX', 'momentY', 'momentZ']);

function componentField(key, label, quantity, canonicalUnit, help) {
  return { key, label, type: 'number', required: false, quantity, canonicalUnit, help };
}

const INPUTS = Object.freeze([
  { key: 'ratedPressure', label: 'Rated pressure (PR)', type: 'number', required: true, quantity: 'pressure', canonicalUnit: 'Pa', pressureReference: 'gauge', minExclusive: 0, help: HELP.ratedPressure },
  { key: 'designPressure', label: 'Design pressure (PD)', type: 'number', required: true, quantity: 'pressure', canonicalUnit: 'Pa', pressureReference: 'gauge', min: 0, help: HELP.designPressure },
  { key: 'gasketReactionDiameter', label: 'Gasket reaction diameter (G)', type: 'number', required: true, quantity: 'length', canonicalUnit: 'm', minExclusive: 0, help: HELP.gasketReactionDiameter },
  { key: 'momentFactor', label: 'Moment factor (FM)', type: 'number', required: true, quantity: 'dimensionless', canonicalUnit: null, min: 0, help: HELP.momentFactor },
  { key: 'bendingMoment', label: 'Resolved bending moment (ME)', type: 'number', required: false, quantity: 'moment', canonicalUnit: 'N*m', min: 0, help: HELP.resolved },
  { key: 'openingAxialForce', label: 'Opening axial force (FE)', type: 'number', required: false, quantity: 'force', canonicalUnit: 'N', min: 0, help: HELP.resolved },
  { key: 'flangeAxis', label: 'Flange axis (into attached pipe)', type: 'enum', values: [...UG44_FLANGE_AXIS_VALUES], required: false, help: HELP.flangeAxis },
  componentField('forceX', 'Force X at flange face', 'force', 'N', HELP.force),
  componentField('forceY', 'Force Y at flange face', 'force', 'N', HELP.force),
  componentField('forceZ', 'Force Z at flange face', 'force', 'N', HELP.force),
  componentField('momentX', 'Moment X at flange face', 'moment', 'N*m', HELP.moment),
  componentField('momentY', 'Moment Y at flange face', 'moment', 'N*m', HELP.moment),
  componentField('momentZ', 'Moment Z at flange face', 'moment', 'N*m', HELP.moment),
]);

const OUTPUTS = Object.freeze([
  { key: 'equationSatisfied', label: 'Reference equation satisfied', type: 'boolean' },
  { key: 'maximumPressure', label: 'Maximum pressure', type: 'number', quantity: 'pressure', canonicalUnit: 'Pa' },
  { key: 'utilization', label: 'Reference utilization', type: 'number', quantity: 'dimensionless', canonicalUnit: null },
  { key: 'margin', label: 'Pressure margin', type: 'number', quantity: 'pressure', canonicalUnit: 'Pa' },
  { key: 'bendingEquivalentPressure', label: 'Bending equivalent pressure', type: 'number', quantity: 'pressure', canonicalUnit: 'Pa' },
  { key: 'axialEquivalentPressure', label: 'Axial equivalent pressure', type: 'number', quantity: 'pressure', canonicalUnit: 'Pa' },
  { key: 'externalEquivalentPressure', label: 'External equivalent pressure', type: 'number', quantity: 'pressure', canonicalUnit: 'Pa' },
  { key: 'availablePressure', label: 'Available pressure', type: 'number', quantity: 'pressure', canonicalUnit: 'Pa' },
  { key: 'demandPressure', label: 'Demand pressure', type: 'number', quantity: 'pressure', canonicalUnit: 'Pa' },
  { key: 'loadEntry', label: 'Load entry used', type: 'string' },
  { key: 'bendingMomentUsed', label: 'Bending moment used (ME)', type: 'number', quantity: 'moment', canonicalUnit: 'N*m' },
  { key: 'openingAxialForceUsed', label: 'Opening axial force used (FE)', type: 'number', quantity: 'force', canonicalUnit: 'N' },
]);

function provided(input, key) {
  return input[key] !== undefined && input[key] !== null;
}

function loadEntryError(code, message, field) {
  return createEngineeringCalculationError(code, message, {}, field);
}

function validateInput(input) {
  const resolvedGiven = RESOLVED_KEYS.filter((key) => provided(input, key));
  const componentGiven = COMPONENT_KEYS.filter((key) => provided(input, key));
  const axisGiven = provided(input, 'flangeAxis');
  const errors = [];
  if (resolvedGiven.length && (componentGiven.length || axisGiven)) {
    errors.push(loadEntryError('INPUT_INVALID', 'Enter loads either as resolved ME and FE or as flange axis plus components, not both.', 'bendingMoment'));
  } else if (resolvedGiven.length) {
    for (const key of RESOLVED_KEYS.filter((item) => !resolvedGiven.includes(item))) {
      const label = key === 'bendingMoment' ? 'Resolved bending moment (ME)' : 'Opening axial force (FE)';
      errors.push(loadEntryError('INPUT_REQUIRED', `${label} is required when loads are entered as resolved values.`, key));
    }
  } else if (componentGiven.length || axisGiven) {
    if (!axisGiven) errors.push(loadEntryError('INPUT_REQUIRED', 'Flange axis is required when loads are entered as components.', 'flangeAxis'));
    for (const key of COMPONENT_KEYS.filter((item) => !componentGiven.includes(item))) {
      errors.push(loadEntryError('INPUT_REQUIRED', `${key} is required when loads are entered as components (enter 0 where there is no load).`, key));
    }
  } else {
    errors.push(loadEntryError('INPUT_REQUIRED', 'Enter loads: resolved ME and FE, or flange axis plus force and moment components.', 'bendingMoment'));
  }
  return { ok: errors.length === 0, errors };
}

function faceLoads(input) {
  if (provided(input, 'bendingMoment')) {
    return {
      loadEntry: 'RESOLVED',
      bendingMomentNm: input.bendingMoment,
      openingAxialForceN: input.openingAxialForce,
      components: null,
    };
  }
  const components = resolveUg44FaceLoads({
    forceN: [input.forceX, input.forceY, input.forceZ],
    momentNm: [input.momentX, input.momentY, input.momentZ],
    flangeAxis: input.flangeAxis,
  });
  return {
    loadEntry: 'COMPONENTS',
    bendingMomentNm: components.bendingMomentNm,
    openingAxialForceN: components.openingAxialForceN,
    components,
  };
}

function qualification() {
  return composeEngineeringQualification({
    method: 'BENCHMARK_ONLY',
    data: 'BENCHMARK_ONLY',
    designAuthority: false,
    reasons: [
      'REV3_WORKBOOK_ROWS_REPRODUCED',
      'PV_ELITE_C101_CROSS_SOLVER_BENCHMARK_ONLY',
      'PRIMARY_CODE_SOURCE_QUALIFICATION_PENDING',
      'FLANGE_MASTER_DATA_NOT_YET_GOVERNED',
      'FACTORS_USER_SUPPLIED',
      'NOT_DESIGN_AUTHORITY',
    ],
  });
}

function calculationInputs(input, loads) {
  return {
    ratedPressurePa: input.ratedPressure,
    designPressurePa: input.designPressure,
    gasketReactionDiameterM: input.gasketReactionDiameter,
    momentFactor: input.momentFactor,
    bendingMomentNm: loads.bendingMomentNm,
    openingAxialForceN: loads.openingAxialForceN,
  };
}

function resultOutputs(result, loads) {
  return {
    equationSatisfied: result.pass,
    maximumPressure: result.maximumPressurePa,
    utilization: result.utilization,
    margin: result.marginPa,
    bendingEquivalentPressure: result.bendingPressurePa,
    axialEquivalentPressure: result.axialPressurePa,
    externalEquivalentPressure: result.externalEquivalentPressurePa,
    availablePressure: result.availablePressurePa,
    demandPressure: result.demandPressurePa,
    loadEntry: loads.loadEntry,
    bendingMomentUsed: loads.bendingMomentNm,
    openingAxialForceUsed: loads.openingAxialForceN,
  };
}

function ug44Check(result) {
  return [{
    id: 'UG44B_REFERENCE_RELATIONSHIP',
    label: 'UG-44(b) reference relationship',
    actual: result.demandPressurePa,
    allowable: result.availablePressurePa,
    comparator: '<=',
    utilization: result.utilization,
    status: result.pass ? 'PASS' : 'FAIL',
    authority: 'BENCHMARK_ONLY',
    basis: 'REV3_WORKBOOK_AND_PV_ELITE_C101_CROSS_SOLVER',
    satisfied: result.pass,
    designAuthority: false,
  }];
}

function calculate(input) {
  const loads = faceLoads(input);
  const result = calculateUg44RatedFlange(calculationInputs(input, loads));
  return {
    ok: true,
    outputs: resultOutputs(result, loads),
    intermediates: {
      uncappedMaximumPressure: result.uncappedMaximumPressurePa,
      availablePressure: result.availablePressurePa,
      demandPressure: result.demandPressurePa,
      ...(loads.components ? {
        signedAxialForce: loads.components.signedAxialForceN,
        axialForceIsOpening: loads.components.axialForceIsOpening,
        torsionalMoment: loads.components.torsionalMomentNm,
        transverseShear: loads.components.transverseShearN,
      } : {}),
    },
    checks: ug44Check(result),
    assessment: {
      status: result.pass ? 'PASS' : 'FAIL',
      outcome: result.pass ? 'PASS' : 'FAIL',
      disposition: result.pass ? 'REFERENCE_RELATIONSHIP_SATISFIED' : 'REFERENCE_RELATIONSHIP_EXCEEDED',
      governingEligible: false,
      designAuthority: false,
      codeCompliance: false,
    },
    qualification: qualification(),
    provenance: {
      domainApi: 'flange/ug44:calculateUg44RatedFlange',
      loadResolution: loads.loadEntry === 'COMPONENTS' ? 'flange/ug44-face-loads:resolveUg44FaceLoads' : 'CALLER_RESOLVED',
      validationBasis: 'FLANGE_RATING_VS_NOZZLE_LOADS_REV3_84_ROWS_AND_PV_ELITE_C101_ROUNDED_INPUT_CROSS_SOLVER',
      primaryCodeSourceQualified: false,
      flangeMasterDataQualified: false,
    },
    evidence: { domainResult: result, faceLoads: loads.components, authorityBoundary: 'BENCHMARK_ONLY_NOT_CODE_OR_DESIGN_AUTHORITY' },
  };
}

function definition() {
  return {
    contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
    id: FLANGE_UG44_ENGINEERING_CALCULATION_ID,
    family: 'FLANGE',
    name: 'Rated Flange External Load Assessment — UG-44(b) Form',
    shortName: 'Rated Flange External Load',
    methodRevision: 'ug44b-form-benchmark-v2',
    purpose: 'Evaluate the rated-flange external-load relationship from flange-face loads, entered resolved or as 3D components.',
    authority: AUTHORITY,
    applicability: APPLICABILITY,
    inputs: INPUTS,
    outputs: OUTPUTS,
    validateInput,
    calculate,
  };
}

export function createFlangeUg44EngineeringCalculationDefinition() {
  return definition();
}

export const FLANGE_UG44_ENGINEERING_CALCULATION_DEFINITION = definition();
