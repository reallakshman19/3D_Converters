"""PR458 browser evidence; real UI, real workers, actual downloaded bytes."""
import copy, csv, hashlib, io, json, os, pathlib, traceback
from playwright.sync_api import sync_playwright

OUT=pathlib.Path("pu-a1-browser-evidence")
OUT.mkdir(exist_ok=True)
URL="http://127.0.0.1:8765/converters/engineering-calculations/supports/pu-a1-r10.html"
SOURCE=pathlib.Path("converters/engineering-calculations/supports/pu-a1-r10.html")
data=SOURCE.read_bytes()
report={"git_blob":hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest(),"figures":[],"paths":[],"other_modes":[],"errors":[]}
def require(condition, msg):
    if not condition: raise AssertionError(msg)
def download(page, selector, name):
    with page.expect_download(timeout=30000) as event:
        page.locator(selector).click()
    path=OUT/name
    event.value.save_as(path)
    return path
def case_hash(page, case):
    return page.evaluate("""raw=>{const s=JSON.stringify(JSON.parse(raw));let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16).padStart(8,'0')}""",json.dumps(case))
def verify_import(page, case):
    expected=case_hash(page,case)
    page.wait_for_function("h=>RGWorkspace.hash()===h && document.getElementById('rg-file').files.length===0",arg=expected,timeout=15000)
    actual=page.evaluate("RGWorkspace.getCase()")
    require(actual==case,"Imported case differs semantically from submitted case")
    require(page.evaluate("RGWorkspace.getResult()") is None,"Imported case retained an old result")
    return expected
def open_case(page, case):
    page.locator("#rg-file").set_input_files({"name":"case.json","mimeType":"application/json","buffer":json.dumps({"case":case}).encode()})
    return verify_import(page,case)
def configure(base,fit,model,wall,pressure,restraint,payload=.05,mesh=12):
    q=copy.deepcopy(base)
    q["geometry"].update(fit_mode=fit,memberModel=model,physical_bolts=1,nbolt=1,carrierWall=wall,carrierWidth=40,carrierHarmonics=32,carrierPi=pressure,carrierPo=0,carrierPressureEnds="Closed ends",carrierTemperature=80,carrierSpanLeft=1000,carrierSpanRight=1500,carrierBendingBC="Simply supported",carrierTorsionBC=restraint,carrierBaseN=500,carrierBaseMx=30000,carrierBaseMy=-10000,carrierBaseT=2000)
    q["materials"].update(E=200000,memberE=210000,memberSm=141,nu=.3,Sy=248.211263,Sm=148.9267578,density=7850,memberDensity=7850,washerSm=141,carrierE=200000,carrierNu=.3,carrierSm=120)
    q["preload"].update(method="force",force_kN=2,left_N=None,right_N=None,schedule="simultaneous",installFriction="frictionless")
    q["loads"].update(mode="payload",payload=payload,totalPayload=payload,positions=[350,500,750],weights=[100,0,0],gravity=9.80665,memberGravityFraction=1,plateGravityFraction=1,loadY=-q["geometry"]["carrier_od"]/2,vertical_kN=0,torque_kNm=0,direction="positive",reverse="no")
    q["contact"].update(muUpper=.6,muLower=.6,kn=1000,kt=1000,lowerKn=100000,lowerKt=100000,guideClearance_mm=0)
    q["analysis"].update(segments=mesh,steps=8 if mesh==24 else 4,iterations=80,forceTol=.001,minStep=1e-5,maxAngle_deg=1,rotationLimit_deg=.5,eventStep=.001,saturationLimit=.98,plateauTol_pct=2,plateauSpan_deg=.25)
    return q
