import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { VIBRATION_FIT_UI_BENCHMARK_CASES } from '../tabs/vibration-integrity-benchmarks.js';

const BASE_URL = process.env.VIBRATION_BROWSER_BASE_URL ?? 'http://127.0.0.1:4173';
const ARTIFACT_DIR = resolve(process.env.VIBRATION_FREEZE_ARTIFACT_DIR ?? 'artifacts/vibration-production-freeze');
const TIMEOUT = 45_000;
const BLOCKED_VIB_IDS = [
  'VIB.SBC.SMALL_BORE',
  'VIB.CAVITATION.FLASHING',
  'VIB.SURGE.MOMENTUM',
  'VIB.SLUG.TIME_HISTORY',
];
const WORKSPACE_TABS = ['identification', 'mechanical', 'sbc', 'user-data', 'activity', 'screening'];
const DETAIL_TABS = ['summary', 'inputs', 'calculation', 'case', 'evidence', 'source', 'diagnostics'];

async function click(locator) {
  await locator.waitFor({ state: 'visible', timeout: TIMEOUT });
  const box = await locator.boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, 'clicked control must have non-zero bounding box');
  await locator.click();
}

function parseMetric(text, label) {
  const match = text.match(new RegExp(`${label}\\s*([0-9]+(?:\\.[0-9]+)?)`, 'u'));
  if (!match) throw new Error(`Missing metric "${label}" in text.`);
  return Number(match[1]);
}

async function verifyBlockedCards(page, receipt) {
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: TIMEOUT });
  await click(page.locator('[data-tab="engineering-calculations"]'));
  await click(page.locator('[data-family-id="VIB"]'));
  for (const id of BLOCKED_VIB_IDS) {
    await click(page.locator(`[data-calc-id="${id}"]`).first());
    const calcDisabled = await page.locator('[data-action="calculate"]').isDisabled();
    assert.equal(calcDisabled, true, `${id} calculate button must remain disabled`);
    assert.match(await page.locator('.engineering-console-main').innerText(), /Execution blocked/u);
    await click(page.locator('[data-family-id="VIB"]'));
  }
  await click(page.locator('[data-calc-id="VIB.FIV.FLOW_TURBULENCE"]').first());
  await page.locator('[data-vi-action="load-benchmark"]').waitFor({ state: 'visible', timeout: TIMEOUT });
  receipt.steps.push({ id: 'UI-01', name: 'Verify blocked VIB calculators and open FIT workspace', status: 'PASS' });
}

async function verifyAllTenEiBenchmarks(page, receipt) {
  const results = [];
  for (const entry of VIBRATION_FIT_UI_BENCHMARK_CASES) {
    await page.locator('[data-vi-benchmark-select]').selectOption(entry.id);
    await click(page.locator('[data-vi-action="load-benchmark"]'));
    await click(page.locator('[data-vi-action="preflight"]'));
    const preflightText = await page.locator('.vi-preflight-card').innerText();
    assert.match(preflightText, /Ready\s+1/u, `${entry.id} Ready count must be 1`);
    assert.match(preflightText, /Not ready\s+0/u, `${entry.id} Not ready count must be 0`);
    await click(page.locator('[data-vi-action="run"]'));
    await page.waitForFunction(() => document.body.innerText.includes('Benchmark parity PASS'), null, { timeout: TIMEOUT });
    const facts = await page.locator('.vi-benchmark-facts').innerText();
    const actualLof = parseMetric(facts, 'Actual standard LOF:');
    const delta = Math.abs(actualLof - entry.published.standardLof);
    assert.equal(delta <= entry.published.standardLofTolerance, true, `${entry.id} delta ${delta}`);
    assert.match(facts, new RegExp(`Actual band:\\s*${entry.published.referenceBand}`, 'u'));
    results.push({ id: entry.id, expectedLof: entry.published.standardLof, actualLof, delta, status: 'PASS' });
  }
  receipt.benchmarks = results;
  receipt.steps.push({ id: 'UI-02', name: 'Run all 10 EI D2/D4 FIT benchmarks via UI', status: 'PASS', count: results.length });
}

async function verifyInputTabsEditRevertAndDetails(page, receipt) {
  for (const tab of ['source', 'data-blockers', 'engineering']) {
    await click(page.locator(`[data-vi-input-tab="${tab}"]`));
  }
  const editor = page.locator('.vi-basis-editor input[data-vi-table-cell]').first();
  await editor.fill('99.5');
  await editor.dispatchEvent('change');
  assert.match(await page.locator('.vi-benchmark-card').innerText(), /Benchmark inputs modified/u);
  assert.equal(await page.locator('[data-vi-action="export"]').isDisabled(), true, 'export disabled while STALE_RESULT');
  await click(page.locator('button[data-vi-cell-revert]').first());
  await page.waitForFunction(() => !document.body.innerText.includes('Benchmark inputs modified'), null, { timeout: TIMEOUT });

  await click(page.locator('[data-vi-source-target]').first());
  assert.match(await page.locator('.vi-source-data').innerText(), /Source Data/u);
  await click(page.locator('[data-vi-input-tab="engineering"]'));
  await click(page.locator('[data-vi-action="run"]'));
  await page.waitForFunction(() => document.body.innerText.includes('Benchmark parity PASS'), null, { timeout: TIMEOUT });
  await click(page.locator('[data-vi-row]').first());
  for (const detailTab of DETAIL_TABS) {
    await click(page.locator(`[data-vi-detail="${detailTab}"]`));
  }
  receipt.steps.push({ id: 'UI-03', name: 'Verify input subtabs, STALE gate, revert icon, source jump, rerun, and 7 detail tabs', status: 'PASS' });
}

