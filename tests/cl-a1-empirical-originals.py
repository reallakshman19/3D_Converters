"""Independent source custody and cached-cell comparison, no owner records in repo.
Set CL_A1_SOURCE_DIR to original local source directory, CL_A1_B1_SOURCE to JSON.
No workbook edits and no private values in summary.
"""
import hashlib, importlib.util, json, math, os, pathlib, zipfile, xml.etree.ElementTree as ET
root=pathlib.Path(os.environ['CL_A1_SOURCE_DIR']); db=json.loads(pathlib.Path(os.environ['CL_A1_B1_SOURCE']).read_text());files={s['id']:root/s['fileName'] for s in db['sources']}
for s in db['sources']:assert hashlib.sha256(files[s['id']].read_bytes()).hexdigest()==s['sha256'],s['id']
ns={'x':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
def sheet(path,name):
 with zipfile.ZipFile(path) as z:
  strings=[''.join(v.itertext()) for v in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('x:si',ns)]
  out={}
  for c in ET.fromstring(z.read('xl/worksheets/'+name+'.xml')).findall('.//x:c',ns):
   v=c.findtext('x:v',None,ns);t=c.get('t');out[c.get('r')]=strings[int(v)] if t=='s' and v is not None else float(v) if v is not None and t not in ['str','e','s','b'] else v
  return out
near=lambda a,b: isinstance(a,(int,float)) and isinstance(b,(int,float)) and math.isclose(a,b,rel_tol=1e-10,abs_tol=1e-8)
a=sheet(files['torque-a2'],'sheet8'); sch=sheet(files['torque-a2'],'sheet9');modern=sheet(files['structural-a1'],'sheet8');count=0;physical=0
for h in db['historical']:
 col=h['column'];v=lambda r:a[col+str(r)]
 for row,key in {11:'od',18:'width',20:'count',21:'pmax',22:'pmin',26:'normalMax',27:'normalMin',29:'mu',31:'frictionMax',32:'frictionMin',36:'pinstall',38:'groupArea',39:'bolt',41:'groupForce',42:'stress',44:'torqueExact',46:'torqueRounded',47:'stressRounded'}.items():assert near(v(row),h[key]),(col,key);count+=1
 lookup=next(q for q in db['schedule'] if q['id']==h['lookupScheduleId']);assert near(sch[lookup['locator'].split('!')[1]],v(11));count+=1
 D,b,p1,p2,mu,pi,area,d=v(11),v(18),v(22),v(21),v(29),v(36),v(38),v(39);C=math.pi*D*b;F=D*b*pi;K=db['historicalBasis']['nutFactor'];T=K*F*d/1000;roundT=5*math.ceil(T/5)
 for value,cell in [(C*p1,27),(C*p2,26),(mu*C*p1,32),(mu*C*p2,31),(F,41),(F/area,42),(T,44),(roundT,46),(10*math.ceil(1000*roundT/(K*d*area)/10),47)]:assert near(value,v(cell)),(col,cell);physical+=1
spec=importlib.util.spec_from_file_location('biff',pathlib.Path(__file__).with_name('cl-a1-empirical-biff.py'));mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
raw=mod.workbook_stream(files['legacy-xls']);ss=dict(mod.sheets(raw));st=mod.numeric_cells(raw,ss['Clamped Shoe p3&4']);fr=mod.numeric_cells(raw,ss['Clamped Shoe p1&2']);legacy=0
for col,h in zip(range(15,24),db['legacy']):
 for field,r in {'A':16,'B':15,'D':17,'T':14,'height':18,'weldLeg':19,'vertical':21,'axial':22,'lateral':23,'allow':29}.items():assert near(st[(r,col)]['v'],h['inputs'][field]);legacy+=1
 for field,r in {'od':11,'bandWidth':18,'pmin':22,'mu':29}.items():assert near(fr[(r,col)]['v'],h['inputs'][field]);legacy+=1
 for field,r in {'weldAxial':44,'weldLateral':45,'attachmentAxial':60,'attachmentLateral':61,'weldZx':32,'weldZy':33,'weldArea':34,'attachmentZx':48,'attachmentZy':49,'attachmentArea':50,'longitudinalStress':51,'circumferentialStress':52,'compressionStress':53}.items():assert near(st[(r,col)]['v'],h['cached'][field]);legacy+=1
 assert near(fr[(32,col)]['v'],h['cached']['friction']);legacy+=1
for x in db['structuralErrors']:assert modern[x['cell']]==x['value'] and str(x['value']).startswith('#')
print(json.dumps({'originalFileHashes':len(db['sources']),'historicalCachedAndLookupCells':count,'independentFormulaChecks':physical,'legacyOriginalCells':legacy,'retainedErrorCells':len(db['structuralErrors']),'invalidModernRows':len(db['historicalStructural'])},indent=2))
