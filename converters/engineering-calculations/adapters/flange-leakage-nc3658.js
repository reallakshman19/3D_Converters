// Registry adapter for the ASME III NC-3658.3 flanged-joint moment check (FLANGE.LEAKAGE.CHECK).
// Kernel: flange/nc3658-3.js. Basis: flange/NC3658_3_BASIS.md.
import { ENGINEERING_CALCULATION_CONTRACT_VERSION, createEngineeringCalculationError } from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import {
  NC3658_CONSTANTS_BASES,
  NC3658_FLANGE_AXIS_VALUES,
  NC3658_MIN_BOLTING_ALLOWABLE_MPA,
  NC3658_MOMENT_CATEGORIES,
  calculateNc3658FlangeMoment,
  resolveNc3658Moments,
} from '../flange/nc3658-3.js';

export const FLANGE_LEAKAGE_NC3658_ENGINEERING_CALCULATION_ID = 'FLANGE.LEAKAGE.CHECK';

const AUTHORITY = Object.freeze({ calculationState: 'BENCHMARK_ONLY', qualificationState: 'BENCHMARK_ONLY', codeCompliance: false });

const APPLICABILITY = Object.freeze({
  description: 'Flange leakage screen by ASME III Div 1 NC-3658.3: the bending or torsional moment at a B16.5 flanged joint with high-strength bolting against 3125 (Sy/36,000) C Ab (or its SI form 21.7 (Sy/250) C Ab), doubled for moments that include dynamic loads, plus the pressure against the flange rating.',
  limitations: Object.freeze([
    'Benchmark-only: reproduces the Ithaca NC-3658.3 Flange Allowables workbook, the owner\'s TRN-001 NC-3658.3 sheet and public worked examples. The ASME code text is not on file, so this is not Code or design authority.',
    'NC-3658.3 method only. Blick / low-stress-gasket (FPF1-HC-008), Kellogg equivalent pressure, UG-44(b) (separate calc), EN 1591 and Div 2 Part 4.16 are not done here.',
    'B16.5 flanges, bolting and gaskets only. Bolting must have an allowable stress at 38 °C (100 °F) of at least 138 MPa (20,000 psi); lower values are refused. The check uses 138 MPa, so 20,000 psi converted exactly (137.895 MPa) is refused too.',
    'Design and Service Levels A and B: moment check (eq. 12 sustained, eq. 13 including dynamic loads) and pressure not above the rated pressure (Level A). For Level B the pressure is held to the full rating, without the higher Level B allowance. The Level C / D equation is not done.',
    'Bending and torsion are checked separately and the larger governs, as NC-3658.3 defines Mfs and Mfd. Axial force and shear are not part of NC-3658.3 and are not checked.',
    'Bolt circle, bolt root area, flange yield strength, bolting allowable and rated pressure are entered by the user; none are defaulted and no ASME table is stored. Workbook values are shown as hints only.',
  ]),
});

const HELP = Object.freeze({
  constantsBasis: 'US_CUSTOMARY: 3125 (Sy/36,000) C Ab with psi converted exactly. SI_EDITION: 21.7 (Sy/250) C Ab, as in the Ithaca NC-3658.3 workbook and the CAESAR II SI form. The two differ by up to 0.7 % (only where Sy is above 248 MPa).',
  momentCategory: 'SUSTAINED_MFS: weight, thermal expansion, sustained anchor movement, relief valve steady thrust and other sustained loads (eq. 12). INCLUDING_DYNAMIC_MFD: the same plus dynamic loads (eq. 13, twice the eq. 12 limit; CAESAR II uses it for occasional cases).',
  boltCircleDiameter: 'C, from the flange standard. Workbook hints: NPS 3 Class 1500 203.2 mm; NPS 12 Class 2500 619.1 mm; NPS 4 Class 300 200 mm; NPS 6 Class 300 10.62 in.',
  totalBoltRootArea: 'Ab for all bolts at the thread root (least section under stress), not the tensile stress area. Enter this, or the bolt count and root area per bolt, not both.',
  boltCount: 'Number of bolts. Use with the root area per bolt.',
  boltRootArea: 'Root area of one bolt. Workbook hints (UNC minor diameter): 3/4 in 0.302 in², 1 in 0.551 in², 1-1/8 in 0.693 in², 2-3/4 in 4.62 in².',
  flangeYieldStrength: 'Sy of the flange material at design temperature (Section II Part D Table Y-1). Workbook hints: A350 LF2 / A105N 248 MPa at 40 °C and 233 MPa at 65 °C; A182 F53 420 MPa at 200 °C.',
  boltingAllowableAt38C: `Allowable stress S of the bolting material at 38 °C (100 °F). NC-3658.3 needs ${NC3658_MIN_BOLTING_ALLOWABLE_MPA} MPa (20,000 psi) or more; public sources give 25,000 psi for SA-193 B7.`,
  ratedPressure: 'Flange pressure-temperature rating at design temperature (B16.5, your material group and edition).',
  designPressure: 'Pressure at the flange concurrent with the moments. Gauge.',
  resolved: 'Enter both resolved moments, or leave both blank and enter the flange axis and the three moment components.',
  flangeAxis: 'Model axis along the pipe at the flange. Needed only when moments are entered as components.',
  moment: 'Moment at the flange from the piping analysis, model axes. The sign does not matter.',
});

