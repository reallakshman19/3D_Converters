import { createAivCanvasLayout } from '../converters/vibration/aiv/aiv-canvas-layout-contract.js';
import { moveAivFlareNetworkNodePresentation } from '../converters/vibration/aiv/aiv-flare-network.js';
import { createAivUnifiedCanvasGestureHandlers } from './vibration-aiv-unified-canvas-gestures.js';
import { activateAivCanvasDetailTab, moveAivCanvasDetailTab } from './vibration-aiv-canvas-detail.js';
import { createAivCanvasFieldController } from './vibration-aiv-canvas-field-controller.js?v=20260816-aiv-canvas-fields-1';
import { createAivCanvasFilterController } from './vibration-aiv-canvas-filter.js';
import {
  AIV_CANVAS_MODE,
  advanceAivCanvasRelationshipState,
  aivCanvasRelationshipEndpoint,
  aivCanvasRelationshipIdentityFromElement,
  createAivCanvasRelationshipState,
  setAivCanvasRelationshipMode,
} from './vibration-aiv-canvas-relationship.js';
import {
  aivCanvasSelectionFromElement,
  applyAivCanvasSelection,
  revealAivCanvasSelection,
} from './vibration-aiv-canvas-selection.js?v=20260816-aiv-canvas-release-1';
import {
  applyAivUnifiedNetworkAuthorAction,
  applyAivUnifiedNetworkAuthorChange,
} from './vibration-aiv-unified-canvas-author.js?v=20260818-aiv-canvas-hardening-1';
import { createAivUnifiedCanvasEditorController } from './vibration-aiv-unified-canvas-editor-controller.js?v=20260818-aiv-canvas-hardening-1';
import { AIV_CANVAS_LABEL_MODE } from './vibration-aiv-unified-canvas-labels.js?v=20260816-aiv-526-editor-3';
import {
  aivCanvasLineLabelAnchor,
  aivCanvasPathLabelAnchor,
} from './vibration-aiv-canvas-presentation.js?v=20260816-aiv-canvas-spatial-1';
import {
  aivCanvasEventScenePoint,
  aivCanvasFitForSvg,
  aivCanvasTidyForDom,
  applyAivCanvasSpatialPresentation,
} from './vibration-aiv-canvas-spatial-dom.js?v=20260816-aiv-canvas-spatial-1';
import {
  canonicalPositions,
  canvasTarget,
  createdSelection,
  editingControl,
  isNetworkDriven,
  pathSegments,
  positions,
  reconcileLayout,
  scene,
  setLabelModePresentation,
  setLine,
  setModePresentation,
  svg,
  text,
  updateDeleteControl,
} from './vibration-aiv-unified-canvas-render.js?v=20261221-vib-remed-1';

function setLabelPosition(owner, segments, options) {
  if (!owner || !segments?.length) return;
  const anchor = segments.length === 1 ? aivCanvasLineLabelAnchor(segments[0].from, segments[0].to, options) : aivCanvasPathLabelAnchor(segments, options);
  if (!anchor) return;
  for (const group of owner.querySelectorAll('[data-aiv-canvas-label-content]')) {
    const transform = `translate(${anchor.x} ${anchor.y})`; group.setAttribute('transform', transform); group.dataset.aivLabelBaseTransform = transform;
  }
}

function redraw(container, layout) {
  const byKey = positions(layout); const byCanonical = canonicalPositions(container, layout);
  for (const element of container.querySelectorAll('[data-aiv-unified-canvas-svg] [data-aiv-canvas-node]')) {
    const point = byKey.get(text(element.dataset.aivCanvasNode)); if (!point) continue;
    element.setAttribute('transform', `translate(${point.x} ${point.y})`); element.dataset.aivCanvasX = point.x; element.dataset.aivCanvasY = point.y;
  }
  for (const segment of container.querySelectorAll('[data-aiv-unified-canvas-svg] [data-aiv-network-segment]')) {
    const from = byCanonical.get(text(segment.dataset.aivNetworkFrom)); const to = byCanonical.get(text(segment.dataset.aivNetworkTo));
    setLine(segment.querySelector('line'), from, to); setLabelPosition(segment, [{ from, to }], { offset: 16, side: 1 });
  }
  for (const line of container.querySelectorAll('[data-aiv-unified-canvas-svg] [data-aiv-path-from]')) setLine(line, byCanonical.get(text(line.dataset.aivPathFrom)), byCanonical.get(text(line.dataset.aivPathTo)));
  for (const relation of container.querySelectorAll('[data-aiv-unified-canvas-svg] [data-aiv-canvas-relationship]')) {
    const logical = relation.dataset.aivLogicalOnly === 'true';
    const from = logical ? byKey.get(text(relation.dataset.aivCanvasSourceNode)) : byCanonical.get(text(relation.dataset.aivSourceCanonicalId));
    const to = logical ? byKey.get(text(relation.dataset.aivCanvasAssessmentNode)) : byCanonical.get(text(relation.dataset.aivAssessmentCanonicalId));
    if (logical) setLine(relation.querySelector('line'), from, to);
    const segments = logical ? [{ from, to }] : pathSegments(relation, byCanonical); if (!segments.length && from && to) segments.push({ from, to });
    setLabelPosition(relation, segments, { offset: 22, side: -1 });
  }
  scene(container)?.setAttribute('transform', `translate(${layout.viewport.x} ${layout.viewport.y}) scale(${layout.viewport.zoom})`);
}

