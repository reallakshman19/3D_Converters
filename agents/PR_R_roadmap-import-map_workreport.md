# Work report: node:crypto import map in the roadmap test pages

## Assignment
The roadmap browser checks (roadmap-ui, portability-audit, viewport-audit) time out on every branch that touches the
vibration roadmap files. Since #700 (2 Sep 2026) the roadmap controller's import chain reaches `node:crypto`
(first in `converters/vibration/facility/action-verification-integrity.js`). The app's `index.html` maps
`node:crypto` to `core/browser-node-crypto.js` in its import map, but the two test pages have no import map, so the
module graph does not load and the checks wait until they time out.

## Changes
- `tests/browser/vibration-roadmap-interaction.html` and `tests/browser/vibration-roadmap-viewport-audit.html`: one
  `<script type="importmap">` line in `<head>` that maps `node:crypto` to `../../core/browser-node-crypto.js` with the
  same `?v=` tag as `index.html`.
- No app code, test script or workflow changes.

## Checks
- Static scan of every module reachable from both pages (41 files each): `node:crypto` is the only bare import. All 12
  importers take only `createHash`, which `core/browser-node-crypto.js` exports. PASS.
- Rendered pages: NOT_RUN locally. This machine has no working Chromium or Playwright. The three GitHub roadmap
  workflows run on this PR because it changes both test pages; their result is the real check.