const RESOLVED_KEYS = Object.freeze(['bendingMoment', 'torsionalMoment']);
const COMPONENT_KEYS = Object.freeze(['momentX', 'momentY', 'momentZ']);

const num = (key, label, quantity, canonicalUnit, extra = {}) => ({ key, label, type: 'number', required: true, quantity, canonicalUnit, ...extra });
const opt = (key, label, quantity, canonicalUnit, extra = {}) => num(key, label, quantity, canonicalUnit, { required: false, ...extra });

const INPUTS = Object.freeze([
  { key: 'constantsBasis', label: 'Equation form', type: 'enum', required: true, values: [...NC3658_CONSTANTS_BASES], help: HELP.constantsBasis },
  { key: 'momentCategory', label: 'Moment category', type: 'enum', required: true, values: [...NC3658_MOMENT_CATEGORIES], help: HELP.momentCategory },
  num('boltCircleDiameter', 'Bolt circle diameter (C)', 'length', 'mm', { minExclusive: 0, help: HELP.boltCircleDiameter }),
  opt('totalBoltRootArea', 'Total bolt root area (Ab)', 'area', 'mm2', { minExclusive: 0, help: HELP.totalBoltRootArea }),
  { key: 'boltCount', label: 'Number of bolts', type: 'integer', required: false, min: 1, help: HELP.boltCount },
  opt('boltRootArea', 'Root area per bolt', 'area', 'mm2', { minExclusive: 0, help: HELP.boltRootArea }),
  num('flangeYieldStrength', 'Flange yield strength at design temperature (Sy)', 'stress', 'MPa', { minExclusive: 0, help: HELP.flangeYieldStrength }),
  num('boltingAllowableAt38C', 'Bolting allowable stress at 38 °C (S)', 'stress', 'MPa', { minExclusive: 0, help: HELP.boltingAllowableAt38C }),
  num('ratedPressure', 'Flange rated pressure at design temperature', 'pressure', 'MPa', { pressureReference: 'gauge', minExclusive: 0, help: HELP.ratedPressure }),
  num('designPressure', 'Design pressure at the flange', 'pressure', 'MPa', { pressureReference: 'gauge', min: 0, help: HELP.designPressure }),
  opt('bendingMoment', 'Bending moment (resolved)', 'moment', 'N*m', { min: 0, help: HELP.resolved }),
  opt('torsionalMoment', 'Torsional moment (resolved)', 'moment', 'N*m', { min: 0, help: HELP.resolved }),
  { key: 'flangeAxis', label: 'Flange axis', type: 'enum', values: [...NC3658_FLANGE_AXIS_VALUES], required: false, help: HELP.flangeAxis },
  opt('momentX', 'Moment X at flange', 'moment', 'N*m', { help: HELP.moment }),
  opt('momentY', 'Moment Y at flange', 'moment', 'N*m', { help: HELP.moment }),
  opt('momentZ', 'Moment Z at flange', 'moment', 'N*m', { help: HELP.moment }),
]);

const out = (key, label, quantity = 'dimensionless', canonicalUnit = null) => ({ key, label, type: 'number', quantity, canonicalUnit });

const OUTPUTS = Object.freeze([
  { key: 'pass', label: 'Moment and pressure within NC-3658.3 limits', type: 'boolean' },
  out('allowableMoment', 'Allowable moment (Mfs or Mfd limit)', 'moment', 'N*m'),
  out('governingMoment', 'Governing moment (larger of bending and torsion)', 'moment', 'N*m'),
  { key: 'governingComponent', label: 'Governing component', type: 'string' },
  out('momentUtilization', 'Moment / allowable moment'),
  out('pressureUtilization', 'Design pressure / rated pressure'),
  out('utilization', 'Governing utilization'),
  out('bendingMoment', 'Bending moment used', 'moment', 'N*m'),
  out('torsionalMoment', 'Torsional moment used', 'moment', 'N*m'),
  out('totalBoltRootArea', 'Total bolt root area used (Ab)', 'area', 'mm2'),
  out('yieldRatio', 'Sy / reference used (not above 1)'),
  out('equivalentStress', 'Equivalent stress (CAESAR II form)', 'stress', 'MPa'),
  out('allowableEquivalentStress', 'Allowable equivalent stress', 'stress', 'MPa'),
  { key: 'loadEntry', label: 'Moment entry used', type: 'string' },
]);

