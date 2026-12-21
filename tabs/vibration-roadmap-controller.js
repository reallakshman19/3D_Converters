import { buildVibrationRoadmapStateFromProject } from '../converters/vibration/project/roadmap.js';
import { VIBRATION_INTEGRITY_PROJECT_FILE_EXTENSION } from '../converters/vibration/project/serialize.js';
import { buildVibrationRoadmapProjection } from '../converters/vibration/roadmap/projection.js';
import { createVibrationRoadmapNavigationDiagnostic } from './vibration-roadmap-navigation-diagnostic.js';
import { renderVibrationRoadmapPanel } from './vibration-roadmap-panel.js';
import {
  VIBRATION_ROADMAP_DEFAULT_WIDTH,
  VIBRATION_ROADMAP_MAX_WIDTH,
  VIBRATION_ROADMAP_MIN_WIDTH,
  clampVibrationRoadmapWidth,
  loadVibrationRoadmapPresentationPreference,
  saveVibrationRoadmapPresentationPreference,
} from './vibration-roadmap-presentation-preference.js';
import { captureVibrationRoadmapViewState, restoreVibrationRoadmapViewState } from './vibration-roadmap-view-state.js';
import { applyRoadmapLifecycleHandoff, exportRoadmapProject, handleRoadmapChange } from './vibration-roadmap-actions.js?v=20261221-vib-remed-1';
import { resolveVibrationCaseActionWorkspace } from './vibration-roadmap-workspace-routing.js';

export const VIBRATION_ROADMAP_STATE_EVENT = 'vibration-roadmap-state';
export const VIBRATION_PROJECT_CHANGED_EVENT = 'vibration-project-changed';
export { VIBRATION_ROADMAP_DEFAULT_WIDTH, VIBRATION_ROADMAP_MAX_WIDTH, VIBRATION_ROADMAP_MIN_WIDTH, clampVibrationRoadmapWidth };
const VIBRATION_FAMILY_ID = 'VIB', WIDTH_STEP = 16;

export function shouldShowVibrationRoadmap(definition, state = {}) {
  return state.familyLanding === VIBRATION_FAMILY_ID || definition?.family === VIBRATION_FAMILY_ID;
}

export function vibrationProjectFileName(project) {
  const base = String(project?.project?.title || project?.project?.projectId || 'vibration-project').trim().replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'vibration-project';
  return `${base}${VIBRATION_INTEGRITY_PROJECT_FILE_EXTENSION}`;
}

function cleanPanel(container) {
  container.querySelector('[data-vibration-roadmap-panel]')?.remove();
  const layout = container.querySelector('.engineering-console-layout');
  layout?.classList.remove('has-vibration-roadmap', 'vibration-roadmap-collapsed');
  layout?.style.removeProperty('--vibration-roadmap-width');
}

function defaultDownloadText(text, fileName) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = fileName; link.click(); URL.revokeObjectURL(url);
}

function customEvent(container, name, detail) {
  const EventClass = container.ownerDocument?.defaultView?.CustomEvent ?? globalThis.CustomEvent;
  if (typeof EventClass === 'function') container.dispatchEvent(new EventClass(name, { detail }));
}

function browserStorage(win) { try { return win?.localStorage ?? null; } catch { return null; } }

function workspaceTab(container, workspaceId) {
  return [...container.querySelectorAll('[data-vi-workspace-tab]')]
    .find((button) => button.dataset.viWorkspaceTab === workspaceId) ?? null;
}

