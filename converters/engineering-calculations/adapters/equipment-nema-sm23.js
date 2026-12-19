import { ENGINEERING_CALCULATION_CONTRACT_VERSION } from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import { calculateNemaSm23NozzleLoads } from '../equipment/nema-sm23.js';
import { nemaAxisMapper } from '../equipment/nema-axes.js';

export const EQUIP_NEMA_SM23_ENGINEERING_CALCULATION_ID = 'EQUIP.NEMA_SM23.LOAD_CHECK';

const NOZZLE_PLACEHOLDER = JSON.stringify([
  { id: 'Exhaust', nominalSizeIn: 24, positionMm: [0, 0, 0], forceN: [1949, 4337, -5038], momentNm: [-13315, -15188, 920] },
  { id: 'Inlet', nominalSizeIn: 20, positionMm: [-500, 0, -650], forceN: [14480, -12169, -6954], momentNm: [-8256, 6271, -8114] },
], null, 2);

const AUTHORITY = Object.freeze({
  calculationState: 'BENCHMARK_ONLY',
  qualificationState: 'BENCHMARK_ONLY',
  codeCompliance: false,
});

const APPLICABILITY = Object.freeze({
  description: 'NEMA SM 23 nozzle load check for steam turbines: each nozzle (8.4.6.1) and all nozzles combined at the resolution point (8.4.6.2, resultant and components).',
  limitations: Object.freeze([
    'Benchmark-only: reproduces the "4.1 NEMA SM23" workbook (Rev B); the NEMA SM 23 text itself is not in the controlled package, so this is not Code or design authority.',
    'Positions are measured from the resolution point (usually the exhaust nozzle face centre) in the piping model axes.',
    'Loads are the piping loads on the nozzles in the piping model axes; they are rotated to NEMA axes (x along shaft, y vertical, z across shaft) from the chosen centerline.',
    'Allowable increase factor is entered by the user; NEMA SM 23 itself uses 1.0.',
    'Manufacturer-specific limits, if lower, govern and are not checked here.',
  ]),
});

const INPUTS = Object.freeze([
  {
    key: 'nozzles',
    label: 'Nozzles (NPS in inches, position in mm from resolution point, forces in N, moments in N·m, model axes)',
    type: 'array',
    required: true,
    placeholder: NOZZLE_PLACEHOLDER,
    help: 'One entry per connected nozzle: id, nominalSizeIn, positionMm [x, y, z], forceN [Fx, Fy, Fz], momentNm [Mx, My, Mz].',
  },
  { key: 'modelVerticalAxis', label: 'Piping model vertical axis', type: 'enum', values: ['Y', 'Z'], required: true },
  {
    key: 'equipmentCenterlineAxis',
    label: 'Equipment centerline (shaft) direction in model axes',
    type: 'enum',
    values: ['+X', '-X', '+Y', '-Y', '+Z', '-Z'],
    required: true,
    help: 'Must be horizontal: ±X or ±Z when Y is vertical, ±X or ±Y when Z is vertical.',
  },
  {
    key: 'allowableIncreaseFactor',
    label: 'Allowable increase factor',
    type: 'number',
    required: true,
    quantity: 'dimensionless',
    canonicalUnit: null,
    minExclusive: 0,
    help: 'NEMA SM 23 limits use 1.0. Enter a higher value only if your project or the turbine maker allows it (the sample workbook used 21.5).',
  },
]);

const OUTPUTS = Object.freeze([
  { key: 'allChecksPass', label: 'All NEMA SM 23 checks pass', type: 'boolean' },
  { key: 'governingUtilization', label: 'Governing utilization', type: 'number', quantity: 'dimensionless', canonicalUnit: null },
  { key: 'governingIndividualNozzle', label: 'Governing nozzle (individual check)', type: 'string' },
  { key: 'individualUtilization', label: 'Highest individual utilization (3F + M)', type: 'number', quantity: 'dimensionless', canonicalUnit: null },
  { key: 'combinedResultantUtilization', label: 'Combined utilization (2Fc + Mc)', type: 'number', quantity: 'dimensionless', canonicalUnit: null },
  { key: 'combinedComponentUtilization', label: 'Highest combined component utilization', type: 'number', quantity: 'dimensionless', canonicalUnit: null },
  { key: 'combinedEquivalentDiameterIn', label: 'Combined equivalent diameter Dc (in)', type: 'number', quantity: 'dimensionless', canonicalUnit: null },
]);

function qualification() {
  return composeEngineeringQualification({
    method: 'BENCHMARK_ONLY',
    data: 'BENCHMARK_ONLY',
    designAuthority: false,
    reasons: [
      'NEMA_SM23_WORKBOOK_REV_B_REPRODUCED',
      'PRIMARY_STANDARD_TEXT_NOT_IN_CONTROLLED_PACKAGE',
      'NOT_DESIGN_AUTHORITY',
    ],
  });
}

