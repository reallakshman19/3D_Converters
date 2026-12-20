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

export function createAivUnifiedCanvasGestureHandlers({
  container,
  getSvg,
  getLayout,
  setLayout,
  updateViewport,
  paint,
  positions,
  isNetworkDriven,
  isDirectEditActive,
  getNetwork,
  onPresentationChange,
  onError,
  onGestureMoved,
}) {
  let gesture = null;

  function pointerDown(event) {
    const canvas = getSvg();
    const layout = getLayout();
    if (!canvas || !layout || isDirectEditActive() || event.button !== 0 || !event.target.closest('[data-aiv-unified-canvas-svg]')) return;
    const node = event.target.closest('[data-aiv-canvas-node]');
    const start = aivUnifiedSvgPoint(canvas, event);
    if (node) {
      const key = text(node.dataset.aivCanvasNode);
      const current = positions(layout).get(key);
      if (!current) return;
      gesture = {
        kind: 'NODE', pointerId: event.pointerId, key, start, x: current.x, y: current.y,
        canonicalId: text(node.dataset.aivNetworkCanonicalId) || null,
        workspace: aivCanvasWorkspace(layout), moved: false,
      };
    } else {
      gesture = { kind: 'PAN', pointerId: event.pointerId, start, x: layout.viewport.x, y: layout.viewport.y, moved: false };
    }
    canvas.releasePointerCapture?.(event.pointerId);
    event.preventDefault?.();
  }

  function pointerMove(event) {
    const canvas = getSvg();
    const layout = getLayout();
    if (!gesture || !canvas || !layout || gesture.pointerId !== event.pointerId) return;
    const point = aivUnifiedSvgPoint(canvas, event);
    const dx = point.x - gesture.start.x;
    const dy = point.y - gesture.start.y;
    const wasMoved = gesture.moved;
    gesture.moved ||= Math.abs(dx) + Math.abs(dy) > 2;
    if (!wasMoved && gesture.moved) canvas.setPointerCapture?.(event.pointerId);
    if (gesture.kind === 'PAN') {
      updateViewport({ ...layout.viewport, x: gesture.x + dx, y: gesture.y + dy });
    } else {
      const target = aivCanvasClampLayoutPoint(
        layout,
        { x: gesture.x + dx / layout.viewport.zoom, y: gesture.y + dy / layout.viewport.zoom },
        gesture.workspace,
      );
      setLayout(moveAivCanvasLayoutNode(layout, gesture.key, target.x, target.y));
      paint();
    }
    event.preventDefault?.();
  }

  function pointerUp(event) {
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const finished = gesture;
    gesture = null;
    onGestureMoved(finished.moved);
    const activeSvg = getSvg();
    if (activeSvg?.hasPointerCapture?.(event.pointerId)) activeSvg.releasePointerCapture(event.pointerId);
    const layout = getLayout();
    if (finished.kind === 'NODE' && finished.moved && finished.canonicalId && isNetworkDriven() && layout) {
      const point = positions(layout).get(finished.key);
      try {
        onPresentationChange?.(moveAivFlareNetworkNodePresentation(getNetwork(), finished.canonicalId, point.x, point.y));
      } catch (error) {
        onError?.(error);
      }
    }
  }

  function wheel(event) {
    const layout = getLayout();
    if (!event.target.closest('[data-aiv-unified-canvas-svg]') || !layout) return;
    const factor = event.deltaY < 0 ? 1.2 : 1 / 1.2;
    updateViewport({ ...layout.viewport, zoom: Math.max(0.35, Math.min(3, layout.viewport.zoom * factor)) });
    event.preventDefault();
  }

  return Object.freeze({ pointerDown, pointerMove, pointerUp, wheel, reset: () => { gesture = null; } });
}
