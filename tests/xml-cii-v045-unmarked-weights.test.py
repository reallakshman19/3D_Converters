"""v0.45 CII writer: weights on parts without the Rigid 2 mark (Owner's rules of 23 Dec 2026).

HAND cases: small XMLs with the expected lengths, nodes and kg worked out here, run through the real command line.
The helpers are those of xml-cii-v045-weight-custody.test.py; they read the CII's own sections.
"""
from pathlib import Path
import json
import runpy

at = runpy.run_path(str(Path(__file__).with_name("xml-cii-v045-weight-custody.test.py")))
node, section, run, elements, refused = (at[name] for name in ("node", "section", "run", "elements", "refused"))
RULE_BLIND, RULE_ONCE = "CII_WEIGHT_RULE blind-weight-on-its-element", "CII_WEIGHT_RULE flange-weight-once"


def fbli(y, kg, end, number=-1, ref="BL"):
    return node(number, y, kg, "", "FBLI", ref, end)


def flange(y1, y2, kg1, kg2, n1=30, n2=40, mark="2", ref="FL"):
    """A flange with both ends: its start (n1) and its far end (n2)."""
    return node(n1, y1, kg1, mark, "FLAN", ref, 1) + node(n2, y2, kg2, "2", "RIGID", ref, 2)


tail = node(90, 900)

# 1. Blind (32 mm, 14.088 kg) at a branch start; the next flange (86 mm, 13 kg) gives its weight at both ends.
#    The blind's element had the flange's 13 kg: 26 kg for one flange, and the blind's own weight nowhere.
at_start = fbli(0, 0, 1, 10) + fbli(32, 14.088, 2) + flange(35, 121, 13, 13) + tail
done, cii = run(at_start)
assert elements(cii) == [(10, 30, 35.0, 14.088), (30, 40, 86.0, 13.0), (40, 90, 779.0, None)], elements(cii)
assert f"{RULE_BLIND} /B1 node -1 14.088 kg: CII element 10-30 has 14.088 kg" in done.stdout, done.stdout
# The changed node stays one node for the writer: the branch has one coordinate line, for its first node.
assert [line.split()[0] for line in section(cii, "COORDS")] == ["1", "10"], section(cii, "COORDS")
# The same weight as the flange's is the blind's own: nothing is lost or doubled.
assert elements(run(at_start.replace("14.088", "13"))[1])[:2] == [(10, 30, 35.0, 13.0), (30, 40, 86.0, 13.0)]

# 2. Blind at a branch end, its closing node marked rigid with 0 kg.
done, cii = run(node(10, 0) + node(20, 100, 13, "2", "FLAN", "FL", 2) + fbli(135, 15.4, 2) + node(30, 135, 0, "2", "RIGID", "END", 2))
assert elements(cii) == [(10, 20, 100.0, 13.0), (20, 30, 35.0, 15.4)], elements(cii)
# A weight the element already has (typed, or from the weight master) is kept, not added to.
done, cii = run(node(10, 0) + node(20, 100, 13, "2", "FLAN", "FL", 2) + fbli(135, 15.4, 2) + node(30, 135, 14, "2", "RIGID", "END", 2))
assert elements(cii)[1] == (20, 30, 35.0, 14.0) and "has 14 kg (its own weight is kept)" in done.stdout, done.stdout

# 3. One element holds the blind (54.7 mm, 51 kg) and the flange after it (124 mm, 43 kg): 94 kg.
both = fbli(0, 0, 1, 10) + fbli(54.7, 51, 2) + node(20, 181.9, 43, "2", "RIGID", "FL", 2) + tail
assert elements(run(both)[1])[0] == (10, 20, 181.9, 94.0)

# 4. The blind's element is not marked rigid: it becomes rigid when it is just the blind (32 mm).
def bare(length):
    return node(10, 0) + node(20, 500) + fbli(500, 0, 1) + fbli(532, 6, 2) + node(30, 500 + length)


assert elements(run(bare(32))[1]) == [(10, 20, 500.0, None), (20, 30, 32.0, 6.0)]
refused(run(bare(600))[0], "1 component weight(s), 6 kg", "/B1 node -1 (6 kg)")  # 568 mm of pipe would become rigid
# Two weights for one blind, or a blind after 400 mm of pipe in the same element: which kg or element is not guessed.
refused(run(node(10, 0) + fbli(100, 5, 1) + fbli(132, 6, 2) + node(30, 132, 0, "2", "RIGID"))[0], "/B1 node -1 (5 kg)")
refused(run(node(10, 0) + fbli(400, 0, 1) + fbli(432, 6, 2) + node(30, 432, 0, "2", "RIGID"))[0], "/B1 node -1 (6 kg)")
# A flange that starts 200 mm after the blind: the element is not just the two.
refused(run(fbli(0, 0, 1, 10) + fbli(32, 6, 2) + node(-1, 232, 0, "", "RIGID", "FL", 1) + node(20, 318, 13, "2", "RIGID", "FL", 2) + tail)[0], "/B1 node -1 (6 kg)")

# 5. A 200 mm pipe between two flanges, the second with its weight at both ends: pipe again, the 22 kg once.
#    With and without the Rigid 2 mark on the start (the writer makes RIGID -> FLAN rigid either way).
def spool(between="", mark="2", start_kg=22):
    return (node(10, 0) + node(20, 100, 13, "2", "RIGID", "F1", 2) + between
            + flange(300, 409, start_kg, 22, mark=mark) + tail)


