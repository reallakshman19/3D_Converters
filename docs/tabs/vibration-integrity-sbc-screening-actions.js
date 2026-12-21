import { parseEnergyInstituteEit } from '../converters/vibration/eit/parse.js';
import { calculateSbcScreening } from '../converters/vibration/sbc/calculate-sbc.js';
import { SBC_BENCHMARK_PRESETS } from './vibration-integrity-sbc-presets.js';
import { setSbcWorkspaceScope, setSbcWorkspaceType } from './vibration-integrity-sbc-workspace-model.js';

function blankInput() {
  return Object.freeze({
    fittingKey: 'WELDOLET',
    branchLengthMm: '',
    legALengthMm: '',
    legBLengthMm: '',
    legHLengthMm: '',
    legILengthMm: '',
    endIFittingKey: 'WELDOLET',
    firstSpanHasUnsupportedMass: 'true',
    firstSpanLengthMm: '',
    subsequentMassSpanMm: '',
    subsequentNoMassSpanMm: '',
    hasIntermediateSupport: false,
    valvePressureClass: '600',
    valveConfiguration: 'ONE_VALVE_OR_INTEGRAL_DBB',
    parentSchedule: '80',
    sbcMinDiameterIn: '1',
    locationKey: 'MID_SPAN',
    mainLineStatus: 'QUALIFIED_ASSESSED',
    mainLineSourceContract: 'QUALIFIED_EI_MAIN_LINE_ASSESSMENT',
    mainLineSourceRef: '',
    mainLineLof: '',
  });
}

export function createSbcScreeningUiState() {
  return Object.freeze({
    sbcScreenInput: blankInput(),
    sbcScreenResult: null,
    sbcEitText: '',
    sbcEitImportSummary: null,
  });
}

function toDomainPayload(typeId, raw = {}) {
  return {
    scopeId: raw.scopeId || undefined,
    sbcType: typeId,
    fittingKey: raw.fittingKey,
    branchLengthMm: raw.branchLengthMm,
    legALengthMm: raw.legALengthMm,
    legBLengthMm: raw.legBLengthMm,
    legHLengthMm: raw.legHLengthMm,
    legILengthMm: raw.legILengthMm,
    endI: typeId === 'TYPE_4' && raw.endIFittingKey ? { fittingKey: raw.endIFittingKey } : undefined,
    firstSpanHasUnsupportedMass: raw.firstSpanHasUnsupportedMass === true || raw.firstSpanHasUnsupportedMass === 'true',
    firstSpanLengthMm: raw.firstSpanLengthMm,
    subsequentMassSpanMm: raw.subsequentMassSpanMm,
    subsequentNoMassSpanMm: raw.subsequentNoMassSpanMm,
    hasIntermediateSupport: raw.hasIntermediateSupport === true || raw.hasIntermediateSupport === 'true',
    valvePressureClass: raw.valvePressureClass,
    valveConfiguration: raw.valveConfiguration,
    parentSchedule: raw.parentSchedule,
    sbcMinDiameterIn: raw.sbcMinDiameterIn,
    locationKey: raw.locationKey,
    mainLineStatus: raw.mainLineStatus,
    mainLineSourceContract: raw.mainLineSourceContract,
    mainLineSourceRef: raw.mainLineSourceRef,
    mainLineLof: raw.mainLineLof,
  };
}

function loadPreset(state, key, render, audit) {
  const preset = SBC_BENCHMARK_PRESETS[key];
  if (!preset) return false;
  const { label, scopeId, id, ...fields } = preset;
  setSbcWorkspaceType(state, preset.sbcType);
  setSbcWorkspaceScope(state, scopeId);
  state.sbcScreenInput = Object.freeze({ ...blankInput(), ...fields });
  state.sbcScreenResult = null;
  state.error = null;
  audit?.('BENCHMARK_LOADED', { preset: label, id }, scopeId);
  render();
  return true;
}