function pathPhysicalSegment(container, event) {
  const segmentId = text(event.target?.closest?.('[data-aiv-path-segment-id]')?.dataset?.aivPathSegmentId);
  if (!segmentId) return null;
  return [...container.querySelectorAll('[data-aiv-network-segment]')].find((el) => text(el.dataset.aivNetworkSegment) === segmentId) ?? null;
}

function interactiveTarget(container, event, mode) {
  const target = canvasTarget(event);
  if (!isNetworkDriven(container) || mode === AIV_CANVAS_MODE.RELATIONSHIPS) return target;
  return pathPhysicalSegment(container, event) ?? target;
}

export function remapAivUnifiedCanvasSourceSelection(selection, network, target) {
  const nodeId = text(target?.dataset?.aivNetworkNodeId);
  const key = text(selection?.selectionKey);
  if (!nodeId || !key.startsWith(`SOURCE:${nodeId}:`)) return selection;
  const node = network?.nodes?.find((item) => item.canonicalId === nodeId);
  if (node?.kind !== 'SOURCE') return selection;
  return Object.freeze({ ...selection, selectionKey: `SOURCE:${nodeId}:${node.sourceInput?.caseId ?? ''}` });
}

function tidyCanvasAndSync(container, st, callbacks, paint) {
  const canvas = svg(container); if (!st.layout || !canvas) return;
  const tidy = aivCanvasTidyForDom(st.layout, container);
  st.layout = createAivCanvasLayout({ nodes: tidy.nodes, viewport: aivCanvasFitForSvg(tidy, canvas) }); paint();
  if (!isNetworkDriven(container)) return;
  try {
    let network = callbacks.getNetwork();
    for (const node of st.layout.nodes) network = moveAivFlareNetworkNodePresentation(network, node.canonicalId, node.x, node.y);
    callbacks.onPresentationChange?.(network);
  } catch (error) { callbacks.onError?.(error); }
}

function buildCanvasDeps(container, cb, selectFn) {
  const st = { layout: null, selection: null, suppressClick: false, relationship: createAivCanvasRelationshipState({ mode: AIV_CANVAS_MODE.NAVIGATE }), labelMode: AIV_CANVAS_LABEL_MODE.NORMAL };
  const paint = () => { if (!st.layout) return; redraw(container, st.layout); st.labelMode = setLabelModePresentation(container, st.labelMode); applyAivCanvasSpatialPresentation(container, st.layout, st.selection); };
  const updateViewport = (next) => { st.layout = createAivCanvasLayout({ nodes: st.layout.nodes, viewport: next }); paint(); };
  const filter = createAivCanvasFilterController(container, { onSelectionFiltered: () => selectFn(null) });
  const fieldController = createAivCanvasFieldController(container, { onCanvasOwner: (el) => selectFn(aivCanvasSelectionFromElement(el)), onFieldCommit: (k) => cb.onFieldCommit?.(k) });
  const editorController = createAivUnifiedCanvasEditorController(container, {
    getNetwork: cb.getNetwork, getSelection: () => st.selection, onNetworkChange: cb.onNetworkChange,
    onSelectionChange: (next) => selectFn(next), onError: cb.onError,
    toCanvasPoint: (ev) => st.layout && svg(container) ? aivCanvasEventScenePoint(svg(container), st.layout, ev) : { x: 110, y: 100 },
  });
  const gestures = createAivUnifiedCanvasGestureHandlers({
    container, getSvg: () => svg(container), getLayout: () => st.layout, setLayout: (n) => { st.layout = n; },
    updateViewport, paint, positions, isNetworkDriven: () => isNetworkDriven(container),
    isDirectEditActive: () => editorController.isDirectEditActive(), getNetwork: cb.getNetwork,
    onPresentationChange: cb.onPresentationChange, onError: cb.onError, onGestureMoved: (m) => { st.suppressClick = m; },
  });
  return { st, paint, updateViewport, filter, fieldController, editorController, gestures };
}

