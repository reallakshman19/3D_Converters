import { buildSbcRequiredActions } from '../t3-actions.js';
import { evaluateSbcMinimumSpanTable, evaluateSbcSpanCurve, resolveModifiedSpanM } from '../t3-curves.js';
import { evaluateFlowchartT33, scoreFittingType } from '../t3-geometry.js';
import { combineSbcMainLineAndModifier, evaluateFlowchartT39 } from '../t3-location.js';

export const SBC_TYPE3_QUALIFIED_METHOD_ID = 'VIB.SBC.T3.TYPE3';

function errorResult(code, message, input) {
  return Object.freeze({
    ok: false,
    status: code === 'SBC_FIT_ONLY_MAIN_LINE_REJECTED' ? 'BLOCKED' : 'INVALID_OR_INCOMPLETE_INPUT',
    methodId: SBC_TYPE3_QUALIFIED_METHOD_ID,
    sbcType: 'TYPE_3',
    scopeId: String(input?.scopeId ?? input?.connectionId ?? '').trim() || null,
    errors: Object.freeze([Object.freeze({ code, message })]),
  });
}

function firstSpanAssessment(input) {
  if (typeof input.firstSpanHasUnsupportedMass !== 'boolean') {
    const err = new TypeError('firstSpanHasUnsupportedMass boolean is required for Type 3 Flowchart T3-6.');
    err.code = 'SBC_T3_FIRST_SPAN_MASS_FLAG_REQUIRED';
    throw err;
  }
  const hasMass = input.firstSpanHasUnsupportedMass;
  const geomC = hasMass ? evaluateFlowchartT33(input) : Object.freeze({ lofGeom: 0, automaticZeroRule: true });
  const fitting = scoreFittingType(input.fittingKey);
  const firstSpanRaw = input.firstSpanLength ?? input.firstSpanLengthM
    ?? (input.firstSpanLengthMm !== undefined ? { value: input.firstSpanLengthMm, unit: 'mm' } : null);
  const firstSpanM = resolveModifiedSpanM(firstSpanRaw);
  const diameter = input.sbcMinDiameter ?? input.sbcMinDiameterIn;
  const curveD = evaluateSbcSpanCurve(hasMass ? 'T3-1' : 'T3-2', diameter, firstSpanM / fitting.fittingSpanFactor);
  const tableE = evaluateSbcMinimumSpanTable('TABLE_T3_2', diameter, firstSpanM * fitting.fittingSpanFactor);
  const lofGeom = Math.max(geomC.lofGeom, curveD.lof, tableE.lof);
  const location = evaluateFlowchartT39({ ...input, hasSubsequentSpan: true });
  const modifier = Math.min(lofGeom, location.lofLoc);
  return Object.freeze({
    hasUnsupportedMass: hasMass, firstSpanM, fitting, c: geomC.lofGeom, geomC, d: curveD.lof,
    curveD, e: tableE.lof, tableE, lofGeom, lofLoc: location.lofLoc, location, modifier,
  });
}

function resolveSpanOption(raw, noSpanFlag, figureId, diameter, defaultUnit = 'm') {
  if (noSpanFlag === true || raw === null) return { lof: 0, omittedByExplicitFlag: true };
  if (raw === undefined || raw === '') {
    const err = new RangeError(`Provide span length for ${figureId} or explicitly confirm absent.`);
    err.code = 'SBC_T3_SUBSEQUENT_SPAN_REQUIRED';
    throw err;
  }
  const spanM = resolveModifiedSpanM(raw, defaultUnit);
  return evaluateSbcSpanCurve(figureId, diameter, spanM);
}

function subsequentSpansAssessment(input) {
  const diameter = input.sbcMinDiameter ?? input.sbcMinDiameterIn;
  const rawMass = input.subsequentMassSpan ?? input.subsequentMassSpanM
    ?? (input.subsequentMassSpanMm !== undefined ? { value: input.subsequentMassSpanMm, unit: 'mm' } : undefined);
  const rawNoMass = input.subsequentNoMassSpan ?? input.subsequentNoMassSpanM
    ?? (input.subsequentNoMassSpanMm !== undefined ? { value: input.subsequentNoMassSpanMm, unit: 'mm' } : undefined);
  const curveF = resolveSpanOption(rawMass, input.noSubsequentMassSpans, 'T3-3', diameter);
  const curveG = resolveSpanOption(rawNoMass, input.noSubsequentNoMassSpans, 'T3-4', diameter);
  if (curveF.omittedByExplicitFlag && curveG.omittedByExplicitFlag) {
    const err = new RangeError('Type 3 SBC requires at least one subsequent span (with or without mass).');
    err.code = 'SBC_T3_NO_SUBSEQUENT_SPANS';
    throw err;
  }
  const lofGeom = Math.max(curveF.lof, curveG.lof);
  const modifier = Math.min(lofGeom, 1.0);
  return Object.freeze({ f: curveF.lof, curveF, g: curveG.lof, curveG, lofGeom, lofLoc: 1.0, modifier });
}

export function calculateSbcType3(input = {}) {
  try {
    const firstSpan = firstSpanAssessment(input);
    const subsequentSpans = subsequentSpansAssessment(input);
    const overallModifier = Math.max(firstSpan.modifier, subsequentSpans.modifier);
    const combination = combineSbcMainLineAndModifier(firstSpan.location.mainLine.mainLineLof, overallModifier);
    const actions = buildSbcRequiredActions(combination.sbcLof, input);

    return Object.freeze({
      ok: true,
      status: 'CALCULATED',
      methodId: SBC_TYPE3_QUALIFIED_METHOD_ID,
      flowchart: 'T3-5 / T3-6 / T3-7',
      sbcType: 'TYPE_3',
      scopeId: String(input.scopeId ?? input.connectionId ?? '').trim() || null,
      lof: combination.sbcLof,
      sbcModifier: overallModifier,
      firstSpan,
      subsequentSpans,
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
