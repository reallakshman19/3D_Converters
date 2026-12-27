// Registry adapter for the ASME VIII Div 1 UG-28(c) cylinder external pressure check. Kernel: pipe/external-pressure-ug28.js.
import { ENGINEERING_CALCULATION_CONTRACT_VERSION } from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import {
  UG28_FACTOR_A_METHODS,
  UG28_FACTOR_B_METHODS,
  UG28_MATERIAL_CLASSES,
  UG28_THICK_WALL_STRESS_RULES,
  calculateUg28ExternalPressure,
} from '../pipe/external-pressure-ug28.js';

export const PIPE_EXTERNAL_PRESSURE_ENGINEERING_CALCULATION_ID = 'PIPE.EXTERNAL_PRESSURE.CHECK';

const AUTHORITY = Object.freeze({ calculationState: 'BENCHMARK_ONLY', qualificationState: 'BENCHMARK_ONLY', codeCompliance: false });

const APPLICABILITY = Object.freeze({
  description: 'Maximum allowable external pressure of a cylindrical pipe or shell by ASME VIII Div 1 UG-28(c), for Do/t ≥ 10 and Do/t < 10, compared with the design external pressure.',
  limitations: Object.freeze([
    'Benchmark-only: reproduces the CRF-4-1 workbook "External Pressure Calculation to ASME VIII Div1" and public COMPRESS / worked examples. The ASME code text and Section II-D charts are not on file, so this is not Code or design authority.',
    'Factor B: read it from the Section II-D material chart, use the elastic rule B = A·E/2 where A falls left of the material line, or estimate it from the Div 2 Annex 3-D stress-strain curve (tangent modulus) with yield and tensile strength at design temperature. The estimate is 0 to 15 % below 17 public chart points when yield at temperature is entered; a room-temperature yield can put it well above the chart. No chart data is copied into the repository.',
    'Factor A by formula is the lower of two public buckling formulas (Windenburg–Trilling and von Mises), with 1.1(t/Do)² for long cylinders. It lies within −5.1 % to +0.3 % of 140 Table G points for Do/t 150 to 1000. Below Do/t 150 only 6 public values were available and it is 0 to 10 % below them. Enter A from Fig. G or Table G for design.',
    'Do/t < 10: choose the stress limit for S. VIII-1 UG-28 uses 2 × the allowable stress. B31.3 304.1.3 uses 1.5 × the Table A-1 stress; that figure was read on a public page quoting the paragraph, so have your engineer confirm it in the Code. Both also use 0.9 × yield. Enter the full allowable stress for either rule.',
    'Unstiffened cylinder only: stiffening rings (UG-29), cones and heads (UG-33) and the required thickness search are not done. L is entered as defined in UG-28(b).',
    'Do/t is taken on the wall less mill tolerance and corrosion allowance, as in the workbook. L/Do is limited to 0.05 … 50 and Do/t to 1000.',
    'All factors, stresses, E and tolerances are entered by the user; none are defaulted.',
  ]),
});

const field = (key, label, quantity, canonicalUnit, extra = {}) => ({ key, label, type: 'number', required: true, quantity, canonicalUnit, ...extra });
const optional = (key, label, quantity, canonicalUnit, extra = {}) => field(key, label, quantity, canonicalUnit, { required: false, ...extra });

