// Picker for the built-in ASME B31.3-2022 Table A-1M allowable stress (S only).
// Offers the printed temperature columns of the picked material and nothing in between.
import { esc } from './engineering-calculation-console-sections.js';

const columnText = (t) => (t === 40 ? 'Min. to 40 °C' : `${t} °C`);

function pickedStress(list, saved = {}) {
  const mat = list.find((m) => m.materialId === saved.stressMaterialId) ?? list[0] ?? { temperaturesC: [] };
  const temp = Number(saved.stressTemperatureC);
  return { mat, temp: mat.temperaturesC.includes(temp) ? temp : mat.temperaturesC[0] };
}

export function renderB313StressControl(sel, state) {
  const list = sel.stressMaterials ?? [];
  const picked = pickedStress(list, state?.catalogSelections?.b313Stress2022);
  const mats = list.map((m) => `<option value="${esc(m.materialId)}"${m.materialId === picked.mat.materialId ? ' selected' : ''}>${esc(m.label)} (up to ${esc(m.maxTemperatureC)} °C)</option>`).join('');
  const temps = picked.mat.temperaturesC.map((t) => `<option value="${t}"${t === picked.temp ? ' selected' : ''}>${esc(columnText(t))}</option>`).join('');
  return `<div class="engineering-prefill-group" data-catalog-group="b313Stress2022">
    <span class="engineering-prefill-label">${esc(sel.label)}</span>
    <div class="engineering-prefill-row">
      <select class="engineering-console-select" data-catalog-param="stressMaterialId" aria-label="B31.3-2022 material">${mats}</select>
      <select class="engineering-console-select" data-catalog-param="stressTemperatureC" aria-label="Table A-1M temperature column">${temps}</select>
      <button type="button" class="engineering-console-btn secondary" data-action="apply-catalog" data-catalog-role="b313Stress2022">Apply</button>
    </div>
  </div>`;
}
