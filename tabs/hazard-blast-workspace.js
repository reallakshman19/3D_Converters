import { calculateEngineering, getEngineeringCalculationDefinition } from '../converters/engineering-calculations/index.js';
import { buildBlastWorkspaceHtml } from './hazard-blast-view.js?v=20261220-blast-screening-1';

function parseCsvZones(text) {
  const lines = String(text || '').split(/\r?\n/u).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return [];
  const start = /zone/iu.test(lines[0]) ? 1 : 0;
  return lines.slice(start).map((line, idx) => {
    const [zoneId, areaName, over, drag, td] = line.split(',').map((s) => s.trim());
    return {
      zoneId: zoneId || `ZONE-${idx + 1}`,
      areaName: areaName || '',
      overpressureBar: over === '' || over === undefined ? '' : over,
      dragBar: drag === '' || drag === undefined ? '' : drag,
      durationS: td === '' || td === undefined ? '0.12' : td,
    };
  });
}

function parseZoneUpload(text, fileName) {
  if (String(fileName || '').toLowerCase().endsWith('.json') || String(text).trim().startsWith('[') || String(text).trim().startsWith('{')) {
    const parsed = JSON.parse(text);
    const list = Array.isArray(parsed) ? parsed : parsed?.zones;
    if (!Array.isArray(list)) throw new Error('JSON upload must be an array or { zones: [] }.');
    return list.map((z, idx) => ({
      zoneId: String(z.zoneId ?? z.zone ?? `ZONE-${idx + 1}`),
      areaName: String(z.areaName ?? z.description ?? ''),
      overpressureBar: z.overpressureBar ?? '',
      dragBar: z.dragBar ?? '',
      durationS: z.durationS ?? '0.12',
    }));
  }
  return parseCsvZones(text);
}