function handleRoadmapClick(ctx, event) {
  if (event.target.closest('[data-roadmap-collapse]')) return ctx.toggleCollapse();
  const workspaceTarget = event.target.closest('[data-vibration-workspace-id]');
  if (workspaceTarget) {
    const { container } = ctx;
    const requestedWorkspaceId = workspaceTarget.dataset.vibrationWorkspaceId;
    const route = resolveVibrationCaseActionWorkspace(workspaceTarget.dataset.vibrationWorkflowAction);
    if (!route) return ctx.failNavigation('VIBRATION_ROADMAP_WORKSPACE_ROUTE_UNRESOLVED', 'Case task is not available in the current workspace view.', { actionCode: workspaceTarget.dataset.vibrationWorkflowAction ?? null, requestedWorkspaceId: requestedWorkspaceId ?? null });
    if (route?.workspaceId === workspaceTarget.dataset.vibrationWorkspaceId) {
      const target = workspaceTab(container, route.workspaceId);
      if (!target) return ctx.failNavigation('VIBRATION_ROADMAP_WORKSPACE_TARGET_NOT_FOUND', 'Case task is not available in the current workspace view.', { actionCode: route.actionCode, workspaceId: route.workspaceId });
      ctx.clearNav();
      target.click();
      return;
    }
    return ctx.failNavigation('VIBRATION_ROADMAP_WORKSPACE_ROUTE_MISMATCH', 'Case task routing no longer matches the rendered workspace target.', { actionCode: workspaceTarget.dataset.vibrationWorkflowAction ?? null, requestedWorkspaceId, resolvedWorkspaceId: route.workspaceId });
  }
  const action = event.target.closest('[data-roadmap-action]')?.dataset.roadmapAction;
  if (action === 'import-eit') ctx.container.querySelector('[data-roadmap-eit-file]')?.click();
  else if (action === 'open-project') ctx.container.querySelector('[data-roadmap-project-file]')?.click();
  else if (action === 'save-project') ctx.saveProject();
}

function createRoadmapResizeHandlers(container, st, persist, applyWidth) {
  let drag = null;
  const onPointerDown = (e) => {
    const h = e.target.closest?.('[data-roadmap-resize]');
    if (!h || st.collapsed || (e.button != null && e.button !== 0)) return;
    drag = { startX: e.clientX, startWidth: st.roadmapWidth, pointerId: e.pointerId };
    h.setPointerCapture?.(e.pointerId); e.preventDefault?.();
  };
  const onPointerMove = (e) => { if (!drag) return; st.roadmapWidth = clampVibrationRoadmapWidth(drag.startWidth + drag.startX - e.clientX); applyWidth(); e.preventDefault?.(); };
  const onPointerUp = (e) => { if (!drag || (drag.pointerId != null && e.pointerId != null && drag.pointerId !== e.pointerId)) return; drag = null; persist(); };
  const onKeyDown = (e) => {
    if (!e.target.matches?.('[data-roadmap-resize]')) return;
    const map = { ArrowLeft: st.roadmapWidth + WIDTH_STEP, ArrowRight: st.roadmapWidth - WIDTH_STEP, Home: VIBRATION_ROADMAP_MIN_WIDTH, End: VIBRATION_ROADMAP_MAX_WIDTH };
    if (map[e.key] == null) return;
    st.roadmapWidth = clampVibrationRoadmapWidth(map[e.key]); applyWidth(); persist(); e.preventDefault?.();
  };
  return { onPointerDown, onPointerMove, onPointerUp, onKeyDown, clearDrag: () => { drag = null; } };
}

function renderPanelView(container, st, definition) {
  const prev = container.querySelector('[data-vibration-roadmap-panel]');
  const viewState = captureVibrationRoadmapViewState(prev, container.ownerDocument);
  cleanPanel(container);
  if (!shouldShowVibrationRoadmap(definition, st.lastRenderState)) return;
  const layout = container.querySelector('.engineering-console-layout');
  if (!layout) return;
  const projection = buildVibrationRoadmapProjection({
    eitImport: st.displayState.eitImport, mechanismStates: st.displayState.mechanismStates,
    context: { ...st.displayState.context, familyId: VIBRATION_FAMILY_ID, calculationId: definition?.family === VIBRATION_FAMILY_ID ? definition.id : null, projectMessage: st.projectMessage, projectMessageKind: st.projectMessageKind, navigationDiagnostic: st.navigationDiagnostic },
  });
  layout.classList.add('has-vibration-roadmap');
  if (st.collapsed) layout.classList.add('vibration-roadmap-collapsed');
  layout.style.setProperty('--vibration-roadmap-width', `${st.roadmapWidth}px`);
  layout.insertAdjacentHTML('beforeend', renderVibrationRoadmapPanel(projection, { collapsed: st.collapsed, width: st.roadmapWidth }));
  restoreVibrationRoadmapViewState(container.querySelector('[data-vibration-roadmap-panel]'), viewState, container.ownerDocument);
}

