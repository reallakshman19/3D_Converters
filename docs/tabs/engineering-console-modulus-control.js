// R9.3: the elastic modulus picker on the datasheet bar, with the option to import a modulus table (CSV),
// for example from the user's own copy of ASME B31.3 Table C-6. The import stays in this browser.
import { MODULUS_CSV_TEMPLATE, formatC, parseModulusTable, setImportedModulusTable } from '../converters/engineering-calculations/index.js';
import { esc } from './engineering-calculation-console-sections.js';

export const MODULUS_STORAGE_KEY = 'engineering-calculations.modulusImport.v1';
let restored = false;

// Loads the last imported table once per page load. A stored text that no longer parses is ignored.
export function restoreModulusImport(storage = globalThis.localStorage) {
  try {
    const saved = JSON.parse(storage?.getItem(MODULUS_STORAGE_KEY) ?? 'null');
    return saved ? setImportedModulusTable(parseModulusTable(saved.text, saved.fileName)) : null;
  } catch { return null; }
}

// Returns the status line for the picker. A file that fails leaves the table already loaded in place.
export function importModulusText(text, fileName, storage = globalThis.localStorage) {
  const table = parseModulusTable(text, fileName);
  if (!table.ok) return `${fileName} was not imported. ${table.message}`;
  setImportedModulusTable(table);
  const count = `${table.materials.length} material${table.materials.length === 1 ? '' : 's'} imported from ${fileName}.`;
  try { storage.setItem(MODULUS_STORAGE_KEY, JSON.stringify({ text, fileName })); return count; }
  catch { return `${count} This browser could not keep the file, so import it again next time.`; }
}

export function removeModulusImport(storage = globalThis.localStorage) {
  setImportedModulusTable(null);
  try { storage.removeItem(MODULUS_STORAGE_KEY); } catch { /* nothing was stored */ }
  return 'Imported table removed. Values already filled stay as they are.';
}

function pickModulusFile(onDone, doc = document) {
  const input = doc.createElement('input');
  input.type = 'file';
  input.accept = '.csv,text/csv';
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (file) onDone(importModulusText(await file.text(), file.name));
  });
  input.click();
}

function downloadTemplate(doc = document) {
  const link = doc.createElement('a');
  link.href = URL.createObjectURL(new Blob([MODULUS_CSV_TEMPLATE], { type: 'text/csv' }));
  link.download = 'elastic-modulus-template.csv';
  link.click();
  URL.revokeObjectURL(link.href);
}

export function handleModulusImportAction(action, { state, render }) {
  const show = (status) => { state.modulusImportStatus = status; render(); };
  if (action === 'import-modulus-table') pickModulusFile(show);
  else if (action === 'remove-modulus-table') show(removeModulusImport());
  else if (action === 'download-modulus-template') downloadTemplate();
  else return false;
  return true;
}

function importRow(hasImport, status) {
  const button = (action, label) => `<button type="button" class="engineering-console-btn secondary" data-action="${action}">${label}</button>`;
  return `<div class="engineering-prefill-row">${button('import-modulus-table', 'Import table (CSV)')}${button('download-modulus-template', 'CSV template')}${hasImport ? button('remove-modulus-table', 'Remove import') : ''}</div>${status ? `<small role="status">${esc(status)}</small>` : ''}`;
}

export function renderModulusControl(sel, state) {
  const saved = state?.catalogSelections?.elasticModulus ?? {};
  const picked = sel.groups.flatMap((g) => g.options).find((o) => o.id === saved.modulusMaterial);
  const option = (o) => `<option value="${esc(o.id)}"${o.id === saved.modulusMaterial ? ' selected' : ''}>${esc(o.label)}</option>`;
  const groups = sel.groups.map((g) => `<optgroup label="${esc(g.label)}">${g.options.map(option).join('')}</optgroup>`).join('');
  const range = picked ? `${formatC(picked.minC)} to ${formatC(picked.maxC)} °C` : '';
  return `<div class="engineering-prefill-group" data-catalog-group="elasticModulus">
    <span class="engineering-prefill-label">${esc(sel.label)}</span>
    <div class="engineering-prefill-row">
      <select class="engineering-console-select" data-catalog-param="modulusMaterial" aria-label="Material for the elastic modulus"><option value="">Material…</option>${groups}</select>
      <input class="engineering-console-input" type="number" step="any" data-catalog-param="modulusTemperatureC" aria-label="Metal temperature in °C" placeholder="${esc(range || 'Temperature')}" value="${esc(saved.modulusTemperatureC ?? '')}"><span>°C</span>
      <button type="button" class="engineering-console-btn secondary" data-action="apply-catalog" data-catalog-role="elasticModulus">Apply</button>
    </div>
    ${picked ? `<small>${esc(picked.label)}: table covers ${esc(range)}</small>` : ''}
    ${importRow(sel.groups.length > 1, state?.modulusImportStatus)}
  </div>`;
}

export function ensureModulusImportRestored() {
  if (!restored) { restored = true; restoreModulusImport(); }
}
