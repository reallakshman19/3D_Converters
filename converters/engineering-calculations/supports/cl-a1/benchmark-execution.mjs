import {solveInverseDemand} from './inverse-demand.mjs';
import {solveAnnulus,workerProgram} from './continuum-fea.mjs';
import {solveSplit,splitWorkerProgram} from './split-continuum.mjs';
import {solveContact,contactWorkerProgram} from './contact-continuum.mjs';
import {solveFriction,frictionWorkerProgram} from './friction-continuum.mjs';
import {solveVector,vectorWorkerProgram} from './vector-friction.mjs';
import {solveLocal,localWorkerProgram} from './local-continuum.mjs';
import {solveJoint,jointWorkerProgram} from './joint-continuum.mjs';
import {solvePenaltyStudy,solveAugmentedInstallation,penaltyWorkerProgram} from './penalty-study.mjs';
import {solveAugmentedVector,augmentedVectorWorkerProgram} from './augmented-vector.mjs';
import {solveConstrainedVector,constrainedVectorWorkerProgram} from './constrained-vector.mjs';
import {compareCase} from './empirical-fea-report.mjs';
const simple={annulus:[solveAnnulus,workerProgram],split:[solveSplit,splitWorkerProgram],normal:[solveContact,contactWorkerProgram],friction:[solveFriction,frictionWorkerProgram],vector:[solveVector,vectorWorkerProgram],local:[solveLocal,localWorkerProgram],joint:[solveJoint,jointWorkerProgram]};
export function solveCase(f){const c=f.input,s=f.settings??{};if(simple[f.module])return simple[f.module][0](c);switch(f.module){case 'penalty':return solvePenaltyStudy(c,f.pairs);case 'installation':return solveAugmentedInstallation(c,s.tol,s.forceTol,s.maxUpdates);case 'augmented':return solveAugmentedVector(c,s.tol,s.forceTol,s.maxUpdates);case 'constraint':if(f.validation?.kind==='inverse-demand')return solveInverseDemand(c,s,f.validation.inverse,solveConstrainedVector);return solveConstrainedVector(c,s.tol,s.forceTol,s.maxUpdates,s.stickTol,s.coneTol,s.relaxation,f.validation?.adaptive??null,f.validation?.forceControl??null);default:throw Error('Unknown benchmark module');}}
export function workerCase(f){if(simple[f.module])return [simple[f.module][1](),f.input];const p={c:f.input,...f.settings};if(f.module==='penalty')return [penaltyWorkerProgram(),{...p,kind:'study',pairs:f.pairs}];if(f.module==='installation')return [penaltyWorkerProgram(),{...p,kind:'installation'}];if(f.module==='augmented')return [augmentedVectorWorkerProgram(),{...p,kind:'single'}];if(f.module==='constraint')return [constrainedVectorWorkerProgram(),{...p,kind:f.validation?.kind==='inverse-demand'?'inverse':'single',inverse:f.validation?.inverse,adaptive:f.validation?.adaptive??null,forceControl:f.validation?.forceControl??null}];throw Error('Unknown module');}
export function replayCase(f){try{return compareCase(f,solveCase(f));}catch(e){return {id:f.id,module:f.module,name:f.name,source:f.source,inputs:f.input,complete:false,metrics:[],error:e.message};}}
