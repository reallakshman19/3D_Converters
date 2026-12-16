"""Regenerate/check the offline PU-A1 external-benchmark suffix from its source files.
Usage: python bundle-external-benchmarks.py [--write] [--app path]
Without --write, compare only; never modify the existing solver prefix.
"""
import argparse
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
MARKER = b'\n<script type="application/json" id="pu-ext-data">'


def suffix():
    data = json.loads((HERE / 'external-benchmarks.json').read_text(encoding='utf-8'))
    js = '\n'.join((HERE / name).read_text(encoding='utf-8') for name in ('mechanism-verification.js', 'cast-steel-domain.js', 'annulus-elasticity.js', 'accuracy-reconciliation.js', 'record-diagrams.js', 'record-inspector.js', 'external-benchmarks.js'))
    snapshot = (HERE / 'validated-records.json').read_text(encoding='utf-8').strip()
    json.loads(snapshot)  # Validate, but retain the exact serialized snapshot bytes.
    record_json = snapshot.replace('<', '\\u003c')
    packed = json.dumps(data, ensure_ascii=False).replace('<', '\\u003c')
    if '</script' in js.lower():
        raise ValueError('Unsafe embedded script closing tag')
    return MARKER + packed.encode('utf-8') + b'</script>\n<script type="application/json" id="pu-ext-records">' + record_json.encode('utf-8') + b'</script>\n<script>\n' + js.encode('utf-8') + b'\n</script>\n'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--app', type=Path, default=HERE.parent / 'pu-a1-r10.html')
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    current = args.app.read_bytes()
    if current.count(MARKER) > 1:
        raise ValueError('Multiple benchmark suffix markers')
    prefix = current.split(MARKER, 1)[0]
    expected = prefix + suffix()
    if args.write:
        args.app.write_bytes(expected)
        print('External benchmark bundle written; original solver prefix retained.')
    elif current != expected:
        raise SystemExit('External benchmark bundle differs from its auditable source files.')
    else:
        print('External benchmark bundle matches source files exactly.')


if __name__ == '__main__':
    main()
