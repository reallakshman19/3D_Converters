#!/usr/bin/env python3
"""Runtime custody wrapper for standalone PSI116 XML -> CII 2019.

Adds two narrow mechanics on top of xml_to_cii2019_direction:
1. Synthetic RestrainOpenEnds ANC restraints are allowed only at true physical
   open ends. A degree-1 engineering node coincident with another retained node
   number is a branch/continuation occurrence and is not auto-anchored.
2. Bend-radius field authority follows the app toggle. OFF writes zero in the
   CII BEND radius slot; ON writes 1.5 * OD.
"""
from __future__ import annotations

from collections import Counter
from dataclasses import replace
import math
import sys

import xml_to_cii2019 as base
import xml_to_cii2019_patched as patched
import xml_to_cii2019_direction as direction
from cii2019_weight_check import require_weights_on_their_elements
from cii2019_plain_pipe import plain_pipe_as_pipe
from xml_to_cii2019_bend_radius_policy import apply_bend_radius_policy, publish_one_point_five_d


OPEN_END_COINCIDENT_TOLERANCE_MM = 0.5
_ORIGINAL_BUILD_RESTRAINTS = base._build_restraints
_PUBLISH_BEND_RADIUS_1_5D = False


def _distance(left, right) -> float:
    return math.sqrt(sum((float(left[i]) - float(right[i])) ** 2 for i in range(3)))


def _unique_edge_nodes(edges: list[base.Edge]) -> list[base.XmlNode]:
    seen: set[tuple[int, tuple[float, float, float]]] = set()
    out: list[base.XmlNode] = []
    for edge in edges:
        for node in (edge.from_node, edge.to_node):
            key = (int(node.node_number), tuple(float(value) for value in node.position))
            if key in seen:
                continue
            seen.add(key)
            out.append(node)
    return out


def _coincident_aliases(edges: list[base.Edge], tolerance_mm: float = OPEN_END_COINCIDENT_TOLERANCE_MM) -> dict[int, set[int]]:
    nodes = _unique_edge_nodes(edges)
    aliases: dict[int, set[int]] = {}
    for index, left in enumerate(nodes):
        for right in nodes[index + 1:]:
            if left.node_number == right.node_number:
                continue
            if _distance(left.position, right.position) > tolerance_mm:
                continue
            aliases.setdefault(int(left.node_number), set()).add(int(right.node_number))
            aliases.setdefault(int(right.node_number), set()).add(int(left.node_number))
    return aliases


def topology_aware_open_end_degrees(
    edges: list[base.Edge],
    degrees: Counter[int],
    tolerance_mm: float = OPEN_END_COINCIDENT_TOLERANCE_MM,
) -> tuple[Counter[int], list[dict]]:
    adjusted: Counter[int] = Counter(degrees)
    aliases = _coincident_aliases(edges, tolerance_mm)
    suppressed: list[dict] = []
    for node_number, degree in list(degrees.items()):
        if degree != 1:
            continue
        peers = sorted(aliases.get(int(node_number), set()))
        if not peers:
            continue
        adjusted[node_number] = 2
        suppressed.append({
            "nodeNumber": int(node_number),
            "engineeringDegree": int(degree),
            "coincidentNodeNumbers": peers,
            "toleranceMm": tolerance_mm,
            "reason": "coincident-retained-occurrence-is-not-physical-open-end",
        })
    return adjusted, suppressed


def _topology_aware_build_restraints(
    metadata: base.XmlMetadata,
    edges: list[base.Edge],
    degrees: Counter[int],
    explicit_specs: dict[int, tuple[base.RestraintSpec, ...]],
    support_map: dict | None = None,
):
    adjusted, suppressed = topology_aware_open_end_degrees(edges, degrees)
    if metadata.restrain_open_ends:
        for row in suppressed:
            print(
                "OPEN_END_ANC_SUPPRESSED "
                f"node={row['nodeNumber']} peers={','.join(map(str, row['coincidentNodeNumbers']))} "
                f"tol_mm={row['toleranceMm']}",
                file=sys.stderr,
            )
    restraints, edge_to_index = _ORIGINAL_BUILD_RESTRAINTS(metadata, edges, adjusted, explicit_specs, support_map)
    if metadata.restrain_open_ends:
        for assigned in restraints:
            if not any(getattr(spec, "is_open_end", False) for spec in assigned.specs):
                continue
            print(
                "OPEN_END_ANC_CREATED "
                f"node={assigned.node_number} basis=true-physical-open-end "
                f"stiffness={base.OPEN_END_STIFFNESS:.6E}",
                file=sys.stderr,
            )
    return restraints, edge_to_index


