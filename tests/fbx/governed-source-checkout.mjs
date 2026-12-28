// The archive was qualified with Git for Windows. Reconstruct only its text
// checkout in a private directory. Keep the working scripts executable on Linux.
import {mkdtemp, readFile, mkdir, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {UFBX_BUILD_SOURCE_FILES} from '../../tabs/model-converters/converters/fbx/ufbx-provenance.js';
import {calculateUfbxSourceIdentity, calculateUfbxBuildSourceIdentity} from '../../scripts/fbx/qualify-ufbx-wasm.mjs';

export async function governedSourceHashes(){
  const root = await mkdtemp(join(tmpdir(),'ufbx-source-'));
  try {
    for(const name of UFBX_BUILD_SOURCE_FILES){
      const bytes=await readFile(new URL('../../'+name,import.meta.url));
      const dest=join(root,name);
      await mkdir(dirname(dest),{recursive:true});
      await writeFile(dest,bytes.toString('latin1').replace(/\r?\n/g,'\r\n'),'latin1');
    }
    const script=await readFile(join(root,'scripts/fbx/build-ufbx-wasm.sh'));
    return {source:await calculateUfbxSourceIdentity(root),
      build:await calculateUfbxBuildSourceIdentity(root),script:createHash('sha256').update(script).digest('hex')};
  } finally {await rm(root,{recursive:true,force:true});}
}
