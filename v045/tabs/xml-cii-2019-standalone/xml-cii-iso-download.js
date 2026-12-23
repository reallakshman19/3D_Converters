import { applyIsoContacts } from './xml-cii-iso-contacts.js';
import { projectIsoElbows } from './xml-cii-iso-elbows.js';
// Exchange the finished writer model, including any verified flange faces.
// The internal stage document is a different format from Iso Draw UXML.
import { readCii } from '../../../converters/uxml-cii/cii-reader.js';
import { convertCiiToUxml } from '../../../converters/uxml-cii/cii-to-uxml.js';
import { toUxmlXml } from '../../../converters/uxml-cii/uxml-writer.js';
import { G } from '../../../converters/uxml-cii/cii-exchange-fields.js';

export function buildIsoDrawDownload(result, { useStagedBends = true, useRigidContacts = true } = {}) {
  const model = readCii(result.ciiText);
  const scale = result.isoWeightScale ?? result.finalRigidReviewEvidence?.weightScale;
  const sourceName = result.ciiName || 'model.cii';
  const original = model.rigids.map(r => r.weightN);
  // PipeComponentData reads physical N / 9.80665. The run may have
  // written mass x 10 or the mass alone. Keep both values auditable.
  if (scale === 1 || scale === 10) {
    for (const row of model.rigids) row.weightN = row.weightN / scale * G;
  }
  const warnings = [];
  const warn = (code, message) => warnings.push({ severity: 'warning', code, message });
  const base = new Map(model.elements.map(e=>[e.index,e]));
  const convert = input => convertCiiToUxml(input, { sourceName, isoDrawReview: true });
  let exchange, bends = new Map();
  if (useStagedBends && result.isoBendProofs?.length) {
    try {
      const projected = structuredClone(model);
      bends = projectIsoElbows(projected,result.isoBendProofs,warn);
      if (!bends.size) throw Error('No matched axes');
      const candidate = convert(projected);
      verifyProjection(candidate.doc,bends);
      exchange = candidate;
    } catch {
      warnings.length = 0;
      bends.clear();
      warn('ISO_PROJECTION_SKIPPED','Staged bends could not be verified. Original CII axes retained.');
    }
  }
  const { doc, diagnostics } = exchange || convert(model);
  applyIsoContacts(doc,result.restraintAudit?.records||[],useRigidContacts,warn);
  warnings.push(...diagnostics.map(d => ({ ...d, severity: 'warning' })));
  if (scale !== 1 && scale !== 10) warn('SCALE_UNKNOWN', 'No saved weight scale. Interpreted CII fields as newtons.');
  for (const message of result.diagnostics?.warnings || []) warn('RUN_WARNING', String(message));
  const assignments = new Map((result.diagnostics?.assignments || []).filter(r=>r.verified).map(r=>[r.element,r]));
  for (const c of doc.components) {
    const raw = c.rawAttributes;
    if (c.type==='ELBOW' && bends.has(raw['CII-ELEMENT'])) {
      raw['XML-STAGED-ELBOW']=bends.get(raw['CII-ELEMENT']);
      raw['PIPETOOLS-ELBOW-TOLERANCE-MM']=0;
      const section=raw['XML-STAGED-ELBOW'].section;
      const geometry=c.derived?.engineeringGeometry;
      if(section && geometry?.wallThicknessMm===section.pipeMm && section.elbowMm!==section.pipeMm) {
        geometry.wallThicknessMm=section.elbowMm;
        warn('ISO_ELBOW_WALL',c.id+' uses the XML elbow wall '+section.elbowMm+
          ' mm. Adjacent pipe wall '+section.pipeMm+' mm. Check the section transition before analysis.');
      }
    }
    if (raw['CII-ELEMENT-TYPE'] !== 'RIGID') continue;
    const index = raw['CII-ELEMENT'];
    const ptr = base.get(index)?.ptr.rigid;
    raw['CII-ORIGINAL-RIGID-FIELD'] = original[ptr-1];
    raw['CII-ORIGINAL-WEIGHT-SCALE'] = scale;
    raw['PIPETOOLS-COMPONENT-MASS-KG'] = raw['CII-RIGID-WEIGHT-N'] / G;
    const row = assignments.get(index);
    if (row && row.rigidPointer === ptr && row.written === original[ptr-1] &&
        row.fromNode === raw['CII-FROM-NODE'] && row.toNode === raw['CII-TO-NODE']) {
      raw['XML-COMPONENT-REF'] = row.reference;
      raw['XML-RESTORED-BOUNDARY'] = row.restoredBoundary || undefined;
    }
  }
  // PipeTools groups anchors on a half-millimetre grid. A collapsed
  // segment would prevent import of the entire document.
  const key = p => p && [p.x,p.y,p.z].map(v=>Math.round(v*2)).join(',');
  const keys = new Map(doc.anchors.map(a=>[a.id,key(a.point)]));
  const removed = new Set();
  doc.segments = doc.segments.filter(s=>{
    if (s.type === 'SUPPORT_ASSOCIATION') return true;
    const a = keys.get(s.startAnchorId), b = keys.get(s.endAnchorId);
    if (a && b && a !== b) return true;
    removed.add(s.id);
    warn('UNRESOLVED_AXIS', s.id + ' has no distinct importable endpoints. Component retained for review.');
    return false;
  });
  if (removed.size) for (const c of doc.components) c.segmentIds = c.segmentIds.filter(id=>!removed.has(id));
  for (const row of result.diagnostics?.omissions?.rows || []) {
    doc.lossContract.push({ kind:'unassigned-mass', written:false, reference:row.reference,
      originalNode:row.originalNode, kg:row.weight, position:row.position, review:row.pointReview || row.review });
  }
  doc.diagnostics.push(...warnings);
  const axes = doc.segments.filter(s=>s.type!=='SUPPORT_ASSOCIATION').length;
  if (!axes) throw Error(warnings[0]?.message || 'No usable element axes in this run.');
  return { name:sourceName.replace(/\.cii$/i,'')+'.uxml', text:toUxmlXml(doc), doc, axes, warnings };
}

function verifyProjection(doc,bends) {
  const remaining = new Map(bends);
  for (const c of doc.components) {
    if (c.type!=='ELBOW') continue;
    const index=c.rawAttributes['CII-ELEMENT'], proof=remaining.get(index);
    if (!proof) continue;
    const anchors=doc.anchors.filter(a=>a.componentId===c.id);
    for (const [role,expected] of [['EP1',proof.arrival],['CP',proof.corner],['EP2',proof.departure]]) {
      const points=anchors.filter(a=>a.role===role);
      if (points.length!==1) throw Error('Incomplete bend');
      const {x,y,z}=points[0].point;
      if (!(Math.hypot(x-expected[0],y-expected[1],z-expected[2])<=0.02)) throw Error('Coordinate mismatch');
    }
    remaining.delete(index);
  }
  if (remaining.size) throw Error('Missing projected elbow');
}
