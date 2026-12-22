import { renderB313MaterialDesignSvg, renderB313ThicknessSvg } from './b313-schematic.js';
import { renderBoltDetailedFrictionSvg, renderBoltInstallationStrengthSvg, renderBoltShortFormSvg } from './bolt-schematic.js';
import { renderEmpiricalWeightSvg } from './weight-schematic.js';
import { renderAivScreeningSvg } from './aiv-schematic.js';

// Drawings for the B31.3, bolt, empirical weight and AIV pages; index.js spreads this map into its registry.
export const PIPE_BOLT_WEIGHT_RENDERERS = Object.freeze({
  'PIPE.B313.THICKNESS': (v, u, r) => renderB313ThicknessSvg(v, u, r),
  'PIPE.B313.MATERIAL_DESIGN': (v, u, r) => renderB313MaterialDesignSvg(v, u, r),
  'BOLT.PRELOAD_TORQUE.SHORT_FORM': (v, u, r) => renderBoltShortFormSvg(v, u, r),
  'BOLT.TORQUE.DETAILED_FRICTION': (v, u, r) => renderBoltDetailedFrictionSvg(v, u, r),
  'BOLT.STRENGTH.INSTALLATION_AXIAL_TORSION': (v, u, r) => renderBoltInstallationStrengthSvg(v, u, r),
  'ESTIMATION.WEIGHT.EMPIRICAL': (v, u, r) => renderEmpiricalWeightSvg(v, u, r),
  'VIB.AIV.ACOUSTIC': (v, _u, r) => renderAivScreeningSvg(v, r),
});