def _runtime_bend_payload(model: base.ConversionModel) -> list[str]:
    lines: list[str] = []
    for edge in model.bend_edges:
        bend_type_value = 0.0 if edge.to_node.bend_type is None else float(edge.to_node.bend_type)
        radius = 1.5 * base._element_outside_diameter(edge) if _PUBLISH_BEND_RADIUS_1_5D else 0.0
        line1 = base._row([
            base._format_auto_float(radius),
            base._format_auto_float(bend_type_value),
            base._format_fixed_float(base.BEND_FLEXIBILITY_CONSTANT, 5),
            base._format_auto_float(float(edge.to_node.node_number - 1)),
            base._format_fixed_float(0.0, 6),
            base._format_fixed_float(0.0, 6),
        ])
        line2 = base._row([
            base._format_fixed_float(0.0, 6),
            base._format_fixed_float(0.0, 6),
            base._format_fixed_float(0.0, 6),
            base._format_fixed_float(0.0, 6),
            base._format_fixed_float(0.0, 6),
            base._format_fixed_float(0.0, 6),
        ])
        line3 = base._row([
            base._format_fixed_float(0.0, 6),
            base._format_fixed_float(0.0, 6),
        ])
        lines.extend([line1, line2, line3])
    return lines


def _with_source(spec_map: dict, source: str) -> dict:
    return {n: tuple(replace(s, source=source) if hasattr(s, "source") else s for s in specs) for n, specs in spec_map.items()}


def written_supports(model: base.ConversionModel, document: base.XmlDocument, support_config: dict) -> list[dict]:
    """S-fix step 2 (Owner 23 Nov 2026, "Start step 2"; road map "S-fix plan"): each CII support block as step 10 writes
    it (the RESTRANT payload's own slots and values) with where each support came from, for the sidecar:
    `source` = the UXML support id it was read from, or "rule:componentType" / "rule:keyword" (then `ids` = the node ids
    at that number the rule read), or "openEnd"; '' when the engine made it with no source (a prepare step's element)."""
    ids_at: dict[int, list[str]] = {}
    typed_at: dict[int, list[str]] = {}
    for branch in document.branches:
        for node in branch.nodes:
            if node.node_number and node.node_number > 0 and node.source_id:
                ids_at.setdefault(node.node_number, []).append(node.source_id)
                if direction._component_type_to_xml_type(node.component_type, support_config):
                    typed_at.setdefault(node.node_number, []).append(node.source_id)
    out = []
    for assigned in model.restraints:
        written = []
        for spec in assigned.specs[: base.RESTRAINT_SLOTS_PER_AUX]:
            source = "openEnd" if spec.is_open_end else getattr(spec, "source", "")
            row = {"type": int(spec.type_code), "stiffness": float(spec.stiffness), "gap": float(spec.gap),
                   "friction": float(patched._cii_friction_value(spec.friction, support_config)),
                   "cosines": [float(c) for c in direction._direction_for_spec(spec)], "source": source}
            if source == "rule:componentType":
                row["ids"] = typed_at.get(assigned.node_number, [])
            elif source == "rule:keyword":
                row["ids"] = ids_at.get(assigned.node_number, [])
            written.append(row)
        out.append({"cii": assigned.node_number, "written": written})
    return out


def install_runtime_custody_patch() -> None:
    # direction imported above has already installed its direction-cosine and
    # tolerant-restraint patches. Wrap that active implementation rather than
    # reverting to the older base builder.
    base._build_restraints = _topology_aware_build_restraints  # type: ignore[assignment]
    base._build_bend_payload = _runtime_bend_payload  # type: ignore[assignment]


def _number_interior_supports(source):
    """Only an explicit prepared restraint on an exact, unchanged straight section.
    Preserve source ordinals. Use a vacant ID inside the bounding node interval.
    """
    tree = base._xml_tree(source)
    root = tree.getroot()
    ns = base._namespace(root.tag)
    read = lambda row, key: base._child_text(row, ns, key)
    numbers = {int(n.text) for n in root.iter() if n.tag.split('}')[-1].endswith('NodeNumber')
               and (n.text or '').strip().isdigit()}
    groups = [branch.findall(base._q(ns, 'Node')) for branch in root.iter(base._q(ns, 'Branch'))]
    positions = Counter(read(n, 'Position') for group in groups for n in group)
    for group in groups:
        for a, n, b in zip(group, group[1:], group[2:]):
            if read(n, 'ComponentType') != 'ATTA' or read(n, 'NodeNumber') != '-2':
                continue
            try:
                if not base._parse_restraints(n, ns) or not read(n, 'ComponentRefNo'):
                    continue
                if any(read(row, 'ComponentType') not in ('PIPE', 'ATTA') or
                       any(float(read(row, key) or 0) != 0 for key in ('Weight', 'Rigid', 'BendRadius'))
                       for row in (a, n, b)):
                    continue
                if any(len({read(row, key) for row in (a, n, b)}) != 1
                       for key in ('OutsideDiameter', 'WallThickness', 'MaterialCode', 'PipingClass')):
                    continue
                if any(not float(read(n, key)) > 0 for key in ('OutsideDiameter', 'WallThickness')):
                    continue
                lo, hi = int(read(a, 'NodeNumber')), int(read(b, 'NodeNumber'))
                num = (lo + hi) // 2
                if not (0 < lo < num < hi) or num in numbers or positions[read(n, 'Position')] != 1:
                    continue
                x, y, z = [base._parse_position(read(row, 'Position')) for row in (a, n, b)]
                lengths = [math.dist(x,y), math.dist(y,z)]
                if min(lengths) <= base.SHORT_ELEMENT_LENGTH_DROP_THRESHOLD_MM:
                    continue
                if not math.isclose(sum(lengths), math.dist(x,z), rel_tol=0, abs_tol=1e-9):
                    continue
                if not math.isclose(float(read(n,'ElementLengthMm')), lengths[0], rel_tol=0, abs_tol=1e-6):
                    continue
                n.find(base._q(ns,'NodeNumber')).text = str(num)
                numbers.add(num)
                print(f"INTERIOR_SUPPORT_PLACED {read(n,'ComponentRefNo')} -2 -> {num} between {lo} and {hi}")
            except (TypeError, ValueError, OverflowError):
                continue
    return tree


