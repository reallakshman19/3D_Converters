import { canonicalJson } from '../canonical-json.js';
import { scopeMappedStagedBranches } from './mapped-stage-scope.js';
import { buildFbxStagedJsonZoneExport } from '../../../fbx-staged-json-zone-export.js';
import {
  buildFbxAutoPipeOutputName,
  buildFbxSelectedZoneReleaseOutputName,
} from './zone-downloads.js';
const AUTO_PIPE_OUTPUT_EVENT = 'model-converters:fbx-auto-pipe-outputs';
export function dispatchAutoPipe(controller, detail = {}) {
  if (typeof window === 'undefined' || typeof CustomEvent !== 'function') return;
  window.dispatchEvent(new CustomEvent(AUTO_PIPE_OUTPUT_EVENT, {
    detail: { container: controller.container, ...detail },
  }));
}

export function selectedZone(controller) {
  const zoneId = controller.select?.value || '';
  const zone = controller.project?.previewZones?.find((item) => item.zoneId === zoneId);
  return { zoneId, zoneLabel: zone?.label || controller.project?.selectedZoneLabel || '' };
}

function mappedReleaseStatus(authority) {
  return authority === 'APPROVED_MANAGED_STAGE'
    ? 'MANAGED_MULTI_FAMILY_STAGEDJSON_PASS'
    : 'MAPPED_MULTI_FAMILY_STAGEDJSON_PASS';
}

function mappedAnalysisRelease(controller, result) {
  const runInput = controller.runInput;
  if (runInput?.mappedStageStatus !== 'MAPPED_STAGE_AVAILABLE') return null;
  if (!Array.isArray(runInput.stagedBranches)) {
    throw new Error('BLOCKED_MANAGED_MULTI_FAMILY_RELEASE mapped StagedJSON is unavailable.');
  }
  const scoped = scopeMappedStagedBranches(runInput.stagedBranches, result.zoneGeometryEvidence);
  if (!scoped.length) {
    throw new Error('BLOCKED_MANAGED_MULTI_FAMILY_RELEASE selected zone has no mapped components.');
  }
  const selection = selectedZone(controller);
  if (!selection.zoneId || !controller.graph) {
    throw new Error('BLOCKED_MANAGED_MULTI_FAMILY_RELEASE selected-zone source authority is unavailable.');
  }
  const branches = buildFbxStagedJsonZoneExport(controller.graph, scoped, selection.zoneId);
  const authority = runInput.mappedStageAuthority || 'APPROVED_MAPPING_OUTPUT';
  return {
    authority,
    status: mappedReleaseStatus(authority),
    branches,
    text: canonicalJson(branches),
  };
}

function pipeOnlyAnalysisRelease(result) {
  if (result?.autoPipe?.status !== 'STAGEDJSON_PASS' || !result.autoPipe.stagedJsonText) return null;
  const branches = JSON.parse(result.autoPipe.stagedJsonText);
  return {
    authority: 'INTERNAL_PIPE_ONLY',
    status: 'PIPE_ONLY_STAGEDJSON_PASS',
    branches,
    text: result.autoPipe.stagedJsonText,
  };
}

function analysisRelease(controller, result) {
  if (controller.runInput?.mappedStageStatus === 'MAPPED_STAGE_AVAILABLE') {
    return mappedAnalysisRelease(controller, result);
  }
  return pipeOnlyAnalysisRelease(result);
}

export function publishAnalysisOutput(controller, selection, result) {
  let release;
  try {
    release = analysisRelease(controller, result);
  } catch (error) {
    controller.status.textContent = error?.message || String(error);
    dispatchAutoPipe(controller, { conversionStatus: '', zoneId: selection.zoneId });
    return;
  }
  if (!release) {
    dispatchAutoPipe(controller, { conversionStatus: '', zoneId: selection.zoneId });
    return;
  }
  const outputName = release.authority !== 'INTERNAL_PIPE_ONLY'
    ? buildFbxSelectedZoneReleaseOutputName(controller.runInput?.sourceName, selection.zoneLabel)
    : buildFbxAutoPipeOutputName(controller.runInput?.sourceName, selection.zoneLabel);
  dispatchAutoPipe(controller, {
    conversionStatus: 'STAGEDJSON_PASS',
    zoneId: selection.zoneId,
    authority: release.authority,
    releaseStatus: release.status,
    outputs: [{ name: outputName, text: release.text }],
  });
}

