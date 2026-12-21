import { moveAivFlareNetworkNodePresentation } from '../converters/vibration/aiv/aiv-flare-network.js';
import { moveAivCanvasLayoutNode } from '../converters/vibration/aiv/aiv-canvas-layout-contract.js';
import {
  aivCanvasClampLayoutPoint,
  aivCanvasWorkspace,
} from './vibration-aiv-canvas-spatial-dom.js?v=20260816-aiv-canvas-spatial-1';

function text(value) { return String(value ?? '').trim(); }

export function aivUnifiedSvgPoint(svgElement, event) {
  const point = svgElement.createSVGPoint?.();
  const ctm = svgElement.getScreenCTM?.();
  if (point && ctm?.inverse) {
    point.x = event.clientX;
    point.y = event.clientY;
    return point.matrixTransform(ctm.inverse());
  }
  const rect = svgElement.getBoundingClientRect();
  const box = svgElement.viewBox.baseVal;
  return {
    x: (event.clientX - rect.left) * box.width / rect.width,
    y: (event.clientY - rect.top) * box.height / rect.height,
  };
}

function startGesture(event, ops) {
  const canvas = ops.getSvg(); const layout = ops.getLayout();
  if (!canvas || !layout || ops.isDirectEditActive() || event.button !== 0 || !event.target.closest('[data-aiv-unified-canvas-svg]')) return null;
  const node = event.target.closest('[data-aiv-canvas-node]');
  const start = aivUnifiedSvgPoint(canvas, event);
  let next = null;
  if (node) {
    const key = text(node.dataset.aivCanvasNode);
    const current = ops.positions(layout).get(key);
    if (!current) return null;
    next = { kind: 'NODE', pointerId: event.pointerId, key, start, x: current.x, y: current.y, canonicalId: text(node.dataset.aivNetworkCanonicalId) || null, workspace: aivCanvasWorkspace(layout), moved: false };
  } else {
    next = { kind: 'PAN', pointerId: event.pointerId, start, x: layout.viewport.x, y: layout.viewport.y, moved: false };
  }
  canvas.releasePointerCapture?.(event.pointerId); event.preventDefault?.();
  return next;
}

function moveGesture(gesture, event, ops) {
  const canvas = ops.getSvg(); const layout = ops.getLayout();
  if (!gesture || !canvas || !layout || gesture.pointerId !== event.pointerId) return;
  const point = aivUnifiedSvgPoint(canvas, event);
  const dx = point.x - gesture.start.x; const dy = point.y - gesture.start.y;
  const wasMoved = gesture.moved;
  gesture.moved ||= Math.abs(dx) + Math.abs(dy) > 2;
  if (!wasMoved && gesture.moved) canvas.setPointerCapture?.(event.pointerId);
  if (gesture.kind === 'PAN') ops.updateViewport({ ...layout.viewport, x: gesture.x + dx, y: gesture.y + dy });
  else {
    const target = aivCanvasClampLayoutPoint(layout, { x: gesture.x + dx / layout.viewport.zoom, y: gesture.y + dy / layout.viewport.zoom }, gesture.workspace);
    ops.setLayout(moveAivCanvasLayoutNode(layout, gesture.key, target.x, target.y)); ops.paint();
  }
  event.preventDefault?.();
}

function endGesture(gesture, event, ops) {
  ops.onGestureMoved(gesture.moved);
  const activeSvg = ops.getSvg();
  if (activeSvg?.hasPointerCapture?.(event.pointerId)) activeSvg.releasePointerCapture(event.pointerId);
  const layout = ops.getLayout();
  if (gesture.kind === 'NODE' && gesture.moved && gesture.canonicalId && ops.isNetworkDriven() && layout) {
    const pt = ops.positions(layout).get(gesture.key);
    try { ops.onPresentationChange?.(moveAivFlareNetworkNodePresentation(ops.getNetwork(), gesture.canonicalId, pt.x, pt.y)); }
    catch (error) { ops.onError?.(error); }
  }
}

export function createAivUnifiedCanvasGestureHandlers(ops) {
  let gesture = null;
  const pointerDown = (event) => { const g = startGesture(event, ops); if (g) gesture = g; };
  const pointerMove = (event) => moveGesture(gesture, event, ops);
  const pointerUp = (event) => { if (!gesture || gesture.pointerId !== event.pointerId) return; const done = gesture; gesture = null; endGesture(done, event, ops); };
  const wheel = (event) => {
    const layout = ops.getLayout();
    if (!event.target.closest('[data-aiv-unified-canvas-svg]') || !layout) return;
    ops.updateViewport({ ...layout.viewport, zoom: Math.max(0.35, Math.min(3, layout.viewport.zoom * (event.deltaY < 0 ? 1.2 : 1 / 1.2))) });
    event.preventDefault();
  };
  return Object.freeze({ pointerDown, pointerMove, pointerUp, wheel, reset: () => { gesture = null; } });
}
