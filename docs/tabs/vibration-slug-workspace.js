import { calculateEngineering } from '../converters/engineering-calculations/index.js';
import { buildSlugWorkspaceHtml } from './vibration-slug-view.js?v=20261220-slug-tha-1';

const BASE_7_BENDS = Object.freeze([
  { bendNo: 1, nodeNo: '120', outsideDiameterMm: '219.1', wallThicknessMm: '8.18', tanToTanMm: '', bendRadiusMm: '305', bendAngleDeg: '90' },
  { bendNo: 2, nodeNo: '140', outsideDiameterMm: '219.1', wallThicknessMm: '8.18', tanToTanMm: '4255', bendRadiusMm: '305', bendAngleDeg: '90' },
  { bendNo: 3, nodeNo: '240', outsideDiameterMm: '219.1', wallThicknessMm: '8.18', tanToTanMm: '22249', bendRadiusMm: '305', bendAngleDeg: '90' },
  { bendNo: 4, nodeNo: '260', outsideDiameterMm: '219.1', wallThicknessMm: '8.18', tanToTanMm: '3343', bendRadiusMm: '305', bendAngleDeg: '90' },
  { bendNo: 5, nodeNo: '270', outsideDiameterMm: '219.1', wallThicknessMm: '8.18', tanToTanMm: '3813', bendRadiusMm: '305', bendAngleDeg: '90' },
  { bendNo: 6, nodeNo: '500', outsideDiameterMm: '219.1', wallThicknessMm: '8.18', tanToTanMm: '128512', bendRadiusMm: '305', bendAngleDeg: '45' },
  { bendNo: 7, nodeNo: '520', outsideDiameterMm: '219.1', wallThicknessMm: '8.18', tanToTanMm: '1120', bendRadiusMm: '305', bendAngleDeg: '90' },
]);

const SLUG_PRESETS = Object.freeze([
  Object.freeze({ id: 'rev-a-long', label: 'Rev A Long Slug (100 m, 7 Bends)', mode: 'TRAVELING_WAVE_THA', slugLengthM: '100', bends: BASE_7_BENDS }),
  Object.freeze({ id: 'rev-a-short', label: 'Rev A Short Slug (0.6 m, 7 Bends)', mode: 'TRAVELING_WAVE_THA', slugLengthM: '0.6', bends: BASE_7_BENDS }),
  Object.freeze({ id: 'ithaca-78', label: 'ITHACA Single Elbow (78 deg)', mode: 'SINGLE_ELBOW_MOMENTUM' }),
]);

function buildSlugInputs(state) {
  if (state.mode === 'SINGLE_ELBOW_MOMENTUM') {
    return {
      mode: 'SINGLE_ELBOW_MOMENTUM',
      densityKgM3: Number(state.singleDensityKgM3),
      insideDiameterM: Number(state.insideDiameterM),
      velocityMS: Number(state.singleVelocityMS),
      elbowAngleDeg: Number(state.elbowAngleDeg),
      dynamicFactor: 2.0,
    };
  }
  return {
    mode: 'TRAVELING_WAVE_THA',
    initialSlugVelocityMS: Number(state.initialSlugVelocityMS),
    baseOutsideDiameterMm: Number(state.baseOutsideDiameterMm),
    baseWallThicknessMm: Number(state.baseWallThicknessMm),
    slugDensityKgM3: Number(state.slugDensityKgM3),
    slugLengthM: Number(state.slugLengthM),
    naturalFrequencyHz: Number(state.naturalFrequencyHz),
    bends: state.bends.map((b, idx) => ({
      bendNo: idx + 1, nodeNo: b.nodeNo, outsideDiameterMm: Number(b.outsideDiameterMm),
      wallThicknessMm: Number(b.wallThicknessMm), tanToTanMm: b.tanToTanMm === '' ? null : Number(b.tanToTanMm),
      bendRadiusMm: Number(b.bendRadiusMm), bendAngleDeg: Number(b.bendAngleDeg),
    })),
  };
}