const INPUTS = Object.freeze([
  field('designExternalPressure', 'Design external pressure (outside minus inside)', 'pressure', 'MPa', { pressureReference: 'gauge', minExclusive: 0, help: 'Full vacuum is 0.1013 MPa (1.013 bar).' }),
  field('outsideDiameter', 'Outside diameter (Do)', 'length', 'mm', { minExclusive: 0 }),
  field('nominalThickness', 'Nominal wall thickness', 'length', 'mm', { minExclusive: 0 }),
  optional('millTolerancePercent', 'Mill under-tolerance (percent)', 'dimensionless', null, { min: 0, maxExclusive: 100, help: 'Enter this or the absolute tolerance, not both. Workbook: 12.5 (percent).' }),
  optional('millToleranceThickness', 'Mill under-tolerance (absolute)', 'length', 'mm', { min: 0, help: 'Enter this or the percent tolerance, not both.' }),
  field('corrosionAllowance', 'Corrosion allowance (c)', 'length', 'mm', { min: 0, help: 'Workbook: 0 mm, 2 mm for the 42 in column.' }),
  field('unsupportedLength', 'Design length between lines of support (L, UG-28(b))', 'length', 'mm', {
    minExclusive: 0, help: 'Distance between stiffening rings or supports, plus one third of each head depth where a head ends the length. Workbook: 30500 mm (L/Do limited to 50).',
  }),
  {
    key: 'factorAMethod', label: 'Factor A source (Fig. G)', type: 'enum', required: true, values: [...UG28_FACTOR_A_METHODS],
    help: 'ENTERED_FIG_G: enter A read from Section II-D Fig. G / Table G. WINDENBURG_TRILLING_EQUATION: A by formula, the lower of the Windenburg–Trilling and von Mises values (see the limits). Both routes are reported. Do/t < 4 always uses A = 1.1/(Do/t)².',
  },
  optional('factorA', 'Factor A (from Fig. G)', 'dimensionless', null, { minExclusive: 0, max: 0.1, help: 'Only for ENTERED_FIG_G. Long pipe (L/Do = 50): Table G gives about 1.1/(Do/t)².' }),
  {
    key: 'factorBMethod', label: 'Factor B source (material chart)', type: 'enum', required: true, values: [...UG28_FACTOR_B_METHODS],
    help: 'ENTERED_MATERIAL_CHART: enter B read at A from the Section II-D chart for your material and temperature (e.g. CS-2, HA-1). ELASTIC_LEFT_OF_MATERIAL_LINE: B = A·E/2, only when A falls left of the material line. DIV2_ANNEX_3D_TANGENT_MODULUS: B estimated from E, yield and tensile strength at design temperature and the material class (no chart needed).',
  },
  {
    key: 'materialClass', label: 'Material class (Div 2 Table 3-D.1)', type: 'enum', required: false, values: [...UG28_MATERIAL_CLASSES],
    help: 'Only for DIV2_ANNEX_3D_TANGENT_MODULUS. Carbon and low-alloy steels: FERRITIC_STEEL. 300-series stainless: AUSTENITIC_STAINLESS_AND_NICKEL_ALLOYS.',
  },
  optional('factorB', 'Factor B (from the material chart)', 'stress', 'MPa', { minExclusive: 0, help: 'Only for ENTERED_MATERIAL_CHART. Charts give B in psi; 1 psi = 0.006895 MPa. Workbook 8 in: 6800 psi.' }),
  optional('elasticModulus', "Young's modulus at design temperature (E)", 'modulus', 'MPa', { minExclusive: 0, help: 'Required for the elastic B rule; otherwise used to check that the entered B is not above the elastic line. Workbook: 192805 MPa.' }),
  {
    key: 'thickWallStressRule', label: 'Stress limit rule for Do/t < 10', type: 'enum', required: false, values: Object.keys(UG28_THICK_WALL_STRESS_RULES),
    help: 'Used only when Do/t < 10. ASME_VIII_1_UG_28: S = lesser of 2 × allowable and 0.9 × yield. ASME_B31_3_304_1_3: S = lesser of 1.5 × the Table A-1 stress and 0.9 × yield, for B31.3 pipe. Left unselected, the VIII-1 rule applies and the result says so.',
  },
  optional('allowableStress', 'Allowable stress at design temperature', 'stress', 'MPa', { minExclusive: 0, help: 'Needed only when Do/t < 10. Enter the full value (Section II-D, or B31.3 Table A-1 for the B31.3 rule); the rule above applies the 2 × or 1.5 ×. Workbook: 137.93 MPa.' }),
  optional('yieldStress', 'Yield stress at design temperature', 'stress', 'MPa', { minExclusive: 0, help: 'Needed when Do/t < 10 (0.9 × yield limits S) and for the Annex 3-D Factor B. Use the value at design temperature (Section II-D Table Y-1); a room-temperature value overstates B. Workbook: 209.49 MPa.' }),
  optional('tensileStrength', 'Tensile strength at design temperature', 'stress', 'MPa', { minExclusive: 0, help: 'Only for DIV2_ANNEX_3D_TANGENT_MODULUS (Section II-D Table U). Workbook material A333 Gr 6: 415 MPa minimum.' }),
]);

const number = (key, label, quantity = 'dimensionless', canonicalUnit = null) => ({ key, label, type: 'number', quantity, canonicalUnit });

const OUTPUTS = Object.freeze([
  number('allowableExternalPressure', 'Maximum allowable external pressure (Pa)', 'pressure', 'MPa'),
  number('utilization', 'Design external pressure / Pa'),
  { key: 'adequate', label: 'Pa ≥ design external pressure', type: 'boolean' },
  number('factorA', 'Factor A used'),
  number('factorAEquation', 'Factor A by formula (cross-check)'),
  number('factorB', 'Factor B used', 'stress', 'MPa'),
  number('diameterRatio', 'Do/t (wall less tolerance and corrosion)'),
  number('lengthRatio', 'L/Do used (0.05 … 50)'),
  number('wallThickness', 'Wall t used', 'length', 'mm'),
]);