async function triggerDownload(page, selector, expectedPattern) {
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: TIMEOUT }),
    click(page.locator(selector)),
  ]);
  assert.match(download.suggestedFilename(), expectedPattern);
  return download.suggestedFilename();
}

async function verifyExports(page, receipt) {
  const csvName = await triggerDownload(page, '[data-vi-action="export"]', /\.csv$/iu);
  const evidenceName = await triggerDownload(page, '[data-vi-action="export-evidence"]', /\.json$/iu);
  const operatingTpl = await triggerDownload(page, '[data-vi-action="operating-template"]', /\.csv$/iu);
  const enrichmentTpl = await triggerDownload(page, '[data-vi-action="enrichment-template"]', /\.csv$/iu);
  receipt.steps.push({ id: 'UI-04', name: 'Verify FIT CSV/JSON exports and CSV templates', status: 'PASS', files: [csvName, evidenceName, operatingTpl, enrichmentTpl] });
}

async function verifyWorkspaceTabsAndRoadmap(page, receipt) {
  for (const tab of WORKSPACE_TABS) {
    await click(page.locator(`[data-vi-workspace-tab="${tab}"]`));
    if (tab === 'sbc') {
      for (const sbcType of ['TYPE_1', 'TYPE_2', 'TYPE_3', 'TYPE_4']) {
        const btn = page.locator(`[data-vi-sbc-workspace-type="${sbcType}"]`);
        if (await btn.count()) await click(btn.first());
      }
    }
    if (tab === 'user-data') {
      await click(page.locator('[data-vi-user-data-add]'));
      await click(page.locator('[data-vi-user-data-delete="0"]'));
    }
  }
  const collapse = page.locator('[data-roadmap-collapse]');
  if (await collapse.count()) {
    await click(collapse.first());
    assert.equal(await page.locator('[data-roadmap-collapse]').getAttribute('aria-expanded'), 'false');
    await click(page.locator('[data-roadmap-collapse]').first());
    assert.equal(await page.locator('[data-roadmap-collapse]').getAttribute('aria-expanded'), 'true');
  }
  const caseTask = page.locator('[data-vibration-workspace-id][data-vibration-workflow-action]');
  if (await caseTask.count()) {
    await click(caseTask.first());
  }
  receipt.steps.push({ id: 'UI-05', name: 'Verify 6 FIT workspace tabs, SBC types, user-data CRUD, and roadmap icons', status: 'PASS' });
}

export async function runFitUiActionsBrowserValidation() {
  await mkdir(ARTIFACT_DIR, { recursive: true });
  const receipt = {
    schema: 'VibrationFitUiActionsBrowserReceipt.v1',
    status: 'RUNNING',
    startedAt: new Date().toISOString(),
    steps: [],
    benchmarks: [],
    browserErrors: [],
    httpErrors: [],
  };
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1100 }, acceptDownloads: true });
  page.on('pageerror', (err) => receipt.browserErrors.push(String(err?.stack || err)));
  page.on('console', (msg) => { if (msg.type() === 'error') receipt.browserErrors.push(msg.text()); });
  page.on('response', (res) => { if (res.status() >= 400) receipt.httpErrors.push({ url: res.url(), status: res.status() }); });
  try {
    await verifyBlockedCards(page, receipt);
    await verifyAllTenEiBenchmarks(page, receipt);
    await verifyInputTabsEditRevertAndDetails(page, receipt);
    await verifyExports(page, receipt);
    await verifyWorkspaceTabsAndRoadmap(page, receipt);
    assert.deepEqual(receipt.browserErrors, [], `Browser errors: ${receipt.browserErrors.join('; ')}`);
    assert.deepEqual(receipt.httpErrors, [], `HTTP errors: ${JSON.stringify(receipt.httpErrors)}`);
    receipt.status = 'PASS';
  } catch (error) {
    receipt.status = 'FAIL';
    receipt.failure = String(error?.stack || error);
    await page.screenshot({ path: resolve(ARTIFACT_DIR, '98-fit-ui-failure.png'), fullPage: true }).catch(() => {});
    throw error;
  } finally {
    receipt.completedAt = new Date().toISOString();
    await writeFile(resolve(ARTIFACT_DIR, 'fit-ui-actions-receipt.json'), `${JSON.stringify(receipt, null, 2)}\n`);
    await browser.close();
  }
  console.log(`PASS FIT UI browser audit: ${receipt.benchmarks.length} EI benchmarks + ${receipt.steps.length} UI action groups verified.`);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  runFitUiActionsBrowserValidation().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
