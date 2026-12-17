import {mkdtempSync,cpSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const repo=dirname(dirname(fileURLToPath(import.meta.url))),mod='converters/engineering-calculations/supports/cl-a1/',entry='tests/cl-a1-b4c-continuous-connection.test.mjs';
const cases=[
 ['B4C-NC01','continuous-wall.mjs','return {n,grid,g,keep,K:condensed,','for(let i=0;i<keep.length/2;i++)for(let j=keep.length/2;j<keep.length;j++)condensed[i][j]=condensed[j][i]=0;return {n,grid,g,keep,K:condensed,','B4C_ORACLE_AXIAL_TRANSFER'],
 ['B4C-NC02','coupled-contact.mjs',',...wallAxialShape(wall,j,v.theta)','', 'B4C_ORACLE_WARPING_PROJECTION'],
 ['B4C-NC03','coupled-contact.mjs','if(wall)for(const block of m.wall.blocks)','if(false&&wall)for(const block of m.wall.blocks)','B4C_ORACLE_WALL_BALANCE'],
 ['B4C-NC04','coupled-contact.mjs','for(const p of m.patches)p.base=[project(p.axial,u),project(p.tangent,u)];','for(const p of m.patches)p.base=p.base;','B4C_ORACLE_INSTALL_REFERENCE'],
 ['B4C-NC05','shoe-network.mjs','force.slice(0,6).map(v=>-v)','force.slice(0,6)','B4C_ORACLE_MEMBER_END'],
 ['B4C-NC06','shoe-network.mjs','transfer(w,sub(offset,xyz(m.nodes[p.i])))','transfer(w,[0,0,0])','B4C_ORACLE_PORT_OFFSET'],
 ['B4C-NC07','shoe-network.mjs','row.stationWrenches?.find(v=>v.x===c.bands?.[j]?.local?.stationX)?.wrench','row.transferredWrench','B4C_ORACLE_PORT_ALLOCATION']
];
const run=root=>spawnSync(process.execPath,[join(root,entry)],{encoding:'utf8',timeout:40000});assert.equal(run(repo).status,0);
for(const [id,file,before,after,expected] of cases){const d=mkdtempSync(join(tmpdir(),'cl-a1-b4c-'));try{const dir=join(d,mod);mkdirSync(dirname(dir),{recursive:true});cpSync(join(repo,mod),dir,{recursive:true});mkdirSync(join(d,'tests'));for(const f of ['cl-a1-b3-fixtures.mjs','cl-a1-b4c-continuous-connection.test.mjs'])cpSync(join(repo,'tests',f),join(d,'tests',f));const p=join(dir,file),s=readFileSync(p,'utf8');assert.equal(s.split(before).length,2,id+' anchor');writeFileSync(p,s.replace(before,after));const r=run(d);assert.ok(r.status!==0&&!r.error&&r.stderr.includes(expected),id+' wrong failure: '+r.stderr.slice(0,1000));console.log(id+' DETECTED '+expected)}finally{rmSync(d,{recursive:true,force:true})}}
console.log(cases.length+'/'+cases.length+' targeted B4C mutants detected');
