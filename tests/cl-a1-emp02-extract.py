"""Read original OOXML without evaluating or changing broken formula cells.
Private source records remain outside the repository. Usage: source-dir, B1 JSON, output JSON.
"""
import hashlib,json,pathlib,sys,zipfile,xml.etree.ElementTree as ET
root,original,out=map(pathlib.Path,sys.argv[1:]);db=json.loads(original.read_text());s=next(x for x in db['sources'] if x['id']=='structural-a1');p=root/s['fileName'];assert hashlib.sha256(p.read_bytes()).hexdigest()==s['sha256']
ns={'x':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
with zipfile.ZipFile(p) as z:
 strings=[''.join(t.text or '' for t in v.findall('.//x:t',ns)) for v in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('x:si',ns)]
 cells={}
 for c in ET.fromstring(z.read('xl/worksheets/sheet8.xml')).findall('.//x:c',ns):
  v=c.findtext('x:v',None,ns);t=c.get('t');f=c.find('x:f',ns)
  if v is not None:v=strings[int(v)] if t=='s' else v if t in ('e','str','b') else float(v)
  cells[c.get('r')]={'cell':c.get('r'),'value':v,'formula':f.text if f is not None else None,'formulaAttributes':f.attrib if f is not None else None,'type':t}
def val(k):return cells[k]['value']
assert len([c for c in cells.values() if c['type']=='e'])==232
# Bind by recorded nominal designation, not row offset or inferred size equivalence.
geo={val('B'+str(r)):r for r in range(84,100)}
assert len(geo)==16
records=[]
for row in db['historicalStructural']:
 r=int(row['locator'].split('AQ')[1].split(':')[0]);g=geo[val('C'+str(r))];a=r+158;b=r+186;w=r+227
 assert val('C'+str(r))==val('B'+str(g))==val('C'+str(a))==val('B'+str(b))==val('C'+str(w))
 keys=['K12','K13','K14','K15','K16','K23','K24']+[c+str(r) for c in ['C','E','F','H','J','L','N','P','R','T','AQ','AR','AS','AT']]+[c+str(g) for c in ['B','D','G','K','L','P','Q','R','U','W','Y']]+[c+str(a) for c in ['C','E','F','I','M','O','Q','T','Y']]+[c+str(b) for c in ['B','D','E','G','I','K','M','O','Q','X']]+[c+str(w) for c in ['C','E','F','H','J','L','N','P','R','T','V','Y']]
 evidence={k:cells[k] for k in keys if k in cells}
 rec={'id':row['id'],'nps':row['nps'],'loadRow':r,'geometryRow':g,'axialRow':a,'combinedRow':b,'weldRow':w,'cells':evidence,'sourceSha256':s['sha256']}
 records.append(rec)
db['modernAudit']={'schema':'CL-A1.modern-audit.v1','sourceId':s['id'],'sourceSha256':s['sha256'],'records':records,'originalErrors':{'#REF!':37,'#VALUE!':195},'note':'Recorded gross area is not verified physical geometry. No inferred plate locations or weld lengths.'}
out.write_text(json.dumps(db,indent=2));print('16 exact source records; 232 original errors; 16 unique nominal row joins; cells',sum(len(r['cells']) for r in records))
