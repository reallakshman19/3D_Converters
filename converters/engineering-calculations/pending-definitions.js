import {
  ENGINEERING_CALCULATION_CONTRACT_VERSION,
  createEngineeringCalculationError,
} from './contracts.js';
import { composeEngineeringQualification } from './qualification.js';

// R5.4 (owner, 22 Dec: link out): these calculations are built and validated in
// LAFEA-Empirical-WRC, so 3D_Converters keeps no kernel and links to that app instead.
const LAFEA_APP_URL = 'https://reallakshman19.github.io/LAFEA-Empirical-WRC/#EMPIRICAL';
const LAFEA_README = 'https://github.com/reallakshman19/LAFEA-Empirical-WRC/blob/1f5da0e90ddb5d52999b0b50f2c155df40063d6f/README.md';
const lafea = (subview, anchor) => Object.freeze({
  name: 'LAFEA-Empirical-WRC',
  url: LAFEA_APP_URL,
  route: `Empirical tab, then ${subview}`,
  sourceUrl: `${LAFEA_README}#${anchor}`,
});

const PENDING = Object.freeze([
  ['PIPE.SHELL_INDENTATION', 'PIPE', 'Pipe Shell / Local Loading Assessment', 428, lafea('Bare pipe on a bearing', 'bare-pipe-on-a-bearing')],
  ['SUPPORT.TRUNNION.LOCAL_STRESS', 'SUPPORT', 'Trunnion Local Stress Assessment', 431, lafea('Pipe trunnion', 'pipe-trunnion-calculator')],
  ['SUPPORT.WELDED_SHOE.CHECK', 'SUPPORT', 'Welded Shoe Assessment', 431, lafea('Pipe shoe', 'pipe-shoe-calculator')],
]);

function blockedCalculation(id, issueNumber) {
  return {
    ok: false,
    errors: [createEngineeringCalculationError(
      'ENGINEERING_METHOD_BLOCKED',
      `${id} is blocked pending engineering qualification issue #${issueNumber}.`,
      { qualificationIssue: issueNumber },
    )],
    qualification: composeEngineeringQualification({
      method: 'BLOCKED',
      data: 'DRAFT',
      designAuthority: false,
      reasons: [`QUALIFICATION_ISSUE_${issueNumber}_OPEN`],
    }),
  };
}

export function createPendingEngineeringCalculationDefinition([id, family, name, issueNumber, external]) {
  const linked = external ? ` Calculate it in ${external.name} (${external.route}).` : '';
  return {
    contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
    id,
    family,
    name,
    shortName: name,
    methodRevision: 'pending-qualification',
    purpose: `${name} placeholder for catalogue discovery only; numerical implementation is not authorized until qualification issue #${issueNumber} is answered.`,
    authority: {
      calculationState: 'BLOCKED',
      qualificationState: 'BLOCKED',
      codeCompliance: false,
    },
    applicability: {
      description: `Method boundary and engineering authority are pending issue #${issueNumber}.`,
      limitations: [
        'No numerical engineering kernel is registered.',
        `Qualification gate: GitHub issue #${issueNumber}.`,
        ...(external ? [`Calculated and validated in ${external.name}: ${external.route}.`] : []),
      ],
    },
    inputs: [],
    outputs: [],
    qualificationIssue: issueNumber,
    ui: {
      visible: true,
      executionModes: [],
      minimumQualificationToShow: 'IMPLEMENTED',
      blockedReason: `Pending qualification issue #${issueNumber}.${linked}`,
      ...(external ? { externalCalculator: external } : {}),
    },
    calculate() {
      return blockedCalculation(id, issueNumber);
    },
  };
}

export const PENDING_ENGINEERING_CALCULATION_DEFINITIONS = Object.freeze(
  PENDING.map(createPendingEngineeringCalculationDefinition),
);
