"""v0.45 CII writer: a rigid piece without a component is pipe while the Run page's switch is on (Owner 23 Dec 2026).

HAND cases: small XMLs with the expected lengths, nodes and kg worked out here, run through the real command line.
The helpers are those of xml-cii-v045-weight-custody.test.py; they read the CII's own sections.
"""
from pathlib import Path
import runpy

at = runpy.run_path(str(Path(__file__).with_name("xml-cii-v045-weight-custody.test.py")))
node, run, elements = (at[name] for name in ("node", "run", "elements"))


def matched(*rows):
    """The switch on, with the weights the app matched: (node number, kg) in branch /B1."""
    return {"plainPipeAsPipe": True, "plainPipeMatchedWeights": [{"branch": "/B1", "nodeNumber": str(n), "weight": kg} for n, kg in rows]}


# Every weight at a part's start that the source does not give there, typed ones included, as each Run tells the engine.
ADDED = {"startWeightsAddedByApp": [{"branch": "/B1", "nodeNumber": "40", "weight": kg} for kg in (57.767, 557.5, 420)]}


def kgs(nodes, config=None):
    done, cii = run(nodes, config={**ADDED, **(config or {})})
    return [(*ends, kg if kg is None else round(kg, 3)) for *ends, kg in elements(cii)], done.stdout


def flange(n1, n2, y, kg1=0, mark=1, ref="F2"):
    """A flange of 86 mm and 13 kg that starts at y."""
    return node(n1, y, kg1, mark, "FLAN", ref, 1) + node(n2, y + 86, 13, 2, "RIGID", ref, 2)


# A. Two flanges with 200 mm of pipe between them. The source marks each flange as its own rigid stretch (1 to 2); the app
#    matched 57.767 kg to the pipe. The writer makes the pipe rigid because it runs from a rigid node to a flange.
head = node(10, 0) + node(20, 500, 0, 1, "FLAN", "F1", 1) + node(30, 586, 13, 2, "RIGID", "F1", 2)
pair = head + flange(40, 50, 786, 57.767) + node(60, 2000)
before = [(10, 20, 500.0, None), (20, 30, 86.0, 13.0), (30, 40, 200.0, 57.767), (40, 50, 86.0, 13.0), (50, 60, 1128.0, None)]
after = before[:2] + [(30, 40, 200.0, None)] + before[3:]
assert kgs(pair)[0] == before
assert kgs(pair, {"plainPipeAsPipe": False, "plainPipeMatchedWeights": matched((40, 57.767))["plainPipeMatchedWeights"]})[0] == before
got, log = kgs(pair, matched((40, 57.767)))
assert got == after, got
assert "CII_WEIGHT_RULE plain-pipe /B1 node 40 57.767 kg: CII element 30-40 is pipe, not rigid; 57.767 kg the app matched by length is left out" in log, log
assert "CII_PLAIN_PIPE 1 piece(s) without a component are written as pipe; 57.767 kg the app matched to them by length is left out." in log, log
# A weight the app did not match (from the source, or typed) stays, also when the app matched another one there.
assert kgs(pair, matched())[0] == before and kgs(pair, matched((40, 50)))[0] == before
# Without any weight there is none to keep.
assert kgs(pair.replace("57.767", "0"), matched())[0] == after

# A support or an elbow in the piece is still pipe; an unnumbered component is not, and in doubt it is one.
def with_inside(*inside):
    return head + "".join(inside) + flange(40, 50, 786, 57.767) + node(60, 2000)


for kinds in (("ATTA",), ("REDU", "REDU"), ("OLET",)):
    inside = [node(-1, 640 + 20 * i, 0, "", kind, "IN", i + 1) for i, kind in enumerate(kinds)]
    assert kgs(with_inside(*inside), matched((40, 57.767)))[0] == after, kinds
for kind in ("PCOM", "VALV", "INST", "FBLI", "GASK", "RIGID", "NEW"):
    inside = [node(-2, 640, 0, "", kind, "IN", 1), node(-2, 680, 0, "", kind, "IN", 2)]
    assert (30, 40, 200.0, 57.767) in kgs(with_inside(*inside), matched((40, 57.767)))[0], kind

# B. Branch start, elbow, support and pipe up to a tee, whose start the source marks as the end of a rigid stretch.
def to_tee(kind="TEE"):
    return (node(10, 0, 0, 1, "BRAN", "BR", 1) + node(20, 150, 0, "", "ELBO", "EL", 0) + node(30, 600, 0, "", "ATTA", "PS", 0)
            + node(40, 1893, 557.5, 2, "RIGID", "T", 1) + node(50, 1998, 0, "", kind, "T", 0) + node(60, 3000))


assert kgs(to_tee())[0][2] == (30, 40, 1293.0, 557.5)
assert kgs(to_tee(), matched((40, 557.5)))[0][2] == (30, 40, 1293.0, None)
# The next piece starts at the tee's own end: also pipe. The same place on a valve starts the valve itself.
def from_start(kind):
    return (node(10, 0) + node(20, 500, 0, 2, "RIGID", "T", 1) + node(-1, 500, 0, "", kind, "T", 2)
            + flange(40, 50, 1500, 420) + node(60, 3000))


assert kgs(from_start("OLET"), matched((40, 420)))[0][1] == (20, 40, 1000.0, None)
assert kgs(from_start("VALV"), matched((40, 420)))[0][1] == (20, 40, 1000.0, 420.0)

# The element of a component itself stays rigid without a weight: it ends at the component's far end.
valve = node(10, 0) + node(20, 500, 0, 1, "VALV", "V", 1) + node(30, 700, 0, 2, "VALV", "V", 2) + node(40, 1000)
assert kgs(valve, matched())[0][1] == (20, 30, 200.0, 0.0)
print("PASS v0.45 plain pipe is pipe")
