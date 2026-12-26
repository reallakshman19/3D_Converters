import test from 'node:test';
import assert from 'node:assert/strict';
import { renderAivResultShellsHtml } from '../tabs/vibration-aiv-result-view.js';

function t26Cells(html) {
  const body = html.split('<h5>T2-6 calculation detail</h5>')[1]?.split('</tbody>')[0] ?? '';
  return [...body.matchAll(/<td>(.*?)<\/td>/g)].map((m) => m[1].replace(/<span title="[^"]*">|<\/span>/g, ''));
}

test('D.2.3 T2-6 detail shows rounded numbers with full precision on hover', () => {
  const html = renderAivResultShellsHtml({ benchmark: { loaded: { modified: false } } });
  const cells = t26Cells(html);
  assert.equal(cells.length, 11);
  const [, , , log10N, N, ratio, , , , nAfter, lf] = cells;
  assert.match(log10N, /^\d+\.\d{3}$/);
  assert.match(ratio, /^\d+\.\d{3}$/);
  assert.match(lf, /^\d+\.\d{3}$/);
  assert.match(N, /^\d\.\d{2} × 10<sup>\d+<\/sup>$/);
  assert.match(nAfter, /^\d\.\d{2} × 10<sup>\d+<\/sup>$/);
  assert.match(html, /title="Full precision: 7990388037\.921443"/);
});
