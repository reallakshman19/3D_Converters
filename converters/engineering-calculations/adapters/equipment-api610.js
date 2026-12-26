// Registry adapter for the API 610 pump nozzle load check (Table 5 limits). Kernel: equipment/api610.js.
import { ENGINEERING_CALCULATION_CONTRACT_VERSION } from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import { API610_PUMP_ARRANGEMENTS, calculateApi610NozzleLoads } from '../equipment/api610.js';
import { API610_ANNEX_F_MODES, calculateApi610AnnexF } from '../equipment/api610-annex-f.js';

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
    help: 'One entry per nozzle: id, nominalSizeIn (NPS 2, 3, 4, 6, 8, 10, 12, 14 or 16), centerlineAxis (X, Y or Z in model axes), forceN [Fx, Fy, Fz], momentNm [Mx, My, Mz]. For the Annex F F.1.2 check also give role (SUCTION or DISCHARGE) and positionMm [x, y, z], the flange position from the pump centre in model axes. For the F.2 check give centerlineAxis with a sign for the direction from the pump to the piping, for example -X.',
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
    help: 'Table 5 as written: 1.0. The CRF calculator offered a factor field; 2.0 is the Annex F component limit, which only holds together with the rest of Annex F (choose it below) or the pump maker’s approval. For vertical in-line pumps, clause 6.5 allows 2.0 on the side-nozzle values when the pump supports are not anchored to the foundation.',
  },
  {
    key: 'annexFCheck',
    label: 'API 610 Annex F check (optional)',
    type: 'enum',
    values: [...API610_ANNEX_F_MODES],
    required: false,
    help: 'Leave empty or NOT_CHECKED for Table 5 only. F1_2_HORIZONTAL: Annex F F.1.2 for a horizontal pump (needs role and positionMm on the suction and discharge nozzles). F2_INLINE_PIPING_SUPPORTED: Annex F F.2 for a vertical in-line pump supported only by the attached piping. Loads above Table 5 need the purchaser’s approval.',
  },
]);

const ratio = (key, label) => ({ key, label, type: 'number', quantity: 'dimensionless', canonicalUnit: null });

