import { NOZZLE_LOAD_BASES } from '../equipment/nema-sm23.js';
import { createNozzleLoadDefinition } from './equipment-nozzle-loads.js';

export const EQUIP_NEMA_SM23_ENGINEERING_CALCULATION_ID = 'EQUIP.NEMA_SM23.LOAD_CHECK';

const NOZZLE_PLACEHOLDER = JSON.stringify([
  { id: 'Exhaust', nominalSizeIn: 24, positionMm: [0, 0, 0], forceN: [1949, 4337, -5038], momentNm: [-13315, -15188, 920] },
  { id: 'Inlet', nominalSizeIn: 20, positionMm: [-500, 0, -650], forceN: [14480, -12169, -6954], momentNm: [-8256, 6271, -8114] },
], null, 2);

const CONFIG = Object.freeze({
  id: EQUIP_NEMA_SM23_ENGINEERING_CALCULATION_ID,
  basisId: 'NEMA_SM23_USC',
  basis: NOZZLE_LOAD_BASES.NEMA_SM23_USC,
  name: 'NEMA SM 23 Steam Turbine Nozzle Load Check',
  shortName: 'NEMA SM 23',
  methodRevision: 'nema-sm23-benchmark-v1',
  purpose: 'Check piping loads on steam-turbine nozzles against NEMA SM 23 individual and combined limits.',
  description: 'NEMA SM 23 nozzle load check for steam turbines: each nozzle (8.4.6.1) and all nozzles combined at the resolution point (8.4.6.2, resultant and components).',
  limitations: [
    'Benchmark-only: reproduces the "4.1 NEMA SM23" workbook (Rev B); the NEMA SM 23 text itself is not in the controlled package, so this is not Code or design authority.',
    'Positions are measured from the resolution point (usually the exhaust nozzle face centre) in the piping model axes.',
    'Loads are the piping loads on the nozzles in the piping model axes; they are rotated to NEMA axes (x along shaft, y vertical, z across shaft) from the chosen centerline.',
    'Allowable increase factor is entered by the user; NEMA SM 23 itself uses 1.0.',
    'Manufacturer-specific limits, if lower, govern and are not checked here.',
  ],
  nozzlesLabel: 'Nozzles (NPS in inches, position in mm from resolution point, forces in N, moments in N·m, model axes)',
  nozzlesHelp: 'One entry per connected nozzle: id, nominalSizeIn, positionMm [x, y, z], forceN [Fx, Fy, Fz], momentNm [Mx, My, Mz].',
  placeholder: NOZZLE_PLACEHOLDER,
  factorKey: 'allowableIncreaseFactor',
  factorLabel: 'Allowable increase factor',
  factorHelp: 'NEMA SM 23 limits use 1.0. Enter a higher value only if your project or the turbine maker allows it (the sample workbook used 21.5).',
  individualLabel: '3F + M ≤ 500·De',
  combinedLabel: '2Fc + Mc ≤ 250·Dc',
  diameterUnit: 'in',
  dcOutputKey: 'combinedEquivalentDiameterIn',
  checkPrefix: 'NEMA_SM23',
  checkBasis: 'NEMA_SM23_WORKBOOK_REV_B',
  reasons: ['NEMA_SM23_WORKBOOK_REV_B_REPRODUCED', 'PRIMARY_STANDARD_TEXT_NOT_IN_CONTROLLED_PACKAGE', 'NOT_DESIGN_AUTHORITY'],
});

export function createEquipNemaSm23EngineeringCalculationDefinition() {
  return createNozzleLoadDefinition(CONFIG);
}

export const EQUIP_NEMA_SM23_ENGINEERING_CALCULATION_DEFINITION = createNozzleLoadDefinition(CONFIG);