function advanceAndCreateRelationship(container, st, callbacks, select, element) {
  const endpoint = aivCanvasRelationshipEndpoint(element); if (!endpoint) return;
  const adv = advanceAivCanvasRelationshipState(st.relationship, endpoint); st.relationship = adv.state;
  if (adv.createRequest && callbacks.onCreateRelationship?.(adv.createRequest)) {
    select({ selectionKey: `REL:${adv.createRequest.sourceCanonicalId}:${adv.createRequest.assessmentCanonicalId}:${adv.createRequest.caseId}`, tableKind: 'relationships' });
    st.relationship = setAivCanvasRelationshipMode(st.relationship, AIV_CANVAS_MODE.NAVIGATE); setModePresentation(container, st.relationship.mode);
  }
}

function deleteSelectedRel(container, callbacks, select) {
  if (isNetworkDriven(container)) return;
  const id = aivCanvasRelationshipIdentityFromElement(container.querySelector('[data-aiv-canvas-relationship].is-selected'));
  if (id && callbacks.onDeleteRelationship?.(id)) select(null);
}

function handleAuthorAction(deps, cb, select, event) {
  const author = event.target.closest('[data-aiv-network-editor]'); if (!author) return false;
  try {
    const before = cb.getNetwork(); const result = applyAivUnifiedNetworkAuthorAction(before, author, event.target);
    if (result.handled) { cb.onNetworkChange?.(result.network); const nextSel = createdSelection(before, result.network); if (nextSel) select(nextSel); }
    return result.handled;
  } catch (error) { cb.onError?.(error); return true; }
}

function handleCanvasCommand(container, deps, cb, select, event) {
  const { st, updateViewport, paint } = deps;
  const command = event.target.closest('[data-aiv-canvas-action]')?.dataset.aivCanvasAction;
  if (command === 'delete-relationship') { deleteSelectedRel(container, cb, select); return true; }
  if (!command || !st.layout) return false;
  if (command === 'zoom-in') updateViewport({ ...st.layout.viewport, zoom: Math.min(3, st.layout.viewport.zoom * 1.2) });
  else if (command === 'zoom-out') updateViewport({ ...st.layout.viewport, zoom: Math.max(0.35, st.layout.viewport.zoom / 1.2) });
  else if (command === 'reset-view') updateViewport({ x: 0, y: 0, zoom: 1 });
  else if (command === 'fit-network' && svg(container)) updateViewport(aivCanvasFitForSvg(st.layout, svg(container)));
  else if (command === 'auto-tidy') tidyCanvasAndSync(container, st, cb, paint);
  return true;
}

function handleCanvasClick(container, deps, cb, select, event) {
  const { st, fieldController, editorController } = deps;
  if (fieldController.handleClick(event) || editorController.handleClick(event) || handleAuthorAction(deps, cb, select, event)) return;
  const labelRequest = event.target.closest('[data-aiv-canvas-label-mode]')?.dataset.aivCanvasLabelMode;
  if (labelRequest) { st.labelMode = setLabelModePresentation(container, labelRequest); applyAivCanvasSpatialPresentation(container, st.layout, st.selection); return; }
  const detailTab = event.target.closest('[data-aiv-detail-tab]'); if (detailTab && activateAivCanvasDetailTab(detailTab)) return;
  const mode = event.target.closest('[data-aiv-canvas-mode]')?.dataset.aivCanvasMode;
  if (mode) { st.relationship = setAivCanvasRelationshipMode(st.relationship, mode); setModePresentation(container, st.relationship.mode); return; }
  if (handleCanvasCommand(container, deps, cb, select, event) || event.target.closest('[data-aiv-table-add],[data-aiv-table-delete]')) return;
  const row = event.target.closest('[data-aiv-table-row-kind]'); if (row) { select(aivCanvasSelectionFromElement(row), 'table'); return; }
  if (st.suppressClick) { st.suppressClick = false; return; }
  const element = interactiveTarget(container, event, st.relationship.mode); if (!element) return;
  select(aivCanvasSelectionFromElement(element));
  if (st.relationship.mode !== AIV_CANVAS_MODE.RELATIONSHIPS || isNetworkDriven(container)) return;
  advanceAndCreateRelationship(container, st, cb, select, element);
}

