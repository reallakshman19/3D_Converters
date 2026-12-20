// Registry adapter for the API 610 pump nozzle load check (Table 5 limits). Kernel: equipment/api610.js.
import { ENGINEERING_CALCULATION_CONTRACT_VERSION } from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import { API610_PUMP_ARRANGEMENTS, calculateApi610NozzleLoads } from '../equipment/api610.js';

export const EQUIP_API610_ENGINEERING_CALCULATION_ID = 'EQUIP.API610.NOZZLE_LOADS';

const NOZZLE_PLACEHOLDER = JSON.stringify([
  { id: 'Suction', nominalSizeIn: 6, centerlineAxis: 'X', forceN: [1000, -2000, 500], momentNm: [800, -300, 900] },
  { id: 'Discharge', nominalSizeIn: 4, centerlineAxis: 'Y', forceN: [100, 1500, -900], momentNm: [200, 900, -400] },
], null, 2);

const REASONS = Object.freeze(['API610_TABLE5_VALUES_FROM_CRF_MASTER_TABLES', 'PUBLIC_USC_TABLE_AND_WORKED_EXAMPLE_REPRODUCED', 'PRIMARY_STANDARD_TEXT_NOT_IN_CONTROLLED_PACKAGE', 'NOT_DESIGN_AUTHORITY']);

const INPUTS = Object.freeze([
  {
    key: 'nozzles',
    label: 'Pump nozzles (NPS, centerline axis, forces in N and moments in N·m on the flange, model axes)',
    type: 'array',
    required: true,
    placeholder: NOZZLE_PLACEHOLDER,
    help: 'One entry per nozzle: id, nominalSizeIn (NPS 2, 3, 4, 6, 8, 10, 12, 14 or 16), centerlineAxis (X, Y or Z in model axes), forceN [Fx, Fy, Fz], momentNm [Mx, My, Mz].',
  },
  { key: 'modelVerticalAxis', label: 'Piping model vertical axis', type: 'enum', values: ['Y', 'Z'], required: true },
  {
    key: 'pumpArrangement',
    label: 'Pump arrangement',
    type: 'enum',
    values: [...API610_PUMP_ARRANGEMENTS],
    required: true,
    help: 'HORIZONTAL: shaft horizontal; each nozzle is a top, side or end nozzle from its centerline. VERTICAL_INLINE: shaft vertical; nozzles horizontal and checked with the side-nozzle row.',
  },
  {
    key: 'shaftAxis',
    label: 'Pump shaft axis in model axes (horizontal pumps)',
    type: 'enum',
    values: ['X', 'Y', 'Z'],
    required: false,
    help: 'Required for HORIZONTAL pumps and must be horizontal. Ignored for VERTICAL_INLINE pumps (the shaft is the vertical axis).',
  },
  {
    key: 'allowableMultiplier',
    label: 'Allowable multiplier on API 610 Table 5',
    type: 'number',
    required: true,
    quantity: 'dimensionless',
    canonicalUnit: null,
    minExclusive: 0,
    help: 'Table 5 as written: 1.0. The CRF calculator offered a factor field; 2.0 is the Annex F component limit, which only holds together with the Annex F resultant and pump-centre checks (not done here) or the pump maker’s approval.',
  },
]);

const ratio = (key, label) => ({ key, label, type: 'number', quantity: 'dimensionless', canonicalUnit: null });

const OUTPUTS = Object.freeze([
  { key: 'allChecksPass', label: 'All API 610 Table 5 checks pass', type: 'boolean' },
  ratio('governingUtilization', 'Governing utilization'),
  { key: 'governingNozzle', label: 'Governing nozzle', type: 'string' },
  { key: 'governingComponent', label: 'Governing component (API pump axes)', type: 'string' },
]);

function kernelInputs(input) {
  return {
    modelVerticalAxis: input.modelVerticalAxis,
    pumpArrangement: input.pumpArrangement,
    shaftAxis: input.pumpArrangement === 'HORIZONTAL' ? input.shaftAxis : undefined,
    allowableMultiplier: input.allowableMultiplier,
    nozzles: input.nozzles,
  };
}

function checks(result) {
  return result.nozzles.flatMap((nozzle) => nozzle.components.map((item) => ({
    id: `API610_${nozzle.id}_${item.component}`.toUpperCase().replace(/[^A-Z0-9_]/g, '_'),
    label: `${nozzle.id} (NPS ${nozzle.nominalSizeIn}, ${nozzle.orientation.toLowerCase()} nozzle): ${item.component} ≤ ${result.allowableMultiplier} × Table 5`,
    actual: item.demand,
    allowable: item.allowable,
    comparator: '<=',
    utilization: item.utilization,
    status: item.pass ? 'PASS' : 'FAIL',
    authority: 'BENCHMARK_ONLY',
    basis: 'API610_TABLE5_SI_CRF_MASTER',
    satisfied: item.pass,
    designAuthority: false,
  })));
}

