// Benchmark families for the EI T2 mechanisms added by roadmap R6 (coverage gaps). benchmark-registry.js spreads
// these entries into its own map and validates them with the rest; they sit here because that file is at its size
// limit. Expected values live in the fixtures, never here.

const ref = (path, role) => ({ path, role });

// Mechanical excitation (EI T2.3, roadmap R6.2): B1 is the printed EI D.2.4 example, B2 the Veridian .eit results
// and the hand readings of the other rows of Table T2-3.
const T23_CUSTODY = ref('tests/fixtures/mechanical-t23-benchmark-cases.json', 'CURRENT_MECHANISM_BENCHMARK_CUSTODY');
const T23_TEST = 'tests/vibration-mechanical-t23-calc.test.mjs';
const T23_FAMILIES = [
  {
    familyId: 'T23-EI-D24', evidenceClass: 'B1', countsTowardMinimum: true,
    engineeringExampleId: 'EI-AVIFF-D2.4-MECHANICAL', independenceBasis: 'CONTROLLED_PUBLISHED_EXAMPLE',
    artifactRefs: [ref('converters/engineering-calculations/validation/suites/vibration-mechanical.js', 'CONTROLLED_BENCHMARK_SET'), T23_CUSTODY],
    caseIds: ['EI_D24_COMPRESSOR_LINES'], oracleCustody: 'CONTROLLED_PUBLISHED_ORACLE',
  },
  {
    familyId: 'T23-VERIDIAN-AND-HAND-V1', evidenceClass: 'B2', countsTowardMinimum: true,
    engineeringExampleId: 'T23-VERIDIAN-EIT-AND-HAND-V1', independenceBasis: 'INDEPENDENT_ANALYTICAL_DERIVATION',
    artifactRefs: [ref(T23_TEST, 'INDEPENDENT_VERIFICATION_SUITE'), T23_CUSTODY],
    caseIds: [
      'VERIDIAN_LINES_3_4_5_7', 'HAND_RECIP_PD', 'HAND_RECIP_REDUCED', 'HAND_DIESEL_COINCIDENCE',
      'HAND_DIESEL_SCREW_REDUCED', 'HAND_GAS_ENGINE_FAN', 'HAND_PUMP_AT_SKID_LENGTH',
      'HAND_GAS_TURBINE_COMPRESSOR', 'HAND_SHARED_SUPPORTS', 'HAND_SHARED_SUPPORTS_AT_LIMIT',
    ],
    oracleCustody: 'INDEPENDENT_ANALYTICAL_ORACLE',
  },
];

// Deadleg pulsation (EI T2.6, roadmap R6.3): B1 is the printed EI D.2.2 example, B2 the Veridian .eit results for
// lines 4 and 8 and the hand cases. Veridian line 7 disagrees with EI and is not used (see the fixture).
const T26_CUSTODY = ref('tests/fixtures/deadleg-t26-benchmark-cases.json', 'CURRENT_MECHANISM_BENCHMARK_CUSTODY');
const T26_TEST = 'tests/vibration-deadleg-t26-calc.test.mjs';
const T26_FAMILIES = [
  {
    familyId: 'T26-EI-D22', evidenceClass: 'B1', countsTowardMinimum: true,
    engineeringExampleId: 'EI-AVIFF-D2.2-DEADLEG', independenceBasis: 'CONTROLLED_PUBLISHED_EXAMPLE',
    artifactRefs: [ref('converters/engineering-calculations/validation/suites/vibration-deadleg.js', 'CONTROLLED_BENCHMARK_SET'), T26_CUSTODY],
    caseIds: ['EI_D22_RECYCLE_LINE', 'EI_D22_PSV_BYPASS_UPSTREAM', 'EI_D22_PSV_BYPASS_DOWNSTREAM', 'EI_D22_COOLER_SUPPLY_DCRIT'],
    oracleCustody: 'CONTROLLED_PUBLISHED_ORACLE',
  },
  {
    familyId: 'T26-VERIDIAN-AND-HAND-V1', evidenceClass: 'B2', countsTowardMinimum: true,
    engineeringExampleId: 'T26-VERIDIAN-EIT-AND-HAND-V1', independenceBasis: 'INDEPENDENT_ANALYTICAL_DERIVATION',
    artifactRefs: [ref(T26_TEST, 'INDEPENDENT_VERIFICATION_SUITE'), T26_CUSTODY],
    caseIds: [
      'VERIDIAN_LINE_4', 'VERIDIAN_LINE_8', 'HAND_HIGH_REYNOLDS', 'HAND_HIGH_RE_EQUAL_BORES', 'HAND_REYNOLDS_AT_SWITCH',
      'HAND_EQUAL_BORES', 'HAND_BORES_NEARLY_EQUAL', 'HAND_STEAM_GAS_DATA', 'HAND_MASS_FLOW', 'HAND_BELOW_CRITICAL_DIAMETER',
    ],
    oracleCustody: 'INDEPENDENT_ANALYTICAL_ORACLE',
  },
];

const executable = (capabilityId, families, custody, coverageTest) => ({
  capabilityId, families,
  branchCoverage: { state: 'FROZEN_WITHIN_QUALIFIED_SCOPE', evidenceRefs: [custody, ref(coverageTest, 'MATERIAL_BRANCH_COVERAGE')] },
});

export const EI_T2_COVERAGE_BENCHMARKS = Object.freeze([
  Object.freeze(['mechanicalExcitation', executable('VIB.MECHANICAL.EXCITATION', T23_FAMILIES, T23_CUSTODY, T23_TEST)]),
  Object.freeze(['deadlegPulsation', executable('VIB.DEADLEG.PULSATION', T26_FAMILIES, T26_CUSTODY, T26_TEST)]),
]);