for mark in ("2", "1"):
    done, cii = run(spool(mark=mark))
    assert elements(cii) == [(10, 20, 100.0, 13.0), (20, 30, 200.0, None), (30, 40, 109.0, 22.0), (40, 90, 491.0, None)], elements(cii)
    assert f"{RULE_ONCE} /B1 node 30 22 kg: CII element 20-30 is pipe" in done.stdout, done.stdout
# A weight the app or the owner put on that element itself stays there, also when it is the same as the flange's.
own = {"startWeightsAddedByApp": [{"branch": "/B1", "nodeNumber": "30", "weight": 22}]}
done, cii = run(spool(), config=own)
assert elements(cii)[1:3] == [(20, 30, 200.0, 22.0), (30, 40, 109.0, 22.0)] and "CII_WEIGHT_RULE" not in done.stdout
# A part in that element (a gasket set) or a blind without a weight: not clear whose length it is, so only listed.
for part, kind in ((node(-1, 200, 0, "", "PCOM", "PC"), "PCOM"), (fbli(270, 0, 1) + fbli(297, 0, 2), "FBLI")):
    done, cii = run(spool(part))
    assert elements(cii)[1:3] == [(20, 30, 200.0, 22.0), (30, 40, 109.0, 22.0)], elements(cii)
    assert "CII_WEIGHT_UNCLEAR flange-weight-once /B1 node 30 22 kg" in done.stdout and f"holds {kind}" in done.stdout, done.stdout

# 6. An olet's weight is not written; the log names it, and the run pipe stays pipe.
done, cii = run(node(10, 0) + node(20, 100, 350.598, "", "OLET", endpoint=0) + node(30, 200))
assert elements(cii) == [(10, 20, 100.0, None), (20, 30, 100.0, None)], elements(cii)
assert "CII_WEIGHT_NOT_IN_CII /B1 node 20 350.598 kg: an olet" in done.stdout, done.stdout

# 7. Any other unmarked weight without its element is refused; one that is written, at one end or both, is not.
refused(run(node(10, 0) + node(20, 300, 59, "", "VALV", "V", 2) + tail)[0], "1 component weight(s), 59 kg", "/B1 node 20 (59 kg)")
refused(run(node(10, 0) + node(20, 300, 59, "1", "VALV", "V", 1) + node(30, 500, 0, "2", "VALV", "V", 2) + tail)[0], "/B1 node 20 (59 kg)")
unmarked_end = node(10, 0) + node(20, 100, 13, "2", "RIGID", "F1", 2) + node(30, 186, 43, "", "FLAN", "FL", 2) + tail
assert elements(run(unmarked_end)[1])[1] == (20, 30, 86.0, 43.0)
assert elements(run(node(10, 0) + node(20, 300, 59, "1", "VALV", "V", 1) + node(30, 500, 59, "2", "VALV", "V", 2) + tail)[1]) == [
    (10, 20, 300.0, None), (20, 30, 200.0, 59.0), (30, 90, 400.0, None)]
# A weight the app itself matched to the 300 mm of plain pipe before a valve is listed, not refused; the source's own is.
guess = node(10, 0) + node(20, 300, 59, "1", "VALV", "V", 1) + node(30, 500, 33, "2", "VALV", "V", 2) + tail
refused(run(guess)[0], "/B1 node 20 (59 kg)")
done, cii = run(guess, config={"startWeightsAddedByApp": [{"branch": "/B1", "nodeNumber": "20", "weight": 59}]})
assert elements(cii) == [(10, 20, 300.0, None), (20, 30, 200.0, 33.0), (30, 90, 400.0, None)], elements(cii)
assert "CII_WEIGHT_NOT_IN_CII 1 weight(s) the app matched to plain pipe before a part, 59 kg in total, are left out: /B1 node 20 (59 kg)." in done.stdout
# The unmarked start of a flange after a rigid part: the weight would be on the piece before the flange.
refused(run(spool(mark="1", start_kg=50))[0], "only at the component's start node", "/B1 node 30 (50 kg)")
# A tee, reducer or bend has no weight of its own in the CII (the preparation sets it to 0), as before.
assert elements(run(node(10, 0) + node(20, 100, 9, "", "REDU") + tail)[1])[0] == (10, 20, 100.0, None)

# The source-lineage evidence finds the blind as the element's weight, alone and together with the flange.
def owners(nodes):
    """(kg, status, component, reason) of each weighted CII rigid in the evidence."""
    config = json.dumps({"schema": "xml-cii-2019-standalone-support-config/v1"})
    source, cii = at["xml_of"]([nodes]).encode(), run(nodes, config=json.loads(config))[1].encode()
    ledger = at["browser_verified_lineage"](
        original_xml=source, original_cii=cii, replay_cii=cii, config_json=config.encode(), staged_json=None,
        run_id="hand", options={"coordsMode": "first", "weightScale": "10", "splitCondensedValveFlange": False,
                                "useRestraintTypeBasedOnJson": False, "stagedJsonPresent": False, "templateCiiPresent": False})
    return [(round(aux["weight"] / 10, 3), aux["ownershipStatus"], aux["ownerCandidates"], aux["reason"])
            for aux in ledger["auxiliaryRecords"] if aux["section"] == "RIGID"]


# Two source nodes per part: AMBIGUOUS is the evidence's usual word for that, CONFLICT would be a weight without its source.
assert [row[:3] for row in owners(at_start)] == [(14.088, "AMBIGUOUS", ["BL"]), (13.0, "AMBIGUOUS", ["FL"])], owners(at_start)
(kg, status, single, why), = owners(both)
assert (kg, status, single) == (94.0, "AMBIGUOUS", []) and "sum of the source weights of blind flange BL and FL" in why, why

print("PASS v0.45 weights on parts without the Rigid mark")