function present(value) {
  return value !== undefined && value !== null && value !== '';
}

function kernelInputs(input) {
  return {
    outsideDiameterMm: input.outsideDiameter,
    nominalThicknessMm: input.nominalThickness,
    millTolerance: { percent: input.millTolerancePercent, absoluteMm: input.millToleranceThickness },
    corrosionAllowanceMm: input.corrosionAllowance,
    unsupportedLengthMm: input.unsupportedLength,
    designExternalPressureMPa: input.designExternalPressure,
    elasticModulusMPa: present(input.elasticModulus) ? input.elasticModulus : null,
    allowableStressMPa: present(input.allowableStress) ? input.allowableStress : null,
    thickWallStressRule: present(input.thickWallStressRule) ? input.thickWallStressRule : null,
    yieldStressMPa: present(input.yieldStress) ? input.yieldStress : null,
    tensileStrengthMPa: present(input.tensileStrength) ? input.tensileStrength : null,
    materialClass: present(input.materialClass) ? input.materialClass : null,
    factorAMethod: input.factorAMethod,
    factorA: present(input.factorA) ? input.factorA : null,
    factorBMethod: input.factorBMethod,
    factorBMPa: present(input.factorB) ? input.factorB : null,
  };
}

function thickWallWarnings(r) {
  if (r.pressureBranch !== 'DO_T_BELOW_10') return [];
  const s = r.thickWallStressMPa.toFixed(1);
  if (r.thickWallStressRule === 'ASME_B31_3_304_1_3') {
    return [{ code: 'B313_THICK_WALL_STRESS_LIMIT', message: `B31.3 304.1.3 limit used: S = ${s} MPa, the lesser of 1.5 × the entered allowable stress and 0.9 × yield. Enter the full Table A-1 stress; if you already reduced it to 0.75 ×, put it back. The 1.5 × was read on a public page, so confirm it in the Code.` }];
  }
  if (r.thickWallStressRuleChosen) return [];
  return [{ code: 'THICK_WALL_STRESS_RULE_NOT_CHOSEN', message: `No stress limit rule was chosen, so the VIII-1 rule was used: S = ${s} MPa, the lesser of 2 × allowable and 0.9 × yield. For B31.3 pipe choose ASME_B31_3_304_1_3, which can give a lower allowable pressure.` }];
}

function warnings(r) {
  const list = [];
  if (r.factorAEnteredDeviationFlag) {
    list.push({ code: 'FACTOR_A_DIFFERS_FROM_EQUATION', message: `Entered A = ${r.factorA.toPrecision(3)} differs by ${(r.factorAEnteredDeviation * 100).toFixed(0)} % from the formula value ${r.factorAEquation.toPrecision(3)}. Check the Fig. G reading (Do/t ${r.diameterRatioDoT.toFixed(1)}, L/Do ${r.lengthRatioLDo.toFixed(2)}).` });
  }
  list.push(...thickWallWarnings(r));
  if (r.factorBAboveElasticLine) {
    list.push({ code: 'FACTOR_B_ABOVE_ELASTIC_LINE', message: `Entered B is above A·E/2 = ${r.factorBElasticMPa.toFixed(2)} MPa. No material chart lies above the elastic line; check B, A and E.` });
  }
  if (r.factorAEnteredIgnored) {
    list.push({ code: 'FACTOR_A_DO_T_BELOW_4', message: 'Do/t < 4: A = 1.1/(Do/t)² per UG-28(c)(2) Step 1; the entered A is not used.' });
  }
  if (r.factorACapped) list.push({ code: 'FACTOR_A_CAPPED', message: 'Factor A limited to 0.1, the top of Fig. G.' });
  if (r.lengthRatioLDoRaw !== r.lengthRatioLDo) list.push({ code: 'L_DO_LIMITED', message: `L/Do = ${r.lengthRatioLDoRaw.toFixed(2)} limited to ${r.lengthRatioLDo} (Fig. G range 0.05 … 50).` });
  if (r.factorBSource === 'ELASTIC_B_EQUALS_AE_OVER_2') {
    list.push({ code: 'ELASTIC_B_ASSUMED', message: 'B = A·E/2 is valid only where A falls left of the material line on the Section II-D chart; confirm for your material and temperature.' });
  }
  if (r.factorBSource === 'DIV2_ANNEX_3D_TANGENT_MODULUS') {
    list.push({ code: 'FACTOR_B_FROM_STRESS_STRAIN_CURVE', message: `B estimated from the Div 2 Annex 3-D stress-strain curve (tangent modulus), not read from a Section II-D chart. It was 0 to 15 % below public chart points; use yield and tensile strength at design temperature and stay below ${r.materialCurveTemperatureLimitC} °C (Table 3-D.1).` });
  }
  if (r.factorBYieldLimited) list.push({ code: 'FACTOR_B_YIELD_LIMITED', message: 'Buckling stress reached yield, so B = Sy/2.' });
  return list;
}

