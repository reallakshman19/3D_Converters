// J plan (Owner 2 Dec 2026, "yes, build"; "Both (A)"): step 10's two tolerances for the UXML route's short drop and
// end join, set in two boxes beside the step 10 switches and remembered in this browser only:
//   - drop elements no longer than shortDropMm (default 6 mm; the engine's own fixed value until now);
//   - join a loose end to the one node within endJoinMm (default 7 mm), measured as the straight-line (SRSS) distance.
// An empty box (or blocked storage, or no browser) means the default. 0 is allowed (only coincident nodes).
import { END_JOIN_DEFAULT_MM } from '../../../../vendor/uxml-v2/topology/EndJoinStage.js';
import { SHORT_DROP_DEFAULT_MM } from '../../../../vendor/uxml-v2/topology/ShortDropStage.js';

export const SHORT_DROP_STORAGE_KEY = 'xmlCii.shortDropMm';
export const END_JOIN_STORAGE_KEY = 'xmlCii.endJoinMm';
const MAX_MM = 100;

const storeOf = (storage) => (storage === undefined ? globalThis.localStorage : storage);

/** A stored tolerance: a number 0..100 mm, else null (the default is used). */
export function readMm(text) {
  if (text == null || String(text).trim() === '') return null;
  const mm = Number(String(text).trim());
  return Number.isFinite(mm) && mm >= 0 && mm <= MAX_MM ? mm : null;
}

/** The tolerances the next Run uses: {shortDropMm, endJoinMm}. */
export function topologyTolerances(storage) {
  let drop = null;
  let join = null;
  try {
    const store = storeOf(storage);
    drop = readMm(store?.getItem?.(SHORT_DROP_STORAGE_KEY));
    join = readMm(store?.getItem?.(END_JOIN_STORAGE_KEY));
  } catch {
    // Storage blocked: the defaults.
  }
  return { shortDropMm: drop ?? SHORT_DROP_DEFAULT_MM, endJoinMm: join ?? END_JOIN_DEFAULT_MM };
}

/** Saves one box; true when the Run will now use what was typed (an empty box clears it: the default). */
export function saveTolerance(key, text, storage) {
  const mm = readMm(text);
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

export const TOLERANCE_NOT_SAVED_NOTE = 'Not saved: type a number from 0 to 100, or leave the box empty for the default '
  + '(this browser may also not let the page save settings).';

function box(key, value, title, storage, note) {
  const input = document.createElement('input');
  input.type = 'number';
  input.min = '0';
  input.max = String(MAX_MM);
  input.step = '0.1';
  input.value = String(value);
  input.title = title;
  input.dataset.topologyTolerance = key;
  Object.assign(input.style, { width: '4.5em', fontSize: '12px' });
  input.addEventListener('change', () => {
    const saved = saveTolerance(key, input.value, storage);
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
