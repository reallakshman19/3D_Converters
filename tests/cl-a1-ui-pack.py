from pathlib import Path
import json,hashlib,sys
p=Path(__file__).resolve().parents[1]/'converters/engineering-calculations/supports/cl-a1'
if len(sys.argv)!=3: raise SystemExit('Usage: python tests/cl-a1-ui-pack.py private-source.json output.html')
source=Path(sys.argv[1]);db=json.loads(source.read_text());assert db.get('schema')=='CL-A1.source.v1', 'Select a verified source authority library'
files={v.name:v.read_text() for v in sorted(p.glob('*.mjs'))}
script='''<script id="embedded-source-library" type="application/json">'''+source.read_text().replace('<','\\u003c')+'''</script><script type="module">\n(async()=>{const files='''+json.dumps(files,ensure_ascii=False).replace('<','\\u003c')+''';const urls=Object.create(null);function url(name){if(urls[name])return urls[name];if(!Object.hasOwn(files,name))throw Error('Missing module '+name);const code=files[name].replace(/(from\\s*['"])\\.\\/([^'"]+)(['"])/g,(_,a,b,c)=>a+url(b)+c);return urls[name]=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));}try{await import(url('workspace.mjs'));}catch(e){document.getElementById('output').textContent='Workspace could not start: '+e.message;console.error(e);}})();</script>'''
html=p.joinpath('index.html').read_text().replace('<script type="module" src="./workspace.mjs"></script>',script)
out=Path(sys.argv[2]);out.write_text(html);print(len(files),out.stat().st_size,hashlib.sha256(out.read_bytes()).hexdigest())