function toNemaNozzles(input) {
  const map = nemaAxisMapper({ verticalAxis: input.modelVerticalAxis, centerlineAxis: input.equipmentCenterlineAxis });
  return input.nozzles.map((nozzle, index) => {
    if (!Array.isArray(nozzle?.positionMm)) {
      const error = new RangeError(`nozzles[${index}].positionMm must have three components.`);
      error.code = 'INPUT_INVALID';
      throw error;
    }
    return {
      id: nozzle.id,
      nominalSizeIn: nozzle.nominalSizeIn,
      positionM: map(nozzle.positionMm.map((value) => Number(value) / 1000)),
      forceN: map(nozzle.forceN ?? []),
      momentNm: map(nozzle.momentNm ?? []),
    };
  });
}

function check(id, label, utilization, actual, allowable) {
  return {
    id,
    label,
    actual,
    allowable,
    comparator: '<=',
    utilization,
    status: utilization <= 1 ? 'PASS' : 'FAIL',
    authority: 'BENCHMARK_ONLY',
    basis: 'NEMA_SM23_WORKBOOK_REV_B',
    satisfied: utilization <= 1,
    designAuthority: false,
  };
}

function checks(result) {
  const individual = result.individual.map((item) => check(
    `NEMA_SM23_INDIVIDUAL_${item.id}`, `Nozzle ${item.id}: 3F + M ≤ 500·De`, item.utilization, item.demand, item.allowable,
  ));
  const combined = result.combined;
  const components = combined.components.map((item) => check(
    `NEMA_SM23_COMBINED_${item.component.toUpperCase()}`, `Combined ${item.component}`, item.utilization, item.demand, item.allowable,
  ));
  return [
    ...individual,
    check('NEMA_SM23_COMBINED_RESULTANT', 'Combined: 2Fc + Mc ≤ 250·Dc', combined.resultantUtilization, combined.resultantDemand, combined.resultantAllowable),
    ...components,
  ];
}

function outputs(result) {
  const governing = result.individual.find((item) => item.id === result.governingIndividualId);
  return {
    allChecksPass: result.pass,
    governingUtilization: result.governingUtilization,
    governingIndividualNozzle: result.governingIndividualId,
    individualUtilization: governing.utilization,
    combinedResultantUtilization: result.combined.resultantUtilization,
    combinedComponentUtilization: result.combined.componentUtilization,
    combinedEquivalentDiameterIn: result.combined.combinedEquivalentDiameterIn,
  };
}

function calculate(input) {
  const result = calculateNemaSm23NozzleLoads({
    nozzles: toNemaNozzles(input),
    allowableIncreaseFactor: input.allowableIncreaseFactor,
  });
  return {
    ok: true,
    outputs: outputs(result),
    intermediates: { individual: result.individual, combined: result.combined },
    checks: checks(result),
    assessment: {
      status: result.pass ? 'PASS' : 'FAIL',
      outcome: result.pass ? 'PASS' : 'FAIL',
      disposition: result.pass ? 'WITHIN_NEMA_SM23_LIMITS' : 'NEMA_SM23_LIMIT_EXCEEDED',
      governingEligible: false,
      designAuthority: false,
      codeCompliance: false,
    },
    qualification: qualification(),
    provenance: {
      domainApi: 'equipment/nema-sm23:calculateNemaSm23NozzleLoads',
      axisMapping: `${input.modelVerticalAxis}-vertical, centerline ${input.equipmentCenterlineAxis}`,
      validationBasis: 'NEMA_SM23_WORKBOOK_REV_B_20_LOAD_CASES',
    },
    evidence: { domainResult: result, authorityBoundary: 'BENCHMARK_ONLY_NOT_CODE_OR_DESIGN_AUTHORITY' },
  };
}

function definition() {
  return {
    contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
    id: EQUIP_NEMA_SM23_ENGINEERING_CALCULATION_ID,
    family: 'EQUIP',
    name: 'NEMA SM 23 Steam Turbine Nozzle Load Check',
    shortName: 'NEMA SM23',
    methodRevision: 'nema-sm23-benchmark-v1',
    purpose: 'Check piping loads on steam-turbine nozzles against NEMA SM 23 individual and combined limits.',
    authority: AUTHORITY,
    applicability: APPLICABILITY,
    inputs: INPUTS,
    outputs: OUTPUTS,
    calculate,
  };
}

export function createEquipNemaSm23EngineeringCalculationDefinition() {
  return definition();
}

export const EQUIP_NEMA_SM23_ENGINEERING_CALCULATION_DEFINITION = definition();
