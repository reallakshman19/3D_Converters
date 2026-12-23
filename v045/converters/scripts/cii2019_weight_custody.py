"""Every component weight in the engine's input must reach its own CII element; else no CII is written.

A component weight is a node's positive Weight with Rigid 2. The CII writes it on the element that ends at that node. It
was lost without a word when that element was not there (a branch's first element, a piece of 6 mm or less), and it went
on the element before the component when the source gives it only at the component's start node (Endpoint 1).

Kept rules (Owner, 17 Nov 2026), the same as converters/scripts/xml_cii_weight_output_custody.py:
  1. blind flange: a weighted RIGID just after a flange's end, with the blind (FBLI) between them and no CII element of
     its own, goes on that flange's element;
  2. a flange weight given at both flange ends is written once, on the flange's element (so is any other component's
     when its end has its element).
Anything else that has no element of its own is refused, never guessed.
"""
from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, replace
import math
import re

import xml_to_cii2019 as base

BLIND_GAP_MM = 5.0
LOST_KEY = "weightsLostInPreparation"
APP_KEY = "startWeightsAddedByApp"  # put by the app on the node their element ends at, not given there by the source


@dataclass(frozen=True)
class SourceNode:
    index: int
    branch: str
    number: int
    kind: str
    reference: str
    endpoint: int | None
    rigid: bool
    weight: float
    position: tuple[float, float, float] | None


def _kg(text: str) -> float:
    """The weight as a number, also with its unit ("0kg"). The writer reads one with a unit as 0, so a real one is found
    missing. Any other text is no weight."""
    try:
        return float(re.sub(r"\s*kg$", "", text.strip(), flags=re.IGNORECASE) or 0)
    except ValueError:
        return 0.0


def source_branches(path) -> list[list[SourceNode]]:
    """The input's nodes, branch by branch, with the places (`source_index`) the parser gave them."""
    root = base._xml_tree(path).getroot()
    namespace, root_name = base._namespace(root.tag), base._local_name(root.tag)
    out, index = [], -1
    for branch in base._branch_elements_from_root(root, namespace, root_name):
        name, rows = base._child_text(branch, namespace, "Branchname"), []
        for element in branch.findall(base._q(namespace, "Node")):
            index += 1
            read = lambda key: base._child_text(element, namespace, key)  # noqa: B023,E731
            weight = _kg(read("Weight"))
            if not math.isfinite(weight):
                raise SystemExit(f"CII_WEIGHT_NOT_WRITTEN: {name} node {read('NodeNumber')} has an invalid weight.")
            rows.append(SourceNode(
                index, name, base._parse_optional_int(read("NodeNumber"), "Node/NodeNumber") or 0,
                read("ComponentType").upper(), read("ComponentRefNo"),
                base._parse_optional_int(read("Endpoint"), "Node/Endpoint"),
                base._parse_optional_int(read("Rigid"), "Node/Rigid") == 2, weight,
                base._parse_position(read("Position")) if read("Position") else None))
        out.append(rows)
    return out


def _far_ends(rows: list[SourceNode], at: int) -> list[SourceNode]:
    """The Endpoint 2 node(s) of the component whose Endpoint 1 is rows[at] (without a reference: the next node)."""
    if rows[at].reference:
        return [row for row in rows if row.endpoint == 2 and row.reference == rows[at].reference]
    return [row for row in rows[at + 1:at + 2] if row.endpoint == 2 and not row.reference]


def _owners(model) -> dict[int, int]:
    """source_index of the node a rigid element ends at -> that element's place in the model."""
    return {model.edges[k].to_node.source_index: k for k in model.edge_to_rigid_index}


def unowned_weights(branches: list[list[SourceNode]], model) -> list[tuple[list[SourceNode], int, str]]:
    """(the branch's nodes, the node's place among them, why) for each weight without an element of its own."""
    owners, out = _owners(model), []
    for rows in branches:
        for at, row in enumerate(rows):
            if not row.rigid or row.weight <= 0:
                continue
            own = owners.get(row.index)
            if own is None or model.edges[own].to_node.weight != row.weight:
                out.append((rows, at, "missing"))
            elif row.endpoint == 1 and not any(end.weight == row.weight and end.index in owners for end in _far_ends(rows, at)):
                out.append((rows, at, "start-only"))
    return out


