// The Run page's "Plain pipe as pipe" switch (Owner 23 Dec 2026): on by default, kept in the page's options, and handed to
// every Run and to the weight review through the support config. The engine's rule is in xml-cii-v045-plain-pipe.test.py.
import assert from 'node:assert/strict';
import test from 'node:test';
import { installWeightBasisXmlDom } from '../tabs/xml-cii-2019-standalone/workers/weight-basis-xml-dom.js';
import { plainPipeIsOn, plainPipeSwitchOn } from '../v045/converters/xml-cii2019-core/plain-pipe-option.js';
import { createPlainPipeSwitch } from '../v045/tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-plain-pipe-switch.js';
import { xmlCiiEnrichedConfigFromState } from '../v045/tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-state.js';
import { PLAIN_PIPE_WEIGHTS_KEY, withPlainPipe } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-plain-pipe.js';
import { buildXmlCiiWorkflowJobFromUiState } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-workflow-ui-adapter.js';

installWeightBasisXmlDom(globalThis);

function makeElement() {
  const attributes = {}, listeners = {}, children = [];
  return { style: {}, dataset: {}, children, append: (...items) => children.push(...items), appendChild: (item) => children.push(item),
    setAttribute: (name, value) => { attributes[name] = value; }, getAttribute: (name) => attributes[name],
    addEventListener: (type, run) => { listeners[type] = run; }, click() { if (!this.disabled) listeners.click(); } };
}
function buttonFor(options, onChange = () => {}, more) {
  const saved = globalThis.document;
  globalThis.document = { createElement: makeElement };
  try {
    const row = createPlainPipeSwitch(options, onChange, more);
    return { button: row.children[0], note: row.children[1].textContent };
  } finally { if (saved === undefined) delete globalThis.document; else globalThis.document = saved; }
}

test('the switch is on until it is turned off, says which, and asks for the other state', () => {
  const asked = [];
  for (const [options, on] of [[undefined, true], [{}, true], [{ plainPipeAsPipe: true }, true], [{ plainPipeAsPipe: false }, false]]) {
    const { button, note } = buttonFor(options, (next) => asked.push(next));
    assert.deepEqual([button.getAttribute('role'), button.getAttribute('aria-checked'), button.dataset.plainPipeSwitch], ['switch', String(on), on ? 'on' : 'off']);
    assert.match(button.children[0].innerHTML, /^<svg /);
    assert.equal(button.children.at(-1).textContent, on ? 'On' : 'Off');
    assert.match(note, on ? /is written as pipe/ : /stay rigid/);
    button.click();
  }
  assert.deepEqual(asked, [false, false, false, true]);
  const { button } = buttonFor({}, () => assert.fail('no change while a Run is going'), { disabled: true });
  button.click();
});

test('the Run and the weight review get the switch from the same place; a config without it is off', async () => {
  for (const [options, on] of [[{}, true], [{ plainPipeAsPipe: true }, true], [{ plainPipeAsPipe: false }, false]]) {
    const state = { options, supportConfigJson: '{}', sourceKind: 'xml', sourceName: 'x.xml', sourceText: '<a/>', masterContext: {} };
    const job = await buildXmlCiiWorkflowJobFromUiState(state);
    assert.deepEqual([plainPipeSwitchOn(options), JSON.parse(job.supportConfigJson).plainPipeAsPipe, xmlCiiEnrichedConfigFromState(state).plainPipeAsPipe], [on, on, on]);
  }
  assert.deepEqual([undefined, {}, { plainPipeAsPipe: 'true' }].map(plainPipeIsOn), [false, false, false]);
});

const node = (n, kg, ref, end, type = 'FLAN') => `<Node><NodeNumber>${n}</NodeNumber><Endpoint>${end}</Endpoint><Rigid>1</Rigid><ComponentType>${type}</ComponentType>`
  + `<Weight>${kg}</Weight><ComponentRefNo>${ref}</ComponentRefNo><Position>0 ${n} 0</Position></Node>`;
const xml = (...nodes) => `<P><Branch><Branchname>/B1</Branchname>${nodes.join('')}</Branch></P>`;

test('the engine is told the app\'s own matches only; with the switch off its job is not touched', () => {
  const job = { supportConfigJson: '{"plainPipeAsPipe":true,"other":1}' };
  const source = xml(node(10, 0, 'A', 1), node(20, 12, 'B', 1), node(30, 0, 'C', 1));
  const prepared = xml(node(10, 57.767, 'A', 1), node(20, 12, 'B', 1), node(30, 41, 'C', 1));
  const told = (config) => JSON.parse(withPlainPipe(job, source, prepared, config).supportConfigJson);
  assert.deepEqual(told({ plainPipeAsPipe: true }), { plainPipeAsPipe: true, other: 1,
    originalRigidSpans: [
      {branch:'/B1',start:10,end:20,from:[0,10,0],to:[0,20,0],parts:'FLAN A'},
      {branch:'/B1',start:20,end:30,from:[0,20,0],to:[0,30,0],parts:'FLAN B'},
    ],
    [PLAIN_PIPE_WEIGHTS_KEY]: [{ branch: '/B1', nodeNumber: '10', weight: 57.767 }, { branch: '/B1', nodeNumber: '30', weight: 41 }] });
  assert.equal(withPlainPipe(job, source, prepared, { plainPipeAsPipe: false }), job);
  assert.equal(withPlainPipe(job, source, prepared, {}), job);
});
