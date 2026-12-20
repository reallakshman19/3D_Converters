import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const SHELL_KEY = '20261214-pua1-r10-1';
const EXT_KEY = '20261216-fea-handoff-1';
const FIT_KEY = '20260821-m14-verification-authoring-1';
const KEY = '20260819-sbc-connection-authoring-1';
const TYPE3_KEY = '20260815-sbc-pf05-cache-1';
const GUARD_KEY = '20260820-runtime-scenario-guard-1';

function source(path) {
  return readFileSync(`${root}/${path}`, 'utf8');
}

const EDGES = Object.freeze([
  ['index.html', `./main-rhbg-fitguard.js?v=${SHELL_KEY}`],
  ['main-rhbg-fitguard.js', `./core/app.js?v=${SHELL_KEY}`],
  ['core/app.js', `./engineering-tabs-extension.js?v=${EXT_KEY}`],
  ['core/engineering-tabs-extension.js', `../tabs/engineering-workspace-tab.js?v=${SHELL_KEY}`],
  ['tabs/engineering-workspace-tab.js', `./engineering-calculations-tab.js?v=${SHELL_KEY}`],
  ['tabs/engineering-calculations-tab.js', `./vibration-integrity-tab.js?v=${FIT_KEY}`],
  ['tabs/vibration-integrity-tab.js', `./vibration-integrity-actions.js?v=${FIT_KEY}`],
  ['tabs/vibration-integrity-tab.js', `./vibration-integrity-user-data-shell.js?v=${KEY}`],
  ['tabs/vibration-integrity-actions.js', `./vibration-integrity-user-data-shell.js?v=${KEY}`],
  ['tabs/vibration-integrity-user-data-shell.js', `./vibration-integrity-sbc-connection-model.js?v=${KEY}`],
  ['tabs/vibration-integrity-user-data-shell.js', `./vibration-integrity-sbc-workspace-model.js?v=${KEY}`],
  ['tabs/vibration-integrity-user-data-shell.js', `./vibration-integrity-sbc-workspace-view.js?v=${KEY}`],
  ['tabs/vibration-integrity-user-data-shell.js', `./vibration-integrity-ui-contract.js?v=${KEY}`],
  ['tabs/vibration-integrity-user-data-shell.js', `./vibration-integrity-user-data-sbc-actions.js?v=${KEY}`],
  ['tabs/vibration-integrity-sbc-workspace-view.js', `./vibration-integrity-sbc-workspace-model.js?v=${KEY}`],
  ['tabs/vibration-integrity-sbc-workspace-view.js', `./vibration-integrity-sbc-connection-view.js?v=${KEY}`],
  ['tabs/vibration-integrity-sbc-connection-view.js', `./vibration-integrity-sbc-connection-model.js?v=${KEY}`],
]);

test('startup through SBC connection authoring uses current UI release identities', () => {
  for (const [path, expected] of EDGES) {
    assert.ok(source(path).includes(expected), `${path} must contain ${expected}`);
  }
});

test('connection authoring release does not silently re-version qualified Type-3 descendants', () => {
  const sbcActions = source('tabs/vibration-integrity-user-data-sbc-actions.js');
  const controller = source('tabs/vibration-integrity-sbc-type3-controller.js');
  const workspaceView = source('tabs/vibration-integrity-sbc-workspace-view.js');
  assert.ok(sbcActions.includes(`type3-user-data.js?v=${TYPE3_KEY}`));
  assert.ok(sbcActions.includes(`vibration-integrity-sbc-type3-controller.js?v=${TYPE3_KEY}`));
  assert.ok(sbcActions.includes(`vibration-integrity-sbc-type3-state.js?v=${TYPE3_KEY}`));
  assert.ok(controller.includes(`vibration-integrity-sbc-type3-state.js?v=${GUARD_KEY}`));
  assert.ok(workspaceView.includes(`vibration-integrity-sbc-type3-view.js?v=${TYPE3_KEY}`));
  assert.equal(sbcActions.includes(`type3-user-data.js?v=${KEY}`), false);
});
