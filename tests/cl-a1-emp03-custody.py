"""Compare independently transcribed drawing table and exact raw OD workbook cells.
Usage: source-dir, EMP02 JSON, reviewed private transcription JSON, output JSON.
No edits to the original sources and no private dimensions in repository.
"""
import hashlib,json,pathlib,sys,zipfile,xml.etree.ElementTree as ET
from fractions import Fraction
root,old,review,out=map(pathlib.Path,sys.argv[1:]);db=json.loads(old.read_text());v=json.loads(review.read_text());sources={s['id']:s for s in db['sources']}
for s in sources.values():assert hashlib.sha256((root/s['fileName']).read_bytes()).hexdigest()==s['sha256']
keys=['nps','v200','v400','torque','structureLength','sleeperLength','width','thickness','C','D','E','F','hole','bolt','length']
drawing=[]
for values in v['rows']:
 r=dict(zip(keys,values));d=next(x for x in db['drawing'] if x['nps']==r['nps']);assert all(d[k]==r[k] for k in keys);drawing.append({'id':d['id'],**r})
assert len(drawing)==len(db['drawing'])==20
ns={'x':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
with zipfile.ZipFile(root/sources['torque-a2']['fileName']) as z:
 ss=[''.join(t.text or '' for t in x.findall('.//x:t',ns)) for x in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('x:si',ns)];cells={}
 for c in ET.fromstring(z.read('xl/worksheets/sheet9.xml')).findall('.//x:c',ns):
  val=c.findtext('x:v',None,ns);cells[c.get('r')]=ss[int(val)] if c.get('t')=='s' and val is not None else val
schedule=[]
for s in db['schedule']:
 loc=s['locator'].split('!')[1];row=loc[1:];nps=cells['B'+row].replace('"','').strip().replace('-',' ');size=float(sum(Fraction(x) for x in nps.split()))
 assert float(cells[loc])==s['od'] and float(cells['A'+row])==s['dn'] and size==s['nps'] and s['series']==('metallic-b36' if loc[0]=='C' else 'cuni-90-10'),(s,cells['B'+row]);schedule.append({k:s[k] for k in ['id','locator','nps','dn','series','od']})
assert len(schedule)==52
with zipfile.ZipFile(root/sources['structural-a1']['fileName']) as z:
 for s in v['sketches']:
  assert hashlib.sha256(z.read(s['member'])).hexdigest()==s['sha256']
db['geometryAudit']={'schema':'CL-A1.geometry-audit.v1','drawingSourceId':'drawing-r02','drawingSha256':sources['drawing-r02']['sha256'],'structuralSourceId':'structural-a1','structuralSha256':sources['structural-a1']['sha256'],'scheduleSourceId':'torque-a2','scheduleSha256':sources['torque-a2']['sha256'],'drawingRows':drawing,'scheduleRows':schedule,'sketches':v['sketches'],'notes':v['notes']};out.write_text(json.dumps(db,indent=2));print(json.dumps({'hashes':len(sources),'drawingFields':len(drawing)*len(keys),'scheduleFields':len(schedule)*5,'sketches':len(v['sketches'])}))
