import { ENGINEERING_CALCULATION_CONTRACT_VERSION } from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import {
  BRANCH_WELD_AREA_BASES,
  calculateBranchReinforcement,
} from '../pipe/branch-reinforcement.js';

export const PIPE_BRANCH_REINFORCEMENT_ENGINEERING_CALCULATION_ID = 'PIPE.BRANCH.REINFORCEMENT';

const AUTHORITY = Object.freeze({
  calculationState: 'BENCHMARK_ONLY',
  qualificationState: 'BENCHMARK_ONLY',
  codeCompliance: false,
});

const APPLICABILITY = Object.freeze({
  description: 'Reinforcement of a single welded branch connection under internal pressure by the ASME B31.3 para. 304.3.3 area replacement method, with or without a reinforcing pad.',
  limitations: Object.freeze([
    'Benchmark-only: reproduces the controlled workbook PEC-EN-VSS-L-3478 Rev 0. The B31.3 code text is not on file, so this is not Code or design authority.',
    'Internal pressure only. Single opening only: closely spaced or multiple openings (304.3.3(d)) are not checked.',
    'Welded-in branches (fabricated tees) only: extruded outlet headers (304.3.4), branch fittings and the 304.3.2 exemptions are out of scope.',
    'Scope per 304.3.1(b): Dh/Th < 100 with Db/Dh <= 1, or Dh/Th >= 100 with Db/Dh < 0.5; branch angle 45° to 90°. Inputs outside this are refused.',
    'Pressure design thickness by 304.1.2 Eq. (3a), refused when t >= D/6 or P/(S·E) > 0.385.',
    'Pad width is measured along the run axis; a pad narrower than the hole length Db/sinβ is refused. Pad and weld geometry follows the workbook: 45° fillets, the branch weld cut at the zone top L4 and the pad weld at the zone side d2. The branch weld is not cut at d2 nor the pad weld at L4, so large entered throats can credit weld outside the zone.',
    'The verdict covers area only. It can pass while the header or branch wall is below its pressure design thickness; check both pipe walls as well.',
    'All allowable stresses, E, W, Y, allowances and mill tolerances are entered by the user; none are defaulted.',
  ]),
});

function number(key, label, quantity, canonicalUnit, extra = {}) {
  return { key, label, type: 'number', required: true, quantity, canonicalUnit, ...extra };
}

function optional(key, label, quantity, canonicalUnit, extra = {}) {
  return { key, label, type: 'number', required: false, quantity, canonicalUnit, ...extra };
}

function pipeFields(prefix, name, hints) {
  return [
    number(`${prefix}OutsideDiameter`, `${name} outside diameter (D${prefix[0]})`, 'length', 'mm', { minExclusive: 0 }),
    number(`${prefix}NominalThickness`, `${name} nominal wall thickness (T̄${prefix[0]})`, 'length', 'mm', { minExclusive: 0 }),
    number(`${prefix}AllowableStress`, `${name} allowable stress at design temperature (S${prefix[0]})`, 'stress', 'MPa', {
      minExclusive: 0, help: `From B31.3 Table A-1 for your material and temperature. ${hints.stress}`,
    }),
    number(`${prefix}QualityFactor`, `${name} quality factor (E${prefix[0]})`, 'dimensionless', null, {
      minExclusive: 0, max: 1, help: 'B31.3 Table A-1A/A-1B. Workbook case: 1 (seamless).',
    }),
    number(`${prefix}WeldStrengthFactor`, `${name} weld joint strength reduction factor (W${prefix[0]})`, 'dimensionless', null, {
      minExclusive: 0, max: 1, help: 'B31.3 302.3.5(e). Workbook case: 1.',
    }),
    number(`${prefix}CoefficientY`, `${name} coefficient Y`, 'dimensionless', null, {
      min: 0, max: 1, help: 'B31.3 Table 304.1.1. Workbook case: 0.4.',
    }),
    number(`${prefix}CorrosionAllowance`, `${name} corrosion and other allowances (c${prefix[0]})`, 'length', 'mm', {
      min: 0, help: 'Workbook case: 0 mm.',
    }),
    optional(`${prefix}MillTolerancePercent`, `${name} mill under-tolerance (percent)`, 'dimensionless', null, {
      min: 0, maxExclusive: 100, help: 'Enter this or the absolute tolerance, not both. Workbook case: 12.5 (percent).',
    }),
    optional(`${prefix}MillToleranceThickness`, `${name} mill under-tolerance (absolute)`, 'length', 'mm', {
      min: 0, help: 'Enter this or the percent tolerance, not both.',
    }),
  ];
}

