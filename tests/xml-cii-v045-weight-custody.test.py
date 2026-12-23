"""v0.45 CII writer: the first element of a branch that starts on an unnumbered node, and warn about incomplete weights.

HAND cases: small XMLs with the expected lengths, nodes and kg worked out here, run through the real command line.
"""
from pathlib import Path
import json
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
WRITER = ROOT / "v045/converters/scripts/xml_to_cii2019_runtime_custody.py"


def node(number, y, weight=0, rigid="", component="PIPE", ref=None, endpoint=2, x=0, extra=""):
    return (f"<Node><NodeNumber>{number}</NodeNumber><Position>{x} {y} 0</Position>"
            f"<Endpoint>{endpoint}</Endpoint><ComponentType>{component}</ComponentType>"
            f"<ComponentRefNo>{ref or f'REF{number}-{y}'}</ComponentRefNo><Rigid>{rigid}</Rigid>"
            f"<Weight>{weight}</Weight><OutsideDiameter>60.3</OutsideDiameter><WallThickness>3.9</WallThickness>{extra}</Node>")


def start(y, x=0, extra=""):
    return node(-1, y, 0, "1", "BRAN", f"BRAN{x}-{y}", 1, x, extra)


def section(text, name):
    return [line for line in text.split(f"#$ {name}", 1)[1].split("#$", 1)[0].splitlines()[1:] if line.strip()]


def xml_of(branches, open_ends=True):
    return ("<PipeStressExport xmlns='http://aveva.com/pipeStress116.xsd'>"
            f"<RestrainOpenEnds>{'Yes' if open_ends else 'No'}</RestrainOpenEnds><Pipe>"
            + "".join(f"<Branch><Branchname>/B{i}</Branchname>{nodes}</Branch>" for i, nodes in enumerate(branches, 1))
            + "</Pipe></PipeStressExport>")


def run(*branches, open_ends=True, config=None):
    with tempfile.TemporaryDirectory() as directory:
        source, out = Path(directory) / "source.xml", Path(directory) / "result.cii"
        source.write_text(xml_of(branches, open_ends), encoding="utf-8")
        done = subprocess.run([sys.executable, "-B", str(WRITER), "--input", str(source), "--output", str(out),
                               "--weight-scale", "10", "--support-config-json", json.dumps(config or {})],
                              capture_output=True, text=True)
        assert done.returncode == 0 and "#$ ELEMENTS" in out.read_text(), done.stderr
        return done, out.read_text() if out.exists() else None


def elements(cii):
    """(from, to, length, kg) of every element, read from the CII's own sections."""
    head = cii.split("#$ ELEMENTS", 1)[1].split("#$", 1)[0].splitlines()[1:]
    rigid, out = [float(line.split()[0]) / 10 for line in section(cii, "RIGID")], []
    for at in range(0, len(head) - 14, 15):
        a, b, *d = (float(v) for v in head[at].split()[:5])
        pointer = int(head[at + 12].split()[1])
        out.append((int(a), int(b), round(sum(v * v for v in d) ** 0.5, 2), rigid[pointer - 1] if pointer else None))
    return out


def anchors(cii):
    lines = [line.split() for line in cii.split("#$ RESTRANT", 1)[1].split("#$", 1)[0].splitlines()]
    return sorted(int(float(l[0])) for l in lines if len(l) == 6 and l[1] == "1.00000")


def warned(done, *parts):
    assert done.returncode == 0 and "CII_WEIGHT_NOT_WRITTEN" in done.stdout, done.stderr[-600:] or done.stdout[-600:]
    for part in parts:
        assert part in done.stdout, (part, done.stderr[-900:])


# A branch that starts 89 mm before its first numbered node: the element, its 13 kg and the open end are written.
done, cii = run(start(0) + node(20, 89, 13, "2", "RIGID") + node(30, 589))
assert elements(cii) == [(40, 20, 89.0, 13.0), (20, 30, 500.0, None)], elements(cii)
assert anchors(cii) == [30, 40]
assert "BRANCH_START_ELEMENT_WRITTEN /B1: the branch starts 89.0 mm before its first numbered node 20" in done.stdout

