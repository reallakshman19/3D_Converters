import {retainReviewGeometry} from './partial-review.js';
// Separate a usable source-route review from engineering release. Do not
// replace a missing wall with a physical section or suppress a release error.
import {projectReviewBends} from './review-bends.js';
import {validateUxmlDocument} from '../../vendor/UxmlValidationGate.js';
import {problems} from '../../vendor/uxml-axes/uxml-axes.mjs';
const WALL_CODES=new Set(['SECTION_NOT_STATED','REDUCER_OUTLET_SECTION_MISSING','BRANCH_SECTION_MISSING']);
const REVIEW_CODES=new Set([...WALL_CODES,'BEND_LEG_NOT_QUALIFIED']);
const CARRIER_REVIEW_CODES=new Set([...REVIEW_CODES,'INCOMPLETE_COMPONENT_PORTS','CARRIER_BEND_PORTS_UNRESOLVED',
  'CONDENSED_GEOMETRY_REVIEW','UNRESOLVED_BRANCH_PORT','CARRIER_SUPPORT_SUBTOLERANCE','CARRIER_ROUTE_GAP','CARRIER_SUPPORT_HOST_UNRESOLVED','RESTRAINT_NOT_REPRESENTABLE']);
const missing=wall=>wall==null||wall===0;
function sectionValidForReview(od,wall){return Number.isFinite(od)&&od>0&&(missing(wall)||Number.isFinite(wall)&&wall>0&&wall*2<od);}
function reviewSections(c){
  const g=c.derived?.engineeringGeometry;
  if(c.type==='SUPPORT'||c.type==='UNKNOWN')return true;
  if(!sectionValidForReview(g?.odMm,g?.wallThicknessMm))return false;
  if(c.type==='TEE'||c.type==='OLET')return sectionValidForReview(g.branchOdMm,g.branchWallThicknessMm);
  if(c.type==='REDUCER')return sectionValidForReview(g.reducerSmallOdMm,g.reducerSmallWallThicknessMm);
  return true;
}
function reviewKind(result,errors){
  if(!result.doc?.segments.length||!result.doc.components.every(reviewSections))return null;
  if(errors.some(d=>WALL_CODES.has(d.code))&&errors.every(d=>REVIEW_CODES.has(d.code)))return 'MISSING_WALL';
  const carrierBranches=new Set(result.doc.components.filter(c=>c.rawAttributes['PSI116-EXPLICIT-CARRIER']).map(c=>c.pipelineRef));
  if(result.doc.pipelines.every(p=>carrierBranches.has(p.id))&&errors.some(d=>!REVIEW_CODES.has(d.code))&&
    errors.every(d=>CARRIER_REVIEW_CODES.has(d.code)))return 'PARTIAL_CARRIER';
  return null;
}
function withholdSection(c,partial){
  const g=c.derived?.engineeringGeometry;
  if(!g||c.type==='SUPPORT'||c.type==='UNKNOWN')return;
  // No stress-ready section in a partial route. Preserve the original
  // physical dimensions separately; zero is a withheld review value.
  if(partial)c.rawAttributes['PSI116-REVIEW-SOURCE-SECTION']={...structuredClone(g),odMm:c.rawAttributes['PSI116-ORIGINAL-OD']??g.odMm};
  if(partial||missing(g.wallThicknessMm)){
    g.wallThicknessMm=0;
    c.rawAttributes['WALL-THICKNESS']=0;
    c.rawAttributes['WALL-SPEC-UNAVAILABLE']=true;
  }
  for(const prop of ['branchWallThicknessMm','reducerSmallWallThicknessMm'])
    if(Object.hasOwn(g,prop)&&(partial||missing(g[prop])))g[prop]=0;
}
export function geometryReview(result,{recover=false}={}) {
  const errors=result.diagnostics.filter(d=>d.severity==='error'),kind=reviewKind(result,errors)??(recover&&errors.length&&result.doc?.segments.length&&
    !errors.some(d=>d.code==='XML_TO_UXML_REJECTED')?'PARTIAL_SOURCE':null);
  if(!kind)return null;
  const doc=structuredClone(result.doc);
  const recovering=kind==='PARTIAL_SOURCE';
  if(recovering&&!retainReviewGeometry(doc))return null;
  const partial=recovering||kind==='PARTIAL_CARRIER';
  const reconstructed=errors.some(d=>d.code==='CONDENSED_GEOMETRY_REVIEW');
  const message=recovering?'GEOMETRY REVIEW ONLY — '+doc.segments.length+' spans retained. Check unresolved connections, sections and fittings. Working walls withheld. '+(doc.header.reviewLengthUnit?'Missing units assumed '+doc.header.reviewLengthUnit+'. ':'')+'No stress-analysis release.':reconstructed?'GEOMETRY REVIEW ONLY — condensed source fittings reconstructed from witnessed geometry; unresolved terminal and restraint details remain. Working walls withheld (0 mm); source sections retained separately. No stress-analysis release. See audit.':partial?'GEOMETRY REVIEW ONLY — incomplete carrier route, fittings and supports unresolved. Working walls withheld (0 mm); stated source dimensions retained separately. No stress-analysis release. See audit for every omission.':
    'GEOMETRY REVIEW ONLY — missing source wall thickness is explicitly 0 mm (unavailable), not a physical section. No stress-analysis release. Review source elbows and resolve all audit errors before analysis.';
  doc.header={...doc.header,purpose:'geometry-review-only',analysisRelease:'BLOCKED',reviewKind:kind,notes:message};
  for(const c of doc.components){
    c.rawAttributes['PSI116-ANALYSIS-HOLD']=message;
    withholdSection(c,partial);
  }
  if(!partial)projectReviewBends(doc);
  doc.diagnostics.push({severity:'warning',code:'GEOMETRY_REVIEW_ONLY',message,sourceRecords:[]});
  if(validateUxmlDocument(doc).blockers.length||problems(doc).length||(!recovering&&doc.segments.some(s=>s.length<=1)))return null;
  doc.diagnostics=doc.diagnostics.map(d=>d.severity==='error'?{...d,severity:'warning',sourceSeverity:'error'}:d);
  return doc;
}
