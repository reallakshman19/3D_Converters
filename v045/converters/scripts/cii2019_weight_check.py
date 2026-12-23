"""The run's weight check: weights on parts without the Rigid 2 mark, and the warning (Owner, 22 and 23 Dec 2026).

cii2019_weight_custody.py places the marked weights (Rigid 2) and has the Owner's 17 Nov flange rules. This file adds
the Owner's rules of 23 Dec 2026 for what was left out of the CII, or written twice, without a word:
  1. blind flange: the weight a blind (FBLI) has itself goes on the one CII element the blind lies in: alone when the
     element is just the blind, and added to the flange's weight when the element also holds the flange after it. It goes
     before a weight the app itself matched to that element's end (Owner, "Use source weight");
  2. flange weight once: a flange weight given at both flange ends is not also written on the element before the flange;
     when there is no part in that element it is pipe again, and when it is just a blind it has the blind's weight;
  3. olet: its weight is not written, because an olet is a point on the run pipe; the Run log names it;
  4. any other unmarked weight without its element is reported. Also listed: a weight the
     app itself matched to the plain pipe before a part (by the pipe's length); the part has its own weight.
Also listed: a weight the app matched to a branch's first node, a connection without a weight in the source, when the
part after it has its own weight (xml-cii-connection-weights.js has the same rule for a branch's last node).
"""
from __future__ import annotations

from dataclasses import dataclass, replace
import math
import json

import xml_to_cii2019 as base
from cii2019_weight_custody import (
    APP_KEY, BLIND_GAP_MM, LOST_KEY, SourceNode, _far_ends, _owners, apply_flange_rules, source_branches)

OLET = "OLET"
CONNECTION_KEY = "connectionWeightsMatchedByApp"  # on a branch's first node; the source gives it no weight, nobody chose it
BLIND_KEY = "weightsMatchedByAppBesideBlinds"  # the app's own matches in branches with a weighted blind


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


def _blind_kg(rows: list[SourceNode], blind: list[SourceNode], place: Place, gives_way: bool) -> float | None:
    """The kg of the element the blind lies in, or None when that element is not just the blind (and its flange).
    `gives_way`: the element's own weight is the flange's, or the app's match."""
    kg, near, far, end = max(row.weight for row in blind), blind[0], blind[-1], place.end
    if near.endpoint == 1 and place.start and _gap(place.start, near) > BLIND_GAP_MM:
        return None
    if _gap(far, end) <= BLIND_GAP_MM:
        if place.kg is None and place.length > _gap(near, far) + BLIND_GAP_MM:
            return None  # not marked rigid, and longer than the blind
        return kg if gives_way or not place.kg else place.kg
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


def _blind_changes(rows, places, repeats, model, matched) -> tuple[dict[int, float], list[SourceNode], list[str]]:
    """({element: its kg}, the weighted blinds without a place, log lines)."""
    changes, left, lines = {}, [], []
    for blind in _blinds(rows):
        weights = {row.weight for row in blind if row.weight > 0}
        if not weights or any(row.rigid and row.weight > 0 for row in blind):
            continue
        weighted = next(row for row in blind if row.weight > 0)
        place = _place_of(blind, places) if len(weights) == 1 else None
        by_app = bool(place and place.kg and _key(place.end) in matched)
        kg = _blind_kg(rows, blind, place, place.k in repeats or by_app) if place and place.k not in changes else None
        if kg is None:
            left.append(weighted)
            continue
        changes[place.k] = kg
        kept = "" if kg != place.kg or kg == weighted.weight else " (its own weight is kept)"
        if by_app and kg == weighted.weight != place.kg:
            kept = f", not the {place.kg:g} kg the app matched"
        lines.append(_rule_line("blind-weight-on-its-element", weighted, weighted.weight, place, model, f"has {kg:g} kg{kept}"))
    return changes, left, lines


def _branch_changes(rows, model, owners, added, matched) -> tuple[dict[int, float | None], list[SourceNode], list[str]]:
    """Rules 1 and 2 for one branch: ({element: its kg, None for pipe}, blinds without a place, log lines)."""
    places = _places(rows, model)
    repeats = {p.k for p in places if _repeats_far_end(rows, p, owners, added)}
    changes, left, lines = _blind_changes(rows, places, repeats, model, matched)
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


