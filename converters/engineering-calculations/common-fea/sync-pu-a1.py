"""Check or regenerate common mechanical functions embedded in offline PU-A1."""
import argparse
import re
from pathlib import Path
HERE=Path(__file__).resolve().parent
SOURCE=HERE/"contact-mechanics.js"
APP=HERE.parent/"supports"/"pu-a1-r10.html"
# PU-A1 keeps one copy of each app-side block, in rg-worker-source. The solver
# blocks (coulomb, seat compliance and progressive seat, history codec, member
# equilibrium, tangent plan, increment work) moved to fea-core with R10's retirement.
COUNTS={"transverseSeat":1,"auditAcceptedPath":1,"signedRodFibres":1,"terminalBiaxialStress":1,"ringSampleGrid":1,"fixedCapFriction":1,"auditFrictionHistory":1,"coupledFrictionDirection":1,"condensedSeatTangent":1,"auditCoupling":1}

def synchronize(current,source):
    for name,count in COUNTS.items():
        pattern=re.compile(r"/\* COMMON-FEA:"+name+r":BEGIN \*/[\s\S]*?/\* COMMON-FEA:"+name+r":END \*/")
        canonical=pattern.findall(source)
        if len(canonical)!=1 or len(pattern.findall(current))!=count:
            raise ValueError(f"{name}: unexpected source or consumer count")
        current=pattern.sub(lambda _:canonical[0],current)
    return current

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--write",action="store_true")
    current=APP.read_bytes().decode("utf-8")
    expected=synchronize(current,SOURCE.read_text(encoding="utf-8")+"\n"+(HERE/"response-mechanics.js").read_text(encoding="utf-8")+"\n"+(HERE/"history-mechanics.js").read_text(encoding="utf-8")+"\n"+(HERE/"tangent-plan.js").read_text(encoding="utf-8")+"\n"+(HERE/"friction-contract.js").read_text(encoding="utf-8")+"\n"+(HERE/"coupled-mechanics.js").read_text(encoding="utf-8"))
    if p.parse_args().write:
        APP.write_bytes(expected.encode("utf-8"))
    elif current!=expected:
        raise SystemExit("Common FEA embedded mechanics differ from canonical source")
    print("Common FEA source parity: all contact, response and history blocks.")
