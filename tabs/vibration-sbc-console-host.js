import { ensureVibrationIntegrityStylesheet } from './vibration-integrity-dom.js';
import { renderSbcConnectionWorkspace } from './vibration-integrity-sbc-workspace-view.js?v=20260819-sbc-connection-authoring-1';
import {
  createVibrationUserDataUiState,
  handleVibrationUserDataChange,
  handleVibrationUserDataClick,
} from './vibration-integrity-user-data-shell.js?v=20260819-sbc-connection-authoring-1';
import { renderVibrationUserEngineeringData } from './vibration-integrity-user-data-view.js';

function createAudit(state) {
  return (type, details = {}, scopeId = null) => {
    state.auditEvents.push(Object.freeze({ type, scopeId, at: new Date().toISOString(), details }));
  };
}

function esc(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function subtabBar(state) {
  const active = state.workspaceTab === 'user-data' ? 'user-data' : 'sbc';
  return `<div class="vi-root" style="padding:4px 18px 0"><div class="vi-detail-tabs" role="tablist" aria-label="Small-Bore Connection subtabs">
    <button type="button" class="vi-btn ${active === 'sbc' ? 'primary is-active' : ''}" data-vi-workspace-tab="sbc" role="tab" aria-selected="${active === 'sbc'}">Small-Bore Connections</button>
    <button type="button" class="vi-btn ${active === 'user-data' ? 'primary is-active' : ''}" data-vi-workspace-tab="user-data" role="tab" aria-selected="${active === 'user-data'}">User Engineering Data</button>
  </div></div>`;
}

function wrapRender(container, state) {
  let rendering = false;
  return function render() {
    if (state.destroyed || rendering) return;
    rendering = true;
    try {
      const doc = container.ownerDocument ?? globalThis.document;
      const active = doc?.activeElement ?? null;
      if (active && active !== doc?.body && container.contains?.(active)) active.blur?.();
      const notice = state.error ? `<div class="vi-banner warn"><strong>Action notice.</strong><span>${esc(state.error)}</span></div>` : '';
      const body = state.workspaceTab === 'user-data'
        ? renderVibrationUserEngineeringData(state)
        : renderSbcConnectionWorkspace(state);
      container.innerHTML = `${subtabBar(state)}${notice}${body}`;
    } finally {
      rendering = false;
    }
  };
}

export function renderSbcConsoleWorkspace(container) {
  if (!container) return () => {};
  if (typeof document !== 'undefined') ensureVibrationIntegrityStylesheet();
  const state = {
    ...createVibrationUserDataUiState(),
    workspaceTab: 'sbc',
    error: null,
    destroyed: false,
    auditEvents: [],
  };
  const render = wrapRender(container, state);
  const audit = createAudit(state);
  const onClick = (event) => { handleVibrationUserDataClick(state, event, render, audit); };
  const onChange = (event) => { handleVibrationUserDataChange(state, event, render, audit); };
  container.addEventListener('click', onClick);
  container.addEventListener('change', onChange);
  render();
  return () => {
    state.destroyed = true;
    container.removeEventListener('click', onClick);
    container.removeEventListener('change', onChange);
  };
}
