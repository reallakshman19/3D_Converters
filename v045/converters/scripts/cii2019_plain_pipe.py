"""Plain pipe is pipe in the CII (Owner, 23 Dec 2026: build for every such piece, with a switch on the Run page).

The writer makes an element rigid when its end node is marked rigid, and when it runs from a rigid node to a flange. Some
of these elements hold no component at all: the pipe between two flanged joints, or the pipe from a branch start to a tee.
The app then matched them a weight from the weight master by length and bore (EF-05: 16 pieces, 2739 kg).

With the switch on ("plainPipeAsPipe") such an element is written as pipe, so CAESAR II works out its weight itself. It
stays as it is when:
  - a component lies in it, also in part; in doubt it does;
  - its weight is from the source, or a person typed or picked it: only the app's own matches give way, which the Run names
    in "plainPipeMatchedWeights". An element with 0 kg has no weight to keep.
The weight review leaves these pieces out by the same rule (run-weight-ends.js, isPlainPiece).
"""
from __future__ import annotations

import math
import re

from cii2019_weight_check import Place, _key, _named, _places, _rule_line, _with_elements
from cii2019_weight_custody import SourceNode, source_branches

SWITCH_KEY = "plainPipeAsPipe"
MATCHED_KEY = "plainPipeMatchedWeights"
PIPE_KINDS = frozenset({"PIPE", "ATTA", "BRAN", "ELBO", "BEND", "REDU", "TEE", "OLET"})


def _is_pipe(row: SourceNode, rows: list[SourceNode]) -> bool:
    """Whether the node belongs to pipe, a fitting or a support. AVEVA calls a rigid end RIGID, whatever part it is of:
    then the part's other nodes tell it, and without any it is a component."""
    if row.kind != "RIGID":
        return row.kind in PIPE_KINDS
    kinds = {other.kind for other in rows if row.reference and other.reference == row.reference} - {"RIGID"}
    return bool(kinds) and kinds <= PIPE_KINDS


def holds_only_pipe(rows: list[SourceNode], place: Place) -> bool:
    """The element ends where a part starts, and no component lies between that and the element's own start."""
    start, end = place.start, place.end
    if start is None or end.endpoint != 1:
        return False
    if end.reference and end.reference in {row.reference for row in (start, *place.between)}:
        return False
    if start.endpoint == 1 and not _is_pipe(start, rows):
        return False  # the part that starts there lies in this element
    return all(_is_pipe(row, rows) for row in place.between)


def plain_pieces(branches: list[list[SourceNode]], model, matched: set) -> list[Place]:
    """The rigid elements of plain pipe without a weight, or with one the app matched."""
    return [place for rows in branches for place in _places(rows, model)
            if place.kg is not None and (place.kg == 0 or _key(place.end) in matched) and holds_only_pipe(rows, place)]


def _pipeline(name):
    # Preparation can collapse /B1 into its parent line.
    return re.sub(r"/B[0-9]+$", "", name.split("|")[0], flags=re.I)


def _same_boundary(node, number, position):
    if position and node.position:
        return math.dist(position[:3], node.position) < 0.001
    return number and number > 0 and node.number == number


def _original_parts(place, spans):
    for span in spans:
        if (_pipeline(place.end.branch) == _pipeline(span["branch"])
                and _same_boundary(place.start, span["start"], span["from"])
                and _same_boundary(place.end, span["end"], span["to"])):
            return span["parts"]
    return None


def plain_pipe_as_pipe(path, model, support_config: dict):
    """The model with the plain pieces as pipe when the switch is on; the Run log names each."""
    if support_config.get(SWITCH_KEY) is not True:
        return model
    candidates = plain_pieces(source_branches(path), model, _named(support_config, MATCHED_KEY))
    pieces, walls, protected = [], [], []
    for place in candidates:
        edge = model.edges[place.k]
        label = f"{edge.from_node.node_number}-{edge.to_node.node_number}"
        parts = _original_parts(place, support_config.get("originalRigidSpans") or [])
        if parts:
            basis = f"app match {place.kg:g} kg" if place.kg else "unresolved weight"
            protected.append(f"{label} ({parts}; {basis})")
            continue
        pieces.append(place)
        if edge.from_node.wall_thickness <= 0.01:
            walls.append(label)
    if protected:
        noun = "span" if len(protected) == 1 else "spans"
        print(f"CII_RIGID_RETAINED: Kept {len(protected)} rigid {noun} containing original components. "
              f"Check weights: {', '.join(protected)}.")
    if walls:
        print(f"CII_PIPE_WALL: Reclassified pipe spans with wall thickness at or below 0.01 mm ({len(walls)}). "
              f"Verify the piping class and wall before analysis: {', '.join(walls)}.")
    if not pieces:
        return model
    for place in pieces:
        then = "is pipe, not rigid" + (f"; {place.kg:g} kg the app matched by length is left out" if place.kg else "")
        print(_rule_line("plain-pipe", place.end, place.kg, place, model, then))
    print(f"CII_PLAIN_PIPE {len(pieces)} piece(s) without a component are written as pipe; "
          f"{sum(place.kg for place in pieces):.6g} kg the app matched to them by length is left out.")
    return _with_elements(model, {place.k: None for place in pieces})