function check(r) {
  return {
    id: 'PIPE.EXTERNAL_PRESSURE.UG28',
    label: 'Design external pressure vs maximum allowable external pressure Pa (UG-28(c))',
    actual: r.inputs.designExternalPressureMPa,
    allowable: r.allowableExternalPressureMPa,
    comparator: '<=',
    utilization: r.utilization,
    status: r.adequate ? 'PASS' : 'FAIL',
    authority: 'BENCHMARK_ONLY',
    basis: r.thickWallStressRule === 'ASME_B31_3_304_1_3'
      ? 'ASME VIII-1 UG-28(c) with the B31.3 304.1.3 stress limit for Do/t < 10'
      : 'ASME VIII-1 UG-28(c) as in CRF-4-1 External Pressure Calculation workbook',
  };
}

function calculate(input) {
  const r = calculateUg28ExternalPressure(kernelInputs(input));
  return {
    ok: true,
    outputs: {
      allowableExternalPressure: r.allowableExternalPressureMPa,
      utilization: r.utilization,
      adequate: r.adequate,
      factorA: r.factorA,
      factorAEquation: r.factorAEquation,
      factorB: r.factorBMPa,
      diameterRatio: r.diameterRatioDoT,
      lengthRatio: r.lengthRatioLDo,
      wallThickness: r.thicknessMm,
    },
    intermediates: {
      minimumWall: r.minimumWallMm,
      factorASource: r.factorASource,
      factorAEquationBasis: r.factorAEquationBasis,
      factorBSource: r.factorBSource,
      factorBElastic: r.factorBElasticMPa,
      pressureBranch: r.pressureBranch,
      pa1: r.pa1MPa,
      pa2: r.pa2MPa,
      thickWallStress: r.thickWallStressMPa,
      thickWallStressRule: r.thickWallStressRule,
      factorBYieldLimited: r.factorBYieldLimited,
    },
    checks: [check(r)],
    assessment: null,
    warnings: warnings(r),
    qualification: composeEngineeringQualification({
      method: 'BENCHMARK_ONLY',
      data: 'BENCHMARK_ONLY',
      designAuthority: false,
      reasons: ['CRF_EXTERNAL_PRESSURE_WORKBOOK_REPRODUCED', 'PUBLIC_COMPRESS_AND_TABLE_G_CASES_CHECKED', 'SECTION_II_D_CHARTS_NOT_ON_FILE', 'USER_ENTERED_FACTORS', 'NOT_DESIGN_AUTHORITY'],
    }),
    provenance: { domainApi: 'pipe/external-pressure-ug28:calculateUg28ExternalPressure', validationBasis: 'CRF_EXTERNAL_PRESSURE_WORKBOOK_AND_PUBLIC_CASES' },
    evidence: { domainResult: r, authorityBoundary: 'BENCHMARK_ONLY_NOT_CODE_OR_DESIGN_AUTHORITY' },
  };
}

export const PIPE_EXTERNAL_PRESSURE_ENGINEERING_CALCULATION_DEFINITION = Object.freeze({
  contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
  id: PIPE_EXTERNAL_PRESSURE_ENGINEERING_CALCULATION_ID,
  family: 'PIPE',
  name: 'External Pressure Check (ASME VIII Div 1 UG-28)',
  shortName: 'External Pressure',
  methodRevision: 'asme-viii-1-ug28c-benchmark-v2',
  purpose: 'Find the maximum allowable external pressure of a pipe or cylindrical shell by UG-28(c) and compare it with the design external pressure.',
  authority: AUTHORITY,
  applicability: APPLICABILITY,
  inputs: INPUTS,
  outputs: OUTPUTS,
  calculate,
});

export function createPipeExternalPressureEngineeringCalculationDefinition() {
  return PIPE_EXTERNAL_PRESSURE_ENGINEERING_CALCULATION_DEFINITION;
}