# A start on its first numbered node, or within the 6 mm short piece, needs no element (as before).
for y in (0, 6):
    done, cii = run(start(0) + node(20, y) + node(30, 589))
    assert elements(cii) == [(20, 30, 589.0 - y, None)] and "BRANCH_START" not in done.stdout

# A start 2 mm from another branch's flange is that flange's node, at its place: one line of pipe, no anchor between.
main = node(10, 0) + node(29, 300, 4, "2", "FLAN")
done, cii = run(main, start(302) + node(40, 385, 7, "2", "RIGID") + node(50, 885))
assert elements(cii) == [(10, 29, 300.0, 4.0), (29, 40, 85.0, 7.0), (40, 50, 500.0, None)], elements(cii)
assert anchors(cii) == [10, 50]
# Two nodes at nearly the same distance: which one is not guessed.
done, cii = run(main, node(60, 304.3, x=0) + node(70, 304.3, x=400), start(302) + node(40, 385, 7, "2", "RIGID") + node(50, 885))
assert (80, 40, 83.0, 7.0) in elements(cii), elements(cii)

# The start's own support, and that of the next unnumbered node, are both kept.
support = "<Restraint><Type>+Y</Type><Stiffness>1.0E+12</Stiffness><Gap>0</Gap><Friction>0.3</Friction></Restraint>"
done, cii = run(start(0, extra=support) + node(-2, 0, component="ATTA", extra=support) + node(20, 89) + node(30, 589), open_ends=False)
assert "UNNUMBERED_SUPPORT_NOT_WRITTEN" not in done.stdout, done.stdout
assert elements(cii)[0][:3] == (40, 20, 89.0)
assert [l for l in section(cii, "RESTRANT") if l.split()[0] == "40.0000"], "the start's node has its support"

# A weight on the branch's first numbered node, or on a piece of 6 mm or less, has no element: warn.
warned(run(node(10, 0, 12.5, "2", "VALV") + node(20, 100))[0], "1 component weight(s), 12.5 kg", "/B1 node 10 (12.5 kg)", "No element in the CII has this weight")
warned(run(node(10, 0) + node(20, 5, 3, "2", "RIGID") + node(30, 100))[0], "/B1 node 20 (3 kg)")
# A weighted component on a node without a number.
warned(run(node(10, 0) + node(-1, 50, 8, "2", "VALV") + node(30, 100))[0], "/B1 node -1 (8 kg)")

# Weights only at the component's start node: on the pipe before it, so omit it; every weight is named.
valve = node(30, 200, 207, "2", "VALV", "V", 1) + node(40, 813.2)
warned(run(node(10, 0) + node(20, 100) + valve)[0], "only at the component's start node", "/B1 node 30 (207 kg)")
# The far end with no weight, or another one, does not carry it either.
for far in (0, 100):
    warned(run(node(10, 0) + node(30, 200, 207, "2", "VALV", "V", 1) + node(40, 813.2, far, "2", "VALV", "V", 2))[0], "/B1 node 30 (207 kg)")

# A start weight the app put there itself (named in the settings) is for the element ending there; any other is warned.
two = node(10, 0) + node(30, 25.4, 18, "2", "VALV", "V", 1) + node(40, 444.4, 166, "2", "VALV", "V", 2)
own = {"startWeightsAddedByApp": [{"branch": "/B1", "nodeNumber": "30", "weight": 18}]}
assert elements(run(two, config=own)[1]) == [(10, 30, 25.4, 18.0), (30, 40, 419.0, 166.0)]
warned(run(two)[0], "only at the component's start node", "/B1 node 30 (18 kg)")
warned(run(two.replace("<Weight>18<", "<Weight>19<"), config=own)[0], "/B1 node 30 (19 kg)")

# With a unit: a zero is no weight; an explicit kg value is retained.
assert elements(run(node(10, 0) + node(20, 100, "0kg", "2", "VALV"))[1]) == [(10, 20, 100.0, 0.0)]
assert elements(run(node(10, 0) + node(20, 100, "13 kg", "2", "VALV"))[1])[0][-1] == 13

# What the preparation lost comes in with the settings and is named with the writer's own.
lost = {"weightsLostInPreparation": [{"branch": "/B9", "nodeNumber": "730", "weight": 3}]}
warned(run(node(10, 0) + node(20, 100, 5, "2", "RIGID"), config=lost)[0], "1 component weight(s), 3 kg", "Removed in step 10", "/B9 node 730 (3 kg)")
warned(run(node(10, 0) + valve, config=lost)[0], "2 component weight(s), 210 kg", "/B9 node 730", "/B1 node 30")

