import { buildSbcRequiredActions } from '../t3-actions.js';
import { evaluateFlowchartT33 } from '../t3-geometry.js';
import { combineSbcMainLineAndModifier, evaluateFlowchartT39 } from '../t3-location.js';

export const SBC_TYPE2_QUALIFIED_METHOD_ID = 'VIB.SBC.T3.TYPE2';

function errorResult(code, message, input) {
  return Object.freeze({
    ok: false,
    status: code === 'SBC_TYPE2_RECLASSIFY_TYPE3_INTERMEDIATE_SUPPORT' || code === 'SBC_FIT_ONLY_MAIN_LINE_REJECTED'
      ? 'BLOCKED' : 'INVALID_OR_INCOMPLETE_INPUT',
    methodId: SBC_TYPE2_QUALIFIED_METHOD_ID,
    sbcType: 'TYPE_2',
    scopeId: String(input?.scopeId ?? input?.connectionId ?? '').trim() || null,
    errors: Object.freeze([Object.freeze({ code, message })]),
  });
}

function buildLegInput(shared, legOverride, lengthKey) {
  const override = legOverride ?? {};
  return {
    ...shared,
    ...override,
    branchLength: override.branchLength ?? override.branchLengthMm ?? shared[lengthKey] ?? override.lengthMm,
  };
}

export function calculateSbcType2(input = {}) {
  try {
    if (input.hasIntermediateSupport === true) {
      return errorResult(
        'SBC_TYPE2_RECLASSIFY_TYPE3_INTERMEDIATE_SUPPORT',
        'EI AVIFF T3.2.2: A same-main-line connection with an intermediate deck/structural support must be assessed as Type 3.',
        input,
      );
    }
    const legA = evaluateFlowchartT33(buildLegInput(input, input.legA, 'legALengthMm'));
    const legB = evaluateFlowchartT33(buildLegInput(input, input.legB, 'legBLengthMm'));
    const lofGeom = Math.max(legA.lofGeom, legB.lofGeom);

    const locA = evaluateFlowchartT39({ ...input, ...(input.legA ?? {}) });
    const locB = input.legB?.locationKey || input.legB?.locationKeys
      ? evaluateFlowchartT39({ ...input, ...input.legB }) : null;
    const lofLoc = locB ? Math.max(locA.lofLoc, locB.lofLoc) : locA.lofLoc;

    const sbcModifier = Math.min(lofGeom, lofLoc);
    const combination = combineSbcMainLineAndModifier(locA.mainLine.mainLineLof, sbcModifier);
    const actions = buildSbcRequiredActions(combination.sbcLof, input);

    return Object.freeze({
      ok: true,
      status: 'CALCULATED',
      methodId: SBC_TYPE2_QUALIFIED_METHOD_ID,
      flowchart: 'T3-4',
      sbcType: 'TYPE_2',
      scopeId: String(input.scopeId ?? input.connectionId ?? '').trim() || null,
      lof: combination.sbcLof,
      lofGeom,
      lofGeomA: legA.lofGeom,
      lofGeomB: legB.lofGeom,
      lofLoc,
      sbcModifier,
      legA,
      legB,
      location: Object.freeze({ lofLoc, endA: locA, endB: locB }),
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
    return errorResult(error?.code ?? 'SBC_INPUT_INVALID', String(error?.message || error), input);
  }
}
