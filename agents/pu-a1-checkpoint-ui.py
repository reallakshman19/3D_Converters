"""Actual UI pause/export/reopen/resume journeys. Explicit analytical fixtures, no physical claims."""
import copy,json
from pathlib import Path
from playwright.sync_api import sync_playwright
APP=Path("converters/engineering-calculations/supports/pu-a1-r10.html")
OUT=Path("pu-a1-external-benchmark-evidence")
OUT.mkdir(exist_ok=True)
FIX=json.loads(Path("converters/engineering-calculations/common-fea/history-fixture.json").read_text())
checks=[];journeys=[];errors=[]
def check(id,passed,detail=None):
    checks.append(dict(id=id,passed=bool(passed),detail=detail))
def save():
    data=dict(scope="Actual Chromium user controls and downloads; no mocked worker or physical claims",journeys=journeys,checks=checks,errors=errors,passed=sum(c["passed"] for c in checks),total=len(checks))
    (OUT/"checkpoint-ui.json").write_text(json.dumps(data,indent=2))
    return data
def load(page,obj):
    page.locator("#rg-file").set_input_files({"name":"case.json","mimeType":"application/json","buffer":json.dumps(obj).encode()})
    page.wait_for_function("document.getElementById('rg-file').value===''")
    page.locator("#rg-tab-4").click()
def download(page,selector,name):
    with page.expect_download(timeout=120000) as d: page.locator(selector).click()
    p=OUT/name;d.value.save_as(p)
    return json.loads(p.read_text())
def execute(page,selector):
    page.locator(selector).click()
    page.wait_for_function("document.getElementById('rg-run').disabled===false && /Finished|Paused at accepted stage/.test(document.getElementById('rg-progress').textContent)",timeout=120000)
def norm(r): return {k:r.get(k) for k in ["status","steps","energy","cutbacks","final"]}
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,args=["--no-sandbox"])
    page=b.new_page(viewport={"width":1440,"height":1000},accept_downloads=True)
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.set_content(APP.read_text(),wait_until="load")
    page.locator("#rg-main-tab").click();page.locator("#rg-new").click()
    base=page.evaluate("RGWorkspace.getCase()")
    design=page.evaluate("JSON.stringify(RGWorkspace.designSnapshot().portProvenance.raw)")
    pl=page.evaluate("JSON.stringify(PLWorkspace.getCase())")
    for label,opt in [("balanced",{}),("unequal",{"forces":[1500,2500]}),("exchanged",{"forces":[2500,1500]}),("frictionless",{"mu":0}),("reversal",{"mu":.3}),("rigid",{"rigid":True})]:
        q=copy.deepcopy(base)
        for k in ["geometry","materials","preload","loads","contact","analysis"]: q[k].update(copy.deepcopy(FIX[k]))
        q["analysis"]["segments"]=8
        if "forces" in opt:q["preload"]["left_N"],q["preload"]["right_N"]=opt["forces"]
        if "mu" in opt:
            q["contact"]["muUpper"]=q["contact"]["muLower"]=opt["mu"];q["loads"].update(mode="rotation",vertical_kN=.05,reverse="yes");q["analysis"]["maxAngle_deg"]=.05
        if opt.get("rigid"):q["geometry"]["memberModel"]="Rigid reference"
        load(page,{"case":q});page.locator("#rg-pause-stage").select_option("");execute(page,"#rg-run")
        full=download(page,"#rg-export",label+"-full.json")["result"]
        for stage in (["Gravity","Rotation","Unload"] if "mu" in opt else ["Gravity"]):
            jid=label+"-"+stage
            load(page,{"case":q});page.locator("#rg-pause-stage").select_option(stage);execute(page,"#rg-run")
            paused=download(page,"#rg-export",jid+"-paused.json")
            cp=paused["result"].get("checkpoint")
            check(jid+"-paused",bool(cp and paused["result"]["status"]=="Paused at accepted stage" and cp["payload"]["completed"][-1]==stage))
            load(page,paused)
            check(jid+"-reopen",page.locator("#rg-resume").is_enabled() and page.locator("#rg-save-checkpoint").is_enabled())
            saved=download(page,"#rg-save-checkpoint",jid+"-checkpoint.json")
            check(jid+"-resave",saved["result"]["checkpoint"]==cp)
            load(page,saved);page.locator("#rg-pause-stage").select_option("")
            execute(page,"#rg-resume");resumed=download(page,"#rg-export",jid+"-resumed.json")["result"]
            check(jid+"-exact",bool(resumed.get("checkpointReplay",{}).get("ok") and norm(resumed)==norm(full)),resumed.get("checkpointReplay"))
            check(jid+"-display","Saved state equilibrium verified and resumed." in page.locator("#rg-result").inner_text())
            journeys.append(dict(id=jid,steps=len(resumed.get("steps",[])),status=resumed.get("status"),verification=resumed.get("checkpointReplay")))
            if jid=="reversal-Rotation":page.locator("#rg-result").screenshot(path=str(OUT/"checkpoint-resumed.png"))
            save()
    # Real imported checkpoint invalidation via a local mechanical input.
    load(page,saved);page.locator("#rg-tab-1").click()
    field=page.locator("#rg-loads-payload")
    if field.count():
        field.fill(str(float(field.input_value())+.001));field.dispatch_event("change")
        page.locator("#rg-tab-4").click();check("changed-input-invalidates",page.locator("#rg-resume").is_disabled())
    else:
        page.locator("#rg-tab-3").click();field=page.locator("#rg-analysis-segments");field.fill("10");field.dispatch_event("change");page.locator("#rg-tab-4").click();check("changed-input-invalidates",page.locator("#rg-resume").is_disabled())
    check("design-pl-isolation",design==page.evaluate("JSON.stringify(RGWorkspace.designSnapshot().portProvenance.raw)") and pl==page.evaluate("JSON.stringify(PLWorkspace.getCase())"))
    check("no-page-errors",not errors,errors)
    b.close()
data=save();print(json.dumps({k:v for k,v in data.items() if k!="journeys"}))
if data["passed"]!=data["total"]:raise SystemExit("Checkpoint UI evidence needs investigation")
