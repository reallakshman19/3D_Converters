import { buildSbcRequiredActions } from '../t3-actions.js';
import { evaluateSbcMinimumSpanTable, evaluateSbcSpanCurve } from '../t3-curves.js';
import { evaluateFlowchartT33, normalizeSbcLengthMm } from '../t3-geometry.js';
import { combineSbcMainLineAndModifier, evaluateFlowchartT39 } from '../t3-location.js';

export const SBC_TYPE4_QUALIFIED_METHOD_ID = 'VIB.SBC.T3.TYPE4';

function errorResult(code, message, input) {
  return Object.freeze({
    ok: false,
    status: code === 'SBC_TYPE4_RECLASSIFY_TYPE3_INTERMEDIATE_SUPPORT' || code === 'SBC_FIT_ONLY_MAIN_LINE_REJECTED'
      ? 'BLOCKED' : 'INVALID_OR_INCOMPLETE_INPUT',
    methodId: SBC_TYPE4_QUALIFIED_METHOD_ID,
    sbcType: 'TYPE_4',
    scopeId: String(input?.scopeId ?? input?.connectionId ?? '').trim() || null,
    errors: Object.freeze([Object.freeze({ code, message })]),
  });
}

function endInput(shared, endOverride, lengthKey) {
  const override = endOverride ?? {};
  return {
    ...shared,
    ...override,
    branchLength: override.branchLength ?? override.branchLengthMm ?? shared[lengthKey] ?? override.lengthMm,
  };
}

function resolveOverallSpanM(input, hMm, iMm) {
  if (input.bridgeSpan !== undefined || input.overallSpanM !== undefined || input.overallSpanMm !== undefined) {
    const raw = input.bridgeSpan ?? (input.overallSpanM !== undefined ? { value: input.overallSpanM, unit: 'm' } : input.overallSpanMm);
    return normalizeSbcLengthMm(raw, 'overallSpan', 'mm') / 1000;
  }
  return (hMm + iMm) / 1000;
}

export function calculateSbcType4(input = {}) {
  try {
    if (input.hasIntermediateSupport === true) {
      return errorResult(
        'SBC_TYPE4_RECLASSIFY_TYPE3_INTERMEDIATE_SUPPORT',
        'EI AVIFF T3.2.4: A bridge connection with an intermediate deck/structural support must be assessed as Type 3.',
        input,
      );
    }
    const endHInput = endInput(input, input.endH, 'legHLengthMm');
    const endIInput = endInput(input, input.endI, 'legILengthMm');
    const h = evaluateFlowchartT33(endHInput);
    const i = evaluateFlowchartT33(endIInput);
    // Section C.1.5 & C.1.11: smaller fitting span factor and smallest branch diameter govern span checks
    const effectiveFsf = Math.min(h.fittingSpanFactor, i.fittingSpanFactor);
    const bridgeDiameterIn = Math.min(h.diameterIn, i.diameterIn);
    const overallSpanM = resolveOverallSpanM(input, h.components.branchLength.lengthMm, i.components.branchLength.lengthMm);
    const j = evaluateSbcSpanCurve('T3-1', bridgeDiameterIn, overallSpanM / effectiveFsf);
    const k = evaluateSbcMinimumSpanTable('TABLE_T3_3', bridgeDiameterIn, overallSpanM * effectiveFsf);
    const lofGeom = Math.max(h.lofGeom, i.lofGeom, j.lof, k.lof);

    const locH = evaluateFlowchartT39(endHInput);
    const locI = evaluateFlowchartT39(endIInput);
    const lofLoc = Math.max(locH.lofLoc, locI.lofLoc);
    const governingMainLineLof = Math.max(locH.mainLine.mainLineLof, locI.mainLine.mainLineLof);

    const sbcModifier = Math.min(lofGeom, lofLoc);
    const combination = combineSbcMainLineAndModifier(governingMainLineLof, sbcModifier);
    const actions = buildSbcRequiredActions(combination.sbcLof, input);

    return Object.freeze({
      ok: true,
      status: 'CALCULATED',
      methodId: SBC_TYPE4_QUALIFIED_METHOD_ID,
      flowchart: 'T3-8',
      sbcType: 'TYPE_4',
      scopeId: String(input.scopeId ?? input.connectionId ?? '').trim() || null,
      lof: combination.sbcLof,
      lofGeom,
      lofGeomH: h.lofGeom,
      lofGeomI: i.lofGeom,
      lofGeomJ: j.lof,
      lofGeomK: k.lof,
      lofLoc,
      sbcModifier,
      effectiveFsf,
      bridgeDiameterIn,
      overallSpanM,
      h,
      i,
      j,
      k,
      location: Object.freeze({ lofLoc, endH: locH, endI: locI, governingMainLineLof }),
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