function createRoadmapStateBox(container, initialState) {
  const pref = loadVibrationRoadmapPresentationPreference(browserStorage(container.ownerDocument?.defaultView ?? null));
  const hasWidth = initialState.roadmapWidth !== undefined || initialState.width !== undefined;
  return {
    displayState: { eitImport: initialState.eitImport ?? null, mechanismStates: initialState.mechanismStates ?? {}, context: initialState.context ?? {} },
    explicitMechanismStates: initialState.mechanismStates ?? {}, currentProject: initialState.project ?? null,
    selectedLineId: initialState.context?.lineId ?? null,
    collapsed: Object.prototype.hasOwnProperty.call(initialState, 'collapsed') ? initialState.collapsed === true : pref?.collapsed ?? false,
    roadmapWidth: clampVibrationRoadmapWidth(hasWidth ? (initialState.roadmapWidth ?? initialState.width) : pref?.roadmapWidth),
    lastRender: null, lastRenderState: {}, projectMessage: null, projectMessageKind: 'info', navigationDiagnostic: null,
  };
}

function bindRoadmapDom(container, st, render, ctx, downloadText) {
  const storage = browserStorage(container.ownerDocument?.defaultView ?? null);
  const persist = () => saveVibrationRoadmapPresentationPreference(storage, { roadmapWidth: st.roadmapWidth, collapsed: st.collapsed });
  const applyWidth = () => {
    const roadmapWidth = st.roadmapWidth;
    container.querySelector('.engineering-console-layout')?.style.setProperty('--vibration-roadmap-width', `${roadmapWidth}px`);
    container.querySelector('[data-vibration-roadmap-panel]')?.setAttribute('data-roadmap-width', String(roadmapWidth));
    const handle = container.querySelector('[data-roadmap-resize]');
    handle?.setAttribute('aria-valuenow', String(roadmapWidth));
    handle?.setAttribute('aria-valuetext', `${roadmapWidth} pixels`);
  };
  const resize = createRoadmapResizeHandlers(container, st, persist, applyWidth);
  ctx.toggleCollapse = () => { st.collapsed = !st.collapsed; resize.clearDrag(); persist(); if (st.lastRender) render(st.lastRender); };
  ctx.saveProject = () => exportRoadmapProject(ctx, downloadText, vibrationProjectFileName);
  const onRoadmapState = (e) => {
    if (!e.detail || typeof e.detail !== 'object') return;
    if (e.detail.mechanismStates !== undefined) st.explicitMechanismStates = e.detail.mechanismStates ?? {};
    if (st.currentProject) ctx.syncProject(e.detail.context === undefined ? st.displayState.context : { ...st.displayState.context, ...e.detail.context });
    else st.displayState = { eitImport: e.detail.eitImport === undefined ? st.displayState.eitImport : e.detail.eitImport, mechanismStates: st.explicitMechanismStates, context: e.detail.context === undefined ? st.displayState.context : { ...st.displayState.context, ...e.detail.context } };
    if (st.lastRender) render(st.lastRender);
  };
  const onClick = (e) => handleRoadmapClick(ctx, e);
  const onChange = (e) => handleRoadmapChange(ctx, e);
  const win = container.ownerDocument?.defaultView ?? null;
  container.addEventListener(VIBRATION_ROADMAP_STATE_EVENT, onRoadmapState); container.addEventListener('click', onClick);
  container.addEventListener('change', onChange); container.addEventListener('pointerdown', resize.onPointerDown); container.addEventListener('keydown', resize.onKeyDown);
  win?.addEventListener('pointermove', resize.onPointerMove); win?.addEventListener('pointerup', resize.onPointerUp); win?.addEventListener('pointercancel', resize.onPointerUp);
  return () => {
    resize.clearDrag(); cleanPanel(container);
    container.removeEventListener(VIBRATION_ROADMAP_STATE_EVENT, onRoadmapState); container.removeEventListener('click', onClick);
    container.removeEventListener('change', onChange); container.removeEventListener('pointerdown', resize.onPointerDown); container.removeEventListener('keydown', resize.onKeyDown);
    win?.removeEventListener('pointermove', resize.onPointerMove); win?.removeEventListener('pointerup', resize.onPointerUp); win?.removeEventListener('pointercancel', resize.onPointerUp);
  };
}