def main() -> None:
    global _PUBLISH_BEND_RADIUS_1_5D

    args = patched._parse_args()
    support_config = patched._load_support_config(args.support_config_json)
    if args.split_condensed_valve_flange is not None:
        support_config["splitCondensedValveFlange"] = bool(args.split_condensed_valve_flange)
    support_config.setdefault("teeSifTypeMapping", direction.DEFAULT_TEE_SIF_TYPE_MAPPING)
    support_config.setdefault("defaultTeeSifType", 0)
    _PUBLISH_BEND_RADIUS_1_5D = publish_one_point_five_d(support_config)

    # End-to-end plan T1: on the UXML route each node the engine reads keeps its UXML node id (None resets it).
    base.NODE_SOURCE_ID = None
    # Read before any temp copy: ElementTree rewrites drop the transfer protection comment.
    if args.input_uxml:
        # UXML step 7 (Owner 19 Nov 2026): the input is a UXML document; no XML file goes in.
        import json
        import uxml_tree
        document_json = json.loads(args.input.read_text(encoding="utf-8"))
        source = uxml_tree.tree_from_uxml(document_json)
        base.NODE_SOURCE_ID = uxml_tree.uid_of
        support_config["_transferProtect"] = patched._transfer_protection_from_text(uxml_tree.custody_text(document_json))
    else:
        source = args.input
        support_config["_transferProtect"] = patched._load_transfer_protection(args.input)
    input_xml = patched._maybe_enrich_from_staged_json(source, args.staged_json, support_config)
    if args.input_uxml:
        # Each prepare step changes the UXML tree in place; its changes are reported by UXML uid and rule.
        uxml_changes = []
        seen = uxml_tree.values_by_uid(input_xml)
        input_xml = patched._apply_process_data_to_xml(input_xml, support_config)
        now = uxml_tree.values_by_uid(input_xml)
        uxml_changes += uxml_tree.changes(seen, now, "engine:process-data")
        input_xml, bend_policy = apply_bend_radius_policy(input_xml, support_config)
        uxml_changes += uxml_tree.changes(now, uxml_tree.values_by_uid(input_xml), "engine:bend-radius")
    else:
        input_xml = patched._apply_process_data_to_xml(input_xml, support_config)
        input_xml, bend_policy = apply_bend_radius_policy(input_xml, support_config)
    for row in bend_policy.get("rows", []):
        print(
            "BEND_RADIUS_POLICY "
            f"node={row.get('nodeNumber','')} action={row.get('action','')} "
            f"basis={row.get('basis', row.get('outsideDiameterSource',''))} "
            f"radius={row.get('bendRadius','')}",
            file=sys.stderr,
        )

    if support_config.get("numberInteriorSupports") is True:
        if args.input_uxml:
            before_split = uxml_tree.values_by_uid(input_xml)
        input_xml = _number_interior_supports(input_xml)
        if args.input_uxml:
            uxml_changes += uxml_tree.changes(before_split, uxml_tree.values_by_uid(input_xml), "engine:interior-support")
    tee_desc_by_node = direction._tee_description_by_node(input_xml)
    insulation_density_map = patched._branch_insulation_density_map(input_xml)
    hydro_pressure_map = patched._branch_hydro_pressure_map(input_xml)
    document = base._parse_xml_document(input_xml)
    component_specs = direction._component_type_restraint_specs(document, support_config)
    dtxr_specs, node_number_kind_map = patched._build_keyword_restraint_specs(input_xml, support_config)
    if args.input_uxml:
        # S-fix step 2: the engine's own supports say which rule made them (the sidecar lists each CII support's source).
        component_specs = _with_source(component_specs, "rule:componentType")
        dtxr_specs = _with_source(dtxr_specs, "rule:keyword")
    xml_specs = base._build_explicit_restraint_specs(document.branches)
    explicit_specs = (
        dict(xml_specs)
        if args.use_restraint_type_based_on_json and patched._xml_restraints_are_authoritative(input_xml, support_config)
        else (
            direction._prefer_xml_spec_map(xml_specs, component_specs, dtxr_specs)
            if args.use_restraint_type_based_on_json
            else direction._merge_spec_maps(component_specs, xml_specs, dtxr_specs)
        )
    )
    model = patched._build_conversion_model(
        document,
        explicit_specs,
        patched._node_name_kind_map(document, node_number_kind_map),
        support_config,
    )
    # Report any weight that cannot be placed on its own element.
    model = require_weights_on_their_elements(input_xml, model, support_config)
    model = plain_pipe_as_pipe(input_xml, model, support_config)
    temperature_map, pressure_map = patched._branch_case_maps(document)
    base._build_restraint_payload = direction._direction_enabled_restraint_payload_factory(support_config)
    base._build_elements_payload = patched._patched_elements_payload_factory(
        temperature_map,
        pressure_map,
        insulation_density_map,
        hydro_pressure_map,
        support_config,
    )  # type: ignore[assignment]
    base._build_sif_payload = direction._sif_payload_factory(tee_desc_by_node, support_config)  # type: ignore[assignment]
    cii_text = base._build_cii_text(
        model,
        args.coords_mode,
        base._resolve_template_version_line(args.template_cii),
        args.weight_scale,
        support_config,
    )
    args.output.write_text(cii_text, encoding="utf-8")
    if args.input_uxml and args.uxml_changes_out:
        # E4b step 2: with the changes, which UXML node ids made each CII node number (for the sidecar).
        cii_numbers = {edge.from_node.node_number for edge in model.edges} | {edge.to_node.node_number for edge in model.edges}
        # A node map failure only means no sidecar: the CII is written and stays the document's (E4b review N3).
        try:
            nodes, map_error = uxml_tree.node_map(input_xml, cii_numbers, list(base.MERGED_COINCIDENT_ORPHAN_NODES), base.BRANCH_START_NODES), None
        except Exception as exc:  # noqa: BLE001
            nodes, map_error = None, f"{type(exc).__name__}: {exc}"
        if nodes is not None:
            # T1: each CII element in order, with the node ids its two ends were written from (follows a renumbering
            # in CAESAR II; names the id the engine took a node's values from).
            nodes["elements"] = [{"from": e.from_node.node_number, "to": e.to_node.node_number,
                                  "fromId": e.from_node.source_id, "toId": e.to_node.source_id} for e in model.edges]
            nodes["supports"] = written_supports(model, document, support_config)
        args.uxml_changes_out.write_text(json.dumps({"schema": "uxml-engine-changes/v1", "rows": uxml_changes, "nodeMap": nodes,
                                                     **({"nodeMapError": map_error} if map_error else {})}, indent=1), encoding="utf-8")
    if args.diagnostics_out:
        args.diagnostics_out.write_text(base._build_diagnostics_report(model), encoding="utf-8")
    print(
        f"Wrote {args.output} with {len(model.edges)} elements and {len(model.restraints)} restraints. "
        f"runtime_custody=1; bend_radius_1_5d={_PUBLISH_BEND_RADIUS_1_5D}; "
        f"use_restraint_type_based_on_json={args.use_restraint_type_based_on_json}; "
        f"split_condensed_valve_flange={support_config.get('splitCondensedValveFlange')}"
    )
    for entry in base.BRANCH_START_NODES:
        print(f"BRANCH_START_ELEMENT_WRITTEN {entry['branch']}: the branch starts {entry['lengthMm']:.1f} mm before its first "
              f"numbered node {entry['firstNumbered']} on a node without a number; "
              + (f"it starts at NodeNumber {entry['joinedTo']} there" if entry["joinedTo"] else f"it got NodeNumber {entry['number']}"))
    for entry in base.UNNUMBERED_RESTRAINTS_PLACED:
        print(f"UNNUMBERED_SUPPORT_PLACED {entry}")
    for entry in base.UNNUMBERED_RESTRAINTS_NOT_WRITTEN:
        print(f"UNNUMBERED_SUPPORT_NOT_WRITTEN {entry}")
    for entry in base.MERGED_COINCIDENT_ORPHAN_NODES:
        print(f"COINCIDENT_ISLAND_NODE_JOINED {entry}")
    for entry in base.COINCIDENT_ISLAND_JOINS_BLOCKED:
        print(entry)


install_runtime_custody_patch()


if __name__ == "__main__":
    main()
