"""Actual PU-A1 worker sensitivity cases; analytical, not physical measurements."""
import copy,json
from pathlib import Path
from playwright.sync_api import sync_playwright
APP=Path("converters/engineering-calculations/supports/pu-a1-r10.html")
OUT=Path("pu-a1-external-benchmark-evidence")
OUT.mkdir(exist_ok=True)
cases=[];checks=[]
def check(id,passed,detail=None): checks.append(dict(id=id,passed=bool(passed),detail=detail))
def configure(base):
    q=copy.deepcopy(base)
    q["geometry"].update(fit_mode="Fitted",memberModel="Flexible beam",physical_bolts=1,nbolt=1,carrierWall=5,carrierWidth=40,carrierHarmonics=32,carrierPi=0,carrierPo=0,carrierPressureEnds="Closed ends",carrierTemperature=80,carrierSpanLeft=1000,carrierSpanRight=1500,carrierBendingBC="Simply supported",carrierTorsionBC="Both restrained",carrierBaseN=500,carrierBaseMx=30000,carrierBaseMy=-10000,carrierBaseT=2000)
    q["materials"].update(E=200000,memberE=210000,memberSm=141,nu=.3,Sy=248.211263,Sm=148.9267578,density=7850,memberDensity=7850,washerSm=141,carrierE=200000,carrierNu=.3,carrierSm=120)
    q["preload"].update(method="force",force_kN=2,left_N=2000,right_N=2000,schedule="simultaneous",installFriction="frictionless")
    q["loads"].update(mode="payload",payload=.05,totalPayload=.05,positions=[350,500,750],weights=[100,0,0],gravity=9.80665,memberGravityFraction=1,plateGravityFraction=1,loadY=-q["geometry"]["carrier_od"]/2,vertical_kN=0,torque_kNm=0,direction="positive",reverse="no")
    q["contact"].update(muUpper=.6,muLower=.6,kn=1000,kt=1000,lowerKn=100000,lowerKt=100000,guideClearance_mm=0)
    q["analysis"].update(segments=12,steps=4,iterations=80,forceTol=.001,minStep=1e-5,maxAngle_deg=1,rotationLimit_deg=.5,eventStep=.001,saturationLimit=.98,plateauTol_pct=2,plateauSpan_deg=.25)
    return q
def fixtures(base):
    for i,(left,right) in enumerate([(2000,2000),(1500,2500),(2500,1500)]):
        q=configure(base);q["preload"].update(left_N=left,right_N=right);yield "preload-"+str(i),q
    for i,x in enumerate([250,500,750]):
        q=configure(base);q["loads"]["positions"][i]=x;q["loads"]["weights"]=[0,0,0];q["loads"]["weights"][i]=100;yield "eccentric-"+str(x),q
    for mu in [0,.3,.6]:
        q=configure(base);q["contact"].update(muUpper=mu,muLower=mu);q["loads"].update(mode="rotation",reverse="yes",vertical_kN=.05);yield "friction-"+str(mu),q
    for i,(model,K,k) in enumerate([("Rigid reference",100000,100),("Flexible beam",100000,100),("Flexible beam",200000,200)]):
        q=configure(base);q["geometry"]["memberModel"]=model;q["materials"].update(transverseK=K,transverseSeatK=k);yield "seat-"+str(i),q
