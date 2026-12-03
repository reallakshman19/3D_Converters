// J plan (Owner 2 Dec 2026, "yes, build"; "Both (A)"): step 10's two tolerances for the UXML route's short drop and
// end join, set in two boxes beside the step 10 switches and remembered in this browser only:
//   - drop elements no longer than shortDropMm (default 6 mm; the engine's own fixed value until now);
//   - join a loose end to the one node within endJoinMm (default 7 mm), measured as the straight-line (SRSS) distance.
// An empty box (or blocked storage, or no browser) means the default. 0 is allowed for the join (only coincident
// nodes). Review of PR 454 S2: the drop is at least 6 mm, since the CII engine always drops elements of 6 mm or less;
// a smaller drop would leave nodes in the Enriched XML that the CII does not have.
import { END_JOIN_DEFAULT_MM } from '../../../../vendor/uxml-v2/topology/EndJoinStage.js';
import { SHORT_DROP_DEFAULT_MM } from '../../../../vendor/uxml-v2/topology/ShortDropStage.js';

export const SHORT_DROP_STORAGE_KEY = 'xmlCii.shortDropMm';
export const END_JOIN_STORAGE_KEY = 'xmlCii.endJoinMm';
const MAX_MM = 100;
/** The CII engine's own fixed short drop (converters/scripts/xml_to_cii2019.py SHORT_ELEMENT_LENGTH_DROP_THRESHOLD_MM). */
export const ENGINE_SHORT_DROP_MM = 6;
const minOf = (key) => (key === SHORT_DROP_STORAGE_KEY ? ENGINE_SHORT_DROP_MM : 0);

const storeOf = (storage) => (storage === undefined ? globalThis.localStorage : storage);

/** A stored tolerance: a number min..100 mm (min 0; 6 for the drop), else null (the default is used). */
export function readMm(text, min = 0) {
  if (text == null || String(text).trim() === '') return null;
  const mm = Number(String(text).trim());
  return Number.isFinite(mm) && mm >= min && mm <= MAX_MM ? mm : null;
}

/** The tolerances the next Run uses: {shortDropMm, endJoinMm}. */
export function topologyTolerances(storage) {
  let drop = null;
  let join = null;
  try {
    const store = storeOf(storage);
    drop = readMm(store?.getItem?.(SHORT_DROP_STORAGE_KEY), ENGINE_SHORT_DROP_MM);
    join = readMm(store?.getItem?.(END_JOIN_STORAGE_KEY));
  } catch {
    // Storage blocked: the defaults.
  }
  return { shortDropMm: drop ?? SHORT_DROP_DEFAULT_MM, endJoinMm: join ?? END_JOIN_DEFAULT_MM };
}

/** Saves one box; true when the Run will now use what was typed (an empty box clears it: the default). */
export function saveTolerance(key, text, storage) {
  const mm = readMm(text, minOf(key));
  if (String(text ?? '').trim() !== '' && mm == null) return false;
  try {
    const store = storeOf(storage);
    if (mm == null) store?.removeItem?.(key);
    else store?.setItem?.(key, String(mm));
  } catch {
    // Storage blocked: checked below.
  }
  const now = topologyTolerances(storage);
  const want = mm ?? (key === SHORT_DROP_STORAGE_KEY ? SHORT_DROP_DEFAULT_MM : END_JOIN_DEFAULT_MM);
  return (key === SHORT_DROP_STORAGE_KEY ? now.shortDropMm : now.endJoinMm) === want;
}

export const TOLERANCE_NOT_SAVED_NOTE = `Not saved: type a number from ${ENGINE_SHORT_DROP_MM} to 100 for the drop (the CII `
  + `engine always drops ${ENGINE_SHORT_DROP_MM} mm or less) or 0 to 100 for the join, or leave the box empty for the default `
  + '(this browser may also not let the page save settings).';

function box(key, value, title, storage, note) {
  const input = document.createElement('input');
  input.type = 'number';
  input.min = String(minOf(key));
  input.max = String(MAX_MM);
  input.step = '0.1';
  input.value = String(value);
  input.title = title;
  input.dataset.topologyTolerance = key;
  Object.assign(input.style, { width: '4.5em', fontSize: '12px' });
  input.addEventListener('change', () => {
    // Review of PR 454 N4: text the box cannot read as a number reaches the page as '' (the default): not saved.
    const saved = !input.validity?.badInput && saveTolerance(key, input.value, storage);
    const now = topologyTolerances(storage);
    // The box always shows what the Run will use.
    input.value = String(key === SHORT_DROP_STORAGE_KEY ? now.shortDropMm : now.endJoinMm);
    note.textContent = saved ? '' : TOLERANCE_NOT_SAVED_NOTE;
  });
  return input;
}

/** Adds the two boxes after the step 10 switches (once per render). */
export function appendTopologyTolerances(actions, storage) {
  if (!actions || actions.querySelector?.('[data-topology-tolerances]')) return null;
  const row = document.createElement('div');
  row.dataset.topologyTolerances = 'true';
  row.className = 'xml-cii-phase-help';
  row.title = 'UXML route only (not Mode B). After the supports, before the CII engine: an element no longer than the first '
    + 'value is dropped (its supports go to the node before), then a loose end (a node on one element) joins the one node '
    + 'within the second value and takes its number and position; when two or more nodes are that close it is listed in the '
    + 'Run record, not joined. Both are straight-line (SRSS) distances. The CII and the Enriched XML both get the result. '
    + `The drop is at least ${ENGINE_SHORT_DROP_MM} mm: the CII engine always drops elements of ${ENGINE_SHORT_DROP_MM} mm or less. `
    + 'Empty box: the default. A change applies from the next Run.';
  Object.assign(row.style, { display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: '6px',
    flexWrap: 'wrap', margin: '6px 0', fontSize: '12px' });
  const now = topologyTolerances(storage);
  const note = document.createElement('span');
  note.dataset.topologyToleranceNote = 'true';
  note.style.color = '#b45309';
  row.append(
    document.createTextNode('Drop elements ≤'),
    box(SHORT_DROP_STORAGE_KEY, now.shortDropMm, `Default ${SHORT_DROP_DEFAULT_MM} mm`, storage, note),
    document.createTextNode('mm · join loose ends ≤'),
    box(END_JOIN_STORAGE_KEY, now.endJoinMm, `Default ${END_JOIN_DEFAULT_MM} mm`, storage, note),
    document.createTextNode('mm'),
    note);
  actions.appendChild(row);
  return row;
}
