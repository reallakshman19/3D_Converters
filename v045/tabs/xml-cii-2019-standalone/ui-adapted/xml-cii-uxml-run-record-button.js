// Step 10 "Download Run record" (Owner 17 Nov 2026): after a Run on the UXML route, one JSON file with what that Run
// changed (rule and source of every support and engineering value). Open it in the XML_Compare_Utilities review page,
// section 4. Hidden when the last Run kept no record (UXML route off, or no Run yet).
// E4b step 3 (Owner 21 Nov 2026): beside it, "Download CII sidecar" when the CII engine read the document ("Engine reads
// UXML" on): one <model>.cii.sidecar.json per CII (node ids, name history, what each recorded step changed).
// D2 (Owner 30 Nov 2026; E4b review N11): several models give one zip of their sidecars (browsers block all but the first
// of several downloads from one click); the sidecar JSON is written without indentation (review N7: smaller than the CII).
import { createModeAStoredZip } from '../../../../tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-mode-a-cii-zip.js';
import { ciiSidecars, uxmlRunRecordFileText, uxmlRunRecords } from '../xml-cii-uxml-run-record.js';
import { sidecarFileName } from '../xml-cii-uxml-sidecar.js';

/** A zip entry name not used yet, ignoring case (Windows unzips "Pipe" and "pipe" to one file): name, name_2, ... */
function uniqueName(name, used) {
  const stem = name.replace(/\.cii\.sidecar\.json$/i, '');
  let candidate = name;
  for (let k = 2; used.has(candidate.toLowerCase()); k += 1) candidate = `${stem}_${k}.cii.sidecar.json`;
  used.add(candidate.toLowerCase());
  return candidate;
}

/** D2: what "Download CII sidecar" saves: one JSON file for one model, one zip of them for several. */
export function sidecarDownload(sidecars, date = new Date()) {
  const used = new Set();
  const files = sidecars.map((s) => ({ name: uniqueName(sidecarFileName(s.cii?.name), used), content: JSON.stringify(s) }));
  if (files.length === 1) return { fileName: files[0].name, type: 'application/json', data: files[0].content };
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}`;
  return { fileName: `cii-sidecars_${stamp}.zip`, type: 'application/zip', data: createModeAStoredZip(files, date), files: files.map((f) => f.name) };
}

function download(text, fileName, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Adds the button after the Run buttons (once per render); returns a function that shows or hides it. */
export function appendUxmlRunRecordButton(actions, records = uxmlRunRecords, sidecars = ciiSidecars) {
  if (!actions || actions.querySelector?.('[data-uxml-run-record]')) return () => {};
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.uxmlRunRecord = 'true';
  button.title = 'What the last Run changed on the UXML route: every support and engineering value with the rule and source '
    + 'that set it. Open the file in the XML_Compare_Utilities review page, section 4 "Open a Run record".';
  const refresh = () => {
    const list = records();
    button.hidden = !list.length;
    button.textContent = list.length > 1 ? `Download Run record (${list.length} models)` : 'Download Run record';
  };
  button.addEventListener('click', () => {
    const list = records();
    if (!list.length) return;
    const name = list.length === 1 ? list[0].model.replace(/\.[^.]+$/, '') : 'models';
    download(uxmlRunRecordFileText(list), `${name}_uxml-run-record.json`);
  });
  actions.appendChild(button);
  const side = document.createElement('button');
  side.type = 'button';
  side.dataset.ciiSidecar = 'true';
  side.title = 'Optional file beside each CII: for every CII node number, the UXML node id(s) it came from, their "|" name '
    + 'history and what each recorded step changed. Made only when "Engine reads UXML" is on. CAESAR II does not need it. '
    + 'Several models: one zip of their sidecars.';
  side.addEventListener('click', () => {
    const list = sidecars();
    if (!list.length) return;
    const file = sidecarDownload(list);
    download(file.data, file.fileName, file.type);
  });
  actions.appendChild(side);
  const refreshBoth = () => {
    refresh();
    const list = sidecars();
    side.hidden = !list.length;
    side.textContent = list.length > 1 ? `Download CII sidecars (${list.length} models, one zip)` : 'Download CII sidecar';
  };
  refreshBoth();
  return refreshBoth;
}
