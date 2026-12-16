"""Actual Chromium progressive inclined-seat controls, PL draws/transfers and checkpoint journeys."""
import copy,json
from pathlib import Path
from playwright.sync_api import sync_playwright
APP=Path("converters/engineering-calculations/supports/pu-a1-r10.html")
OUT=Path("pu-a1-external-benchmark-evidence")
OUT.mkdir(exist_ok=True)
FIX=json.loads(Path("converters/engineering-calculations/common-fea/history-fixture.json").read_text())
checks=[];journeys=[];errors=[]
def check(id,passed,detail=None): checks.append(dict(id=id,passed=bool(passed),detail=detail))
def save():
    r=dict(scope="Actual Chromium controls and actual worker downloads",checks=checks,journeys=journeys,errors=errors,passed=sum(c["passed"] for c in checks),total=len(checks))
    (OUT/"progressive-interoperability-ui.json").write_text(json.dumps(r,indent=2))
    return r
def download(page,selector,name):
    with page.expect_download(timeout=120000) as d: page.locator(selector).click()
    p=OUT/("progressive-ui-"+name+".json");d.value.save_as(p)
    return json.loads(p.read_text())
def load(page,obj):
    page.locator("#rg-main-tab").click()
    page.locator("#rg-file").set_input_files({"name":"case.json","mimeType":"application/json","buffer":json.dumps(obj).encode()})
    page.wait_for_function("document.getElementById('rg-file').value===''",timeout=120000)
def change(page,selector,value):
    e=page.locator(selector);e.fill(str(value));e.dispatch_event("change")
def runrg(page,selector="#rg-run"):
    page.locator("#rg-tab-4").click();page.locator(selector).click()
    page.wait_for_function("!document.getElementById('rg-run').disabled && /Finished|Paused at accepted stage/.test(document.getElementById('rg-progress').textContent)",timeout=120000)
def choose(page,q):
    load(page,{"case":q});page.locator("#rg-tab-2").click()
    page.locator("#rg-materials-seatCoupling").select_option("Progressive inclined seat")
    for name in ["seatTiltLeft_deg","seatTiltRight_deg"]:
        value=q["materials"].get(name)
        change(page,"#rg-materials-"+name,"" if value is None else value)
        check(q["caseId"]+"-"+name+"-role",page.locator("#rg-materials-"+name).get_attribute("data-rg-usage")=="solver")
    check(q["caseId"]+"-input-role",page.locator("#rg-materials-transverseSeatK").get_attribute("data-rg-usage")=="solver")
