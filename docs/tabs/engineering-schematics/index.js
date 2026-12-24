import { renderBranchReinforcementSvg, renderExternalPressureSvg } from './pipe-schematic.js';
import { renderEquipmentNozzleSvg } from './equipment-schematic.js';
import { renderFlangeSvg } from './flange-schematic.js';
import { renderReliefSvg } from './relief-schematic.js';
import { renderFitSvg, renderSurgeSvg } from './vibration-schematic.js';
import { renderSbcSvg } from './sbc-schematic.js';
import { renderSlugSvg } from './slug-schematic.js';
import { renderBlastSvg } from './blast-schematic.js';
import { renderCavitationSvg } from './cavitation-schematic.js';
import { renderMechanicalSvg } from './mechanical-schematic.js';
import { renderDeadlegSvg } from './deadleg-schematic.js';
import { renderThermowellSvg } from './thermowell-schematic.js';

// The stress calc enters the same well as A, B, d and L; draw it with the scope figure (straight when A = B).
const thermowellStressGeometry = (v = {}) => ({ shankType: Number(v.rootDiameterMm) === Number(v.tipDiameterMm) ? 'STRAIGHT' : 'TAPERED', insertionLengthMm: v.unsupportedLengthMm, rootDiameterMm: v.rootDiameterMm, tipDiameterMm: v.tipDiameterMm, boreDiameterMm: v.boreDiameterMm });
import { PIPE_BOLT_WEIGHT_RENDERERS } from './pipe-bolt-weight-renderers.js';
import { CH9_SCHEMATIC_RENDERERS } from './b313-chapter-ix-schematic.js';

const RENDERERS = Object.freeze({
  'PIPE.BRANCH.REINFORCEMENT': (v, u, r) => renderBranchReinforcementSvg(v, u, r),
  'PIPE.EXTERNAL_PRESSURE.CHECK': (v, u, r) => renderExternalPressureSvg(v, u, r),
  'RELIEF.GAS.REACTION_FORCE': (v, u, r) => renderReliefSvg('RELIEF.GAS.REACTION_FORCE', v, u, r),
  'RELIEF.LIQUID.REACTION_FORCE': (v, u, r) => renderReliefSvg('RELIEF.LIQUID.REACTION_FORCE', v, u, r),
  'EQUIP.API610.NOZZLE_LOADS': (v, _u, r) => renderEquipmentNozzleSvg('EQUIP.API610.NOZZLE_LOADS', v, r),
  'EQUIP.API617.LOAD_CHECK': (v, _u, r) => renderEquipmentNozzleSvg('EQUIP.API617.LOAD_CHECK', v, r),
  'EQUIP.NEMA_SM23.LOAD_CHECK': (v, _u, r) => renderEquipmentNozzleSvg('EQUIP.NEMA_SM23.LOAD_CHECK', v, r),
  'FLANGE.GRE.CHECK': (v, u, r) => renderFlangeSvg('FLANGE.GRE.CHECK', v, u, r),
  'FLANGE.LEAKAGE.CHECK': (v, u, r) => renderFlangeSvg('FLANGE.LEAKAGE.CHECK', v, u, r),
  'FLANGE.RATED_LOAD.UG44B': (v, u, r) => renderFlangeSvg('FLANGE.RATED_LOAD.UG44B', v, u, r),
  'VIB.FIV.FLOW_TURBULENCE': (v, u, r) => renderFitSvg(v, u, r),
  'VIB.SURGE.MOMENTUM': (v, u, r) => renderSurgeSvg(v, u, r),
  'VIB.SBC.SMALL_BORE': (v, u, r) => renderSbcSvg(v, u, r),
  'VIB.SLUG.TIME_HISTORY': (v, u, r) => renderSlugSvg(v, u, r),
  'HAZARD.BLAST.SCREENING': (v, u, r) => renderBlastSvg(v, u, r),
  'VIB.CAVITATION.FLASHING': (v, u, r) => renderCavitationSvg(v, u, r),
  'VIB.MECHANICAL.EXCITATION': (v, u, r) => renderMechanicalSvg(v, u, r),
  'VIB.DEADLEG.PULSATION': (v, u, r) => renderDeadlegSvg(v, u, r),
  'PIPE.THERMOWELL.SCOPE': (v, u, r) => renderThermowellSvg(v, u, r),
  'PIPE.THERMOWELL.STRESS': (v, u, r) => renderThermowellSvg(thermowellStressGeometry(v), { insertionLengthMm: u?.unsupportedLengthMm, rootDiameterMm: u?.rootDiameterMm, tipDiameterMm: u?.tipDiameterMm, boreDiameterMm: u?.boreDiameterMm }, r),
  ...PIPE_BOLT_WEIGHT_RENDERERS,
  ...CH9_SCHEMATIC_RENDERERS,
});

export function hasEngineeringSchematic(calculationId) {
  return Object.prototype.hasOwnProperty.call(RENDERERS, calculationId);
}

export function renderEngineeringSchematicPanel(definition, values = {}, units = {}, result = null) {
  const fn = RENDERERS[definition?.id];
  return fn ? fn(values, units, result) : '';
}