function mapEitDiameterIn(bdiRaw) {
  const bdi = String(bdiRaw ?? '').toUpperCase();
  if (bdi.includes('DN50') || /(?:^|\D)2(?:\.0)?\s*(?:"|''|IN\b)/u.test(bdi)) return '2';
  if (bdi.includes('DN40') || /1\.5\s*(?:"|''|IN\b)/u.test(bdi)) return '1.5';
  if (bdi.includes('DN32') || /1\.25\s*(?:"|''|IN\b)/u.test(bdi)) return '1.25';
  if (bdi.includes('DN25') || /(?:^|\D)1(?:\.0)?\s*(?:"|''|IN\b)/u.test(bdi)) return '1';
  if (bdi.includes('DN20') || /0\.75|3\/4/u.test(bdi)) return '0.75';
  if (bdi.includes('DN15') || /0\.5|1\/2/u.test(bdi)) return '0.5';
  return '1';
}

function mapEitValveClass(valvesRaw) {
  const text = String(valvesRaw ?? '');
  if (/less\s*than|below|<\s*#?\s*900/iu.test(text)) return '600';
  return /(?:900|1500|2500)/u.test(text) ? '900' : '600';
}

export function parseEitSbcLengthMm(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return '500';
  const rangeMatch = text.match(/([0-9]+(?:\.[0-9]+)?)\s*[-–]\s*([0-9]+(?:\.[0-9]+)?)/u);
  if (rangeMatch) return String(Math.max(Number(rangeMatch[1]), Number(rangeMatch[2])));
  const numMatch = text.match(/([0-9]+(?:\.[0-9]+)?)/u);
  const numeric = numMatch ? Number(numMatch[1]) : NaN;
  if (/>=?\s*600(?:\.0+)?(?:\D|$)/u.test(text) && numeric === 600) return '700';
  if (/<=?\s*600(?:\.0+)?(?:\D|$)/u.test(text) && numeric === 600) return '500';
  if (Number.isFinite(numeric) && numeric > 0) return String(numeric);
  return '500';
}

function mapEitSbcToInput(line, row) {
  const lengthMm = parseEitSbcLengthMm(row.len);
  const loc = String(row.loc ?? '').toLowerCase();
  const locationKey = loc.includes('fixed') ? 'FIXED_SUPPORT'
    : loc.includes('bend') ? 'BEND' : loc.includes('valve') ? 'VALVE' : 'MID_SPAN';
  return {
    fittingKey: String(row.ftype ?? 'WELDOLET').trim().toUpperCase().replace(/\s+/gu, '_'),
    branchLengthMm: lengthMm,
    valvePressureClass: mapEitValveClass(row.valves),
    valveConfiguration: 'ONE_VALVE_OR_INTEGRAL_DBB',
    parentSchedule: String(row.msch ?? '80'),
    sbcMinDiameterIn: mapEitDiameterIn(row.bdi),
    locationKey,
    mainLineStatus: 'QUALIFIED_ASSESSED',
    mainLineSourceContract: 'QUALIFIED_EI_MAIN_LINE_ASSESSMENT',
    mainLineSourceRef: `Veridian .eit ${row.sref ?? line.lref ?? 'Line'}`,
    mainLineLof: String(row.mlof ?? '1.00'),
  };
}

function importEitSbc(state, render, audit) {
  try {
    const parsed = parseEnergyInstituteEit(state.sbcEitText);
    const line = parsed.lines.find((l) => l.modules.some((m) => m.code === 'sbc' && m.parsedData?.length));
    if (!line) throw new Error('No SBC module row (sbc_data) found in .eit v5 document.');
    const mod = line.modules.find((m) => m.code === 'sbc');
    const row = mod.parsedData[0];
    setSbcWorkspaceType(state, 'TYPE_1');
    setSbcWorkspaceScope(state, line.lref || `RID-${line.rid}`);
    state.sbcScreenInput = Object.freeze({ ...blankInput(), ...mapEitSbcToInput(line, row) });
    state.sbcScreenResult = null;
    state.sbcEitImportSummary = `Line "${line.lref || line.rid}" (${row.sref || 'SBC'}) · Published .eit LOF = ${mod.rawResult ?? row.lof}`;
    state.error = null;
    audit?.('EIT_SBC_IMPORTED', { line: line.lref, publishedLof: row.lof }, state.sbcWorkspaceScopeId);
  } catch (err) {
    state.error = String(err?.message || err);
  }
  render();
  return true;
}

export function handleSbcScreeningClick(state, event, render, audit) {
  const presetKey = event.target.closest('[data-vi-sbc-load-preset]')?.dataset.viSbcLoadPreset;
  if (presetKey) return loadPreset(state, presetKey, render, audit);
  if (event.target.closest('[data-vi-sbc-eit-parse]')) return importEitSbc(state, render, audit);
  if (!event.target.closest('[data-vi-sbc-screen-evaluate]')) return false;
  const typeId = state.sbcWorkspaceType || 'TYPE_1';
  const payload = toDomainPayload(typeId, { ...(state.sbcScreenInput ?? {}), scopeId: state.sbcWorkspaceScopeId });
  state.sbcScreenResult = calculateSbcScreening(payload);
  state.error = null;
  audit?.('SBC_SCREENING_EVALUATED', { sbcType: typeId, status: state.sbcScreenResult.status, lof: state.sbcScreenResult.lof ?? null }, state.sbcWorkspaceScopeId || null);
  render();
  return true;
}

export function handleSbcScreeningChange(state, event, render, audit) {
  if (event.target.matches('[data-vi-sbc-eit-text]')) {
    state.sbcEitText = event.target.value;
    return true;
  }
  const fieldKey = event.target.dataset?.viSbcScreenField;
  if (!fieldKey) return false;
  const val = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
  state.sbcScreenInput = Object.freeze({ ...(state.sbcScreenInput ?? blankInput()), [fieldKey]: val });
  state.sbcScreenResult = null;
  state.error = null;
  audit?.('SBC_SCREENING_INPUT_CHANGED', { fieldKey }, state.sbcWorkspaceScopeId || null);
  render();
  return true;
}
