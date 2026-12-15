from pathlib import Path
import os,subprocess,tempfile,shutil,json
root=Path(__file__).resolve().parents[1];module=Path('converters/engineering-calculations/supports/cl-a1/linked-inputs.mjs');base=(root/module).read_text()
mutants={
 'wrong-series':('a.od.find(r=>r.series===l.series)','a.od[0]'),
 'overwrite-manual':('if(!validPaths.has(path)||l.manual[path])return;','if(!validPaths.has(path))return;'),
 'stale-missing-width':("['geometry.width',d?.width]","['geometry.width',d?.width??b.geometry.width]"),
 'pressure-overwrites-geometry':('for(const p of pressurePaths)linked(b,p,get(next,p));','for(const p of pressurePaths)linked(b,p,get(next,p));b.geometry.width=h.record.width;'),
 'copy-measured-force':('for(const k of splitKeys)g[1][k]=g[0][k]??null;continue;','for(const k of splitKeys)g[1][k]=g[0][k]??null;g[1].actualForce=g[0].actualForce;continue;'),
 'wrong-thread-area':('d-.9382*p','d-.5*p'),
 'wrong-material-series':("family==='CuNi'?'cuni-90-10'", "family==='CuNi'?'metallic-b36'"),
 'reset-does-not-unlink-override':('delete l.manual[path];delete l.expected[path];refreshLinkedBand','delete l.expected[path];refreshLinkedBand'),
}
results=[]
with tempfile.TemporaryDirectory() as t:
 t=Path(t);shutil.copytree(root/'converters',t/'converters');(t/'tests').mkdir();shutil.copy(root/'tests/cl-a1-r04-linked.test.mjs',t/'tests');p=t/module
 for name,(a,b) in mutants.items():
  assert base.count(a)==1,(name,base.count(a));p.write_text(base.replace(a,b));r=subprocess.run(['node','--test','tests/cl-a1-r04-linked.test.mjs'],cwd=t,env=os.environ,capture_output=True,text=True);detected=r.returncode!=0 and 'AssertionError' in r.stdout;results.append({'mutant':name,'detected':detected});print(name,detected,flush=True);assert detected,r.stdout+r.stderr
print(json.dumps(results))