const INPUTS = Object.freeze([
  number('designPressure', 'Design pressure (internal)', 'pressure', 'MPa', { pressureReference: 'gauge', minExclusive: 0 }),
  ...pipeFields('header', 'Header (run)', { stress: 'Workbook case: 19.8 ksi (A312 316 at 115 °C).' }),
  ...pipeFields('branch', 'Branch', { stress: 'Workbook case: 19.8 ksi. A lower branch stress reduces A3 by Sb/Sh.' }),
  number('branchAngle', 'Angle between branch and run axes (β)', 'dimensionless', null, {
    min: 45, max: 90, help: 'Degrees, 45 to 90. Workbook case: 45.',
  }),
  optional('padOutsideDiameter', 'Reinforcing pad outside diameter (Dr)', 'length', 'mm', {
    minExclusive: 0, help: 'Leave blank for no pad. If entered, pad thickness, pad stress and one pad mill tolerance are required.',
  }),
  optional('padNominalThickness', 'Reinforcing pad nominal thickness (T̄r)', 'length', 'mm', { minExclusive: 0 }),
  optional('padAllowableStress', 'Reinforcing pad allowable stress (Sr)', 'stress', 'MPa', {
    minExclusive: 0, help: 'A lower pad stress reduces the pad area by Sr/Sh. The workbook assumes the pad stress equals the header stress (data sheet 6.6).',
  }),
  optional('padMillTolerancePercent', 'Reinforcing pad mill under-tolerance (percent)', 'dimensionless', null, {
    min: 0, maxExclusive: 100, help: 'B31.3 Tr is nominal less manufacturing tolerance. The workbook applies the header tolerance to the pad (data sheet 6.7).',
  }),
  optional('padMillToleranceThickness', 'Reinforcing pad mill under-tolerance (absolute)', 'length', 'mm', { min: 0 }),
  {
    key: 'weldAreaBasis',
    label: 'Weld area credited in A4',
    type: 'enum',
    required: true,
    values: [...BRANCH_WELD_AREA_BASES],
    help: 'CODE_MINIMUM_328_5_4: B31.3 Fig. 328.5.4D minimum throats, tc = lesser of 0.7T̄b or 6 mm, pad weld 0.5T̄r (the workbook basis, data sheet 6.8 and 6.9). ENTERED_THROAT: enter actual fillet throats; large throats can be credited beyond the reinforcement zone, so check that the weld lies inside it. EXCLUDED: no weld area.',
  },
  optional('branchWeldThroat', 'Branch fillet weld throat (tc)', 'length', 'mm', { min: 0, help: 'Only for ENTERED_THROAT.' }),
  optional('padWeldThroat', 'Pad fillet weld throat', 'length', 'mm', { min: 0, help: 'Only for ENTERED_THROAT with a pad.' }),
]);

function out(key, label, quantity = 'area', canonicalUnit = 'mm2') {
  return { key, label, type: 'number', quantity, canonicalUnit };
}

const OUTPUTS = Object.freeze([
  out('requiredArea', 'Required reinforcement area A1 = th·d1·(2 − sinβ)'),
  out('runExcessArea', 'Excess run wall area A2 = (2d2 − d1)(Th − th − c)'),
  out('branchExcessArea', 'Excess branch wall area A3 (reduced by Sb/Sh if lower)'),
  out('otherArea', 'Pad and weld area A4'),
  out('availableArea', 'Available area A2 + A3 + A4'),
  out('areaUtilization', 'A1 / (A2 + A3 + A4)', 'dimensionless', null),
  { key: 'adequate', label: 'Reinforcement adequate (A2 + A3 + A4 ≥ A1)', type: 'boolean' },
  out('headerPressureDesignThickness', 'Header pressure design thickness th', 'length', 'mm'),
  out('branchPressureDesignThickness', 'Branch pressure design thickness tb', 'length', 'mm'),
  out('openingLength', 'Effective opening length d1', 'length', 'mm'),
  out('zoneHalfWidth', 'Reinforcement zone half-width d2', 'length', 'mm'),
  out('zoneHeight', 'Reinforcement zone height L4', 'length', 'mm'),
]);