function handleCanvasChange(deps, cb, event) {
  const { st, fieldController } = deps;
  fieldController.noteCommit(event);
  const author = event.target.closest('[data-aiv-network-editor]'); if (!author) return;
  try {
    const result = applyAivUnifiedNetworkAuthorChange(cb.getNetwork(), author, event.target);
    if (!result.handled) return;
    const nextSel = remapAivUnifiedCanvasSourceSelection(st.selection, result.network, event.target);
    st.selection = nextSel; cb.onNetworkChange?.(result.network, { selection: nextSel });
  } catch (error) { cb.onError?.(error); }
}

function handleCanvasKeyDown(container, deps, cb, select, event) {
  const { st, fieldController, editorController } = deps;
  if (fieldController.handleKeyDown(event) || editorController.handleKeyDown(event)) { event.preventDefault(); return; }
  if (event.key === 'Escape') { st.relationship = setAivCanvasRelationshipMode(st.relationship, AIV_CANVAS_MODE.NAVIGATE); setModePresentation(container, st.relationship.mode); return; }
  const tab = event.target.closest('[data-aiv-detail-tab]');
  if (tab && moveAivCanvasDetailTab(tab, event.key)) { event.preventDefault(); return; }
  if (['Delete', 'Backspace'].includes(event.key) && !isNetworkDriven(container) && !editingControl(event)) { deleteSelectedRel(container, cb, select); return; }
  if (!['Enter', ' '].includes(event.key)) return;
  if (tab) { activateAivCanvasDetailTab(tab, true); event.preventDefault(); return; }
  const target = canvasTarget(event); if (!target) return;
  select(aivCanvasSelectionFromElement(target));
  if (st.relationship.mode === AIV_CANVAS_MODE.RELATIONSHIPS && !isNetworkDriven(container)) advanceAndCreateRelationship(container, st, cb, select, target);
  event.preventDefault();
}

export function createAivUnifiedCanvasController(container, callbacks = {}) {
  const cb = { ...callbacks, getNetwork: callbacks.getNetwork ?? (() => null) };
  let deps = null;
  const select = (next, origin = 'canvas') => {
    const { st } = deps; st.selection = next;
    if (st.layout && svg(container)) { const rev = revealAivCanvasSelection(container, svg(container), st.layout, st.selection, origin); st.layout = rev.layout; if (origin === 'table') redraw(container, st.layout); }
    else applyAivCanvasSelection(container, st.selection);
    if (st.layout) applyAivCanvasSpatialPresentation(container, st.layout, st.selection);
    updateDeleteControl(container, st.selection); cb.onSelectionChange?.(st.selection);
  };
  deps = buildCanvasDeps(container, cb, select);
  const handlers = {
    click: (e) => handleCanvasClick(container, deps, cb, select, e), change: (e) => handleCanvasChange(deps, cb, e),
    pointerdown: deps.gestures.pointerDown, pointermove: deps.gestures.pointerMove, pointerup: deps.gestures.pointerUp, pointercancel: deps.gestures.pointerUp,
    wheel: deps.gestures.wheel, keydown: (e) => handleCanvasKeyDown(container, deps, cb, select, e),
  };
  for (const [t, fn] of Object.entries(handlers)) container.addEventListener(t, fn, t === 'wheel' ? { passive: false } : undefined);
  return Object.freeze({
    sync: () => {
      if (!svg(container)) { cb.onSelectionChange?.(deps.st.selection); return; }
      deps.st.layout = reconcileLayout(container, deps.st.layout); redraw(container, deps.st.layout); applyAivCanvasSelection(container, deps.st.selection); deps.filter.sync();
      setModePresentation(container, deps.st.relationship.mode); deps.st.labelMode = setLabelModePresentation(container, deps.st.labelMode);
      applyAivCanvasSpatialPresentation(container, deps.st.layout, deps.st.selection); updateDeleteControl(container, deps.st.selection); deps.editorController.sync(); deps.fieldController.sync();
    },
    getLayout: () => deps.st.layout,
    destroy: () => { deps.filter.destroy(); deps.editorController.destroy(); deps.fieldController.destroy(); deps.gestures.reset(); for (const [t, fn] of Object.entries(handlers)) container.removeEventListener(t, fn); deps.st.layout = null; deps.st.selection = null; },
  });
}