export function createVibrationRoadmapController(container, { initialState = {}, downloadText = defaultDownloadText } = {}) {
  const st = createRoadmapStateBox(container, initialState);
  const render = ({ definition, state }) => { st.lastRender = { definition, state }; st.lastRenderState = state; renderPanelView(container, st, definition); };
  const syncProject = (overlay = st.displayState.context) => {
    if (!st.currentProject) return;
    const explicitMechanismStates = st.explicitMechanismStates;
    const p = buildVibrationRoadmapStateFromProject(st.currentProject, { lineId: st.selectedLineId, mechanismStates: explicitMechanismStates });
    st.displayState = { ...p, context: Object.freeze({ ...(overlay ?? {}), ...p.context }) }; st.selectedLineId = st.displayState.context.lineId;
  };
  const ctx = {
    container, syncProject, getProject: () => st.currentProject, setProject: (p) => { st.currentProject = p; },
    getContext: () => st.displayState.context,
    assessmentRow: (key) => [...container.querySelectorAll('[data-vi-row]')].find((b) => b.dataset.viRow === key) ?? null,
    commitProject: (cand, msg) => { st.currentProject = cand; st.selectedLineId = cand.subjects.lines[0]?.lineId ?? null; st.projectMessage = msg; st.projectMessageKind = 'info'; st.navigationDiagnostic = null; syncProject(); customEvent(container, VIBRATION_PROJECT_CHANGED_EVENT, { project: st.currentProject, lineId: st.selectedLineId }); if (st.lastRender) render(st.lastRender); },
    commitLifecycle: (msg) => { st.projectMessage = msg; st.projectMessageKind = 'info'; st.navigationDiagnostic = null; syncProject(); customEvent(container, VIBRATION_PROJECT_CHANGED_EVENT, { project: st.currentProject, lineId: st.selectedLineId }); if (st.lastRender) render(st.lastRender); },
    failProject: (err) => { st.projectMessage = `${err?.code ? `${err.code}: ` : ''}${String(err?.message || err)}`; st.projectMessageKind = 'error'; if (st.lastRender) render(st.lastRender); },
    setInfo: (msg) => { st.projectMessage = msg; st.projectMessageKind = 'info'; if (st.lastRender) render(st.lastRender); },
    clearNav: () => { st.navigationDiagnostic = null; container.querySelector('[data-roadmap-navigation-message]')?.remove(); },
    failNavigation: (c, m, d = {}) => { st.navigationDiagnostic = createVibrationRoadmapNavigationDiagnostic({ code: c, message: m, details: d }); if (st.lastRender) render(st.lastRender); },
    selectLine: (lineId) => { st.selectedLineId = lineId; st.navigationDiagnostic = null; syncProject(); customEvent(container, VIBRATION_PROJECT_CHANGED_EVENT, { project: st.currentProject, lineId: st.selectedLineId }); if (st.lastRender) render(st.lastRender); },
  };
  if (st.currentProject) syncProject();
  const destroy = bindRoadmapDom(container, st, render, ctx, downloadText);
  return Object.freeze({ render, applyLifecycleHandoff: (h) => applyRoadmapLifecycleHandoff(ctx, h), destroy });
}