function present(input, key) {
  return input[key] !== undefined && input[key] !== null && input[key] !== '';
}

const err = (code, message, field) => createEngineeringCalculationError(code, message, {}, field);

function validateInput(input) {
  const errors = [];
  // Bolt area: total, or count and per-bolt area.
  const totalGiven = present(input, 'totalBoltRootArea');
  const countGiven = present(input, 'boltCount');
  const perBoltGiven = present(input, 'boltRootArea');
  if (totalGiven && (countGiven || perBoltGiven)) {
    errors.push(err('INPUT_INVALID', 'Enter the total bolt root area, or the bolt count and root area per bolt, not both.', 'totalBoltRootArea'));
  } else if (!totalGiven) {
    if (!countGiven) errors.push(err('INPUT_REQUIRED', 'Number of bolts is required (or enter the total bolt root area).', 'boltCount'));
    if (!perBoltGiven) errors.push(err('INPUT_REQUIRED', 'Root area per bolt is required (or enter the total bolt root area).', 'boltRootArea'));
  }
  // Moments: resolved pair, or axis and three components.
  const resolvedGiven = RESOLVED_KEYS.filter((key) => present(input, key));
  const componentGiven = COMPONENT_KEYS.filter((key) => present(input, key));
  const axisGiven = present(input, 'flangeAxis');
  if (resolvedGiven.length && (componentGiven.length || axisGiven)) {
    errors.push(err('INPUT_INVALID', 'Enter moments either as resolved bending and torsion or as flange axis plus components, not both.', 'bendingMoment'));
  } else if (resolvedGiven.length) {
    for (const key of RESOLVED_KEYS.filter((item) => !resolvedGiven.includes(item))) {
      errors.push(err('INPUT_REQUIRED', `${key} is required when moments are entered resolved (enter 0 where there is none).`, key));
    }
  } else if (componentGiven.length || axisGiven) {
    if (!axisGiven) errors.push(err('INPUT_REQUIRED', 'Flange axis is required when moments are entered as components.', 'flangeAxis'));
    for (const key of COMPONENT_KEYS.filter((item) => !componentGiven.includes(item))) {
      errors.push(err('INPUT_REQUIRED', `${key} is required when moments are entered as components (enter 0 where there is none; a missing value is not taken as 0).`, key));
    }
  } else {
    errors.push(err('INPUT_REQUIRED', 'Enter moments: resolved bending and torsion, or flange axis plus moment components.', 'bendingMoment'));
  }
  return { ok: errors.length === 0, errors };
}

function moments(input) {
  if (present(input, 'bendingMoment')) {
    return { loadEntry: 'RESOLVED', bendingMomentNm: input.bendingMoment, torsionalMomentNm: input.torsionalMoment };
  }
  const resolved = resolveNc3658Moments({ momentNm: [input.momentX, input.momentY, input.momentZ], flangeAxis: input.flangeAxis });
  return { loadEntry: 'COMPONENTS', bendingMomentNm: resolved.bendingMomentNm, torsionalMomentNm: resolved.torsionalMomentNm };
}

function boltArea(input) {
  return present(input, 'totalBoltRootArea')
    ? { totalMm2: input.totalBoltRootArea, source: 'TOTAL_ENTERED' }
    : { totalMm2: input.boltCount * input.boltRootArea, source: 'COUNT_TIMES_ROOT_AREA' };
}

function warnings(r) {
  const list = [];
  if (r.yieldRatioCapped) {
    list.push({ code: 'YIELD_RATIO_LIMITED', message: `Sy / ${r.yieldReferenceMPa.toFixed(1)} MPa = ${r.yieldRatioRaw.toFixed(3)} taken as 1, as NC-3658.3 requires.` });
  }
  if (r.governingComponent === 'TORSION') {
    list.push({ code: 'TORSION_GOVERNS', message: 'Torsion is larger than bending and governs the moment check.' });
  }
  return list;
}

