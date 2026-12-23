export const SBC_ACTION_BANDS = Object.freeze({
  HIGH: Object.freeze({
    band: 'LOF_GE_0_7',
    severity: 'HIGH',
    modules: Object.freeze(['TM-11', 'TM-07/TM-08', 'TM-05/TM-06']),
    summary: 'Redesign, resupport or conduct detailed analysis, undertake vibration monitoring, and perform visual survey.',
  }),
  BORDERLINE: Object.freeze({
    band: 'LOF_0_4_TO_LT_0_7',
    severity: 'MEDIUM',
    modules: Object.freeze(['TM-07/TM-08', 'TM-11', 'TM-05/TM-06']),
    summary: 'Undertake vibration monitoring (or redesign/resupport/brace/detailed analysis) and conduct visual survey.',
  }),
  LOW: Object.freeze({
    band: 'LOF_LT_0_4',
    severity: 'LOW',
    modules: Object.freeze(['TM-05/TM-06', 'TM-06/TM-07']),
    summary: 'Undertake visual survey and walkdown of the SBC and instrument tubing.',
  }),
});

export function buildSbcRequiredActions(sbcLof, context = {}) {
  const action = sbcLof >= 0.7 ? SBC_ACTION_BANDS.HIGH
    : sbcLof >= 0.4 ? SBC_ACTION_BANDS.BORDERLINE : SBC_ACTION_BANDS.LOW;
  const advisories = [];
  if (context.tonalExcitationPresent === true) {
    advisories.push('EI T3.1: Main line has tonal excitation — determine SBC structural natural frequency to avoid coupling (refer to TM-08 / TM-09).');
  }
  if (context.excitationAbove300Hz === true) {
    advisories.push('EI T3.1: Excitation > 300 Hz identified — specialist advice required.');
  }
  if (context.alreadyBraced === true) {
    advisories.push('EI T3.1: Existing bracing must be checked via TM-05 Visual Inspection to verify fit-for-purpose stiffness.');
  }
  return Object.freeze({
    ...action,
    sbcLof,
    advisories: Object.freeze(advisories),
  });
}
