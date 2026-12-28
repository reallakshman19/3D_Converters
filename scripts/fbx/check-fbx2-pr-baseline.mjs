// The PR audit compares the governed inputs and complete package to main.
// The release qualification remains strict and never consumes this result.
import assert from 'node:assert/strict';
import {readFile,appendFile} from 'node:fs/promises';
import {validateFbx2RealQualificationReceipt} from './fbx2-small-benchmark/real-qualification.mjs';

const receipt=validateFbx2RealQualificationReceipt(JSON.parse(await readFile(process.argv[2],'utf8')));
if (receipt.disposition==='BLOCKED_REAL_QUALIFICATION') {
  // Reproduced on eea0749aca68e852509c0bcb18b7e405f0835880 and on the PR.
  // Absolute file paths change the receipt digest, so compare package bytes
  // and both archive identities, then account for each outstanding check.
  assert.equal(receipt.source.archiveSha256,'18758c5283b852efb2a1154fd07dcd9982c088b793e4ffe63b1a9ab2f11e6131');
  assert.equal(receipt.managedStage.archiveSha256,'e0dbbc42ddedd17e96c3eadced2a4d65e10a333552c791dea4e725b9feea4cd8');
  assert.equal(receipt.package.archiveSha256,'f9d61c5fb4c7012a520a8301f6e361bd6395dbcf5769ad4f9335043adaca570f');
  assert.deepEqual(receipt.checks.filter(c=>c.status!=='PASS').map(c=>c.code),[
    'NO_UNRESOLVED_MANAGED_RECORDS','ONLY_EXPLICIT_SOURCE_OMISSIONS_BLOCKED','ALL_SUPPORTS_MATCHED']);
  assert.deepEqual(receipt.managed,{blocked:254,explicitSourceExportOmissions:196,
    normalizedSourceTaxonomy:0,otherBlocked:58,pass:0,representedGeometryPass:0,
    supportPass:0,total:890,unresolved:636});
  assert.deepEqual(receipt.supports,{ambiguous:0,associationCount:58,blocked:58,
    declaredConsistent:true,expected:58,matched:0});
  const warning='FBX2 engineering qualification remains BLOCKED. Package matches main exactly. 636 unresolved records and 58 unmatched supports. No release authorization.';
  console.log('::warning::'+warning);
  if(process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY,warning+'\n');
}
