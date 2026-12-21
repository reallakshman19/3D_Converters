import { parseEnergyInstituteEit } from '../converters/vibration/eit/parse.js';
import { buildVibrationIntegrityProjectFromEit } from '../converters/vibration/project/from-eit.js';
import { parseVibrationIntegrityProject, serializeVibrationIntegrityProject } from '../converters/vibration/project/serialize.js';
import { assertVibrationProjectLifecycleHandoff } from './vibration-project-lifecycle-handoff.js';
import { attachVibrationProjectLifecycleLedgersCompat } from './vibration-project-schema-compat.js';
import { resolveVibrationRoadmapScopeSelection } from './vibration-roadmap-scope-selection.js';

function lifecycleError(code, message, details = {}) {
  const error = new Error(message);
  error.name = 'VibrationProjectLifecyclePersistenceError'; error.code = code; error.details = Object.freeze({ ...details });
  return error;
}

export function applyRoadmapLifecycleHandoff(ctx, handoffInput) {
  try {
    if (!ctx.getProject()) throw lifecycleError('VIBRATION_PROJECT_LIFECYCLE_PROJECT_REQUIRED', 'A vibration project must be open before lifecycle custody can be persisted.');
    const handoff = assertVibrationProjectLifecycleHandoff(handoffInput);
    const projectId = String(ctx.getProject().project?.projectId ?? '').trim();
    if (handoff.projectId !== projectId) throw lifecycleError('VIBRATION_PROJECT_LIFECYCLE_PROJECT_MISMATCH', 'Lifecycle custody belongs to a different vibration project.', { projectId, handoffProjectId: handoff.projectId });
    ctx.setProject(attachVibrationProjectLifecycleLedgersCompat(ctx.getProject(), handoff));
    ctx.commitLifecycle('Lifecycle custody stored in the project container; engineering calculation authority is unchanged.');
    return ctx.getProject();
  } catch (error) { ctx.failProject(error); return null; }
}

export function handleRoadmapChange(ctx, event) {
  if (event.target.matches('[data-roadmap-assessment-select]')) {
    const selected = resolveVibrationRoadmapScopeSelection(ctx.getContext()?.selectedAssessment?.scopeChoices, event.target.value);
    if (!selected) return ctx.failNav('VIBRATION_ROADMAP_ASSESSMENT_SCOPE_UNRESOLVED', 'Assessment scope could not be resolved from the current governed scope choices.', { requestedRowKey: event.target.value ?? null });
    const target = ctx.assessmentRow(selected.rowKey);
    if (!target) return ctx.failNav('VIBRATION_ROADMAP_ASSESSMENT_TARGET_NOT_FOUND', 'Assessment scope is not available in the current workspace view.', { rowKey: selected.rowKey });
    ctx.clearNav(); target.click(); return;
  }
  if (event.target.matches('[data-roadmap-line-select]')) return ctx.selectLine(event.target.value);
  if (event.target.matches('[data-roadmap-eit-file]') && event.target.files?.[0]) importEitIntoRoadmap(ctx, event.target.files[0]);
  if (event.target.matches('[data-roadmap-project-file]') && event.target.files?.[0]) openProjectIntoRoadmap(ctx, event.target.files[0]);
}

async function importEitIntoRoadmap(ctx, file) {
  try {
    const imported = parseEnergyInstituteEit(await file.text(), { sourceName: file.name });
    ctx.commitProject(buildVibrationIntegrityProjectFromEit(imported), `Imported ${file.name}; historical results require registered rerun.`);
  } catch (error) { ctx.failProject(error); }
}

async function openProjectIntoRoadmap(ctx, file) {
  try {
    ctx.commitProject(parseVibrationIntegrityProject(await file.text()), `Opened ${file.name}; current-result authority is not restored by project load.`);
  } catch (error) { ctx.failProject(error); }
}

export function exportRoadmapProject(ctx, downloadText, fileName) {
  const project = ctx.getProject();
  if (!project) return;
  downloadText(serializeVibrationIntegrityProject(project), fileName(project));
  ctx.setInfo('Project exported. Engineering authority remains with registered calculation evidence.');
}