def run_rg(page,q,label,partial=False):
    row={"label":label,"checks":{}}
    report["paths"].append(row)
    try:
        q=copy.deepcopy(q)
        q['caseId']='B5B-'+label
        row['phase']='import'
        row['inputHash']=open_case(page,q)
        row['phase']='calculate'
        page.locator("#rg-tab-4").click()
        page.locator("#rg-run").click()
        page.wait_for_function("!document.getElementById('rg-export').disabled",timeout=180000)
        row["phase"]="result export"
        j=json.loads(download(page,"#rg-export",label+".json").read_text())
        result=j["result"]; steps=result["steps"]; warnings=result["warnings"]
        row.update(status=result["status"],steps=len(steps),termination=result.get("termination"),last_payload=steps[-1]["payload_kN"] if steps else None)
        warning_panel=page.locator("#rg-result details").filter(has=page.locator("summary",has_text="Model and numerical warnings"))
        if warning_panel.count() and not warning_panel.first.evaluate("(e)=>e.open"):
            warning_panel.first.locator("summary").click()
        content=page.locator("#rg-result").inner_text()
        if label in ("b4-3-2-Both","b5-Fitted-Flexible-beam-baseline","low-preload"):
            page.screenshot(path=str(OUT/(label+"-result.png")))
        c=row["checks"]
        c["CF01"]=bool(steps) and max(s["forceError_N"] for s in steps)<=.05 and max(abs(s["momentError_Nmm"]) for s in steps)<=10
        c["CF02"]=all(not o or abs(s["leg_N"][i])<=q["analysis"]["forceTol"] for s in steps for i,o in enumerate(s["seatOpen"]))
        c["CF03"]=all(any(w.startswith("Carrier path: "+a+" First observed: ") for w in warnings) for s in steps for a in (s.get("carrierAudit") or {}).get("warnings",[])) and all(w in content for w in warnings if w.startswith("Carrier path:"))
        c["CF04"]=q["geometry"]["carrierWall"] is not None or all(not (s.get("carrierAudit") or {}).get(k) for s in steps for k in ("local","global","pressure"))
        c["CF05"]=q["geometry"]["carrierTorsionBC"]!="Unrestrained" or all(abs((s.get("carrierAudit") or {}).get("torque_Nmm",0))<.01 or not ((s.get("carrierAudit") or {}).get("global") or {}).get("combined") for s in steps)
        row["phase"]="CSV export"
        raw=download(page,"#rg-csv",label+".csv").read_text()
        records=list(csv.DictReader(io.StringIO(raw)))
        c["GF01"]=len(records)==len(steps) and all(json.loads(r["carrierAudit"])==s["carrierAudit"] and float(r["payload_kN"])==s["payload_kN"] for r,s in zip(records,steps))
        saved=json.loads(download(page,"#rg-save",label+"-case.json").read_text())
        c["GF02"]=saved["case"]==j["case"]
        page.locator("#rg-file").set_input_files(str(OUT/(label+".json")))
        row["phase"]="reopen"
        verify_import(page,saved["case"])
        c["GF03"]=page.evaluate("RGWorkspace.getResult()===null")
        c["GF04"]=result["status"]=="Completed selected path" if not partial else bool(steps) and (result["status"]=="Completed selected path" or any(result["termination"] in w for w in warnings))
        if label in ("b4-3-2-Both","b5-Fitted-Flexible-beam-baseline","low-preload"):
            page.locator("#rg-tab-4").click()
            page.screenshot(path=str(OUT/(label+"-reopened.png")))
        row["phase"]="complete"
        row["pass"]=all(c.values())
    except Exception as ex:
        row.update({"error":str(ex),"pass":False,"actualHash":page.evaluate("RGWorkspace.hash()"),"caseStatus":page.locator("#rg-case").inner_text()})
        page.screenshot(path=str(OUT/(label+"-error.png")))
        page.reload(wait_until="load")
        page.locator("#rg-main-tab").click()

