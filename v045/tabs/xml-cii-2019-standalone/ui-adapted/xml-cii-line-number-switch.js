// E6 (Owner 1 Dec 2026, "Yes, build A"): step 10 checkbox "CII line number once per branch", off by default; turning it
// on is remembered in this browser only. On: the CII gives each element's line number only where a branch run starts and
// leaves it empty after ("same as previous", as CAESAR II writes it). Every number is still written in full.

export const CII_LINE_NUMBER_STORAGE_KEY = 'xmlCii.ciiLineNumberOncePerBranch';
/** The engine option the switch sets (engine.js reads it). */
export const CII_LINE_NUMBER_OPTION = 'first-of-branch';

/** On only when turned on in this browser (no storage, or blocked storage: off, the line number on every element). */
export function ciiLineNumberOncePerBranchOn(storage) {
  try {
    const store = storage === undefined ? globalThis.localStorage : storage;
    return store?.getItem?.(CII_LINE_NUMBER_STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

/** The job options with the engine's line-number option set from the switch (removed when off). */
export function withCiiLineNumberOption(options, storage) {
  const { ciiLineNumbers, ...rest } = options || {};
  return ciiLineNumberOncePerBranchOn(storage) ? { ...rest, ciiLineNumbers: CII_LINE_NUMBER_OPTION } : rest;
}

function saveSwitch(on, storage) {
  try {
    storage ??= globalThis.localStorage;
    if (on) storage?.setItem?.(CII_LINE_NUMBER_STORAGE_KEY, 'on');
    else storage?.removeItem?.(CII_LINE_NUMBER_STORAGE_KEY);
  } catch {
    // Storage blocked: the switch cannot be remembered and the Run uses the default (the line number on every element).
  }
}

/** Adds the switch after the UXML switches (once per render). */
export function appendCiiLineNumberSwitch(actions, storage) {
  if (!actions || actions.querySelector?.('[data-cii-line-number-switch]')) return null;
  const label = document.createElement('label');
  label.dataset.ciiLineNumberSwitch = 'true';
  label.className = 'xml-cii-phase-help';
  label.title = 'Off (default): the CII names the line number on every element. On: only where a branch run starts '
    + '(a new branch, or a break in the chain); the elements after it leave it empty, which CAESAR II reads as "same as '
    + 'previous", as in its own exports. Every other value is written in full.';
  Object.assign(label.style, { display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: '6px',
    margin: '6px 0', fontSize: '12px', cursor: 'pointer' });
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.style.alignSelf = 'center';
  box.checked = ciiLineNumberOncePerBranchOn(storage);
  box.addEventListener('change', () => saveSwitch(box.checked, storage));
  label.append(box, document.createTextNode('CII line number once per branch'));
  actions.appendChild(label);
  return label;
}
