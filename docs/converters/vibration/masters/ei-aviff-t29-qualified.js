import { deepFreezeVibrationMaster } from './canonical.js';
import { buildVibrationMasterRegistry } from './registry.js';

export const EI_AVIFF_T29_QUALIFIED_MASTER_ID = 'EI_AVIFF.T2.9.VALVE_RECOVERY_FACTORS.QUALIFIED';

export const EI_AVIFF_T29_QUALIFIED_SOURCE = Object.freeze({
  repository: 'reallaksh19/Common',
  commit: 'fb549185b9b27edc2379734240320a85c5bef9f6',
  path: 'EI - AVIFF Guidelines 2nd Edition.pdf',
  gitBlobSha1: '9d3eccc56429411e17c07a579bdebbd13cb0bdc5',
  sizeBytes: 10348594,
});

export const EI_T29_VALVE_RECOVERY_FACTORS = Object.freeze({
  BALL: 0.6,
  BUTTERFLY: 0.62,
  GLOBE: 0.9,
  GATE: 0.6,
});

const CANONICAL_VALVE_NAMES = Object.freeze({
  BALL: 'Ball',
  BUTTERFLY: 'Butterfly',
  GLOBE: 'Globe',
  GATE: 'Gate',
});

export function listT29ValveTypes() {
  return Object.values(CANONICAL_VALVE_NAMES);
}

export function resolveT29ValveRecoveryFactor(valveType) {
  const key = String(valveType ?? '').trim().toUpperCase();
  if (!key || !Object.hasOwn(EI_T29_VALVE_RECOVERY_FACTORS, key)) {
    return Object.freeze({
      ok: false,
      code: 'T29_UNKNOWN_VALVE_TYPE',
      message: `Valve type "${valveType || ''}" has no EI AVIFF T2.9.2 FL entry; supply explicit Ball, Butterfly, Globe, Gate, or projectFL.`,
    });
  }
  return Object.freeze({
    ok: true,
    valveType: CANONICAL_VALVE_NAMES[key],
    fl: EI_T29_VALVE_RECOVERY_FACTORS[key],
    source: 'EI_AVIFF_2E_T2_9_2_PAGE_69',
  });
}

const QUALIFIED_T29_MASTER = deepFreezeVibrationMaster({
  schema: 'VibrationMaster.v1',
  masterId: EI_AVIFF_T29_QUALIFIED_MASTER_ID,
  methodId: 'VIB.CAVITATION.FLASHING',
  edition: 'EI AVIFF 2nd Edition (2008)',
  revision: 'COMMON-FB549185-QUALIFIED',
  authorityClass: 'EI_METHOD_MASTER',
  publicationState: 'ACTIVE',
  source: {
    ...EI_AVIFF_T29_QUALIFIED_SOURCE,
    locator: { sourceType: 'TABLE', identifier: 'Table T2.9.2 / Flowchart T2-9', section: 'T2.9.2', printedPage: 69, pdfPage: 77 },
  },
  dataSchema: 'T29ValveRecoveryFactors.v1',
  applicability: { scope: 'MAINLINE_VALVES_AND_RESTRICTIONS', flowchart: 'Flowchart T2-9' },
  data: {
    valveRecoveryFactors: [
      { valveType: 'Ball', fl: 0.6 },
      { valveType: 'Butterfly', fl: 0.62 },
      { valveType: 'Globe', fl: 0.9 },
      { valveType: 'Gate', fl: 0.6 },
    ],
    flowchartOutcomes: { NO_CAVITATION_OR_FLASHING: 0.0, CAVITATION: 0.7, FLASHING: 1.0 },
  },
});

export async function buildEiAviffT29QualifiedRegistry() {
  return buildVibrationMasterRegistry([QUALIFIED_T29_MASTER]);
}