function present(value) {
  return value !== undefined && value !== null;
}

function fieldError(field, message) {
  const error = new RangeError(message);
  error.code = 'INPUT_INVALID';
  error.field = field;
  throw error;
}

function tolerance(input, prefix) {
  return { percent: input[`${prefix}MillTolerancePercent`], absoluteMm: input[`${prefix}MillToleranceThickness`] };
}

function pipeInput(input, prefix) {
  return {
    outsideDiameterMm: input[`${prefix}OutsideDiameter`],
    nominalThicknessMm: input[`${prefix}NominalThickness`],
    allowableStressMPa: input[`${prefix}AllowableStress`],
    qualityFactorE: input[`${prefix}QualityFactor`],
    weldStrengthFactorW: input[`${prefix}WeldStrengthFactor`],
    coefficientY: input[`${prefix}CoefficientY`],
    corrosionAllowanceMm: input[`${prefix}CorrosionAllowance`],
    millTolerance: tolerance(input, prefix),
  };
}

function kernelInputs(input) {
  const padKeys = ['padNominalThickness', 'padAllowableStress', 'padMillTolerancePercent', 'padMillToleranceThickness'];
  const hasPad = present(input.padOutsideDiameter);
  if (!hasPad && padKeys.some((key) => present(input[key]))) {
    fieldError('padOutsideDiameter', 'Pad outside diameter is required when any pad input is entered.');
  }
  if (hasPad) {
    if (!present(input.padNominalThickness)) fieldError('padNominalThickness', 'Pad nominal thickness is required with a pad.');
    if (!present(input.padAllowableStress)) fieldError('padAllowableStress', 'Pad allowable stress is required with a pad.');
  }
  if (input.weldAreaBasis === 'ENTERED_THROAT') {
    if (!present(input.branchWeldThroat)) fieldError('branchWeldThroat', 'Branch weld throat is required for ENTERED_THROAT.');
    if (hasPad && !present(input.padWeldThroat)) fieldError('padWeldThroat', 'Pad weld throat is required for ENTERED_THROAT with a pad.');
  } else if (present(input.branchWeldThroat) || present(input.padWeldThroat)) {
    fieldError('weldAreaBasis', 'Weld throats are used only with ENTERED_THROAT.');
  }
  return {
    designPressureMPa: input.designPressure,
    header: pipeInput(input, 'header'),
    branch: { ...pipeInput(input, 'branch'), angleDeg: input.branchAngle },
    pad: hasPad ? {
      outsideDiameterMm: input.padOutsideDiameter,
      nominalThicknessMm: input.padNominalThickness,
      allowableStressMPa: input.padAllowableStress,
      millTolerance: tolerance(input, 'pad'),
    } : null,
    welds: { basis: input.weldAreaBasis, branchThroatMm: input.branchWeldThroat, padThroatMm: input.padWeldThroat },
  };
}

function warnings(r) {
  const list = [];
  if (r.runWallExcessMm < 0) {
    list.push({ code: 'RUN_WALL_BELOW_PRESSURE_DESIGN', message: 'Header minimum wall less allowance is below its pressure design thickness, so A2 is negative. Check the run pipe wall first; a pass on area does not cover it.' });
  }
  if (r.branchWallExcessMm < 0) {
    list.push({ code: 'BRANCH_WALL_BELOW_PRESSURE_DESIGN', message: 'Branch minimum wall less allowance is below its pressure design thickness, so A3 is negative. Check the branch pipe wall first; a pass on area does not cover it.' });
  }
  if (r.zoneHalfWidthD2UncappedMm > r.zoneHalfWidthD2Mm) {
    list.push({ code: 'ZONE_HALF_WIDTH_LIMITED_TO_DH', message: 'Reinforcement zone half-width d2 is limited to the run outside diameter Dh.' });
  }
  if (r.padStressRatio !== null && r.padStressRatio < 1) {
    list.push({ code: 'PAD_AREA_REDUCED_BY_STRESS_RATIO', message: 'Pad allowable stress is below the header stress, so the pad area is reduced by Sr/Sh.' });
  }
  if (r.inputs.pad && r.inputs.pad.outsideDiameterMm > 2 * r.zoneHalfWidthD2Mm) {
    list.push({ code: 'PAD_WIDER_THAN_ZONE', message: 'Pad extends beyond the reinforcement zone (2·d2); only the part inside the zone is credited.' });
  }
  return list;
}

