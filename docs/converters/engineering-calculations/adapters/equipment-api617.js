import { NOZZLE_LOAD_BASES } from '../equipment/nema-sm23.js';
import { createNozzleLoadDefinition } from './equipment-nozzle-loads.js';

export const EQUIP_API617_ENGINEERING_CALCULATION_ID = 'EQUIP.API617.LOAD_CHECK';

const NOZZLE_PLACEHOLDER = JSON.stringify([
  { id: 'Suction', nominalDiameterMm: 200, positionMm: [0, 0, 0], forceN: [216, -7293, -2491], momentNm: [-404, -6841, -3676] },
  { id: 'Discharge', nominalDiameterMm: 150, positionMm: [-433, 0, 284], forceN: [3460, -6734, -95], momentNm: [-488, 11224, 920] },
], null, 2);

const CONFIG = Object.freeze({
  id: EQUIP_API617_ENGINEERING_CALCULATION_ID,
  basisId: 'API617_SI',
  basis: NOZZLE_LOAD_BASES.API617_SI,
  name: 'API 617 Compressor Nozzle Load Check (Annex E, SI)',
  shortName: 'API 617',
  methodRevision: 'api617-annex-e-si-benchmark-v1',
  purpose: 'Check piping loads on centrifugal-compressor nozzles against the API 617 limits (1.85 × NEMA SM 23, SI form).',
  description: 'API 617 nozzle load check in SI: each nozzle FR + 1.09·MR ≤ 54.1·De, and all nozzles combined at the resolution point Fc + 1.64·Mc ≤ 40.4·Dc with component limits 16.1 / 40.5 / 32.4 Dc (forces) and 24.6 / 12.3 / 12.3 Dc (moments); De and Dc in mm.',
  limitations: [
    'Benchmark-only: constants as used in the API-617 Result Check MASTER workbook and checked against 1.85 × NEMA SM 23 converted to SI; the API 617 text itself is not in the controlled package, so this is not Code or design authority.',
    'Nozzle size is the nominal diameter in mm (DN, e.g. 200 for 8 in); De = DN up to 200 mm, otherwise (400 + DN)/3; Dc above 230 mm becomes (460 + Dc)/3.',
    'Positions are measured from the resolution point (usually the largest nozzle) in the piping model axes, and loads are rotated to API/NEMA axes (x shaft, y vertical, z across) from the chosen centerline.',
    'The allowable multiplier applies on top of the API 617 limits; enter 1.0 for API 617 as written.',
    'Manufacturer-specific limits, if lower, govern and are not checked here.',
  ],
  nozzlesLabel: 'Nozzles (DN in mm, position in mm from resolution point, forces in N, moments in N·m, model axes)',
  nozzlesHelp: 'One entry per connected nozzle: id, nominalDiameterMm, positionMm [x, y, z], forceN [Fx, Fy, Fz], momentNm [Mx, My, Mz].',
  placeholder: NOZZLE_PLACEHOLDER,
  factorKey: 'allowableMultiplier',
  factorLabel: 'Allowable multiplier on API 617 limits',
  factorHelp: 'API 617 as written: 1.0 (its limits already include 1.85 × NEMA). Enter more only if the compressor maker allows it (the sample workbooks used 3.24).',
  individualLabel: 'FR + 1.09·MR ≤ 54.1·De',
  combinedLabel: 'Fc + 1.64·Mc ≤ 40.4·Dc',
  diameterUnit: 'mm',
  dcOutputKey: 'combinedEquivalentDiameterMm',
  checkPrefix: 'API617',
  checkBasis: 'API617_RESULT_CHECK_MASTER_WORKBOOK',
  reasons: ['API617_WORKBOOKS_REPRODUCED', 'PRIMARY_STANDARD_TEXT_NOT_IN_CONTROLLED_PACKAGE', 'NOT_DESIGN_AUTHORITY'],
});

export function createEquipApi617EngineeringCalculationDefinition() {
  return createNozzleLoadDefinition(CONFIG);
}

export const EQUIP_API617_ENGINEERING_CALCULATION_DEFINITION = createNozzleLoadDefinition(CONFIG);
