from pathlib import Path
import os,subprocess,shutil,tempfile
R=Path(__file__).resolve().parents[1];P=Path('converters/engineering-calculations/supports/cl-a1');t='tests/cl-a1-r09-readiness.test.mjs'
mutations=[
 ('weld gated by missing allowable','weld-group.mjs','if(!Array.isArray(segments)||!segments.length)','if(!positive(allow)||!Array.isArray(segments)||!segments.length)'),
 ('plate gated by missing allowable','empirical-section.mjs','if(!config||!finite(config.z))','if(!config||!pos(config.allow)||!finite(config.z))'),
 ('null combined limit treated as zero utilization','empirical-combined-section.mjs','lowerBound/config.allow:null','lowerBound/config.allow:0'),
 ('omit drawing companion','design-basis.mjs','state.bands.push(b);','/* omit companion */'),
 ('copy measured force','design-basis.mjs','refreshLinkedBand(b,db);\n}', 'refreshLinkedBand(b,db);b.empirical.groups[0].actualForce=first.empirical.groups[0].actualForce;\n}'),
 ('incorrect historical geometry','design-basis.mjs','width:w,depth:d,web:t,','width:w,depth:d*2,web:t,'),
 ('overwrite existing structural configuration','design-basis.mjs','if(state.empiricalPlate?.plates?.length||state.welds?.length||state.shoeTemplate?.type)return false;','/* overwrite */'),
 ('optional blank entered section evaluated','empirical-design.mjs','Object.values(c.section??{}).some(v=>v!=null)?deps.sectionStress(reactions,c.section):null','deps.sectionStress(reactions,c.section??{})'),
 ('project profile overwrites existing values','design-basis.mjs','if(o[key]==null){markManual(b,k,v);count++;}','{markManual(b,k,v);count++;}')]
# The width mutation must be observable against independently extracted source width.
mutations[5]=('incorrect historical weld throat','design-basis.mjs','throat:.7*leg,','throat:.7*leg*2,')
for name,fn,a,b in mutations:
 with tempfile.TemporaryDirectory() as d:
  root=Path(d);shutil.copytree(R/P,root/P);(root/'tests').mkdir();shutil.copy(R/t,root/t);p=root/P/fn;s=p.read_text();assert s.count(a)==1,(name,s.count(a));p.write_text(s.replace(a,b,1));r=subprocess.run(['node','--test',str(root/t)],capture_output=True,text=True,env=os.environ);assert r.returncode!=0,name;print(name,'DETECTED',flush=True)