function calculate(input) {
  const r = calculateBranchReinforcement(kernelInputs(input));
  return {
    ok: true,
    outputs: {
      requiredArea: r.requiredAreaA1Mm2,
      runExcessArea: r.runExcessAreaA2Mm2,
      branchExcessArea: r.branchExcessAreaA3Mm2,
      otherArea: r.otherAreaA4Mm2,
      availableArea: r.availableAreaMm2,
      areaUtilization: r.areaUtilization,
      adequate: r.adequate,
      headerPressureDesignThickness: r.headerPressureDesignThicknessMm,
      branchPressureDesignThickness: r.branchPressureDesignThicknessMm,
      openingLength: r.openingLengthD1Mm,
      zoneHalfWidth: r.zoneHalfWidthD2Mm,
      zoneHeight: r.zoneHeightL4Mm,
    },
    intermediates: {
      headerMinimumThickness: r.headerMinimumThicknessMm,
      branchMinimumThickness: r.branchMinimumThicknessMm,
      padMinimumThickness: r.padMinimumThicknessMm,
      effectivePadWidth: r.effectivePadWidthMm,
      effectivePadThickness: r.effectivePadThicknessMm,
      padArea: r.padAreaMm2,
      branchWeldArea: r.branchWeldAreaMm2,
      padWeldArea: r.padWeldAreaMm2,
      branchWeldThroat: r.branchWeldThroatMm,
      padWeldThroat: r.padWeldThroatMm,
    },
    checks: [{
      id: 'PIPE.BRANCH.REINFORCEMENT.AREA',
      label: 'Available reinforcement area A2 + A3 + A4 vs required area A1',
      actual: r.availableAreaMm2,
      allowable: r.requiredAreaA1Mm2,
      comparator: '>=',
      utilization: r.areaUtilization,
      status: r.adequate ? 'PASS' : 'FAIL',
      authority: 'BENCHMARK_ONLY',
      basis: 'ASME B31.3 304.3.3 area replacement as in PEC-EN-VSS-L-3478 Rev 0',
    }],
    assessment: null,
    warnings: warnings(r),
    qualification: composeEngineeringQualification({
      method: 'BENCHMARK_ONLY',
      data: 'BENCHMARK_ONLY',
      designAuthority: false,
      reasons: ['PEC_EN_VSS_L_3478_WORKBOOK_REPRODUCED', 'B313_CODE_TEXT_NOT_ON_FILE', 'USER_ENTERED_FACTORS', 'NOT_DESIGN_AUTHORITY'],
    }),
    provenance: {
      domainApi: 'pipe/branch-reinforcement:calculateBranchReinforcement',
      validationBasis: 'PEC_EN_VSS_L_3478_REV0',
    },
    evidence: { domainResult: r, authorityBoundary: 'BENCHMARK_ONLY_NOT_CODE_OR_DESIGN_AUTHORITY' },
  };
}

function definition() {
  return {
    contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
    id: PIPE_BRANCH_REINFORCEMENT_ENGINEERING_CALCULATION_ID,
    family: 'PIPE',
    name: 'Branch Reinforcement Assessment',
    shortName: 'Branch Reinforcement',
    methodRevision: 'b313-304.3.3-area-replacement-benchmark-v1',
    purpose: 'Check whether a welded branch connection, with or without a reinforcing pad, has enough reinforcement area for internal pressure by the B31.3 304.3.3 area replacement method.',
    authority: AUTHORITY,
    applicability: APPLICABILITY,
    inputs: INPUTS,
    outputs: OUTPUTS,
    calculate,
  };
}

export function createPipeBranchReinforcementEngineeringCalculationDefinition() {
  return definition();
}

export const PIPE_BRANCH_REINFORCEMENT_ENGINEERING_CALCULATION_DEFINITION = definition();
