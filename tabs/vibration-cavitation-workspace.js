import { calculateEngineering } from '../converters/engineering-calculations/index.js';
import { buildCavitationWorkspaceHtml } from './vibration-cavitation-view.js?v=20261220-cavitation-t29-1';

const CAVITATION_PRESETS = Object.freeze([
  Object.freeze({ id: 'eit-line-12', label: 'Replay .eit Line 12 (FCV1002 = 0.0)', pressureDropSource: 'VALVE', valveType: 'Globe', pressureUnit: 'bara', upstreamPressure: '6.5', downstreamPressure: '6.5', vapourPressure: '2.0', atmosphericPressure: '1.01325' }),
  Object.freeze({ id: 'cavitation-07', label: 'Cavitation Case (LOF = 0.7)', pressureDropSource: 'VALVE', valveType: 'Globe', pressureUnit: 'bara', upstreamPressure: '6.5', downstreamPressure: '2.5', vapourPressure: '2.0', atmosphericPressure: '1.01325' }),
  Object.freeze({ id: 'flashing-10', label: 'Flashing Case (LOF = 1.0)', pressureDropSource: 'VALVE', valveType: 'Globe', pressureUnit: 'bara', upstreamPressure: '6.5', downstreamPressure: '1.5', vapourPressure: '2.0', atmosphericPressure: '1.01325' }),
  Object.freeze({ id: 'restriction-flashing', label: 'Non-Valve Restriction (LOF = 1.0)', pressureDropSource: 'RESTRICTION', valveType: 'Globe', pressureUnit: 'bara', upstreamPressure: '6.5', downstreamPressure: '1.5', vapourPressure: '2.0', atmosphericPressure: '1.01325' }),
]);

function executeCavitationWorkspace(state) {
  state.error = null;
  const inputs = {
    pressureDropSource: state.pressureDropSource,
    valveType: state.valveType,
    pressureUnit: state.pressureUnit,
    upstreamPressure: state.upstreamPressure,
    downstreamPressure: state.downstreamPressure,
    vapourPressure: state.vapourPressure,
  };
  const uLower = String(state.pressureUnit || '').toLowerCase();
  if (uLower === 'barg' || uLower === 'psig' || uLower === 'kpag') {
    inputs.atmosphericPressure = state.atmosphericPressure;
  }
  const res = calculateEngineering({
    calculationId: 'VIB.CAVITATION.FLASHING',
    inputs,
    options: { qualificationMode: 'screening', includeEvidence: true },
  });
  if (!res.ok) {
    state.result = null;
    state.error = res.errors?.map((e) => e.message).join('; ') || 'Cavitation screening failed.';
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

function handleCavitationClick(event, state, render) {
  const presetId = event.target.closest('[data-t29-preset]')?.dataset.t29Preset;
  if (presetId) {
    const preset = CAVITATION_PRESETS.find((p) => p.id === presetId);
    if (preset) {
      Object.assign(state, preset);
      executeCavitationWorkspace(state);
      render();
    }
    return;
  }
  const action = event.target.closest('[data-t29-action]')?.dataset.t29Action;
  if (action === 'run') {
    executeCavitationWorkspace(state);
    render();
  } else if (action === 'export-json' && state.result) {
    downloadJson('cavitation-t29-screening.json', state.result);
  }
}

export function renderCavitationWorkspace(container) {
  if (!container) return () => {};
  const state = { ...CAVITATION_PRESETS[0], result: null, error: null };
  const render = () => { container.innerHTML = buildCavitationWorkspaceHtml(state, CAVITATION_PRESETS); };
  const onInput = (event) => {
    const key = event.target.dataset.t29Input;
    if (!key) return;
    const prevUnit = state.pressureUnit;
    state[key] = event.target.value;
    if (key === 'pressureUnit' && prevUnit !== state.pressureUnit) render();
  };
  const onClick = (event) => handleCavitationClick(event, state, render);
  container.addEventListener('input', onInput);
  container.addEventListener('click', onClick);
  executeCavitationWorkspace(state);
  render();
  return () => {
    container.removeEventListener('input', onInput);
    container.removeEventListener('click', onClick);
  };
}
