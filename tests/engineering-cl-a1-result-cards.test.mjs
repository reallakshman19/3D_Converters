import test from 'node:test';
import assert from 'node:assert/strict';
import { showQuickResults } from '../converters/engineering-calculations/supports/cl-a1/workspace-ui.mjs';

function fakeHost() {
  const doc = { createElement: (tag) => ({ tag, className: '', textContent: '', children: [], append(...c) { this.children.push(...c); } }) };
  return { ownerDocument: doc, children: [], replaceChildren() { this.children = []; }, append(...c) { this.children.push(...c); } };
}

test('long result notes span the row; short figures keep their card width (R10.13.9)', () => {
  const host = fakeHost();
  showQuickResults(host, { mode: 'reference', contact: { utilization: 0.5 }, weld: { maximum: 12 }, section: { equivalent: 30 } }, (v) => String(v), {});
  const byLabel = Object.fromEntries(host.children.map((d) => [d.children[0].textContent, d.className]));
  assert.equal(byLabel['Grip utilization'], '');
  assert.equal(byLabel['Weld equivalent stress'], '');
  assert.equal(byLabel.Interpretation, 'wide');
});