def norm(r):return {k:r.get(k) for k in ["status","steps","energy","cutbacks","final"]}
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,args=["--no-sandbox"])
    page=b.new_page(viewport={"width":1440,"height":1000},accept_downloads=True)
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.set_content(APP.read_text(encoding="utf-8"),wait_until="load")
    page.locator("#rg-main-tab").click();page.locator("#rg-new").click()
    base=page.evaluate("RGWorkspace.getCase()")
    design=page.evaluate("JSON.stringify(RGWorkspace.designSnapshot().portProvenance.raw)")
    def fixture(i,k=100,kr=100000):
        q=copy.deepcopy(base)
        for key in ["geometry","materials","preload","loads","contact","analysis"]:q[key].update(copy.deepcopy(FIX[key]))
        q["caseId"]="SEAT-UI-"+str(i);q["analysis"]["segments"]=8
        q["materials"].update(transverseSeatK=k,transverseK=kr)
        q["materials"].pop("seatCoupling",None)
        q["materials"].update(seatTiltLeft_deg=0 if i==0 else .5 if kr==1000000000 else .2,seatTiltRight_deg=0 if i==0 else -.5 if kr==1000000000 else -.2)
        return q
    for i,(mode,seq,l,r) in enumerate([("turn","simultaneous",2,2),("turn","left-right",2,3),("turn","right-left",3,2),("turn","alternate",2,4),("target","simultaneous",2200,2400),("target","left-right",2300,2100)]):
        label="draw-"+str(i);q=fixture(i,10000 if i==5 else 100,1000000000 if i==5 else 100000)
        choose(page,q)
        page.locator("#pl-main-tab").click();page.locator("#pl-port-rg").click();page.locator("#pl-preview").get_by_role("button",name="Apply snapshot",exact=True).click()
        page.locator("#pl-tab-2").click();page.locator("#pl-sequence").select_option(seq)
        page.locator("#pl-tab-3").click();page.locator("#pl-quick-mode").select_option(mode)
        if mode=="turn":
            change(page,"#pl-quick-angle",l);change(page,"#pl-quick-rightAngle",r)
        else:
            change(page,"#pl-quick-target",l);change(page,"#pl-quick-targetRight",r)
        page.locator("#pl-run").click();page.wait_for_function("!document.getElementById('pl-run').disabled && !document.getElementById('pl-export').disabled",timeout=120000)
        a=download(page,"#pl-export",label+"-pl")["result"]
        check(label+"-complete",a.get("completed") is True and a.get("installedState",{}).get("state",{}).get("sectionAudit",{}).get("seatFeedback",{}).get("active") is True)
        check(label+"-seat-display","Installed axial seat response" in page.locator("#pl-result").inner_text() and "Conditional terminal biaxial stress" in page.locator("#pl-result").inner_text())
        check(label+"-signed-angles",a["installedState"]["state"]["sectionAudit"]["seatFeedback"].get("progressive") is True)
        page.locator("#pl-send-rg").click();page.locator("#pl-apply-transfer").click()
        page.locator("#rg-main-tab").click();page.locator("#rg-tab-4").click()
        page.locator("#rg-pause-stage").select_option("");runrg(page)
        z=download(page,"#rg-export",label+"-rg")["result"]
        check(label+"-replayed",z.get("installedReplay",{}).get("ok") is True and z["installed"]["leg_N"]==a["F"])
        check(label+"-ui-seat","Conditional terminal biaxial stress" in page.locator("#rg-result").inner_text() and "Contact area %" in page.locator("#rg-result").inner_text())
        check(label+"-terminal-export",len(z["final"]["sectionAudit"]["terminalBending"])==2)
        if i==0:page.locator("#rg-result").screenshot(path=str(OUT/"progressive-ui-coupled-result.png"))
        journeys.append(dict(id=label,kind="PL draw and transfer",complete=z["status"],force=a["F"],verification=z.get("installedReplay")));save()
    for i,(stage,k) in enumerate([("Gravity",100),("Rotation",100),("Unload",10000)]):
        label="resume-"+stage;q=fixture(6+i,k,1000000000 if i==2 else 100000)
        if stage!="Gravity":q["loads"].update(mode="rotation",reverse="yes",vertical_kN=.05);q["analysis"]["maxAngle_deg"]=.05
        choose(page,q);page.locator("#rg-tab-4").click();page.locator("#rg-pause-stage").select_option("");runrg(page)
        full=download(page,"#rg-export",label+"-full")["result"]
        choose(page,q);page.locator("#rg-tab-4").click();page.locator("#rg-pause-stage").select_option(stage);runrg(page)
        paused=download(page,"#rg-export",label+"-paused")
        check(label+"-saved-seat",paused["result"]["checkpoint"]["payload"]["state"].get("seatFlex") is not None)
        load(page,paused);page.locator("#rg-tab-4").click();page.locator("#rg-pause-stage").select_option("");runrg(page,"#rg-resume")
        resumed=download(page,"#rg-export",label+"-resumed")["result"]
        check(label+"-exact",resumed.get("checkpointReplay",{}).get("ok") is True and norm(resumed)==norm(full))
        journeys.append(dict(id=label,kind="coupled checkpoint",verification=resumed.get("checkpointReplay")));save()
    q=fixture(9);q["materials"]["seatTiltLeft_deg"]=None
    choose(page,q);page.locator("#rg-tab-4").click();page.locator("#rg-pause-stage").select_option("");runrg(page)
    z=download(page,"#rg-export","invalid-seat")["result"]
    check("invalid-warning",z["status"]=="Completed selected path" and z["final"]["sectionAudit"]["seatFeedback"]["active"] is False and any("Requested coupled seat unassessed" in v for v in z["warnings"]))
    check("invalid-no-pass-label","PASS — modeled plane criteria" not in page.locator("#rg-result").inner_text())
    journeys.append(dict(id="invalid-seat",kind="warning and export",status=z["status"]))
    check("design-isolation",design==page.evaluate("JSON.stringify(RGWorkspace.designSnapshot().portProvenance.raw)"))
    check("ten-journeys",len(journeys)==10);check("no-page-errors",not errors,errors)
    b.close()
r=save();print(json.dumps({k:v for k,v in r.items() if k!="journeys"}))
if r["passed"]!=r["total"]:raise SystemExit("Progressive seating UI verification requires investigation")