function warnings(input, result) {
  const list = [];
  if (input.pumpArrangement === 'VERTICAL_INLINE') {
    list.push({ code: 'INLINE_AXIS_ASSIGNMENT_ASSUMED', message: 'Vertical in-line pump: nozzle centerline taken as API Y and the shaft as API Z with the side-nozzle row. Confirm against the API 610 coordinate figure for in-line pumps.' });
  }
  if (input.pumpArrangement !== 'HORIZONTAL' && input.shaftAxis) {
    list.push({ code: 'SHAFT_AXIS_IGNORED', message: 'Shaft axis is ignored for vertical in-line pumps; the model vertical axis is used.' });
  }
  if (result.allowableMultiplier > 1) {
    list.push({ code: 'MULTIPLIER_ABOVE_TABLE5', message: `Allowables are ${result.allowableMultiplier} × Table 5. Annex F resultant and pump-centre checks are not done here; use the pump maker’s confirmation.` });
  }
  return list;
}

function calculate(input) {
  const result = calculateApi610NozzleLoads(kernelInputs(input));
  const pass = result.pass;
  return {
    ok: true,
    outputs: {
      allChecksPass: pass,
      governingUtilization: result.governingUtilization,
      governingNozzle: result.governingNozzleId,
      governingComponent: result.governingComponent,
    },
    intermediates: { nozzles: result.nozzles },
    checks: checks(result),
    warnings: warnings(input, result),
    assessment: {
      status: pass ? 'PASS' : 'FAIL',
      outcome: pass ? 'PASS' : 'FAIL',
      disposition: pass ? 'WITHIN_API610_TABLE5_LIMITS' : 'API610_TABLE5_LIMIT_EXCEEDED',
      governingEligible: false,
      designAuthority: false,
      codeCompliance: false,
    },
    qualification: composeEngineeringQualification({
      method: 'BENCHMARK_ONLY', data: 'BENCHMARK_ONLY', designAuthority: false, reasons: REASONS,
    }),
    provenance: {
      domainApi: 'equipment/api610:calculateApi610NozzleLoads',
      axisMapping: input.pumpArrangement === 'HORIZONTAL'
        ? `${input.modelVerticalAxis}-vertical, shaft ${input.shaftAxis}: API X = shaft, Z = vertical, Y = across`
        : `${input.modelVerticalAxis}-vertical in-line: API Z = vertical shaft, Y = nozzle centerline, X = across`,
      validationBasis: 'API610_TABLE5_SI_CRF_MASTER',
    },
    evidence: { domainResult: result, authorityBoundary: 'BENCHMARK_ONLY_NOT_CODE_OR_DESIGN_AUTHORITY' },
  };
}

export const EQUIP_API610_ENGINEERING_CALCULATION_DEFINITION = Object.freeze({
  contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
  id: EQUIP_API610_ENGINEERING_CALCULATION_ID,
  family: 'EQUIP',
  name: 'API 610 Pump Nozzle Load Check (Table 5, SI)',
  shortName: 'API 610',
  methodRevision: 'api610-table5-si-benchmark-v1',
  purpose: 'Check piping loads on centrifugal-pump nozzles against the API 610 Table 5 component and resultant limits.',
  authority: Object.freeze({ calculationState: 'BENCHMARK_ONLY', qualificationState: 'BENCHMARK_ONLY', codeCompliance: false }),
  applicability: Object.freeze({
    description: 'API 610 Table 5 nozzle load check in SI: for each nozzle |FX|, |FY|, |FZ|, FR, |MX|, |MY|, |MZ| and MR in pump axes (X shaft, Y across, Z vertical) against multiplier × Table 5. Top, side or end row is chosen from each nozzle’s centerline.',
    limitations: Object.freeze([
      'Benchmark-only: Table 5 values copied from the CRF-4-1 misc-calc master tables (NPS 2 to 16, SI); cross-checked against a public USC Table 5 and worked example (midstreamcalculator.com); the API 610 text and edition are not on file.',
      'FR and MR allowables are the root-sum-square of the tabulated components, as in the CRF calculator; they are within 1.6 % of the tabulated USC FR and MR (either side).',
      'Annex F (resultant interaction on each nozzle and loads moved to the pump centre) is not checked.',
      'Vertical in-line pumps use the side-nozzle row with Y along the nozzle centerline and Z along the shaft; confirm against the API 610 figure.',
      'Sizes outside the table are refused; there is no interpolation. Manufacturer limits, if lower, govern and are not checked.',
    ]),
  }),
  inputs: INPUTS,
  outputs: OUTPUTS,
  calculate,
});

export function createEquipApi610EngineeringCalculationDefinition() {
  return EQUIP_API610_ENGINEERING_CALCULATION_DEFINITION;
}