function downloadBlob(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function executeBlastWorkspace(state, sampleDatasets) {
  state.error = null;
  const payload = state.loadedSampleId && !state.zonesEdited
    ? {
      sampleDatasetId: state.loadedSampleId,
      regime: state.regime,
      pipeOutsideDiameterMm: Number(state.pipeOutsideDiameterMm) || 323.9,
      fdlf: Number(state.fdlf) || 1.25,
      dragCoefficient: Number(state.dragCoefficient) || 1.0,
      referenceWindPressureKnM2: Number(state.referenceWindPressureKnM2) || 10,
    }
    : {
      regime: state.regime,
      pipeOutsideDiameterMm: Number(state.pipeOutsideDiameterMm) || 323.9,
      fdlf: Number(state.fdlf) || 1.25,
      dragCoefficient: Number(state.dragCoefficient) || 1.0,
      referenceWindPressureKnM2: Number(state.referenceWindPressureKnM2) || 10,
      zones: state.zones.map((z) => ({
        zoneId: z.zoneId,
        areaName: z.areaName,
        overpressureBar: z.overpressureBar === '' ? null : z.overpressureBar,
        dragBar: z.dragBar === '' ? null : z.dragBar,
        durationS: z.durationS === '' ? null : z.durationS,
      })),
    };
  const res = calculateEngineering({
    calculationId: 'HAZARD.BLAST.SCREENING',
    inputs: payload,
    options: { qualificationMode: 'screening', includeEvidence: true },
  });
  if (!res.ok) {
    state.result = null;
    state.error = res.errors?.map((e) => e.message).join('; ') || 'Blast screening failed.';
    return;
  }
  state.result = res;
  if (state.loadedSampleId && !state.zonesEdited) {
    state.sampleLabel = sampleDatasets.find((s) => s.id === state.loadedSampleId)?.label || state.loadedSampleId;
    state.zones = (res.intermediates?.zones || []).map((z) => ({
      zoneId: z.zoneId,
      areaName: z.areaName || '',
      overpressureBar: z.overpressureBar ?? '',
      dragBar: z.dragBar ?? '',
      durationS: z.durationS ?? '0.12',
    }));
  }
}

function handleBlastAction(action, state, sampleDatasets, render) {
  if (action === 'add-zone') {
    state.zones.push({ zoneId: `ZONE-0${state.zones.length + 1}`, areaName: '', overpressureBar: '', dragBar: '', durationS: '0.12' });
    state.zonesEdited = true;
    state.loadedSampleId = '';
    return render();
  }
  if (action === 'load-sample') {
    if (!state.sampleDatasetId) { state.error = 'Select a sample dataset first.'; return render(); }
    state.loadedSampleId = state.sampleDatasetId;
    state.zonesEdited = false;
    executeBlastWorkspace(state, sampleDatasets);
    return render();
  }
  if (action === 'run') {
    executeBlastWorkspace(state, sampleDatasets);
    return render();
  }
  if (action === 'export-csv' && state.result) {
    const hdr = 'Zone,Area,Overpressure_bar,Drag_bar,Pequiv_kN_m2,Active_Cw,Cw_GE300,Cw_LT300,LineLoad_kN_m,Custody';
    const lines = (state.result.intermediates?.zones || []).map((z) => [z.zoneId, `"${(z.areaName || '').replaceAll('"', '""')}"`, z.overpressureBar ?? '', z.dragBar ?? '', z.equivalentWindPressureKnM2 ?? 0, z.windShapeFactorCw ?? 0, z.windShapeFactorCwGe300 ?? 0, z.windShapeFactorCwLt300 ?? 0, z.distributedLineLoadKnPerM ?? '', state.result.outputs.dataQualification].join(','));
    downloadBlob('caesar-wind-shape-factors.csv', [hdr, ...lines].join('\n'), 'text/csv');
  }
  if (action === 'export-json' && state.result) {
    downloadBlob('blast-screening-result.json', JSON.stringify(state.result, null, 2), 'application/json');
  }
}

export function renderHazardBlastWorkspace(container) {
  if (!container) return () => {};
  const def = getEngineeringCalculationDefinition('HAZARD.BLAST.SCREENING');
  const sampleDatasets = def?.ui?.sampleDatasets ?? [];
  const state = {
    sampleDatasetId: '', loadedSampleId: '', sampleLabel: '', zonesEdited: false,
    regime: 'OVERPRESSURE_AND_DRAG_CRIT2', pipeOutsideDiameterMm: '323.9',
    fdlf: '1.25', dragCoefficient: '1.0', referenceWindPressureKnM2: '10',
    zones: [{ zoneId: 'ZONE-01', areaName: 'Process Rack (Project Input)', overpressureBar: '', dragBar: '', durationS: '0.12' }],
    result: null, error: null,
  };
  const render = () => { container.innerHTML = buildBlastWorkspaceHtml(state, sampleDatasets); };

  const onInput = (event) => {
    const t = event.target;
    if (t.dataset.blastParam === 'sampleSelect') { state.sampleDatasetId = t.value; return; }
    if (t.dataset.blastParam) { state[t.dataset.blastParam] = t.value; return; }
    if (t.dataset.blastRow === undefined) return;
    const row = state.zones[Number(t.dataset.blastRow)];
    if (!row) return;
    row[t.dataset.field] = t.value;
    state.zonesEdited = true;
    state.loadedSampleId = '';
  };

  const onClick = (event) => {
    const removeIdx = event.target.closest('[data-blast-remove]')?.dataset.blastRemove;
    if (removeIdx !== undefined) {
      state.zones.splice(Number(removeIdx), 1);
      state.zonesEdited = true;
      state.loadedSampleId = '';
      return render();
    }
    const action = event.target.closest('[data-blast-action]')?.dataset.blastAction;
    if (action) handleBlastAction(action, state, sampleDatasets, render);
  };

  const onChange = (event) => {
    const file = event.target.closest('[data-blast-file]')?.files?.[0];
    if (!file) return;
    file.text().then((text) => {
      state.zones = parseZoneUpload(text, file.name);
      state.loadedSampleId = '';
      state.zonesEdited = true;
      executeBlastWorkspace(state, sampleDatasets);
      render();
    }).catch((err) => { state.error = err.message; render(); });
  };

  container.addEventListener('input', onInput);
  container.addEventListener('click', onClick);
  container.addEventListener('change', onChange);
  render();
  return () => {
    container.removeEventListener('input', onInput);
    container.removeEventListener('click', onClick);
    container.removeEventListener('change', onChange);
  };
}