def _near(a: SourceNode, b: SourceNode) -> bool:
    return bool(a.position and b.position) and math.dist(a.position, b.position) <= BLIND_GAP_MM


def _flange_rule(rows: list[SourceNode], at: int, owners: dict[int, int], model) -> tuple[str, int, float] | None:
    """(rule, the flange's element, kg to add) for a weight without an element, or None."""
    row = rows[at]
    if row.kind == "RIGID" and row.endpoint == 2:
        before, blind = at - 1, False
        while before >= 0 and rows[before].kind == "FBLI":
            blind = blind or _near(rows[before], row)
            before -= 1
        flange = rows[before] if before >= 0 else None
        if (blind and flange and flange.kind == "FLAN" and flange.endpoint == 2 and flange.rigid
                and _near(flange, row) and flange.index in owners):
            return "blind-flange-weight-on-flange", owners[flange.index], row.weight
    if row.endpoint == 1:
        ends = [end for end in _far_ends(rows, at) if end.weight == row.weight]
        element = [k for k, edge in enumerate(model.edges) if len(ends) == 1 and edge.to_node.source_index == ends[0].index]
        if len(element) == 1 and (row.kind == ends[0].kind == "FLAN" or ends[0].index in owners):
            return "weight-at-both-ends-once", element[0], 0.0
    return None


def _with_nodes(model, nodes: dict[int, base.XmlNode]):
    """The model with some nodes replaced (by source_index), and its rigid elements found again."""
    swap = lambda node: nodes.get(node.source_index, node)  # noqa: E731
    edges = [replace(edge, from_node=swap(edge.from_node), to_node=swap(edge.to_node)) for edge in model.edges]
    now = {id(old): new for old, new in zip(model.edges, edges)}
    rigid_edges, rigid_index = base._build_rigid_indices(edges)
    moved = lambda some: [now[id(edge)] for edge in some]  # noqa: E731
    return replace(model, edges=edges, rigid_edges=rigid_edges, edge_to_rigid_index=rigid_index,
                   bend_edges=moved(model.bend_edges), sif_edges=moved(model.sif_edges),
                   reducer_edges=moved(model.reducer_edges))


def apply_flange_rules(branches: list[list[SourceNode]], model):
    """(model, the weights still without an element, log lines) after the Owner's 17 Nov flange rules."""
    owners, extra, left, lines = _owners(model), defaultdict(float), [], []
    for rows, at, why in unowned_weights(branches, model):
        found = _flange_rule(rows, at, owners, model) if why == "missing" else None
        if not found:
            left.append((rows[at], why))
            continue
        rule, k, kg = found
        extra[k] += kg
        edge = model.edges[k]
        lines.append(f"CII_WEIGHT_RULE {rule} {rows[at].branch} node {rows[at].number} {rows[at].weight:g} kg -> "
                     f"CII element {edge.from_node.node_number}-{edge.to_node.node_number}")
    if not extra:
        return model, left, lines
    nodes = {}
    for k, kg in extra.items():
        node = model.edges[k].to_node
        nodes[node.source_index] = replace(node, weight=node.weight + kg, rigid=2)
    return _with_nodes(model, nodes), left, lines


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
    """The model with the flange rules applied; stops the run (no CII) when a weight has no element of its own."""
    model, left, lines = apply_flange_rules(source_branches(path), model)
    for line in lines:
        print(line)
    added = {(str(row["branch"]), str(row["nodeNumber"]), float(row["weight"])) for row in support_config.get(APP_KEY) or []}
    left = [(node, why) for node, why in left
            if why != "start-only" or (node.branch.split("|")[0], str(node.number), node.weight) not in added]
    message = refusal(list(support_config.get(LOST_KEY) or []), left)
    if message:
        raise SystemExit(message)
    return model
