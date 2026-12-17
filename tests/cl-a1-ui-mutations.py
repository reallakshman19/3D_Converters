"""Deliberate defects against independent catalogue selection and source custody assertions."""
import os,pathlib,shutil,subprocess,tempfile,json
r=pathlib.Path(__file__).resolve().parents[1];p=pathlib.Path('converters/engineering-calculations/supports/cl-a1');filename='catalogue-selection.mjs'
mutants=[('wrong nominal filter','r.nps===nps','r.nps!==nps'),('cross-size selection','if(d&&d.nps!==selection.nps||o&&o.nps!==selection.nps)','if(false)'),('skip drawing application','if(d)next=applyDrawingGeometry(next,d,db,selection.arrangement)','if(false)next=applyDrawingGeometry(next,d,db,selection.arrangement)'),('wrong OD series','if(o)next=applyScheduleGeometry(next,o,db)','if(o)next=applyScheduleGeometry(next,db.schedule.find(v=>v.nps===o.nps),db)'),('historical trial changes geometry','return {...band,mu:h.mu,empirical:', 'return {...band,geometry:{...band.geometry,radius:h.od/2},mu:h.mu,empirical:'),('historical trial applies torque','pinstall:h.pinstall,referenceId:h.id','pinstall:h.pinstall,groups:[{actualTorque:h.torqueRounded},{}],referenceId:h.id'),('hardware overwrites manual fit','const fit={...band.actualFit}','const fit={}')]
results=[]
for name,old,new in mutants:
 with tempfile.TemporaryDirectory() as d:
  q=pathlib.Path(d);shutil.copytree(r/p,q/p);(q/'tests').mkdir();shutil.copy(r/'tests/cl-a1-ui-catalogue.test.mjs',q/'tests');f=q/p/filename;s=f.read_text();assert old in s;f.write_text(s.replace(old,new,1));proc=subprocess.run(['node','--test','tests/cl-a1-ui-catalogue.test.mjs'],cwd=q,env=os.environ,capture_output=True,text=True,timeout=20);detected=proc.returncode!=0;results.append({'name':name,'detected':detected});print(name,detected,flush=True)
assert all(v['detected'] for v in results),results
print(json.dumps(results))
