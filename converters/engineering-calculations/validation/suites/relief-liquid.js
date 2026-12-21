// Validation suite: liquid relief valve reaction force (RELIEF.LIQUID.REACTION_FORCE).
// Cases come from the liquid relief workbook fixture (two workbooks) plus a closed-form hand case.

const out = (key) => (result) => result.outputs[key];
const kgPerHour = (result) => result.outputs.actualMassFlowRate * 3600;

function ithacaCase(item) {
  const e = item.expected;
  return {
    id: item.id, label: 'ITHACA Liquid Relief sheet (RV-346)', basis: 'WORKBOOK', source: 'ithaca', note: item.note,
    request: { inputs: item.inputs, inputUnits: item.inputUnits },
    checks: [
      { label: 'Actual mass flow', unit: 'kg/h', expected: e.actualMassFlowRate_kg_h, actual: kgPerHour, tolerance: 1e-12 },
      { label: 'Steady reaction R', unit: 'N', expected: e.steadyForce_N, actual: out('steadyForce'), tolerance: 3e-5, note: 'Sheet constant 8.05 vs exact 8.0498 (0.002 %).' },
      { label: 'Steady vertical Rv', unit: 'N', expected: e.steadyVerticalForce_N, actual: out('steadyVerticalForce'), tolerance: 2e-4, note: 'Sheet uses 0.707 for cos 45° (0.015 %).' },
      { label: 'Dynamic horizontal Rh', unit: 'N', expected: e.dynamicHorizontalForce_N, actual: out('dynamicHorizontalForce'), tolerance: 2e-4 },
    ],
  };
}

function revACase(item) {
  const e = item.expected;
  return {
    id: item.id, label: 'Relief Valve Reaction Force, Liquid Flow Rev A', basis: 'WORKBOOK', source: 'liquid-rev-a', note: item.note,
    request: { inputs: item.inputs, inputUnits: item.inputUnits },
    checks: [
      { label: 'Actual mass flow', unit: 'kg/h', expected: e.actualMassFlowRate_kg_h, actual: kgPerHour, tolerance: 1e-12 },
      { label: 'Dynamic reaction R', unit: 'N', expected: e.dynamicForce_N, actual: out('dynamicForce'), tolerance: 1e-5, note: 'Sheet constant 8.0498.' },
      { label: 'Dynamic horizontal Rh', unit: 'N', expected: e.dynamicHorizontalForce_N, actual: out('dynamicHorizontalForce'), tolerance: 1e-5 },
      { label: 'Dynamic vertical Rv', unit: 'N', expected: e.dynamicVerticalForce_N, actual: out('dynamicVerticalForce'), tolerance: 1e-5 },
    ],
  };
}

function handCase() {
  // Water at 10 bar drop: v = √(2e6 / 1000) = 44.72 m/s; 5 kg/s.
  const v = Math.sqrt(2e6 / 1000);
  return {
    id: 'LIQUID_HAND_BERNOULLI', label: 'Hand case: Bernoulli velocity, R = ṁ v', basis: 'HAND', source: 'hand-closed-form',
    request: {
      inputs: {
        requiredMassFlowRate: 5, requiredOrificeArea: 1e-4, selectedOrificeArea: 1e-4,
        inletPressure: 11e5, dischargePressure: 1e5, density: 1000, dynamicLoadFactor: 1.5, componentAngle: 90,
      },
    },
    checks: [
      { label: 'Discharge velocity √(2Δp/ρ)', unit: 'm/s', expected: v, actual: out('dischargeVelocity'), tolerance: 1e-12 },
      { label: 'Steady force ṁ v', unit: 'N', expected: 5 * v, actual: out('steadyForce'), tolerance: 1e-12 },
      { label: 'Dynamic vertical 1.5 ṁ v (90°)', unit: 'N', expected: 1.5 * 5 * v, actual: out('dynamicVerticalForce'), tolerance: 1e-12 },
    ],
  };
}

const BUILDERS = Object.freeze({ ITHACA_04_RV_346: ithacaCase, LIQUID_FLOW_REV_A: revACase });

export const RELIEF_LIQUID_VALIDATION_SUITE = Object.freeze({
  calculationId: 'RELIEF.LIQUID.REACTION_FORCE',
  title: 'Liquid relief reaction force',
  summary: 'Momentum reaction from the Bernoulli jet velocity with selected-orifice flow, dynamic load factor and angle split, compared with two liquid relief workbooks.',
  fixtures: Object.freeze({ workbook: 'liquid-relief-reaction-workbook-cases.json' }),
  sources: Object.freeze([
    { id: 'ithaca', label: 'ITHACA - Liquid Relief.xls, sheet Liquid relief', detail: 'CRF-4-1, Stress tool box/Liquid Relief. RV-346, 20 barg set, 45° outlet.' },
    { id: 'liquid-rev-a', label: 'Relief Valve Reaction Force Liquid Flow Calculation Rev A.xls', detail: 'CRF-4-1, Enhanced stress report/extended calc, sheet RVALVE.' },
    { id: 'hand-closed-form', label: 'Closed-form hand case', detail: 'Water, 10 bar drop, 5 kg/s.' },
  ]),
  scope: Object.freeze({
    covered: ['Selected-orifice mass flow', 'Steady and dynamic reaction', 'Horizontal / vertical split by outlet angle'],
    outOfScope: ['API 520 has no liquid reaction formula; the method is momentum-based (see the calc basis)', 'Flashing or two-phase discharge', 'Discharge at or above inlet pressure (refused)'],
  }),
  toleranceNote: 'Flow and hand case: 1e-12. Sheet-rounded constants: up to 0.02 % as noted on each row.',
  buildCases: (fixtures) => [
    ...fixtures.workbook.cases.filter((item) => BUILDERS[item.id]).map((item) => BUILDERS[item.id](item)),
    handCase(),
  ],
});
