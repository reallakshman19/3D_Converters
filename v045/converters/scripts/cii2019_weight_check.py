"""The run's weight check: weights on parts without the Rigid 2 mark, and the refusal (Owner, 22 and 23 Dec 2026).

cii2019_weight_custody.py places the marked weights (Rigid 2) and has the Owner's 17 Nov flange rules. This file adds
the Owner's rules of 23 Dec 2026 for what was left out of the CII, or written twice, without a word:
  1. blind flange: the weight a blind (FBLI) has itself goes on the one CII element the blind lies in: alone when the
     element is just the blind, and added to the flange's weight when the element also holds the flange after it;
  2. flange weight once: a flange weight given at both flange ends is not also written on the element before the flange;
     when there is no part in that element it is pipe again, and when it is just a blind it has the blind's weight;
  3. olet: its weight is not written, because an olet is a point on the run pipe; the Run log names it;
  4. any other unmarked weight without its element is refused, as a marked one is. Not refused but listed: a weight the
     app itself matched to the plain pipe before a part (by the pipe's length); the part has its own weight.
Also listed: a weight the app matched to a branch's first node, a connection without a weight in the source, when the
part after it has its own weight (xml-cii-connection-weights.js has the same rule for a branch's last node).
"""
from __future__ import annotations

from dataclasses import dataclass, replace
import math

import xml_to_cii2019 as base
from cii2019_weight_custody import (
    APP_KEY, BLIND_GAP_MM, LOST_KEY, SourceNode, _far_ends, _owners, apply_flange_rules, source_branches)

OLET = "OLET"
CONNECTION_KEY = "connectionWeightsMatchedByApp"  # on a branch's first node; the source gives it no weight, nobody chose it


@dataclass(frozen=True)
class Place:
    """One CII element: its place in the model, its source rows and the rows between them."""
    k: int
    start: SourceNode | None  # None: the element starts in another branch
    end: SourceNode
    between: list[SourceNode]
    length: float
    kg: float | None  # None: written as pipe


def _places(rows: list[SourceNode], model) -> list[Place]:
    by_index, out = {row.index: row for row in rows}, []
    for k, edge in enumerate(model.edges):
        end = by_index.get(edge.to_node.source_index)
        if end is None:
            continue
        start = by_index.get(edge.from_node.source_index)
        first = start.index if start else rows[0].index - 1
        out.append(Place(k, start, end, [row for row in rows if first < row.index < end.index],
                         math.dist(edge.from_node.position, edge.to_node.position),
                         base._rigid_weight_for_edge(edge) if k in model.edge_to_rigid_index else None))
    return out


def _gap(a: SourceNode | None, b: SourceNode | None) -> float:
    return math.dist(a.position, b.position) if a and b and a.position and b.position else math.inf


def _blinds(rows: list[SourceNode]) -> list[list[SourceNode]]:
    """The nodes of each blind flange (without a reference: the neighbouring FBLI nodes)."""
    parts: dict[object, list[SourceNode]] = {}
    run = 0
    for before, row in zip([None, *rows], rows):
        if row.kind != "FBLI":
            continue
        run += 0 if before and before.kind == "FBLI" else 1
        parts.setdefault(row.reference or run, []).append(row)
    return list(parts.values())


def _repeats_far_end(rows: list[SourceNode], place: Place, owners: dict[int, int], added: set) -> bool:
    """The element ends at a flange's start with the weight that is also on the flange's own element."""
    end = place.end
    return (end.kind == "FLAN" and end.endpoint == 1 and end.weight > 0 and place.kg == end.weight
            and _key(end) not in added
            and any(far.weight == end.weight and far.index in owners for far in _far_ends(rows, rows.index(end))))


def _key(row: SourceNode) -> tuple[str, str, float]:
    return row.branch.split("|")[0], str(row.number), row.weight


def _blind_kg(rows: list[SourceNode], blind: list[SourceNode], place: Place, repeats: bool) -> float | None:
    """The kg of the element the blind lies in, or None when that element is not just the blind (and its flange)."""
    kg, near, far, end = max(row.weight for row in blind), blind[0], blind[-1], place.end
    if near.endpoint == 1 and place.start and _gap(place.start, near) > BLIND_GAP_MM:
        return None
    if _gap(far, end) <= BLIND_GAP_MM:
        if place.kg is None and place.length > _gap(near, far) + BLIND_GAP_MM:
            return None  # not marked rigid, and longer than the blind
        return kg if repeats or not place.kg else place.kg
    starts = [row for row in rows if row.endpoint == 1 and row.reference and row.reference == end.reference]
    if place.kg is None or end.endpoint != 2 or not all(_gap(far, row) <= BLIND_GAP_MM for row in starts):
        return None
    return place.kg + kg