# Owner's rule of 17 Nov, 1: a blind flange's weight goes on the flange before it (17 + 17.499 kg), within 5 mm only.
def blind(gap=3.2, fbli=True):
    return (node(10, 0) + node(20, 100) + node(39, 209, 17, "2", "FLAN", "FL", 2)
            + (node(-1, 209 + gap, 0, "", "FBLI", "BLIND", 1) if fbli else "")
            + node(40, 209 + gap, 17.499, "2", "RIGID", "BLIND", 2))


done, cii = run(blind())
assert elements(cii) == [(10, 20, 100.0, None), (20, 39, 109.0, 34.499)], elements(cii)
assert "CII_WEIGHT_RULE blind-flange-weight-on-flange /B1 node 40 17.499 kg" in done.stdout
warned(run(blind(fbli=False))[0], "/B1 node 40 (17.499 kg)")
warned(run(blind(gap=5.5))[0], "/B1 node 40 (17.499 kg)")

# Rule 2: a flange weight at both ends is written once, on the flange's element, also when its far end is not marked rigid.
for far_rigid in ("2", ""):
    done, cii = run(node(10, 0) + node(20, 100) + node(30, 100, 29, "2", "FLAN", "FL", 1)
                    + node(39, 221, 29, far_rigid, "FLAN", "FL", 2) + node(50, 400))
    assert elements(cii) == [(10, 20, 100.0, None), (20, 39, 121.0, 29.0), (39, 50, 179.0, None)], elements(cii)

# Zero weights are not this check's business: written as before.
done, cii = run(node(10, 0, 0, "2", "FLAN") + node(20, 100) + node(30, 200, 0, "2", "RIGID"))
assert elements(cii) == [(10, 20, 100.0, None), (20, 30, 100.0, 0.0)], elements(cii)
# (tests/xml-cii-v045-unmarked-weights.test.py has the weights on parts without the Rigid mark.)

# The source-lineage evidence follows the branch start: a new node (/B1) and one joined to another branch (/B3 on /B2's 60).
sys.path[:0] = [str(ROOT / "v045"), str(ROOT / "v045/converters/scripts")]
from roundtrip_foundation.browser_r4a_bridge import browser_verified_lineage  # noqa: E402

config = {"schema": "xml-cii-2019-standalone-support-config/v1"}
branches = (start(0) + node(10, 89, 13, "2", "FLAN") + node(20, 500),
                         node(50, 0, x=900) + node(60, 300, x=900),
                         start(304, x=900) + node(70, 400, x=900) + node(80, 700, x=900))
source, cii = xml_of(branches).encode(), run(*branches, config=config)[1].encode()
ledger = browser_verified_lineage(
    original_xml=source, original_cii=cii, replay_cii=cii, config_json=json.dumps(config).encode(), staged_json=None,
    run_id="hand", options={"coordsMode": "first", "weightScale": "10", "splitCondensedValveFlange": False,
                            "useRestraintTypeBasedOnJson": False, "stagedJsonPresent": False, "templateCiiPresent": False})
assert [(e["fromNode"], e["toNode"], e["lineageStatus"]) for e in ledger["elements"]] == [
    ("90", "10", "TRANSFORMED_WITH_LINEAGE"), ("10", "20", "EXACT_UNIQUE"), ("50", "60", "EXACT_UNIQUE"),
    ("60", "70", "TRANSFORMED_WITH_LINEAGE"), ("70", "80", "EXACT_UNIQUE")], ledger["elements"]

print("PASS v0.45 branch starts and component weights")

assert elements(run(two)[1]) == [(10, 30, 25.4, 0.0), (30, 40, 419.0, 166.0)]
for kg in ["", "0", "NaN", "unknown"]:
    done, cii = run(node(10, 0) + node(20, 100, kg, "2", "VALV"))
    assert "CII_WEIGHT_INCOMPLETE" in done.stdout and "CII_PROCESS_INCOMPLETE" in done.stdout
    assert elements(cii) == [(10, 20, 100.0, 0.0)]
