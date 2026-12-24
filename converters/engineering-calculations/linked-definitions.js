// Catalogue entries for calculations that run in another of the owner's apps.
// 3D_Converters registers no kernel for them; the console shows where to run them.
import {
  ENGINEERING_CALCULATION_CONTRACT_VERSION,
  createEngineeringCalculationError,
} from './contracts.js';
import { composeEngineeringQualification } from './qualification.js';

const AA_REPO = 'https://github.com/reallakshman19/Advanced_Analysis/blob/7bbf0f5caa2fe34c1cbfc4866dd89f838bc7fe61';

// R10.4 (ADV/FEA-15): one Appendix 2 engine, kept in Advanced_Analysis. Its record
// (docs/validation/flange-appendix2) passes 9 of 9 published cases there.
const LINKED = Object.freeze([
  ['FLANGE.APPENDIX2.DESIGN', 'FLANGE', 'Flange Design (ASME VIII-1 Appendix 2)', Object.freeze({
    name: 'Advanced_Analysis flange page',
    url: 'https://reallakshman19.github.io/Advanced_Analysis/flange.html',
    route: 'Appendix 2 hand calculation and bolted joint FEA',
    sourceUrl: `${AA_REPO}/docs/validation/flange-appendix2/index.md`,
  })],
]);

function externalOnlyResult(id, external) {
  return {
    ok: false,
    errors: [createEngineeringCalculationError(
      'ENGINEERING_METHOD_BLOCKED',
      `${id} is not calculated in 3D_Converters. Use ${external.name}.`,
      { externalCalculator: external.url },
    )],
    qualification: composeEngineeringQualification({
      method: 'BLOCKED',
      data: 'DRAFT',
      designAuthority: false,
      reasons: ['CALCULATED_IN_EXTERNAL_APP'],
    }),
  };
}

export function createLinkedEngineeringCalculationDefinition([id, family, name, external]) {
  const where = `Calculate it in the ${external.name} (${external.route}).`;
  return {
    contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
    id,
    family,
    name,
    shortName: name,
    methodRevision: 'external-link',
    purpose: `${name}: catalogue link only. ${where}`,
    authority: { calculationState: 'BLOCKED', qualificationState: 'BLOCKED', codeCompliance: false },
    applicability: {
      description: `Not calculated in 3D_Converters. ${where}`,
      limitations: ['No numerical engineering kernel is registered here.', `Method and validation: ${external.sourceUrl}`],
    },
    inputs: [],
    outputs: [],
    ui: {
      visible: true,
      executionModes: [],
      minimumQualificationToShow: 'IMPLEMENTED',
      blockedReason: `Not calculated in 3D_Converters. ${where}`,
      externalCalculator: external,
    },
    calculate() {
      return externalOnlyResult(id, external);
    },
  };
}

export const LINKED_ENGINEERING_CALCULATION_DEFINITIONS = Object.freeze(
  LINKED.map(createLinkedEngineeringCalculationDefinition),
);
