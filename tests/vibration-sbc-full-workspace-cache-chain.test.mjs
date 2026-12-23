import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const KEY = '20260819-sbc-connection-authoring-1';
const TYPE3_KEY = '20260815-sbc-pf05-cache-1';
// Later releases re-versioned the start-up edges above the SBC workspace; these are their current keys.
const ROOT_KEY = '20261214-pua1-r10-1';
const FEA_HANDOFF_KEY = '20261216-fea-handoff-1';
const M14_KEY = '20260821-m14-verification-authoring-1';

function source(path) {
  return readFileSync(`${root}/${path}`, 'utf8');
}

const EDGES = Object.freeze([
  ['index.html', `./main-rhbg-fitguard.js?v=${ROOT_KEY}`],
  ['main-rhbg-fitguard.js', `./core/app.js?v=${ROOT_KEY}`],
  ['core/app.js', `./engineering-tabs-extension.js?v=${FEA_HANDOFF_KEY}`],
  ['core/engineering-tabs-extension.js', `../tabs/engineering-workspace-tab.js?v=${ROOT_KEY}`],
  ['tabs/engineering-workspace-tab.js', `./engineering-calculations-tab.js?v=${ROOT_KEY}`],
  ['tabs/engineering-calculations-tab.js', `./vibration-integrity-tab.js?v=${M14_KEY}`],
  ['tabs/vibration-integrity-tab.js', `./vibration-integrity-user-data-shell.js?v=${KEY}`],
  ['tabs/vibration-integrity-user-data-shell.js', `./vibration-integrity-sbc-connection-model.js?v=${KEY}`],
  ['tabs/vibration-integrity-user-data-shell.js', `./vibration-integrity-sbc-workspace-model.js?v=${KEY}`],
  ['tabs/vibration-integrity-user-data-shell.js', `./vibration-integrity-sbc-workspace-view.js?v=${KEY}`],
  ['tabs/vibration-integrity-user-data-shell.js', `./vibration-integrity-ui-contract.js?v=${KEY}`],
  ['tabs/vibration-integrity-sbc-workspace-view.js', `./vibration-integrity-sbc-workspace-model.js?v=${KEY}`],
  ['tabs/vibration-integrity-sbc-workspace-view.js', `./vibration-integrity-sbc-connection-view.js?v=${KEY}`],
  ['tabs/vibration-integrity-sbc-connection-view.js', `./vibration-integrity-sbc-connection-model.js?v=${KEY}`],
]);

test('startup through SBC connection authoring uses one current UI release identity', () => {
  for (const [path, expected] of EDGES) {
    assert.ok(source(path).includes(expected), `${path} must contain ${expected}`);
  }
});

test('connection authoring release does not silently re-version qualified Type-3 descendants', () => {
  // PR 489 split the SBC handlers out of the shell; check the shell and its SBC module together.
  const shell = `${source('tabs/vibration-integrity-user-data-shell.js')}\n${source('tabs/vibration-integrity-user-data-sbc-actions.js')}`;
  const workspaceView = source('tabs/vibration-integrity-sbc-workspace-view.js');
  assert.ok(shell.includes(`type3-user-data.js?v=${TYPE3_KEY}`));
  assert.ok(shell.includes(`vibration-integrity-sbc-type3-controller.js?v=${TYPE3_KEY}`));
  assert.ok(shell.includes(`vibration-integrity-sbc-type3-state.js?v=${TYPE3_KEY}`));
  assert.ok(workspaceView.includes(`vibration-integrity-sbc-type3-view.js?v=${TYPE3_KEY}`));
  assert.equal(shell.includes(`type3-user-data.js?v=${KEY}`), false);
});