function calculate(input) {
  const loads = moments(input);
  const area = boltArea(input);
  const r = calculateNc3658FlangeMoment({
    constantsBasis: input.constantsBasis,
    momentCategory: input.momentCategory,
    boltCircleDiameterMm: input.boltCircleDiameter,
    totalBoltRootAreaMm2: area.totalMm2,
    flangeYieldStrengthMPa: input.flangeYieldStrength,
    boltingAllowableAt38CMPa: input.boltingAllowableAt38C,
    ratedPressureMPa: input.ratedPressure,
    designPressureMPa: input.designPressure,
    bendingMomentNm: loads.bendingMomentNm,
    torsionalMomentNm: loads.torsionalMomentNm,
  });
  const momentLabel = r.momentCategory === 'SUSTAINED_MFS' ? 'Mfs (eq. 12)' : 'Mfd (eq. 13)';
  return {
    ok: true,
    outputs: {
      pass: r.pass,
      allowableMoment: r.allowableMomentNm,
      governingMoment: r.governingMomentNm,
      governingComponent: r.governingComponent,
      momentUtilization: r.momentUtilization,
      pressureUtilization: r.pressureUtilization,
      utilization: r.utilization,
      bendingMoment: r.bendingMomentNm,
      torsionalMoment: r.torsionalMomentNm,
      totalBoltRootArea: area.totalMm2,
      yieldRatio: r.yieldRatio,
      equivalentStress: r.equivalentStressMPa,
      allowableEquivalentStress: r.allowableEquivalentStressMPa,
      loadEntry: loads.loadEntry,
    },
    intermediates: {
      constantsLabel: r.constantsLabel,
      coefficient: r.coefficientMPa,
      yieldReference: r.yieldReferenceMPa,
      categoryFactor: r.categoryFactor,
      yieldRatioRaw: r.yieldRatioRaw,
      bendingUtilization: r.bendingUtilization,
      torsionUtilization: r.torsionUtilization,
      boltAreaSource: area.source,
    },
    checks: [
      {
        id: 'FLANGE.LEAKAGE.NC3658_3.MOMENT',
        label: `Bending or torsional moment vs ${momentLabel} limit`,
        actual: r.governingMomentNm,
        allowable: r.allowableMomentNm,
        comparator: '<=',
        utilization: r.momentUtilization,
        status: r.momentPass ? 'PASS' : 'FAIL',
        authority: 'BENCHMARK_ONLY',
        basis: 'ASME III NC-3658.3 as in the Ithaca NC-3658.3 workbook and CAESAR II',
      },
      {
        id: 'FLANGE.LEAKAGE.NC3658_3.PRESSURE',
        label: 'Design pressure vs flange rated pressure (Level A)',
        actual: r.inputs.designPressureMPa,
        allowable: r.inputs.ratedPressureMPa,
        comparator: '<=',
        utilization: r.pressureUtilization,
        status: r.pressurePass ? 'PASS' : 'FAIL',
        authority: 'BENCHMARK_ONLY',
        basis: 'ASME III NC-3658.3(a), Level A',
      },
    ],
    assessment: {
      status: r.pass ? 'PASS' : 'FAIL',
      outcome: r.pass ? 'PASS' : 'FAIL',
      disposition: r.pass ? 'NC3658_3_LIMITS_SATISFIED' : 'NC3658_3_LIMITS_EXCEEDED',
      governingEligible: false,
      designAuthority: false,
      codeCompliance: false,
    },
    warnings: warnings(r),
    qualification: composeEngineeringQualification({
      method: 'BENCHMARK_ONLY',
      data: 'BENCHMARK_ONLY',
      designAuthority: false,
      reasons: ['ITHACA_NC3658_WORKBOOK_REPRODUCED', 'PUBLIC_WORKED_EXAMPLE_REPRODUCED', 'ASME_CODE_TEXT_NOT_ON_FILE', 'USER_ENTERED_DATA', 'NOT_DESIGN_AUTHORITY'],
    }),
    provenance: { domainApi: 'flange/nc3658-3:calculateNc3658FlangeMoment', validationBasis: 'ITHACA_NC3658_WORKBOOK_TRN001_SHEET_AND_PUBLIC_CASES' },
    evidence: { domainResult: r, authorityBoundary: 'BENCHMARK_ONLY_NOT_CODE_OR_DESIGN_AUTHORITY' },
  };
}

export const FLANGE_LEAKAGE_NC3658_ENGINEERING_CALCULATION_DEFINITION = Object.freeze({
  contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
  id: FLANGE_LEAKAGE_NC3658_ENGINEERING_CALCULATION_ID,
  family: 'FLANGE',
  name: 'Flange Leakage Assessment (ASME III NC-3658.3)',
  shortName: 'Flange Leakage NC-3658.3',
  methodRevision: 'asme-iii-nc3658-3-benchmark-v1',
  purpose: 'Check the bending or torsional moment at a B16.5 flanged joint with high-strength bolting against the NC-3658.3 limit, and the pressure against the flange rating.',
  authority: AUTHORITY,
  applicability: APPLICABILITY,
  inputs: INPUTS,
  outputs: OUTPUTS,
  validateInput,
  calculate,
});

export function createFlangeLeakageNc3658EngineeringCalculationDefinition() {
  return FLANGE_LEAKAGE_NC3658_ENGINEERING_CALCULATION_DEFINITION;
}
