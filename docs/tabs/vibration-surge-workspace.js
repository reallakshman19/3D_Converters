import { calculateEngineering } from '../converters/engineering-calculations/index.js';
import { buildSurgeWorkspaceHtml } from './vibration-surge-view.js?v=20261220-surge-t28-1';

const SURGE_PRESETS = Object.freeze([
  Object.freeze({
    id: 'eit-line-12', label: 'Replay .eit Line 12 (FCV1002 = 0.0577)',
    operationCase: 'LIQUID_CLOSURE', densityKgM3: '1000', massFlowKgS: '146.00444444444443',
    outsideDiameterMm: '273.05', wallThicknessMm: '9.271', schedule40ThicknessMm: '9.271',
    closureTimeS: '5', upstreamPressurePa: '650000', bulkModulusPa: '2190000000', youngsModulusPa: '207000000000',
    upstreamLengthM: '2', valveType: 'Globe', supportStiffness: 'FLEXIBLE',
    gamma: '1.33', upstreamTemperatureK: '409.85', molecularWeightKgPerKmol: '21.75', staticPressureDropPa: '34000000',
  }),
  Object.freeze({
    id: 'eit-line-7', label: 'Replay .eit Line 7 (PSV Gas = 3.770)',
    operationCase: 'DRY_GAS_OPENING', massFlowKgS: '14.856111111111112', gamma: '1.33',
    upstreamTemperatureK: '409.85', molecularWeightKgPerKmol: '21.75',
    outsideDiameterMm: '114.3', wallThicknessMm: '11.125', schedule40ThicknessMm: '6.0198', supportStiffness: 'MEDIUM_STIFF',
  }),
  Object.freeze({
    id: 'eit-line-8', label: 'Replay .eit Line 8 (PSV Downstream = 1.774)',
    operationCase: 'DRY_GAS_OPENING', massFlowKgS: '14.856111111111112', gamma: '1.33',
    upstreamTemperatureK: '410.85', molecularWeightKgPerKmol: '21.75',
    outsideDiameterMm: '168.275', wallThicknessMm: '7.112', schedule40ThicknessMm: '7.112', supportStiffness: 'MEDIUM_STIFF',
  }),
  Object.freeze({
    id: 'ks-case-7', label: 'KS-CAL-0090 Case VII (Liq Open = 35.79)',
    operationCase: 'LIQUID_OPENING', densityKgM3: '1109', massFlowKgS: '30.8',
    staticPressureDropPa: '34000000', outsideDiameterMm: '88.9', wallThicknessMm: '7.62',
    schedule40ThicknessMm: '5.4864', supportStiffness: 'MEDIUM',
  }),
]);

function executeSurgeWorkspace(state) {
  state.error = null;
  const res = calculateEngineering({
    calculationId: 'VIB.SURGE.MOMENTUM',
    inputs: {
      operationCase: state.operationCase,
      outsideDiameterMm: Number(state.outsideDiameterMm),
      wallThicknessMm: Number(state.wallThicknessMm),
      schedule40ThicknessMm: Number(state.schedule40ThicknessMm),
      supportStiffness: state.supportStiffness,
      massFlowKgS: Number(state.massFlowKgS),
      densityKgM3: Number(state.densityKgM3),
      upstreamPressurePa: Number(state.upstreamPressurePa),
      bulkModulusPa: Number(state.bulkModulusPa),
      youngsModulusPa: Number(state.youngsModulusPa),
      upstreamLengthM: Number(state.upstreamLengthM),
      closureTimeS: Number(state.closureTimeS),
      valveType: state.valveType,
      gamma: Number(state.gamma),
      upstreamTemperatureK: Number(state.upstreamTemperatureK),
      molecularWeightKgPerKmol: Number(state.molecularWeightKgPerKmol),
      staticPressureDropPa: Number(state.staticPressureDropPa),
    },
    options: { qualificationMode: 'screening', includeEvidence: true },
  });
  if (!res.ok) {
    state.result = null;
    state.error = res.errors?.map((e) => e.message).join('; ') || 'Surge screening failed.';
    return;
  }
  state.result = res;
}

function downloadJson(filename, payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function renderSurgeWorkspace(container) {
  if (!container) return () => {};
  const state = { ...SURGE_PRESETS[0], result: null, error: null };
  const render = () => { container.innerHTML = buildSurgeWorkspaceHtml(state, SURGE_PRESETS); };

  const onInput = (event) => {
    const key = event.target.dataset.t28Input;
    if (!key) return;
    state[key] = event.target.value;
    if (key === 'operationCase') { executeSurgeWorkspace(state); render(); }
  };

  const onClick = (event) => {
    const presetId = event.target.closest('[data-t28-preset]')?.dataset.t28Preset;
    if (presetId) {
      const preset = SURGE_PRESETS.find((p) => p.id === presetId);
      if (preset) { Object.assign(state, preset); executeSurgeWorkspace(state); render(); }
      return;
    }
    const action = event.target.closest('[data-t28-action]')?.dataset.t28Action;
    if (action === 'run') { executeSurgeWorkspace(state); render(); }
    else if (action === 'export-json' && state.result) downloadJson('surge-t28-screening.json', state.result);
  };

  container.addEventListener('input', onInput);
  container.addEventListener('click', onClick);
  executeSurgeWorkspace(state);
  render();
  return () => {
    container.removeEventListener('input', onInput);
    container.removeEventListener('click', onClick);
  };
}