def apply_unmarked_rules(branches: list[list[SourceNode]], model, added: set, matched: set):
    """(model, the unmarked weights without an element, log lines) after the Owner's rules of 23 Dec."""
    owners, changes, left, lines = _owners(model), {}, [], []
    for rows in branches:
        for all_of, some in zip((left, lines), _unmarked_left(rows, model, owners)):
            all_of.extend(some)
        here, blinds, said = _branch_changes(rows, model, owners, added, matched)
        changes.update(here)
        left.extend((row, "missing") for row in blinds)
        lines.extend(said)
    return (_with_elements(model, changes) if changes else model), left, lines


def _connections(left: list[tuple[SourceNode, str]], model, matched: set) -> list[SourceNode]:
    """The app's own matches on a branch's first node, a connection (RIGID), where the element after it has its own kg."""
    starts = {model.edges[k].from_node.source_index for k in model.edge_to_rigid_index if model.edges[k].to_node.weight > 0}
    return [node for node, why in left if why == "missing" and node.kind == "RIGID" and node.endpoint == 1
            and _key(node) in matched and node.index in starts]


def _named(support_config: dict, key: str) -> set:
    """The weights the preparation names under `key`, as _key gives them."""
    return {(str(row["branch"]), str(row["nodeNumber"]), float(row["weight"])) for row in support_config.get(key) or []}


def _listed(rows) -> str:
    return "; ".join(f"{branch} node {number} ({kg:g} kg)" for branch, number, kg in rows)


def warning(lost: list[dict], left: list[tuple[SourceNode, str]]) -> str | None:
    """Omitted weights, naming every weight, or None when every weight has its element."""
    groups = [
        ("Removed in step 10 with a short piece", [(str(r.get("branch")), r.get("nodeNumber"), float(r.get("weight") or 0)) for r in lost]),
        ("No element in the CII has this weight", [(n.branch, n.number, n.weight) for n, why in left if why == "missing"]),
        ("The source gives the weight only at the component's start node, so it would go on the element before it",
         [(n.branch, n.number, n.weight) for n, why in left if why == "start-only"]),
    ]
    rows = [row for _, some in groups for row in some]
    if not rows:
        return None
    return (f"CII_WEIGHT_NOT_WRITTEN: {len(rows)} component weight(s), "
            f"{sum(row[2] for row in rows):.6g} kg in total, omitted. Check loads before analysis. "
            "The Enriched XML is not affected. "
            + " ".join(f"{title}: {_listed(some)}." for title, some in groups if some))


def _insert_boundaries(model, inserts):
    """Insert a terminal edge after its anchor or split a reducer before its outlet.
    Keep existing auxiliary records attached to the same original edge ends.
    """
    edges, old, new = [], {}, {}
    for k, edge in enumerate(model.edges):
        if k in inserts:
            proof = inserts[k]
            face = proof['boundary']
            split = face['kind'] == 'reducer-inlet'
            start = edge.from_node if split else edge.to_node
            end = replace(start, position=tuple(proof['end']), node_number=face['number'],
                          node_name='', component_type='RIGID', endpoint=2, rigid=2, weight=0,
                          source_index=-2-k, source_id='', restraint_specs=(), alpha_angle=None,
                          bend_radius=0, bend_type=None)
            if not split:
                old[k] = len(edges)
                edges.append(edge)
            new[k] = len(edges)
            edges.append(replace(edge, from_node=start, to_node=end))
            if not split:
                continue
            edge = replace(edge, from_node=end)
        old[k] = len(edges)
        edges.append(edge)
    updates = {}
    for kind in ('bend', 'reducer', 'sif', 'rigid', 'nodename', 'restraint'):
        field = f'edge_to_{kind}_index'
        indices = getattr(model, field)
        updates[field] = {old[k]: v for k, v in indices.items()}
        if kind not in ('nodename', 'restraint'):
            updates[kind + '_edges'] = [edges[old[k]] for k in sorted(indices, key=indices.get)]
    return replace(model, edges=edges, degrees=base._build_degree_map(edges), **updates), old, new