def _place_of(blind: list[SourceNode], places: list[Place]) -> Place | None:
    inside = [p for p in places if (p.start is None or p.start.index <= blind[0].index) and blind[-1].index <= p.end.index]
    return inside[0] if len(inside) == 1 else None


def _rule_line(rule: str, row: SourceNode, kg: float, place: Place, model, then: str) -> str:
    edge = model.edges[place.k]
    return (f"CII_WEIGHT_RULE {rule} {row.branch} node {row.number} {kg:g} kg: "
            f"CII element {edge.from_node.node_number}-{edge.to_node.node_number} {then}")


def _blind_changes(rows, places, repeats, model) -> tuple[dict[int, float], list[SourceNode], list[str]]:
    """({element: its kg}, the weighted blinds without a place, log lines)."""
    changes, left, lines = {}, [], []
    for blind in _blinds(rows):
        weights = {row.weight for row in blind if row.weight > 0}
        if not weights or any(row.rigid and row.weight > 0 for row in blind):
            continue
        weighted = next(row for row in blind if row.weight > 0)
        place = _place_of(blind, places) if len(weights) == 1 else None
        kg = _blind_kg(rows, blind, place, place.k in repeats) if place and place.k not in changes else None
        if kg is None:
            left.append(weighted)
            continue
        changes[place.k] = kg
        kept = "" if kg != place.kg or kg == weighted.weight else " (its own weight is kept)"
        lines.append(_rule_line("blind-weight-on-its-element", weighted, weighted.weight, place, model, f"has {kg:g} kg{kept}"))
    return changes, left, lines


def _branch_changes(rows, model, owners, added) -> tuple[dict[int, float | None], list[SourceNode], list[str]]:
    """Rules 1 and 2 for one branch: ({element: its kg, None for pipe}, blinds without a place, log lines)."""
    places = _places(rows, model)
    repeats = {p.k for p in places if _repeats_far_end(rows, p, owners, added)}
    changes, left, lines = _blind_changes(rows, places, repeats, model)
    for place in places:
        if place.k not in repeats or place.k in changes:
            continue
        ends = {place.end.reference, place.start.reference if place.start else ""}
        parts = sorted({row.kind for row in place.between if row.kind != "ATTA" and row.reference not in ends}
                       | ({"FBLI"} if place.start and place.start.kind == "FBLI" else set()))
        if parts:
            lines.append("CII_WEIGHT_UNCLEAR " + _rule_line("flange-weight-once", place.end, place.end.weight, place, model,
                         f"keeps this weight, which the flange also has, because it holds {', '.join(parts)}")[len("CII_WEIGHT_RULE "):])
            continue
        changes[place.k] = None
        lines.append(_rule_line("flange-weight-once", place.end, place.end.weight, place, model,
                                "is pipe without this weight; the flange has it"))
    return changes, left, lines


def _with_elements(model, changes: dict[int, float | None]):
    """The model with the kg of some elements changed (None: pipe). The next element shares the changed node, because the
    writer tells a branch's first element by it; which elements are rigid is taken from here, not from that node."""
    nodes = {model.edges[k].to_node.source_index: replace(model.edges[k].to_node, weight=kg, rigid=2)
             for k, kg in changes.items() if kg is not None}
    swap = lambda node: nodes.get(node.source_index, node)  # noqa: E731
    edges = [replace(edge, from_node=swap(edge.from_node), to_node=swap(edge.to_node)) for edge in model.edges]
    now = {id(old): new for old, new in zip(model.edges, edges)}
    rigid = [k for k in range(len(edges)) if changes.get(k) is not None or (k in model.edge_to_rigid_index and k not in changes)]
    moved = lambda some: [now[id(edge)] for edge in some]  # noqa: E731
    return replace(model, edges=edges, rigid_edges=[edges[k] for k in rigid],
                   edge_to_rigid_index={k: at for at, k in enumerate(rigid, 1)},
                   bend_edges=moved(model.bend_edges), sif_edges=moved(model.sif_edges),
                   reducer_edges=moved(model.reducer_edges))


