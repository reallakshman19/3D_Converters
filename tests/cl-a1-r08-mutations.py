from pathlib import Path
import os,subprocess,shutil,tempfile
R=Path(__file__).resolve().parents[1];P=Path('converters/engineering-calculations/supports/cl-a1');t='tests/cl-a1-r08-strength.test.mjs'
mutations=[
 ('wrong M12 coarse pitch','bolt-strength-reference.mjs','[12,1.75]','[12,1.5]'),
 ('gross shank instead of threaded area','linked-inputs.mjs','(d-.9382*p)**2','d**2'),
 ('historical criterion promoted to actual allowable','installation-targets.mjs','const utilization=stress!==null&&pos(q.allow)?stress/q.allow:null;','const utilization=stress!==null?stress/(q.allow??criterion):null;'),
 ('wrong historical denominator','installation-targets.mjs','ratio:stress===null?null:stress/criterion','ratio:stress===null?null:stress/(criterion*2)'),
 ('overwrite manual pitch','linked-inputs.mjs','linked(b,pitchPath,ref);','delete l.manual[pitchPath];linked(b,pitchPath,ref);'),
 ('invent unsupported pitch','bolt-strength-reference.mjs','pitch.get(d)??null','pitch.get(d)??1.75'),
 ('overwrite measured force on profile application','installation-profiles.mjs','const q=b.empirical.groups[i],g=v.groups[i];','const q=b.empirical.groups[i],g=v.groups[i];q.actualForce=0;'),
 ('ignore explicit screening off','linked-inputs.mjs','l.historicalStrengthScreen?historicalStrengthReference(db):null','historicalStrengthReference(db)')]
# The final mutation needs to defeat both the screen flag and retained-reference deletion.
mutations[-1]=('ignore explicit screening off','installation-targets.mjs','b.linkedInputs?.historicalStrengthScreen===true?b.linkedInputs.historicalStrengthReference:null','b.linkedInputs?.historicalStrengthReference??{limit:225,sourceId:"trial",sha256:"invalid"}')
for name,fn,a,b in mutations:
 with tempfile.TemporaryDirectory() as d:
  root=Path(d);shutil.copytree(R/P,root/P);(root/'tests').mkdir();shutil.copy(R/t,root/t);p=root/P/fn;s=p.read_text();assert s.count(a)==1,(name,s.count(a));p.write_text(s.replace(a,b,1));r=subprocess.run(['node','--test',str(root/t)],capture_output=True,text=True,env=os.environ);assert r.returncode!=0,name;print(name,'DETECTED',flush=True)