def _recover_spans(model, branches, lost, left, proofs):
    """Only unused, uniquely owned directed elements can receive an omitted rigid mass."""
    from collections import Counter, defaultdict
    if not proofs:
        return model, lost, left, []
    branch_of = {n.index: i for i, rows in enumerate(branches) for n in rows}
    branch_names = Counter(rows[0].branch for rows in branches if rows)
    incoming = Counter(e.to_node.source_index for e in model.edges)
    by_span = defaultdict(list)
    for k, edge in enumerate(model.edges):
        a, b = edge.from_node, edge.to_node
        branch = branch_of.get(a.source_index)
        if branch is None or branch != branch_of.get(b.source_index):
            continue
        name = branches[branch][0].branch
        if branch_names[name] == 1:
            by_span[name, tuple(a.position), tuple(b.position)].append(k)
    retained = defaultdict(list)
    for n, _ in left:
        if n.rigid and n.endpoint == 1:
            retained[n.branch, n.reference, n.kind, n.weight].append(n)
    dropped = defaultdict(list)
    for i, row in enumerate(lost):
        dropped[str(row['branch']), str(row['nodeNumber']), float(row['weight'])].append(i)
    candidates = defaultdict(list)
    anchors = defaultdict(list)
    occupied = {n.node_number for e in model.edges for n in (e.from_node, e.to_node)}
    positions = {tuple(n.position) for e in model.edges for n in (e.from_node, e.to_node)}
    numbers = Counter(p['boundary']['number'] for p in proofs if p.get('boundary'))
    points = Counter(tuple(p['end']) for p in proofs if p.get('boundary'))
    for proof in proofs:
        name, ref, kg = proof['branch'], proof['reference'], proof['weight']
        start, end = tuple(proof['start']), tuple(proof['end'])
        if start == end or not math.isfinite(kg) or kg <= 0:
            continue
        nodes = retained[name, ref, proof['type'], kg]
        gone = dropped[name, str(proof['nodeNumber']), kg]
        if len(nodes) + len(gone) != 1 or bool(gone) != proof.get("dropped"):
            continue
        if nodes and nodes[0].position != start:
            continue
        starts, ends = {start: None}, {end: None}
        if gone and proof.get('before'):
            starts[tuple(proof['before']['point'])] = proof['before']['reference']
        if proof.get('after'):
            ends[tuple(proof['after']['point'])] = proof['after']['reference']
        hits = [(k, [g for g in (starts[p], ends[q]) if g]) for p in starts for q in ends
                for k in by_span.get((name, p, q), ())
                if not nodes or model.edges[k].from_node.source_index == nodes[0].index]
        face = proof.get('boundary')
        if not hits and face and proof['type'] == 'FLAN' and branch_names[name] == 1:
            number = face['number']
            if (not isinstance(number, int) or number <= 0 or number in occupied or numbers[number] != 1
                    or end in positions or points[end] != 1):
                continue
            if nodes and face['kind'] == 'terminal-gasket-face':
                idx = nodes[0].index
                matches = [k for k, edge in enumerate(model.edges) if edge.to_node.source_index == idx]
                if len(matches) == 1 and not any(e.from_node.source_index == idx for e in model.edges):
                    anchors[matches[0]].append((proof, nodes, gone, []))
            if gone and face['kind'] == 'reducer-inlet':
                matches = [(k, g) for p, g in starts.items()
                           for k in by_span.get((name, p, tuple(face['outlet'])), ())]
                if len(matches) == 1:
                    k, g = matches[0]
                    e = model.edges[k]
                    if (k in model.edge_to_reducer_index and e.to_node.component_type == 'REDU'
                            and e.from_node.component_type == 'PIPE' and k not in model.edge_to_rigid_index
                            and k not in model.edge_to_bend_index and k not in model.edge_to_sif_index
                            and k not in model.edge_to_restraint_index):
                        anchors[k].append((proof, nodes, gone, [g] if g else []))
        if len(hits) != 1:
            continue
        k, gaskets = hits[0]
        e = model.edges[k]
        if (k in model.edge_to_bend_index or k in model.edge_to_reducer_index or
                incoming[e.to_node.source_index] != 1 or
                (k in model.edge_to_rigid_index and base._rigid_weight_for_edge(e) != 0)):
            continue
        candidates[k].append((proof, nodes, gone, gaskets))
    inserts = {k: rows[0][0] for k, rows in anchors.items() if len(rows) == 1 and k not in candidates}
    added_faces = {}
    if inserts:
        model, old, new = _insert_boundaries(model, inserts)
        candidates = {old[k]: rows for k, rows in candidates.items()}
        for k, index in new.items():
            candidates[index] = anchors[k]
            added_faces[index] = dict(inserts[k]['boundary'], position=inserts[k]['end'])
    changes, assigned, restored, records = {}, set(), set(), []
    for k, options in sorted(candidates.items()):
        if len(options) != 1:
            continue
        p, nodes, gone, gaskets = options[0]
        e = model.edges[k]
        changes[k] = p['weight']
        if nodes:
            assigned.add(nodes[0].index)
        else:
            restored.add(gone[0])
        records.append(dict(reference=p['reference'], branch=p['branch'], originalNode=p['nodeNumber'],
                            type=p['type'], stagedType=p['stagedType'], stagedOwner=p['owner'],
                            weight=p['weight'], fromNode=e.from_node.node_number, toNode=e.to_node.node_number,
                            spanStart=e.from_node.position, spanEnd=e.to_node.position,
                            element=k + 1, restoredBoundary=added_faces.get(k), gaskets=gaskets, dropped=bool(gone)))
    if changes:
        model = _with_elements(model, changes)
    return (model, [r for i, r in enumerate(lost) if i not in restored],
            [(n, why) for n, why in left if n.index not in assigned], records)