def _unmarked_left(rows: list[SourceNode], model, owners: dict[int, int]) -> tuple[list[tuple[SourceNode, str]], list[str]]:
    """Rules 3 and 4 for one branch: ([(an unmarked weight without its element, why)], the olets' log lines)."""
    written = lambda row: row.index in owners and model.edges[owners[row.index]].to_node.weight == row.weight  # noqa: E731
    left, lines = [], []
    for at, row in enumerate(rows):
        if row.rigid or row.weight <= 0 or row.kind == "FBLI":
            continue
        if row.kind == OLET:
            lines.append(f"CII_WEIGHT_NOT_IN_CII {row.branch} node {row.number} {row.weight:g} kg: an olet is a point on the "
                         "run pipe, with no CII element of its own. Check the weight; add it in CAESAR II if it is real.")
            continue
        others = _far_ends(rows, at) if row.endpoint == 1 else []
        if any(o.weight == row.weight and written(o) for o in others):
            continue
        if row.endpoint == 1 or not written(row):
            left.append((row, "start-only" if written(row) else "missing"))
    return left, lines


def apply_unmarked_rules(branches: list[list[SourceNode]], model, added: set):
    """(model, the unmarked weights without an element, log lines) after the Owner's rules of 23 Dec."""
    owners, changes, left, lines = _owners(model), {}, [], []
    for rows in branches:
        for all_of, some in zip((left, lines), _unmarked_left(rows, model, owners)):
            all_of.extend(some)
        here, blinds, said = _branch_changes(rows, model, owners, added)
        changes.update(here)
        left.extend((row, "missing") for row in blinds)
        lines.extend(said)
    return (_with_elements(model, changes) if changes else model), left, lines


def _connections(left: list[tuple[SourceNode, str]], model, matched: set) -> list[SourceNode]:
    """The app's own matches on a branch's first node, a connection (RIGID), where the element after it has its own kg."""
    starts = {model.edges[k].from_node.source_index for k in model.edge_to_rigid_index if model.edges[k].to_node.weight > 0}
    return [node for node, why in left if why == "missing" and node.kind == "RIGID" and node.endpoint == 1
            and _key(node) in matched and node.index in starts]


def _listed(rows) -> str:
    return "; ".join(f"{branch} node {number} ({kg:g} kg)" for branch, number, kg in rows)


def refusal(lost: list[dict], left: list[tuple[SourceNode, str]]) -> str | None:
    """Why there is no CII, naming every weight, or None when every weight has its element."""
    groups = [
        ("Removed in step 10 with a short piece", [(str(r.get("branch")), r.get("nodeNumber"), float(r.get("weight") or 0)) for r in lost]),
        ("No element in the CII has this weight", [(n.branch, n.number, n.weight) for n, why in left if why == "missing"]),
        ("The source gives the weight only at the component's start node, so it would go on the element before it",
         [(n.branch, n.number, n.weight) for n, why in left if why == "start-only"]),
    ]
    rows = [row for _, some in groups for row in some]
    if not rows:
        return None
    return (f"CII_WEIGHT_NOT_WRITTEN: no CII was made, because {len(rows)} component weight(s), "
            f"{sum(row[2] for row in rows):.6g} kg in total, would be missing from it or on the wrong element. "
            "The Enriched XML is not affected. "
            + " ".join(f"{title}: {_listed(some)}." for title, some in groups if some))


def require_weights_on_their_elements(path, model, support_config: dict):
    """The model with the flange, blind and olet rules applied; stops the run (no CII) when a weight has no element."""
    branches = source_branches(path)
    added = {(str(row["branch"]), str(row["nodeNumber"]), float(row["weight"])) for row in support_config.get(APP_KEY) or []}
    model, left, lines = apply_flange_rules(branches, model)
    model, unmarked, more = apply_unmarked_rules(branches, model, added)
    for line in lines + more:
        print(line)
    guesses = [node for node, why in unmarked if why == "missing" and node.endpoint == 1 and _key(node) in added]
    if guesses:
        print(f"CII_WEIGHT_NOT_IN_CII {len(guesses)} weight(s) the app matched to plain pipe before a part, "
              f"{sum(node.weight for node in guesses):.6g} kg in total, are left out: "
              f"{_listed((node.branch, node.number, node.weight) for node in guesses)}.")
    matched = {(str(row["branch"]), str(row["nodeNumber"]), float(row["weight"])) for row in support_config.get(CONNECTION_KEY) or []}
    connections = _connections(left, model, matched)
    if connections:
        print(f"CII_WEIGHT_NOT_IN_CII {len(connections)} weight(s) the app matched to a branch's start connection, "
              f"{sum(node.weight for node in connections):.6g} kg in total, are left out; the source gives them no weight, and the "
              f"part after each has its own: {_listed((node.branch, node.number, node.weight) for node in connections)}.")
    left = [(node, why) for node, why in left if node not in connections]
    left += [(node, why) for node, why in unmarked if node not in guesses]
    left = [(node, why) for node, why in left if why != "start-only" or _key(node) not in added]
    message = refusal(list(support_config.get(LOST_KEY) or []), left)
    if message:
        raise SystemExit(message)
    return model
