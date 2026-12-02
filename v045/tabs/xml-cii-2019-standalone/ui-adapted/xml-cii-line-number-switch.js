// E6 (Owner 1 Dec 2026): step 10 checkbox "CII line number once per branch", off by default; turning it on is remembered
// in this browser only. On: the CII files downloaded for CAESAR II give each element's line number only where a branch run
// starts and leave it empty after ("same as previous", as CAESAR II writes it). Every number is still written in full, and
// the app's own CII keeps the line number on every element (PR 450 review round 1, Owner "Yes, repair with B").

export const CII_LINE_NUMBER_STORAGE_KEY = 'xmlCii.ciiLineNumberOncePerBranch';
/** The engine option the switch sets (engine.js reads it and records it on the result for the downloads). */
export const CII_LINE_NUMBER_OPTION = 'first-of-branch';

const storeOf = (storage) => (storage === undefined ? globalThis.localStorage : storage);

/** On only when turned on in this browser (no storage, or blocked storage: off, the line number on every element). */
export function ciiLineNumberOncePerBranchOn(storage) {
  try {
    return storeOf(storage)?.getItem?.(CII_LINE_NUMBER_STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

/** The job options with the engine's line-number option set from the switch (removed when off). */
export function withCiiLineNumberOption(options, storage) {
  const { ciiLineNumbers, ...rest } = options || {};
  return ciiLineNumberOncePerBranchOn(storage) ? { ...rest, ciiLineNumbers: CII_LINE_NUMBER_OPTION } : rest;
}

/** Saves the switch; true when the Run will now use what was asked. */
export function saveCiiLineNumberSwitch(on, storage) {
  try {
    const store = storeOf(storage);
    if (on) store?.setItem?.(CII_LINE_NUMBER_STORAGE_KEY, 'on');
    else store?.removeItem?.(CII_LINE_NUMBER_STORAGE_KEY);
  } catch {
    // Storage blocked: checked below.
  }
  return ciiLineNumberOncePerBranchOn(storage) === !!on;
}

/** The note beside the switch when this browser cannot keep it on (review round 1, N3). */
export const CII_LINE_NUMBER_BLOCKED_NOTE = 'This browser does not let the page save settings, so the switch stays off.';

/** Adds the switch after the UXML switches (once per render). */
export function appendCiiLineNumberSwitch(actions, storage) {
  if (!actions || actions.querySelector?.('[data-cii-line-number-switch]')) return null;
  const label = document.createElement('label');
  label.dataset.ciiLineNumberSwitch = 'true';
  label.className = 'xml-cii-phase-help';
  label.title = 'Off (default): the CII you download names the line number on every element. On: the downloaded CII names '
    + 'it only where a branch run starts (a new branch, or a break in the chain); the elements after it leave it empty, '
    + 'which CAESAR II reads as "same as previous", as in its own exports. Every other value is written in full. The app\'s '
    + 'own CII, its checks and its preview keep the line number on every element, and so do the CII files of the weight '
    + 'tools (the property editor\'s revised CII, the source weight review\'s original and re-extracted CII). A change applies '
    + 'from the next Run.';
  Object.assign(label.style, { display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: '6px',
    margin: '6px 0', fontSize: '12px', cursor: 'pointer' });
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.style.alignSelf = 'center';
  box.checked = ciiLineNumberOncePerBranchOn(storage);
  const note = document.createElement('span');
  note.dataset.ciiLineNumberNote = 'true';
  note.style.color = '#b45309';
  box.addEventListener('change', () => {
    const saved = saveCiiLineNumberSwitch(box.checked, storage);
    // The box always shows what the Run will use.
    box.checked = ciiLineNumberOncePerBranchOn(storage);
    note.textContent = saved ? '' : CII_LINE_NUMBER_BLOCKED_NOTE;
  });
  label.append(box, document.createTextNode('CII line number once per branch'), note);
  actions.appendChild(label);
  return label;
}