with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,args=["--no-sandbox"])
    page=browser.new_page(viewport={"width":1440,"height":1000},accept_downloads=True)
    page.on("pageerror",lambda e:report["errors"].append(str(e)))
    page.goto(URL,wait_until="load")
    for width,height in ((1440,1000),(390,844)):
        page.set_viewport_size({"width":width,"height":height})
        page.locator("#a8equations-tab").click()
        for i in range(1,25):
            ident=f"{i:02d}"
            try:
                page.locator(f'.a8eqpick[data-eq="{ident}"]').click()
                article=page.locator("#EQ-"+ident)
                visible=article.is_visible() and page.locator(".a8eq:visible").count()==1
                diagrams=article.locator("svg").count()
                title=article.locator("h3").inner_text()
                article.screenshot(path=str(OUT/f"eq-{ident}-{width}.png"),timeout=15000)
                report["figures"].append({"id":ident,"width":width,"title":title,"diagrams":diagrams,"pass":visible and diagrams>0})
            except Exception as ex: report["figures"].append({"id":ident,"width":width,"error":str(ex),"pass":False})
    page.set_viewport_size({"width":1440,"height":1000})
    page.locator("#rg-main-tab").click()
    page.locator("#rg-new").click()
    base=json.loads(download(page,"#rg-save","base-case.json").read_text())["case"]
    for fit in ("Nominal","Fitted"):
        for model in ("Rigid reference","Flexible beam"):
            for kind in ("baseline","blank-wall","unrestrained","thin-wall","short-thread"):
                if model=="Rigid reference" and kind=="short-thread": continue
                q=configure(base,fit,model,None if kind=="blank-wall" else 3 if kind=="thin-wall" else 5,2,"Unrestrained" if kind=="unrestrained" else "Both restrained")
                if kind=="short-thread": q["geometry"]["engagement"]=3
                run_rg(page,q,"b5-"+fit+"-"+model.replace(" ","-")+"-"+kind)
    for wall in (3,5,8):
        for pressure in (0,2):
            for restraint in ("Left restrained","Both restrained"):
                q=configure(base,"Fitted","Flexible beam",wall,pressure,restraint,.15,24)
                run_rg(page,q,f"b4-{wall}-{pressure}-{restraint.split()[0]}")
    q=configure(base,"Fitted","Flexible beam",5,0,"Both restrained",.3,24)
    q["preload"]["force_kN"]=.9721716023621364
    q["analysis"].update(steps=8,iterations=60)
    q["contact"].update(muUpper=.3,muLower=.3)
    q["loads"]["positions"]=base["loads"]["positions"]
    q["loads"]["weights"]=base["loads"]["weights"]
    run_rg(page,q,"low-preload",True)
    for mode in ("empirical","present"):
        try:
            page.locator("#design-tab").click()
            page.locator("#calculationMode").select_option(mode)
            page.locator("#run").click()
            page.wait_for_function("!document.getElementById('run').disabled && !document.getElementById('download').disabled",timeout=180000)
            j=json.loads(download(page,"#download",mode+".json").read_text())
            report["other_modes"].append({"mode":mode,"keys":list(j),"pass":bool(j)})
        except Exception as ex: report["other_modes"].append({"mode":mode,"error":str(ex),"pass":False})
    try:
        page.locator("#pl-main-tab").click()
        page.locator("#pl-new").click()
        page.locator("#pl-tab-3").click()
        page.locator("#pl-run").click()
        page.wait_for_function("!document.getElementById('pl-export').disabled",timeout=180000)
        j=json.loads(download(page,"#pl-export","preload-scalar.json").read_text())
        report["other_modes"].append({"mode":"preload-scalar","keys":list(j),"pass":bool(j)})
    except Exception as ex: report["other_modes"].append({"mode":"preload-scalar","error":str(ex),"pass":False})
    browser.close()
(OUT/"receipt.json").write_text(json.dumps(report,indent=2))
print(json.dumps({"blob":report["git_blob"],"figures_pass":sum(r.get("pass",False) for r in report["figures"]),"figure_total":len(report["figures"]),"paths_pass":sum(r.get("pass",False) for r in report["paths"]),"path_total":len(report["paths"]),"other_modes":report["other_modes"],"page_errors":report["errors"],"failures":[r for r in report["paths"] if not r.get("pass",False)]},indent=2))
