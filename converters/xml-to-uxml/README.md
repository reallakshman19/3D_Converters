# PSI116 XML → UXML (qualified subset)
Open **3D Model Converters > Converter > XML->UXML**, select one namespace-qualified PipeStressExport XML, then run. The converter emits a physical piping-adapter/v1 UXML (Z-up mm) and JSON audit, or **audit only** on blockers. No CII intermediate, source edit, geometry cleanup, master lookup, or source-identity join inferred solely from distance.

## Source qualification
- Direct Pipe/Branch/Node inventory using the existing PSI116 structure reader. Complete contiguous ordered ports are necessary: inline 1/2, elbow 1/0/2, tee/olet 1/3/0/2. The node record's original number, reference, position and immutable source snapshot are retained. Separate explicit outlet declaration and matching numbered centre witness required for cross-branch binding.
- Implicit finite pipe between qualified component occurrences; existing corner-overlay bend convention, including the existing bounded source-bend projection helper. Short finite fittings greater than the current consumer weld tolerance are kept; spans at/below that tolerance, overlapping carriers, unresolved CLOS, ambiguous close coordinates and infeasible elbows block rather than silently join or alter geometry.
- Source OD and positive wall, operating cases, corrosion/insulation, density, stated mass and mapped restraint rows/host. PSI116 gives outside diameter rather than nominal bore in these sources; the numeric bore field carries measured OD and is labelled accordingly. Material IDs and SIF codes are evidence, not assumed CAESAR grades or code allowables. The original source is retained inside UXML. No inferred springs or relative restraint assignment.
- Supported source unit names are explicit in source.js. Different unsupported units, DTD/malformed structure, missing physical dimensions or unsupported source port layouts produce a named audit blocker.

## Local verification
```sh
node --test tests/xml-to-uxml.test.mjs
SIMPLIFIED_ANALYSIS_ROOT=/path/to/Simplified_Analysis PIPE_COMPONENT_DATA_ROOT=/path/to/PipeComponentData node --test tests/xml-to-uxml-consumers.test.mjs
python -m unittest discover -s tests -p psi116_topology_resolver_foundation.py
node --test tests/cii-to-uxml-converter.test.mjs tests/uxml-to-cii-converter.test.mjs
```

GOLDEN-30 is an existing invented benchmark, not a plant acceptance certificate. Tested exact main importers: Simplified_Analysis 59f3af0f9d28d4ca685b588e4dfa8cf0f1b2d29e (60 nodes, 58 editable spans, 3 retained source elbow tangent pairs); PipeComponentData 0c8286503a6556103a548d23ead3539733cdd904 (63 nodes, 61 spans, 3 formed circular arcs). Both have explicit limitations about some restraint/gap/friction combinations; reducing tee arm section must be checked before analysis. Geometry import is not stress-solver qualification. WSW-2-RE-AFC lacks physical wall data and has incomplete port occurrences; 1885Sjson FirstpassXML has a different carrier/attachment/single-port layout. Both intentionally produce audit-only output. InputXML, general carrier reconstruction, and an independently qualified round-trip back through the existing UXML→PSI/CII writer are follow-on work, not implied by allowing export. The reverse writer rejects PSI-only sections because they are not catalogue/CII evidence; this PR does not override that authority.