def _report_omissions(model, left):
    """Review evidence only. Keep the file writer independent of this export."""
    outgoing = {}
    for edge in model.edges:
        start, end = edge.from_node, edge.to_node
        outgoing.setdefault(start.source_index, []).append({
            "from": start.node_number, "to": end.node_number,
            "start": start.position, "end": end.position})
    for node, why in left:
        row = dict(branch=node.branch, nodeNumber=node.number, type=node.kind,
                   reference=node.reference, weight=node.weight, reason=why,
                   position=node.position, outgoing=outgoing.get(node.index, []))
        print("CII_OMISSION " + json.dumps(row, allow_nan=False))


def require_weights_on_their_elements(path, model, support_config: dict):
    """The model with the flange, blind and olet rules applied; warns when a weight has no element."""
    branches = source_branches(path)
    missing = [f"{n.branch} node {n.number}" for rows in branches for n in rows
               if (n.rigid or n.kind in {"VALV", "FLAN", "RIGID"}) and n.weight <= 0 and n.endpoint != 1]
    if missing:
        print(f"CII_WEIGHT_INCOMPLETE: {len(missing)} source nodes with zero, invalid or unassigned weight: "
              + "; ".join(missing))
    added = _named(support_config, APP_KEY)
    model, left, lines = apply_flange_rules(branches, model)
    model, unmarked, more = apply_unmarked_rules(branches, model, added, _named(support_config, BLIND_KEY))
    for line in lines + more:
        print(line)
    guesses = [node for node, why in unmarked if why == "missing" and node.endpoint == 1 and _key(node) in added]
    if guesses:
        print(f"CII_WEIGHT_NOT_IN_CII {len(guesses)} weight(s) the app matched to plain pipe before a part, "
              f"{sum(node.weight for node in guesses):.6g} kg in total, are left out: "
              f"{_listed((node.branch, node.number, node.weight) for node in guesses)}.")
    connections = _connections(left, model, _named(support_config, CONNECTION_KEY))
    if connections:
        print(f"CII_WEIGHT_NOT_IN_CII {len(connections)} weight(s) the app matched to a branch's start connection, "
              f"{sum(node.weight for node in connections):.6g} kg in total, are left out; the source gives them no weight, and the "
              f"part after each has its own: {_listed((node.branch, node.number, node.weight) for node in connections)}.")
    left = [(node, why) for node, why in left if node not in connections]
    left += [(node, why) for node, why in unmarked if node not in guesses]
    left = [(node, why) for node, why in left if why != "start-only" or _key(node) not in added]
    lost = list(support_config.get(LOST_KEY) or [])
    if left:
        # Remove only the ambiguous contribution. Preserve the flange/blind
        # assignments and pipe classifications already resolved above.
        ambiguous = {node.index: node.weight for node, why in left if why == "start-only"}
        changes = {k: max(0.0, n.weight - ambiguous[n.source_index])
                   for k in model.edge_to_rigid_index for n in [model.edges[k].to_node]
                   if n.source_index in ambiguous}
        if changes:
            model = _with_elements(model, changes)
    try:
        model, lost, left, records = _recover_spans(model, branches, lost, left, support_config.get('sourceSpanProofs'))
    except Exception as exc:
        print(f"CII_WEIGHT_UNCLEAR staged recovery skipped ({type(exc).__name__})")
        records = []
    if records:
        for record in records:
            print('CII_RECOVERY ' + json.dumps(record))
        print(f"CII_WEIGHT_RECOVERED: {len(records)} rigid components, {sum(r['weight'] for r in records):.9g} kg "
              "assigned to verified spans. Review the exported weight assignments before analysis.")
    message = warning(lost, left)
    if message:
        print(message)
        try:
            _report_omissions(model, left)
        except Exception as exc:
            print(f"CII_WEIGHT_UNCLEAR omission report incomplete ({type(exc).__name__})")
    return model