def save():
    receipt={"scope":"12 analytical sensitivity cases using actual RG worker; no measured physical validation","cases":cases,"checks":checks,"passed":sum(c["passed"] for c in checks),"total":len(checks)}
    (OUT/"common-fea-assembly.json").write_text(json.dumps(receipt,indent=2))
    return receipt
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,args=["--no-sandbox"])
    page=b.new_page(viewport={"width":1440,"height":1000})
    page.set_content(APP.read_text(encoding="utf-8"),wait_until="load")
    page.locator("#rg-main-tab").click();page.locator("#rg-new").click()
    base=page.evaluate("RGWorkspace.getCase()")
    matrix=list(fixtures(base))
    check("distinct-fixtures",len(matrix)==12 and len({json.dumps(q,sort_keys=True) for _,q in matrix})==12)
    for label,q in matrix:
        q["caseId"]="COMMON-FEA-"+label
        r=page.evaluate("""q=>new Promise(resolve=>{
          const url=URL.createObjectURL(new Blob([document.getElementById('rg-worker-source').textContent],{type:'text/javascript'}));
          const w=new Worker(url);URL.revokeObjectURL(url);
          const timer=setTimeout(()=>{w.terminate();resolve({status:'Execution timeout',steps:[]})},90000);
          w.onmessage=e=>{if(e.data.result){clearTimeout(timer);w.terminate();resolve(e.data.result)}};
          w.onerror=e=>{clearTimeout(timer);w.terminate();resolve({status:'Worker error: '+e.message,steps:[]})};
          w.postMessage({case:q,inputHash:'common-fea',revision:q.revision});
        })""",q)
        a=r.get("pathAudit");steps=r.get("steps",[])
        row={"id":label,"input":q,"status":r.get("status"),"termination":r.get("termination"),"acceptedSteps":len(steps),"audit":a,"energy":r.get("energy"),"firstSlip":r.get("firstSlip") and {k:r["firstSlip"].get(k) for k in ["stage","theta_deg","payload_kN","frictionSlipping"]}}
        if steps: row["last"]={k:steps[-1].get(k) for k in ["stage","leg_N","theta_deg","payload_kN","forceError_N","momentError_Nmm","seatOpen","maxStress_MPa","memberStress_MPa"]}
        cases.append(row)
        check(label+"-actual-path",bool(a and steps and a["acceptedSteps"]==len(steps)),r.get("status"))
        if a and steps:
            check(label+"-force-target",a["installation"]["target_N"]==[q["preload"]["left_N"],q["preload"]["right_N"]] and a["installation"]["achieved_N"]==(r.get("installed") or {}).get("leg_N"))
            check(label+"-balance-observation",abs(a["limits"]["forceBalance_N"]-max(abs(s["forceError_N"]) for s in steps))<1e-10 and abs(a["limits"]["momentBalance_Nmm"]-max(abs(s["momentError_Nmm"]) for s in steps))<1e-8)
            check(label+"-contact-bound",all(abs(c["tangent"])<=c["mu"]*c["normal"]+1e-8 for s in steps for c in s["contacts"]))
            check(label+"-unilateral-seat",all(not open_ or abs(s["leg_N"][i])<=q["analysis"]["forceTol"] for s in steps for i,open_ in enumerate(s["seatOpen"])))
            check(label+"-range",all(a["legRange_N"][i]["min_N"]==min(s["leg_N"][i] for s in steps) and a["legRange_N"][i]["max_N"]==max(s["leg_N"][i] for s in steps) for i in range(2)))
            service={"Payload","Torque","Rotation","Unload","Reverse"}
            check(label+"-frictionless-not-finite-slip",all(s["frictionSlipping"]==sum(p["slip"] and p["mu"]>0 for p in s["contacts"] if p["normal"]>1e-8) for s in steps))
            check(label+"-accepted-work-endpoints",all(not s.get("workUnmatchedKeys") for s in steps))
            check(label+"-signed-section-recovery",all(isinstance(v.get("signedNormalFibres",{}).get("peakAbsNormal_MPa"),(float,int)) for s in steps for k in ["crown","shank","thread"] if (v:=(s.get("sectionAudit") or {}).get(k))))
            row["finalSection"]={k:steps[-1]["sectionAudit"].get(k) for k in ["crown","shank","thread","net"]}
            m=(r.get("final") or {}).get("memberPath")
            row["memberPath"]=m
            if q["geometry"]["memberModel"]=="Flexible beam":
                check(label+"-M1-free-node-balance",bool(m and m["maxFreeForce_N"]<=q["analysis"]["forceTol"] and m["maxFreeMoment_Nmm"]<=q["analysis"]["forceTol"]*q["geometry"]["carrier_od"]/2))
            check(label+"-physical-cut-moment",all(v["cutMoment_Nmm"]==-v["moment_Nmm"] for v in row["finalSection"].values() if v and v.get("signedNormalFibres")))
            row["finalFlange"]=steps[-1]["sectionAudit"].get("flange")
            row["finalHardware"]=steps[-1]["sectionAudit"].get("hardware")
            raw=[(i,p) for i,s in enumerate(steps) for p in s["contacts"] if p["slip"] and p["normal"]>0 and not p["open"]]
            for key,expected in [("zeroFrictionActivation",[(i,p) for i,p in raw if p["mu"]==0]),("finiteFrictionSlip",[(i,p) for i,p in raw if p["mu"]>0]),("serviceFrictionSlip",[(i,p) for i,p in raw if p["mu"]>0 and steps[i]["stage"] in service])]:
                actual=a["first"][key]
                check(label+"-"+key,(actual is None if not expected else actual["index"]==expected[0][0] and actual["contact"]==expected[0][1]["i"]))
            profiles=[(i,h["leg"],h["compatibility"]["contactFraction"]) for i,s in enumerate(steps) for h in (s.get("sectionAudit",{}).get("hardware") or []) if isinstance((h.get("compatibility") or {}).get("contactFraction"),(float,int))]
            for key,expected in [("partialAnnulus",[(i,l,f) for i,l,f in profiles if 0<f<1]),("openAnnulus",[(i,l,f) for i,l,f in profiles if f==0])]:
                actual=a["first"][key]
                check(label+"-"+key,(actual is None if not expected else actual["index"]==expected[0][0] and actual["leg"]==expected[0][1]))
        save()
    b.close()
receipt=save();print(json.dumps({k:v for k,v in receipt.items() if k!="cases"}))
if receipt["passed"]!=receipt["total"]: raise SystemExit("Assembly falsifiers require investigation; evidence retained")
