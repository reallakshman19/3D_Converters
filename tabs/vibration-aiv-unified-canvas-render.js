import { createAivCanvasLayout } from '../converters/vibration/aiv/aiv-canvas-layout-contract.js';
import { normalizeAivCanvasLabelMode } from './vibration-aiv-unified-canvas-labels.js?v=20260816-aiv-526-editor-3';
import { AIV_INPUT_MODE } from './vibration-aiv-engineering-revision.js';

export function text(value) { return String(value ?? '').trim(); }
export function number(value) { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : 0; }
export function card(container) { return container.querySelector('[data-aiv-unified-canvas]'); }
export function svg(container) { return container.querySelector('[data-aiv-unified-canvas-svg]'); }
export function scene(container) { return container.querySelector('[data-aiv-canvas-viewport]'); }
export function isNetworkDriven(container) {
  return (card(container)?.dataset.aivInputMode ?? AIV_INPUT_MODE.TABLE_DRIVEN) === AIV_INPUT_MODE.NETWORK_DRIVEN;
}
export function canvasTarget(event) {
  return event.target?.closest?.('[data-aiv-canvas-node],[data-aiv-canvas-relationship],[data-aiv-canvas-segment]') ?? null;
}
export function editingControl(event) {
  return Boolean(event.target?.closest?.('input,textarea,select,[contenteditable="true"]'));
}

export function createdSelection(before, after) {
  const nodeIds = new Set((before?.nodes ?? []).map((item) => item.canonicalId));
  const node = after?.nodes?.find((item) => !nodeIds.has(item.canonicalId));
  if (node?.kind === 'SOURCE') return { selectionKey: `SOURCE:${node.canonicalId}:${node.sourceInput?.caseId ?? ''}` };
  if (node?.kind === 'ASSESSMENT') return { selectionKey: `ASSESSMENT:${node.canonicalId}` };
  if (node) return { selectionKey: `NETWORK_NODE:${node.canonicalId}` };
  const segmentIds = new Set((before?.segments ?? []).map((item) => item.segmentId));
  const segment = after?.segments?.find((item) => !segmentIds.has(item.segmentId));
  return segment ? { selectionKey: `SEGMENT:${segment.segmentId}` } : null;
}

function domNodes(container) {
  return [...container.querySelectorAll('[data-aiv-unified-canvas-svg] [data-aiv-canvas-node]')].map((element, displayOrder) => ({
    nodeKey: text(element.dataset.aivCanvasNode), canonicalId: text(element.dataset.aivCanvasCanonicalId),
    caseId: text(element.dataset.aivCanvasCaseId) || null, nodeKind: text(element.dataset.aivCanvasNodeKind) || null,
    x: number(element.dataset.aivCanvasX), y: number(element.dataset.aivCanvasY), displayOrder,
  }));
}

function placeWithoutCollision(node, placed) {
  let y = node.y;
  while (placed.some((other) => Math.abs(other.x - node.x) < 140 && Math.abs(other.y - y) < 80)) y += 140;
  const positioned = { ...node, y };
  placed.push(positioned);
  return positioned;
}

export function reconcileLayout(container, previous) {
  const incoming = domNodes(container);
  const existing = new Map((previous?.nodes ?? []).map((node) => [node.nodeKey, node]));
  if (isNetworkDriven(container) || !existing.size) return createAivCanvasLayout({ viewport: previous?.viewport, nodes: incoming });
  const placed = incoming.filter((node) => existing.has(node.nodeKey)).map((node) => ({ ...node, ...existing.get(node.nodeKey) }));
  return createAivCanvasLayout({
    viewport: previous?.viewport,
    nodes: incoming.map((node) => (existing.has(node.nodeKey) ? { ...node, ...existing.get(node.nodeKey) } : placeWithoutCollision(node, placed))),
  });
}

export function positions(layout) { return new Map(layout.nodes.map((node) => [node.nodeKey, node])); }

export function canonicalPositions(container, layout) {
  const byKey = positions(layout);
  return new Map([...container.querySelectorAll('[data-aiv-unified-canvas-svg] [data-aiv-network-canonical-id]')]
    .map((element) => [text(element.dataset.aivNetworkCanonicalId), byKey.get(text(element.dataset.aivCanvasNode))]));
}

export function setLine(line, from, to) {
  if (!line || !from || !to) return;
  line.setAttribute('x1', from.x); line.setAttribute('y1', from.y); line.setAttribute('x2', to.x); line.setAttribute('y2', to.y);
}

export function pathSegments(owner, positionsByCanonical) {
  return [...owner.querySelectorAll('[data-aiv-path-from]')].map((line) => ({
    from: positionsByCanonical.get(text(line.dataset.aivPathFrom)), to: positionsByCanonical.get(text(line.dataset.aivPathTo)),
  })).filter((item) => item.from && item.to);
}

export function setModePresentation(container, mode) {
  const value = card(container); if (value) value.dataset.aivCanvasActiveMode = mode;
  for (const button of container.querySelectorAll('[data-aiv-canvas-mode]')) {
    const active = button.dataset.aivCanvasMode === mode; button.classList.toggle('is-active', active); button.setAttribute('aria-pressed', active ? 'true' : 'false');
  }
}

export function setLabelModePresentation(container, requested) {
  const mode = normalizeAivCanvasLabelMode(requested); const value = card(container); if (value) value.dataset.aivCanvasLabelDisplay = mode;
  for (const button of container.querySelectorAll('[data-aiv-canvas-label-mode]')) {
    const active = button.dataset.aivCanvasLabelMode === mode; button.classList.toggle('is-active', active); button.setAttribute('aria-pressed', active ? 'true' : 'false');
  }
  for (const group of container.querySelectorAll('[data-aiv-canvas-label-content]')) group.style.display = group.dataset.aivLabelMode === mode ? '' : 'none';
  return mode;
}

export function updateDeleteControl(container, selection) {
  const button = container.querySelector('[data-aiv-canvas-action="delete-relationship"]');
  if (button) button.disabled = isNetworkDriven(container) || !String(selection?.selectionKey ?? '').startsWith('REL:');
}