function executeSlugWorkspace(state) {
  state.error = null;
  const res = calculateEngineering({
    calculationId: 'VIB.SLUG.TIME_HISTORY',
    inputs: buildSlugInputs(state),
    options: { qualificationMode: 'screening', includeEvidence: true },
  });
  state.result = res.ok ? res : null;
  if (!res.ok) state.error = res.errors?.map((e) => e.message).join('; ') || 'Slug THA failed.';
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function handleSlugAction(action, state, render) {
  if (action === 'add-bend') {
    state.bends.push({ bendNo: state.bends.length + 1, nodeNo: String(600 + state.bends.length * 10), outsideDiameterMm: '219.1', wallThicknessMm: '8.18', tanToTanMm: '2000', bendRadiusMm: '305', bendAngleDeg: '90' });
    return render();
  }
  if (action === 'run') {
    executeSlugWorkspace(state);
    return render();
  }
  if (action === 'export-csv' && state.result?.intermediates?.caesarExportRows?.length) {
    const hdr = 'BendNo,NodeNo,Time_ms,TotalForce_N,Comp1_N,Comp2_N';
    const lines = state.result.intermediates.caesarExportRows.map((r) => [r.bendNo, r.nodeNo, r.tMs, r.forceN, r.comp1N, r.comp2N].join(','));
    downloadFile('caesar-slug-time-history.csv', [hdr, ...lines].join('\n'), 'text/csv');
  }
  if (action === 'export-json' && state.result) {
    downloadFile('slug-tha-result.json', JSON.stringify(state.result, null, 2), 'application/json');
  }
}

function updateSlugParam(state, key, value, render) {
  if (state.mode === 'SINGLE_ELBOW_MOMENTUM' && (key === 'velocityMS' || key === 'densityKgM3')) {
    state[key === 'velocityMS' ? 'singleVelocityMS' : 'singleDensityKgM3'] = value;
  } else if (key === 'velocityMS' || key === 'densityKgM3') {
    state[key === 'velocityMS' ? 'initialSlugVelocityMS' : 'slugDensityKgM3'] = value;
  } else {
    state[key] = value;
    if (key === 'mode') { executeSlugWorkspace(state); render(); }
  }
}

function handleSlugClick(event, state, render) {
  const presetId = event.target.closest('[data-slug-preset]')?.dataset.slugPreset;
  if (presetId) {
    const p = SLUG_PRESETS.find((x) => x.id === presetId);
    if (p) {
      state.mode = p.mode;
      if (p.slugLengthM) state.slugLengthM = p.slugLengthM;
      if (p.bends) state.bends = p.bends.map((b) => ({ ...b }));
      executeSlugWorkspace(state);
      render();
    }
    return;
  }
  const rm = event.target.closest('[data-slug-remove]')?.dataset.slugRemove;
  if (rm !== undefined) { state.bends.splice(Number(rm), 1); render(); return; }
  const action = event.target.closest('[data-slug-action]')?.dataset.slugAction;
  if (action) handleSlugAction(action, state, render);
}

export function renderSlugWorkspace(container) {
  if (!container) return () => {};
  const state = {
    mode: 'TRAVELING_WAVE_THA',
    initialSlugVelocityMS: '86.9', baseOutsideDiameterMm: '219.1', baseWallThicknessMm: '8.18',
    slugDensityKgM3: '33.3', slugLengthM: '100', naturalFrequencyHz: '14',
    singleDensityKgM3: '900', insideDiameterM: '0.35', singleVelocityMS: '20', elbowAngleDeg: '78',
    bends: BASE_7_BENDS.map((b) => ({ ...b })), result: null, error: null,
  };
  const render = () => { container.innerHTML = buildSlugWorkspaceHtml(state, SLUG_PRESETS); };
  const onInput = (event) => {
    const p = event.target.dataset.slugParam;
    if (p) { updateSlugParam(state, p, event.target.value, render); return; }
    const idx = event.target.dataset.slugBend;
    if (idx !== undefined && state.bends[Number(idx)]) state.bends[Number(idx)][event.target.dataset.field] = event.target.value;
  };
  const onClick = (event) => handleSlugClick(event, state, render);
  container.addEventListener('input', onInput);
  container.addEventListener('click', onClick);
  executeSlugWorkspace(state);
  render();
  return () => {
    container.removeEventListener('input', onInput);
    container.removeEventListener('click', onClick);
  };
}
