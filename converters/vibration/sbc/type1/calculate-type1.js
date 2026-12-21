import { buildSbcRequiredActions } from '../t3-actions.js';
import { evaluateFlowchartT33 } from '../t3-geometry.js';
import { combineSbcMainLineAndModifier, evaluateFlowchartT39 } from '../t3-location.js';

export const SBC_TYPE1_QUALIFIED_METHOD_ID = 'VIB.SBC.T3.TYPE1';

function errorResult(typeId, input, error) {
  return Object.freeze({
    ok: false,
    status: error?.code === 'SBC_FIT_ONLY_MAIN_LINE_REJECTED' ? 'BLOCKED' : 'INVALID_OR_INCOMPLETE_INPUT',
    methodId: SBC_TYPE1_QUALIFIED_METHOD_ID,
    sbcType: typeId,
    scopeId: String(input?.scopeId ?? input?.connectionId ?? '').trim() || null,
    errors: Object.freeze([Object.freeze({
      code: error?.code ?? 'SBC_INPUT_INVALID',
      message: String(error?.message || error),
    })]),
  });
}

export function calculateSbcType1(input = {}) {
  try {
    const scopeId = String(input.scopeId ?? input.connectionId ?? '').trim() || null;
    const geometry = evaluateFlowchartT33(input);
    const location = evaluateFlowchartT39(input);
    const sbcModifier = Math.min(geometry.lofGeom, location.lofLoc);
    const combination = combineSbcMainLineAndModifier(location.mainLine.mainLineLof, sbcModifier);
    const actions = buildSbcRequiredActions(combination.sbcLof, input);

    return Object.freeze({
      ok: true,
      status: 'CALCULATED',
      methodId: SBC_TYPE1_QUALIFIED_METHOD_ID,
      flowchart: 'T3-2',
      sbcType: 'TYPE_1',
      scopeId,
      lof: combination.sbcLof,
      lofGeom: geometry.lofGeom,
      lofLoc: location.lofLoc,
      sbcModifier,
      geometry,
      location,
      combination,
      actions,
      authority: Object.freeze({
        engineeringAuthority: 'EI_AVIFF_2E_T3_SCREENING',
        screeningAuthority: 'AUTHORIZED',
        designAuthority: false,
        fitOnlyAccepted: false,
      }),
    });
  } catch (error) {
    return errorResult('TYPE_1', input, error);
  }
}