const OUTPUTS = Object.freeze([
  { key: 'allChecksPass', label: 'All checks pass (Table 5, and Annex F when chosen with a multiplier above 1)', type: 'boolean' },
  ratio('governingUtilization', 'Governing utilization'),
  { key: 'governingNozzle', label: 'Governing nozzle', type: 'string' },
  { key: 'governingComponent', label: 'Governing component (API pump axes)', type: 'string' },
  { key: 'annexFResult', label: 'Annex F check', type: 'string' },
  ratio('annexFGoverningUtilization', 'Annex F governing utilization'),
  { key: 'annexFGoverningCheck', label: 'Annex F governing check', type: 'string' },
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

function multiplierWarning(input, result, annexF) {
  if (result.allowableMultiplier <= 1) return null;
  const message = input.pumpArrangement === 'VERTICAL_INLINE'
    ? `Allowables are ${result.allowableMultiplier} × Table 5. API 610 clause 6.5 allows twice the side-nozzle values only for vertical in-line pumps whose supports are not anchored to the foundation; confirm that this pump is one.`
    : `Allowables are ${result.allowableMultiplier} × Table 5. ${annexF ? 'The Annex F checks below show whether the rest of Annex F holds' : 'Annex F resultant and pump-centre checks are not done here'}; loads above Table 5 need the purchaser’s approval.`;
  return { code: 'MULTIPLIER_ABOVE_TABLE5', message };
}

function warnings(input, result, annexF) {
  const list = [];
  if (input.pumpArrangement !== 'HORIZONTAL' && input.shaftAxis) {
    list.push({ code: 'SHAFT_AXIS_IGNORED', message: 'Shaft axis is ignored for vertical in-line pumps; the model vertical axis is used.' });
  }
  const multiplier = multiplierWarning(input, result, annexF);
  if (multiplier) list.push(multiplier);
  if (annexF) {
    list.push({ code: 'ANNEX_F_NEEDS_PURCHASER_APPROVAL', message: 'Annex F: loads above Table 5 need the purchaser’s approval and direction to the piping designers, and can give up to 50 % more shaft misalignment than Table 5 loads (API 610 clause 6.5).' });
  }
  return list;
}

function annexFChecks(annexF) {
  return (annexF?.checks ?? []).map((item) => ({
    id: item.id.toUpperCase().replace(/[^A-Z0-9_]/g, '_'),
    label: item.label,
    actual: item.actual,
    allowable: item.allowable,
    comparator: '<=',
    utilization: item.utilization,
    status: item.pass ? 'PASS' : 'FAIL',
    authority: 'BENCHMARK_ONLY',
    basis: 'API610_ANNEX_F_SI',
    satisfied: item.pass,
    designAuthority: false,
  }));
}

// Above Table 5 (multiplier > 1) the loads hold only if the chosen Annex F check holds, so a failed Annex F check
// fails the result. At multiplier 1 a Table 5 pass stands on its own and Annex F is shown beside it.
function overallVerdict(result, annexF) {
  const annexFGoverns = Boolean(annexF) && result.allowableMultiplier > 1;
  if (!result.pass) return { pass: false, disposition: 'API610_TABLE5_LIMIT_EXCEEDED' };
  if (annexFGoverns && !annexF.pass) return { pass: false, disposition: 'API610_ANNEX_F_CHECK_FAILED' };
  if (annexFGoverns) return { pass: true, disposition: 'WITHIN_MULTIPLIED_TABLE5_AND_ANNEX_F' };
  return { pass: true, disposition: 'WITHIN_API610_TABLE5_LIMITS' };
}

function calculate(input) {
  const result = calculateApi610NozzleLoads(kernelInputs(input));
  const annexF = calculateApi610AnnexF({ mode: input.annexFCheck, ...kernelInputs(input) });
  const verdict = overallVerdict(result, annexF);
  const pass = verdict.pass;
  return {
    ok: true,
    outputs: {
      allChecksPass: pass,
      governingUtilization: result.governingUtilization,
      governingNozzle: result.governingNozzleId,
      governingComponent: result.governingComponent,
      annexFResult: annexF ? (annexF.pass ? 'PASS' : 'FAIL') : 'NOT_CHECKED',
      ...(annexF ? { annexFGoverningUtilization: annexF.governingUtilization, annexFGoverningCheck: annexF.governingCheck } : {}),
    },
    intermediates: { nozzles: result.nozzles, ...(annexF ? { annexF } : {}) },
    checks: [...checks(result), ...annexFChecks(annexF)],
    warnings: warnings(input, result, annexF),
    assessment: {
      status: pass ? 'PASS' : 'FAIL',
      outcome: pass ? 'PASS' : 'FAIL',
      disposition: verdict.disposition,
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
    evidence: { domainResult: result, ...(annexF ? { annexFResult: annexF } : {}), authorityBoundary: 'BENCHMARK_ONLY_NOT_CODE_OR_DESIGN_AUTHORITY' },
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
    description: 'API 610 Table 5 nozzle load check in SI: for each nozzle |FX|, |FY|, |FZ|, FR, |MX|, |MY|, |MZ| and MR in pump axes (X shaft, Y across, Z vertical) against multiplier × Table 5. Top, side or end row is chosen from each nozzle’s centerline. Vertical in-line pumps use the side-nozzle row with Y along the nozzle and Z along the vertical shaft (API 610 Figure 21). Annex F F.1.2 or F.2 is checked only when asked for.',
    limitations: Object.freeze([
      'Benchmark-only: Table 5 values copied from the CRF-4-1 misc-calc master tables (NPS 2 to 16, SI) and checked against the SI Table 5 of API 610 12th edition (2021); the 11th edition (2010) has the same SI values. The standard is not kept in the controlled package.',
      'FR and MR allowables are the root-sum-square of the tabulated components, as in the CRF calculator; they are within 1.6 % of the tabulated USC FR and MR (either side).',
      'Table 5 is for steel and alloy-steel pump casings; for other casing materials, and for nozzles above NPS 16, the pump vendor gives the allowable loads.',
      'Annex F is checked only when chosen: F.1.2 for horizontal pumps (moments moved to the pump centre in right-handed model axes), F.2 for vertical in-line pumps supported only by the attached piping (Schedule 40 nozzle sections). Loads above Table 5 need the purchaser’s approval.',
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
